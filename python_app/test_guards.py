"""Checks for accidental and duplicate refunds/returns. Uses a throwaway database."""
import os
import sys
import tempfile
import unittest

os.environ["SUPPORT_DB"] = os.path.join(tempfile.mkdtemp(), "test.db")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import database
import agent

def ask(message):
    return agent.run_agent_turn(message, force_mode="demo")

class GuardTests(unittest.TestCase):
    def setUp(self):
        database.init_db(force_reseed=True)

    def test_greeting_or_this_never_refunds(self):
        for message in ["hi, order 1002", "what about this one, 1002", "help with 1002"]:
            self.assertEqual(ask(message)["tool_called"], "lookup_order", message)

    def test_refund_in_process_is_blocked(self):
        self.assertIn("already in progress", ask("refund order 1018")["reply"])
        self.assertIn("already in progress", ask("return order 1018")["reply"])

    def test_no_duplicate_return_or_refund(self):
        ask("return order 1002")
        self.assertIn("already been created", ask("return order 1002")["reply"])
        self.assertIn("already open", ask("refund order 1002")["reply"])

    def test_no_return_after_refund(self):
        ask("refund order 1002")
        self.assertIn("already been refunded", ask("return order 1002")["reply"])

if __name__ == "__main__":
    unittest.main()
