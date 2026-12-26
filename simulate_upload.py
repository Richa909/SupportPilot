"""Pretend the customer has submitted the requested info.
Usage (with `npm run dev` running):  python simulate_upload.py 1014
"""
import json
import sys
import urllib.request

BASE = "http://localhost:3000"  # change if you use a different PORT

def request(path, body=None):
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(BASE + path, data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return json.load(res)

if len(sys.argv) != 2:
    sys.exit("Usage: python simulate_upload.py <order number, e.g. 1014>")

order_id = "ORD-IND-" + sys.argv[1][-4:]
waiting = [c for c in request("/api/data")["cases"]
           if c["order_id"] == order_id and c["status"] == "Info Requested"]
if not waiting:
    sys.exit(f"No case for {order_id} is waiting for information.")

for case in waiting:
    request("/api/supervisor/reopen", {"case_id": case["case_id"], "notes": "Simulated customer upload"})
    print(f"Info submitted for {order_id} (case #{case['case_id']}). Status is now Awaiting Review.")
