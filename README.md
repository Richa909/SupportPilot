# Support Pilot

An AI customer support agent for an online retailer, with a supervisor dashboard for the cases a person should decide.

**AI to understand, rules to decide.** Gemini (optional) reads what the customer means. Python rules decide what happens to orders and money.

## What it does

- Customers chat about tracking, returns, refunds, damaged items and seller cancellations.
- Low-risk refunds are processed automatically (mock payments only).
- Risky claims go to the retailer, who approves, declines or asks for more information.
- Every reply has a collapsible 7-step timeline showing how it was reached.

## If this happens, then this

The agent checks these in order. Defaults: 30-day window, ₹4,150 auto-refund limit (both configurable).

### First checks

| If | Then |
|---|---|
| No order number is given or remembered | Ask for it (or greet) |
| The order doesn't exist | Ask the customer to check the number |

### The order already has a complaint case

| If | Then |
|---|---|
| Customer just says "thanks" or "hi" | Short reply |
| Retailer asked for information | Ask the customer to submit it |
| Under review | "Resolved in 2-3 business days"; new damage or return messages are added to the case |
| Approved | Confirm the refund amount (return requests follow the return rules) |
| Declined | Apologise and say it was declined (return requests follow the return rules) |

### Seller cancelled the order (and it isn't refunded)

| If | Then |
|---|---|
| First message about it | Apologise and ask: reorder or refund? |
| Reorder | Share the marketplace link |
| Refund | Follow the refund rules (the delivery rule is skipped) |

### Tracking or general question
Reply with the delivery status, carrier and tracking number.

### Return request

| If (first match wins) | Then |
|---|---|
| A return or refund already exists or is in process | Blocked |
| Not delivered | Blocked |
| Item is damaged | Retailer review |
| Outside the return window | Retailer review |
| Otherwise | Create a return ID and label (no refund yet) |

### Refund, damaged or wrong item

| If (first match wins) | Then |
|---|---|
| Already refunded, in process, or a return is open | Blocked |
| Not delivered (unless seller cancelled) | Blocked |
| Damaged or wrong item | Retailer review |
| Outside the return window | Retailer review |
| Above the auto-refund limit | Retailer review |
| Otherwise | Refund automatically |

### Retailer actions

| Action | Result |
|---|---|
| Approve | Mock refund recorded |
| Decline | Claim closed as declined |
| Request info | Case waits for the customer |
| Reopen | Case returns to review |

## Running it

You need Node.js and Python 3. The server calls `python3`, so that command must work on your machine.

```bash
npm install
cp .env.example .env   # optional, for Gemini
npm run dev            # http://localhost:3000
```

Streamlit version:

```bash
pip install -r python_app/requirements.txt
streamlit run python_app/app.py
```

### Settings (`.env`)

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Optional. Without it, keyword matching is used |
| `PORT` | Server port, default 3000 |
| `MARKETPLACE_URL` | Link sent for reorders (the default is a placeholder) |
| `SUPPORT_DB` | Database file, default `support_store_new.db` |

To use Gemini, set the key and pick the Gemini option in the top bar.

## Try it

After **Reset Demo Store**:

| Type | Shows |
|---|---|
| `where is order 1001` | Tracking |
| `refund order 1002` | Automatic refund |
| `order 1014 arrived damaged` | Retailer review |
| `where is order 1025` | Seller cancellation |
| `refund order 1018` | Refund already in process |

### Simulating a customer upload

The upload platform is outside this project. To stand in for it, request information on a case in the dashboard, then run:

```bash
python3 simulate_upload.py 1014
```

## Demo data

**Reset Demo Store** restores 50 orders and clears cases, refunds, returns and logs. Orders 1001-1006 get recent dates. Orders 1007-1050 keep fixed dates from `python_app/seed_orders.json`, so they can fall outside the return window.

## Project layout

| Path | Role |
|---|---|
| `src/` | React app: customer chat and retailer dashboard |
| `server.ts` | Express API |
| `python_app/agent.py` | Intent detection, routing and replies |
| `python_app/tools.py` | Policy rules, cases, refunds, returns, logs |
| `python_app/database.py` | Tables, settings, reset |
| `python_app/bridge.py` | Connects the server to Python |
| `python_app/app.py` | Streamlit version |

## Tests

Run each command separately:

```bash
python3 -m unittest python_app/tests.py
python3 -m unittest python_app/test_guards.py
npm test
```

The Python tests use temporary databases. `npm test` covers only the offline TypeScript fallback.

## Known limitations

- Refunds, returns and payments are simulated.
- There is no login: anyone with an order number can ask about it, and the dashboard is open.
- The offline fallback (`src/utils/policy.ts`) doesn't include the cancellation, case-status or duplicate-request behaviour.
- Keyword mode can miss unusual wording.
