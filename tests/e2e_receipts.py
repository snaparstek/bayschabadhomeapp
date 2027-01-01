# Receipts on the screens: a picture read into lines, looked over and saved; prices on the list.
# Run with the stand-in house: node tests/serve.js, then python3 tests/e2e_receipts.py [folder for screenshots]
import json, sys, urllib.request, urllib.parse
from playwright.sync_api import sync_playwright, expect
SHOTS = sys.argv[1] if len(sys.argv) > 1 else ""
B = "http://localhost:8791"
def post(**b): return json.load(urllib.request.urlopen(urllib.request.Request(B + "/", data=json.dumps(b).encode())))
def ok(what): print("ok  " + what)
def shot(p, name):
    if SHOTS: p.wait_for_timeout(400); p.screenshot(path=f"{SHOTS}/{name}.png")
urllib.request.urlopen(B + "/__at?iso=2026-12-16T15:00:00Z").read()
g = post(action="bootstrap", passphrase="open sesame", name="Gila", pin="4821", language="en"); G = g["session"]
post(action="saveStore", session=G, name="Corner Market", group="main")
carrots = post(action="saveItem", session=G, name="Carrots", store="Corner Market", category="Produce")["saved"]
fish = post(action="saveItem", session=G, name="Fish", store="Corner Market", category="Meat and fish")["saved"]
post(action="shopAdd", session=G, item=carrots); post(action="shopAdd", session=G, item=fish)
seen = json.dumps({"store": "Corner Market", "total": 31.5, "tax": 0.5, "lines": [{"text": "2 CARROTS", "quantity": 2, "amount": 5, "id": carrots}, {"text": "FISH", "quantity": 1, "amount": 25, "id": fish}, {"text": "CHOC CUPS", "quantity": 1, "amount": 1, "id": "", "name": "Chocolate cups"}]})
urllib.request.urlopen(B + "/__seen?text=" + urllib.parse.quote(seen)).read()
with sync_playwright() as p:
    browser = p.chromium.launch(); errors = []
    c = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2); a = c.new_page()
    a.on("console", lambda m: errors.append(m.text) if m.type == "error" else None); a.on("pageerror", lambda e: errors.append(str(e)))
    a.goto("http://localhost:8790/"); a.evaluate("s => { localStorage.setItem('bch_session', s); localStorage.setItem('bch_lang', 'en'); }", G); a.reload()
    a.get_by_role("navigation").get_by_role("button", name="Shopping").click(); expect(a.get_by_text("Carrots")).to_be_visible(); expect(a.locator(".price")).to_have_count(0)
    a.get_by_role("button", name="Receipts", exact=True).click(); expect(a.get_by_text("$0.00")).to_be_visible(); shot(a, "r1-empty")
    a.locator("#receipt-file").set_input_files("docs/home-icon-512.png"); dlg = a.get_by_role("dialog")
    expect(dlg.get_by_text("Chocolate cups")).to_be_visible(); expect(dlg.locator("#receipt-date")).to_have_value("2026-12-16"); expect(dlg.locator("#receipt-total")).to_have_value("31.50")
    expect(dlg.get_by_role("button", name="Corner Market")).to_have_attribute("aria-pressed", "true"); expect(dlg.get_by_text("2 at $2.50")).to_be_visible(); shot(a, "r2-read")
    ok("a picture of a receipt is read into its store, date, lines and total")
    dlg.get_by_role("button", name="New", exact=True).click(); expect(dlg.get_by_role("button", name="Not a product")).to_be_visible()
    dlg.get_by_role("button", name="Save", exact=True).click(); expect(a.get_by_text("Receipt saved")).to_be_visible(); expect(a.locator(".sheet")).to_have_count(0)
    row = a.get_by_role("button", name="Corner Market"); expect(row).to_contain_text("$31.50"); expect(row).to_contain_text("4 items"); expect(a.get_by_role("heading", name="This month").locator("..")).to_contain_text("$31.50"); shot(a, "r3-list")
    ok("saved, it is in Receipts with this month's sum")
    row.click(); expect(dlg.get_by_text("CHOC CUPS")).to_be_visible(); expect(dlg.get_by_text("$25.00")).to_be_visible(); expect(dlg.get_by_role("link", name="Photo")).to_be_visible(); shot(a, "r4-one"); dlg.get_by_role("button", name="Close", exact=True).last.click()
    a.get_by_role("button", name="List", exact=True).click(); expect(a.locator(".task.is-done")).to_have_count(2)
    post(action="shopRow", session=G, id=post(action="shop", session=G)["list"][0]["id"], op="unbought"); a.reload(); a.get_by_role("navigation").get_by_role("button", name="Shopping").click()
    expect(a.locator(".price").first).to_be_visible(); expect(a.get_by_text("about $")).to_be_visible(); shot(a, "r5-prices")
    assert not post(action="shop", session=G)["items"][-1]["name"] == "Chocolate cups"
    ok("its products are ticked off the list, and the list shows what each cost last time")
    a.get_by_role("button", name="Receipts", exact=True).click(); a.get_by_role("button", name="Corner Market").click(); dlg.get_by_role("button", name="Remove", exact=True).click(); dlg.get_by_role("button", name="Yes, remove").click()
    expect(a.get_by_text("$0.00")).to_be_visible(); assert post(action="shop", session=G)["prices"] == {}
    ok("a receipt can be taken out again")
    assert not [e for e in errors if "favicon" not in e], errors
print("4 checks passed")
