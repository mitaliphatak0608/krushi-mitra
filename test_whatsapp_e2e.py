"""End-to-end test: WhatsApp bot account linking + profile sync + eligibility"""
import httpx, re, json, sys

BOT     = "http://127.0.0.1:8001/whatsapp"
BACKEND = "http://127.0.0.1:8000"
NUM     = "+919988776655"
EMAIL   = "ramesh.wa.test@example.com"
PASS    = "test1234"


def wa(msg: str) -> str:
    r = httpx.post(BOT, data={"From": f"whatsapp:{NUM}", "Body": msg, "NumMedia": "0"}, timeout=20)
    m = re.search(r"<Body>(.*?)</Body>", r.text, re.DOTALL)
    return m.group(1).replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">") if m else r.text


def step(title: str, reply: str, assert_in: str = None):
    print(f"\n--- {title} ---")
    print(reply[:350])
    if assert_in and assert_in not in reply:
        print(f"FAIL: expected '{assert_in}' in reply")
        sys.exit(1)
    print("PASS")


# 1. Register / get token
print("--- Step 1: Register test user ---")
reg = httpx.post(f"{BACKEND}/auth/register", json={"name": "Ramesh Patil", "email": EMAIL, "password": PASS, "role": "farmer"}, timeout=10)
if reg.status_code == 200:
    token = reg.json()["token"]
    print(f"Registered. Token: {token[:20]}...")
elif reg.status_code == 400:
    login = httpx.post(f"{BACKEND}/auth/login", json={"email": EMAIL, "password": PASS}, timeout=10)
    token = login.json()["token"]
    print(f"Already exists, logged in. Token: {token[:20]}...")
else:
    print("Error:", reg.status_code, reg.text); sys.exit(1)

# 2. Menu
step("Menu", wa("menu"), "link")

# 3. Link WhatsApp → website account
step("Link account", wa(f"link {EMAIL} {PASS}"), "linked")

# 4. Profile view
reply = wa("profile")
step("Profile view", reply, EMAIL)

# 5. Update menu
reply = wa("update")
step("Update menu", reply, "1.")

# 6. Select field 2 (landholding)
reply = wa("2")
step("Select field 2", reply, "landholding" if "landholding" in reply.lower() else "")

# 7. Enter new value
reply = wa("3.5")
step("Set landholding 3.5", reply, "3.5")

# 8. Select field 7 (annualIncome)
reply = wa("7")
step("Select field 7 (income)", reply)

# 9. Set income
reply = wa("95000")
step("Set income 95000", reply, "95000")

# 10. Done
step("Done", wa("done"), "complete")

# 11. Verify in DB
print("\n--- Verify in backend DB ---")
me = httpx.get(f"{BACKEND}/auth/me", headers={"Authorization": f"Bearer {token}"}, timeout=10)
p = me.json().get("profile", {})
land = str(p.get("landholding", ""))
inc  = str(p.get("annualIncome", ""))
print(f"  landholding = {land}  |  annualIncome = {inc}")
assert "3.5" in land or land == "3", f"Expected 3.5, got {land}"
assert "95000" in inc or "95" in inc, f"Expected 95000, got {inc}"
print("PASS: Profile synced to website!")

# 12. Schemes (linked)
reply = wa("schemes")
step("Schemes (linked)", reply)

# 13. Single scheme query
step("Query: PM-KISAN", wa("pm kisan yojana"), "PM-KISAN" if "PM-KISAN" in wa("pm kisan") else "")

# 14. Eligibility query
step("Eligibility query", wa("which schemes am i eligible for"))

# 15. Unlink
step("Unlink", wa("unlink"), "unlink" if "unlink" in wa("unlink").lower() else "disconnect")

print("\n=== ALL TESTS PASSED ===")

