"""Drives the real screens in a browser against the stand-in house (node tests/serve.js must be running).
Run: python3 tests/e2e.py [folder for pictures]"""
import json, sys, urllib.request
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:8790/"
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
state = lambda: json.load(urllib.request.urlopen("http://localhost:8791/__state"))
steps = []
def ok(what): steps.append(what); print("ok  " + what)
def shot(page, name):
    if SHOTS: page.screenshot(path=f"{SHOTS}/{name}.png")
def pin(page, digits):
    for d in digits: page.get_by_role("button", name=d, exact=True).click()

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])
    phone = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, permissions=["clipboard-read", "clipboard-write", "microphone"])
    errors = []
    def new_phone():
        ctx = browser.new_context(**phone); page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        return page

    # --- the first admin
    a = new_phone(); a.goto(BASE)
    expect(a.get_by_text("First admin")).to_be_visible(); shot(a, "1-setup")
    a.get_by_label("Name").fill("Dov"); a.get_by_label("Passphrase").fill("wrong"); a.get_by_label("PIN, 4 digits").fill("4821")
    a.get_by_role("button", name="Start").click()
    expect(a.get_by_text("Wrong passphrase")).to_be_visible(); ok("a wrong passphrase is refused on screen")
    a.get_by_label("Passphrase").fill("open sesame"); a.get_by_role("button", name="Start").click()
    expect(a.get_by_role("heading", level=1)).to_contain_text("Dov"); shot(a, "2-admin-day")
    expect(a.get_by_role("navigation")).to_be_visible(); expect(a.get_by_role("button", name="Record feedback for the app")).to_be_visible()
    ok("the first admin is created and lands on their day, with the bottom bar and the round button")

    # --- adding a person
    a.get_by_role("navigation").get_by_role("button", name="People").click()
    expect(a.get_by_text("Signed up")).to_be_visible(); shot(a, "3-people")
    a.get_by_role("button", name="Add a person").click()
    a.get_by_label("Name").fill("Rosa"); a.get_by_role("button", name="Español").click(); shot(a, "4-add")
    a.get_by_role("button", name="Add", exact=True).click()
    expect(a.get_by_role("heading", name="Link for Rosa")).to_be_visible(); shot(a, "5-link")
    a.get_by_role("button", name="Copy").click(); expect(a.get_by_text("Copied")).to_be_visible()
    link = a.evaluate("navigator.clipboard.readText()")
    assert link.startswith(BASE + "#k=") and len(link.split("#k=")[1]) == 64, link
    assert link.split("#k=")[1] not in a.content(), "the key is not written on the page"
    a.get_by_role("button", name="Done").click()
    expect(a.get_by_text("Member · Español · Link not opened yet")).to_be_visible()
    ok("an admin adds a member and gets her link to send, once")

    # --- the new person's phone
    m = new_phone(); m.goto(link)
    expect(m.get_by_text("Elige un PIN")).to_be_visible(); expect(m.get_by_role("heading", level=1)).to_have_text("Hola, Rosa")
    assert "#" not in m.url, "the key leaves the address bar"
    shot(m, "6-choose-pin")
    pin(m, "7359"); expect(m.get_by_text("Otra vez")).to_be_visible()
    pin(m, "7350"); expect(m.get_by_text("No coincide")).to_be_visible(); ok("two different PINs are not accepted")
    pin(m, "7359"); pin(m, "7359")
    expect(m.get_by_role("heading", level=1)).to_contain_text("Rosa"); shot(m, "7-member-day")
    expect(m.get_by_role("navigation")).to_have_count(0); expect(m.locator(".fab")).to_have_count(0)
    expect(m.get_by_text("Hoy").first).to_be_visible()
    ok("the member chooses her PIN and sees her own day in Spanish, with no bottom bar and no round button")
    refused = m.evaluate("""async () => { const out = {}; for (const action of ['people','addPerson','newLink','setActive','feedback']) {
        const r = await fetch(window.BCH_CONFIG.backendUrl, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify({action, session: localStorage.getItem('bch_session'), name:'x', role:'admin', audio:'AAAA'})});
        out[action] = (await r.json()).error; } return out; }""")
    assert set(refused.values()) == {"forbidden"}, refused
    ok("asked directly from the member's phone, every admin action is refused by the back end")

    m.reload(); expect(m.get_by_role("heading", level=1)).to_contain_text("Rosa"); ok("she stays signed in when the app is opened again")
    m.get_by_role("button", name="Cuenta").click(); m.get_by_role("button", name="Cerrar sesión").click()
    expect(m.get_by_text("Tu PIN")).to_be_visible(); shot(m, "8-enter-pin")
    pin(m, "0000"); expect(m.get_by_text("PIN incorrecto")).to_be_visible()
    pin(m, "7359"); expect(m.get_by_role("heading", level=1)).to_contain_text("Rosa"); ok("after signing out, a wrong PIN is refused and the right one opens the app")

    # --- language
    a.get_by_role("button", name="Account").click(); a.get_by_role("button", name="Español").click()
    expect(a.get_by_role("button", name="Cerrar sesión")).to_be_visible(); shot(a, "9-account-es")
    a.get_by_role("button", name="Cerrar", exact=True).click(); expect(a.get_by_role("heading", level=1)).to_have_text("Personas")
    a.reload(); expect(a.get_by_role("navigation").get_by_role("button", name="Personas")).to_be_visible(); ok("an admin switches to Spanish and it is remembered")
    a.get_by_role("button", name="Cuenta").click(); a.get_by_role("button", name="English").click(); a.get_by_role("button", name="Close", exact=True).click()

    # --- the round button
    before = len(state()["feedback"])
    a.get_by_role("button", name="Record feedback for the app").click()
    expect(a.get_by_text("Recording")).to_be_visible(); shot(a, "10-recording")
    a.get_by_role("navigation").get_by_role("button", name="People").click()
    expect(a.get_by_text("Recording")).to_be_visible(); ok("recording carries on while moving to another screen")
    a.wait_for_timeout(1200); a.get_by_role("button", name="Stop recording").click()
    expect(a.get_by_text("Sent", exact=True)).to_be_visible()
    rows = state()["feedback"]; assert len(rows) == before + 1 and rows[-1][1] == "Dov" and rows[-1][6] == "new", rows[-1]
    ok("a recording from the round button is saved as new feedback under the admin's name")

    # --- a new link shuts the old one
    a.get_by_role("button", name="Rosa", exact=True).click()
    a.get_by_role("button", name="New link and PIN").click(); expect(a.get_by_role("heading", name="Link for Rosa")).to_be_visible()
    a.get_by_role("button", name="Done").click()
    m.reload(); expect(m.get_by_text("Este enlace ya no funciona")).to_be_visible(); shot(m, "11-link-off")
    ok("a new link signs the old phone out and its link stops working")

    # --- switching off, and the guards
    a.get_by_role("button", name="Rosa", exact=True).click(); a.get_by_role("button", name="Switch off").click()
    expect(a.get_by_text("Member · Español · Off")).to_be_visible()
    a.get_by_role("button", name="Dov", exact=True).click(); a.get_by_role("button", name="Switch off").click()
    expect(a.get_by_text("That is you")).to_be_visible(); ok("a person can be switched off; an admin cannot switch themselves off")
    a.get_by_role("button", name="Close", exact=True).click()

    # --- no link at all
    s = new_phone(); s.goto(BASE); expect(s.get_by_text("Private link needed")).to_be_visible(); shot(s, "12-closed")
    s.goto(BASE + "#k=" + "ab" * 32); expect(s.get_by_text("This link no longer works")).to_be_visible()
    ok("with no link, or a made-up one, the app stays closed")

    assert not errors, errors
    browser.close()
print(f"\n{len(steps)} checks passed in the browser")
