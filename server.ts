/**
 * server.ts - Full-Stack Express Server with Gemini API & Python Policy Engine
 * Bridges React frontend with SQLite database and authoritative Python backend.
 */

import express, { Request, Response } from 'express';
import { execFile } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const isDev = process.env.NODE_ENV !== 'production';

app.use(express.json());

const geminiApiKey = process.env.GEMINI_API_KEY;

// Helper to run python bridge commands
function runPythonBridge(action: string, payload: any = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    const bridgePath = path.join(__dirname, 'python_app', 'bridge.py');
    const payloadStr = JSON.stringify(payload);
    execFile(
      'python3',
      [bridgePath, action, payloadStr],
      { timeout: 10000, maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          console.error(`Python bridge error [${action}]:`, stderr || error.message);
          return reject(new Error(stderr || error.message));
        }
        try {
          const parsed = JSON.parse(stdout.trim());
          resolve(parsed);
        } catch (e) {
          console.error(`Failed to parse Python output [${action}]:`, stdout);
          reject(new Error(`Invalid JSON from Python bridge: ${stdout}`));
        }
      }
    );
  });
}

// -------------------------------------------------------------
// API Endpoints
// -------------------------------------------------------------

// 1. Get entire store data & metrics from SQLite
app.get('/api/data', async (req: Request, res: Response) => {
  try {
    const data = await runPythonBridge('get_data');
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 2. Customer chat agent endpoint
app.post('/api/chat', async (req: Request, res: Response) => {
  try {
    const { message, engineMode, activeOrderId, conversationState } = req.body;
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message text is required' });
    }

    // Call Python agent to evaluate policies and execute whitelisted tools
    const agentResult = await runPythonBridge('run_agent_turn', {
      message,
      active_order_id: activeOrderId,
      conversation_state: conversationState,
      force_mode: engineMode === 'gemini' ? 'gemini' : 'demo',
      api_key: geminiApiKey,
    });

    // Return agent response and fresh database state
    const freshData = await runPythonBridge('get_data');

    res.json({
      agentResponse: agentResult,
      storeData: freshData,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 3. Supervisor decision endpoint (Approve, Decline, Request Info)
app.post('/api/supervisor/decision', async (req: Request, res: Response) => {
  try {
    const { case_id, decision, notes } = req.body;
    if (!case_id || !decision) {
      return res.status(400).json({ error: 'Case ID and decision are required.' });
    }

    const result = await runPythonBridge('supervisor_handle_case', {
      case_id,
      decision,
      notes: notes || '',
    });

    const freshData = await runPythonBridge('get_data');
    res.json({
      result,
      storeData: freshData,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 4. Reopen or update an 'Info Requested' case
app.post('/api/supervisor/reopen', async (req: Request, res: Response) => {
  try {
    const { case_id, new_status, notes } = req.body;
    const result = await runPythonBridge('reopen_case', {
      case_id,
      new_status: new_status || 'Awaiting Review',
      notes: notes || '',
    });
    const freshData = await runPythonBridge('get_data');
    res.json({
      result,
      storeData: freshData,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 5. Update seller policy config in SQLite
app.post('/api/config', async (req: Request, res: Response) => {
  try {
    const { key, value } = req.body;
    if (!key) {
      return res.status(400).json({ error: 'Config key is required' });
    }
    const result = await runPythonBridge('update_config', { key, value });
    const freshData = await runPythonBridge('get_data');
    res.json({
      result,
      storeData: freshData,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 6. Confirm customer query resolution
app.post('/api/resolve', async (req: Request, res: Response) => {
  try {
    const { message_id, order_id } = req.body;
    const result = await runPythonBridge('resolve_query', { message_id, order_id });
    const freshData = await runPythonBridge('get_data');
    res.json({
      result,
      storeData: freshData,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// 7. Reset sample data in SQLite
app.post('/api/reset', async (req: Request, res: Response) => {
  try {
    const result = await runPythonBridge('reset_data');
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// -------------------------------------------------------------
// Vite Middlewares in Dev / Static Assets in Prod
// -------------------------------------------------------------
async function setupViteOrStatic() {
  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RetailAI server listening on http://0.0.0.0:${PORT} (mode: ${isDev ? 'development' : 'production'})`);
  });
}

setupViteOrStatic().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
