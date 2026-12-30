# Notices on the screens: an admin tells a person about a task, it comes up over their screen, and a pinned line sits at the top of their day.
# Run with the stand-in house: node tests/serve.js, then python3 tests/e2e_notices.py [folder for screenshots]
import json, sys, urllib.request
from playwright.sync_api import sync_playwright, expect
SHOTS = sys.argv[1] if len(sys.argv) > 1 else ""
B = "http://localhost:8791"
def post(**b): return json.load(urllib.request.urlopen(urllib.request.Request(B + "/", data=json.dumps(b).encode())))
clock = lambda iso: urllib.request.urlopen(B + "/__at?iso=" + iso).read()
def ok(what): print("ok  " + what)
def shot(p, name):
    if SHOTS: p.wait_for_timeout(500); p.screenshot(path=f"{SHOTS}/{name}.png")
clock("2026-12-16T15:00:00Z")
g = post(action="bootstrap", passphrase="open sesame", name="Gila", pin="4821", language="en"); G = g["session"]
def person(name, role, lang, pin):
    r = post(action="addPerson", session=G, name=name, role=role, language=lang); return r["id"], post(action="setpin", key=r["key"], pin=pin)["session"]
ro, R = person("Rosa", "member", "es", "7359"); dv, D = person("Dov", "admin", "en", "6180")
def task(en, es, owner, freq="daily"): return post(action="saveTask", session=G, titleEn=en, titleEs=es, area="Home", category="Cleaning", frequency=freq, weight=2, owner=owner)["id"]
mop, van = task("Mop the floor", "Trapear el piso", ro), task("Take the van to be washed", "", dv)
books = post(action="saveTask", session=G, titleEn="Return the library books", area="Home", category="Cleaning", frequency="one-time", date="2026-12-16", weight=1, owner=dv); assert books["ok"], books
post(action="day", session=G)
with sync_playwright() as p:
    browser = p.chromium.launch(); errors = []
    def phone(session, lang="en", size=(390, 844)):
        c = browser.new_context(viewport={"width": size[0], "height": size[1]}, device_scale_factor=2); page = c.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None); page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("http://localhost:8790/"); page.evaluate("([s, l]) => { localStorage.setItem('bch_session', s); localStorage.setItem('bch_lang', l); }", [session, lang]); page.reload(); return page
    a = phone(G); nav = lambda n: a.get_by_role("navigation").get_by_role("button", name=n).click()
    r = phone(R, "es"); expect(r.get_by_text("Trapear el piso")).to_be_visible(); expect(r.locator(".notice")).to_have_count(0); expect(r.get_by_role("button", name="Avisos")).to_have_count(0)
    nav("More"); a.get_by_role("button", name="Tasks", exact=True).click(); shot(a, "n1-tasks")
    a.get_by_role("button", name="Notify Rosa: Mop the floor").click(); dlg = a.get_by_role("dialog"); shot(a, "n2-panel")
    dlg.get_by_label("Message").fill("Before the guests come"); dlg.get_by_role("button", name="Notify", exact=True).click()
    expect(a.get_by_text("Sent to Rosa")).to_be_visible(); expect(a.locator(".sheet")).to_have_count(0); shot(a, "n3-sent")
    ok("from the task's own line an admin notifies its person, in two taps")
    r.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); n = r.locator(".notice"); expect(n).to_have_count(1); expect(n).to_contain_text("Trapear el piso"); expect(n).to_contain_text("ES Before the guests come"); expect(n).to_contain_text("Gila"); shot(r, "n4-comes-up")
    ok("it comes up on the person's screen while the app is open, in their language")
    a.get_by_role("button", name="Notify Rosa: Mop the floor").click(); expect(dlg.get_by_text("Not seen yet")).to_be_visible(); shot(a, "n5-not-seen"); dlg.get_by_role("button", name="Close", exact=True).last.click()
    n.get_by_role("button", name="Listo").click(); expect(n).to_have_count(0); r.wait_for_timeout(400)
    got = post(action="day", session=R); assert [x["status"] for x in got["tasks"] if x["title"] == "Trapear el piso" and x["date"] == got["today"]] == ["done"], got["tasks"]
    a.get_by_role("button", name="Notify Rosa: Mop the floor").click(); expect(dlg.get_by_text("Seen")).to_be_visible(); dlg.get_by_role("button", name="Close", exact=True).last.click()
    ok("Done on the notice ticks the task, and the admin sees that it was seen")
    nav("My day"); a.locator(".head").get_by_role("button", name="Notifications").click(); expect(dlg.get_by_role("button", name="Pin on top")).to_be_disabled()
    dlg.get_by_role("button", name="Rosa", exact=True).click(); dlg.get_by_label("Message").press_sequentially("Lock the back door"); expect(dlg.get_by_label("Message")).to_have_value("Lock the back door"); expect(dlg.get_by_label("Message")).to_be_focused()
    dlg.get_by_role("button", name="Pin on top").click(); expect(a.get_by_text("Pinned for Rosa")).to_be_visible(); expect(dlg.get_by_text("Lock the back door")).to_be_visible(); shot(a, "n6-bell")
    dlg.get_by_role("button", name="Close", exact=True).last.click()
    r.reload(); pin = r.locator(".pin"); expect(pin).to_have_text("ES Lock the back door"); expect(r.locator(".notice")).to_have_count(0); shot(r, "n7-pinned")
    assert pin.bounding_box()["y"] < r.locator(".seg").first.bounding_box()["y"] and pin.bounding_box()["height"] <= 50
    ok("a word pinned from the bell sits as one small line at the very top of the person's day")
    pin.get_by_role("button").click(); expect(pin).to_have_count(0); r.reload(); r.get_by_role("button", name="Hechas").click(); expect(r.get_by_text("Trapear el piso")).to_be_visible(); expect(pin).to_have_count(0)      # ticked, it waits in the Done card since build 46
    ok("tapped, it is gone, and stays gone")
    post(action="notify", session=D, to=g["me"]["id"], text="Call me when you can"); a.reload(); expect(a.locator(".notice")).to_contain_text("Call me when you can"); nav("Shopping"); expect(a.locator(".notice")).to_be_visible()
    a.locator(".notice").get_by_role("button", name="Got it").click(); expect(a.locator(".notice")).to_have_count(0); nav("My day"); a.reload(); expect(a.get_by_role("heading", name="Today")).to_be_visible(); a.wait_for_timeout(500); expect(a.locator(".notice")).to_have_count(0)
    ok("a notice stays over every screen until Got it, between admins too")
    w = phone(D, "en", (1280, 800)); expect(w.locator(".topbar").get_by_role("button", name="Notifications")).to_be_visible(); post(action="notify", session=G, to=dv, task=van, kind="pin"); post(action="notify", session=G, to=dv, task=van); w.reload(); expect(w.locator(".pin")).to_contain_text("Take the van"); shot(w, "n8-wide")
    clock("2026-12-17T15:00:00Z"); a.reload(); a.get_by_role("button", name="Not done by others").click(); expect(a.get_by_role("button", name="Notify Dov: Return the library books")).to_be_visible(); shot(a, "n9-not-done")
    ok("on a wide screen, and on what someone else did not do")
    assert not [e for e in errors if "favicon" not in e], errors
print("7 checks passed")
