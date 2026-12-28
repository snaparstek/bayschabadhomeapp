"""Drives the real screens in a browser against the stand-in house (node tests/serve.js must be running).
Run: python3 tests/e2e.py [folder for pictures]"""
import json, re, sys, urllib.request
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:8790/"
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
state = lambda: json.load(urllib.request.urlopen("http://localhost:8791/__state"))
clock = lambda iso: urllib.request.urlopen("http://localhost:8791/__at?iso=" + iso).read()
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

    clock("2026-12-14T15:00:00Z")   # the stand-in house starts on a Monday morning
    # --- the first admin
    a = new_phone(); a.goto(BASE)
    expect(a.locator("img.splash-icon")).to_be_visible(); expect(a.get_by_text("Building a home for Moshiach")).to_be_visible(); shot(a, "00-opening")
    ok("the app opens on its icon, its name and Building a home for Moshiach")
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
    refused = m.evaluate("""async () => { const out = {}; for (const action of ['people','addPerson','newLink','setActive','feedback','shop','shopAdd','shopRow','shopOff','saveItem','saveStore','setAisle','sayAisles','staff','setRate','markPaid','offerHours','cancelOffer','decideOffer','addTimeOff','removeTimeOff','decideRequest','kitchen','saveDish','addToMenu','removeFromMenu','saveTemplate','useTemplate','removeTemplate','setStaple']) {
        const r = await fetch(window.BCH_CONFIG.backendUrl, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify({action, session: localStorage.getItem('bch_session'), name:'x', role:'admin', audio:'AAAA'})});
        out[action] = (await r.json()).error; } return out; }""")
    assert set(refused.values()) == {"forbidden"}, refused
    ok("asked directly from the member's phone, every admin action is refused by the back end")

    m.reload(); expect(m.get_by_role("heading", level=1)).to_contain_text("Rosa"); ok("she stays signed in when the app is opened again")
    m.get_by_role("button", name="Cuenta").click(); m.get_by_role("button", name="Cerrar sesión").click()
    expect(m.get_by_text("Tu PIN")).to_be_visible(); shot(m, "8-enter-pin")
    pin(m, "0000"); expect(m.get_by_text("PIN incorrecto")).to_be_visible()
    pin(m, "7359"); expect(m.get_by_role("heading", level=1)).to_contain_text("Rosa"); ok("after signing out, a wrong PIN is refused and the right one opens the app")

    # --- tasks
    def add_task(title, es, category, who, often, date=None):
        a.get_by_role("button", name="Add a task").click()
        a.get_by_label("Title in English").fill(title)
        if es: a.get_by_label("Title in Spanish").fill(es)
        sheet = a.get_by_role("dialog")
        sheet.get_by_role("button", name=category, exact=True).click()
        sheet.get_by_role("button", name=who, exact=True).click()
        if often == "Once": sheet.get_by_role("button", name="Task", exact=True).click()
        else: sheet.get_by_role("button", name=often, exact=True).click()
        if date: a.get_by_label("Date").fill(date)
        sheet.get_by_role("button", name="Save").click()
        expect(a.get_by_role("main").get_by_text(title)).to_be_visible()
    a.get_by_role("navigation").get_by_role("button", name="Tasks").click()
    add_task("Take out the recycling", "Sacar el reciclaje", "Cleaning", "Dov", "Every day")
    add_task("Sweep the porch", "Barrer el porche", "Cleaning", "Rosa", "Every day")
    add_task("Call 2 Shabbos guests", "", "Guests", "Dov", "Every day")
    add_task("Return the library books", "Devolver los libros", "Organization", "Rosa", "Once", "2026-12-14")
    expect(a.get_by_text("Rosa · Dec 14 · 4 Teves")).to_be_visible()
    add_task("Fix the gate", "", "Fixing", "Dov", "Once"); shot(a, "13e-task-list")
    expect(a.get_by_role("main").get_by_text("Sweep the porch")).to_have_count(0)
    a.get_by_role("main").get_by_role("button", name="Routines", exact=True).click()
    expect(a.get_by_role("main").get_by_text("Fix the gate")).to_have_count(0)
    a.get_by_role("button", name="Sweep the porch", exact=True).click(); a.get_by_label("Room").fill("Porch"); a.get_by_role("dialog").get_by_role("button", name="Save").click()
    expect(a.locator(".room", has_text="Porch")).to_be_visible(); expect(a.locator(".room", has_text="Whole house")).to_be_visible()
    a.get_by_role("button", name="Add a task").click(); expect(a.get_by_role("dialog").get_by_role("button", name="Porch", exact=True)).to_be_visible()
    a.get_by_role("button", name="Close", exact=True).first.click()
    ok("the library keeps routines and tasks apart, each grouped by area; a task can be given a room")
    a.get_by_role("button", name="Add a task").click(); a.get_by_label("Title in English").fill("Water the plants")
    sheet = a.get_by_role("dialog"); sheet.get_by_role("button", name="Custom", exact=True).click()
    a.get_by_label("Every").fill("3"); sheet.get_by_role("button", name="Days", exact=True).click()
    expect(sheet.get_by_text("about 45 min")).to_be_visible(); a.locator(".sheet").evaluate("e => e.scrollTo(0, e.scrollHeight)"); shot(a, "13b-custom")
    sheet.get_by_role("button", name="Save").click(); expect(a.get_by_text("Dov · Every 3 days")).to_be_visible()
    a.get_by_role("button", name="Water the plants", exact=True).click(); expect(a.get_by_label("Every")).to_have_value("3")
    a.get_by_role("dialog").get_by_role("button", name="Switch off", exact=True).click(); a.get_by_role("dialog").get_by_role("button", name="Save").click()
    ok("a task can have a custom time frame, and the how-long choices show their times")
    # a yearly task two weeks before Pesach, with steps; an urgent task with a step (build 33)
    a.get_by_role("button", name="Add a task").click(); a.get_by_label("Title in English").fill("Kasher the kitchen")
    sheet = a.get_by_role("dialog"); sheet.get_by_role("button", name="Every year", exact=True).click()
    sheet.get_by_role("button", name="Jewish date", exact=True).click(); sheet.get_by_role("button", name="Pesach", exact=True).click()
    sheet.get_by_role("button", name="2 weeks before", exact=True).click()
    for step in ["Boil the pots", "Cover the counters"]:
        a.get_by_label("Add a step").fill(step); sheet.get_by_role("button", name="Add", exact=True).click()
    expect(a.get_by_label("Step 2", exact=True)).to_have_value("Cover the counters")
    a.get_by_label("How often step 2").select_option("monthly")
    a.locator(".sheet").evaluate("e => e.scrollTo(0, e.scrollHeight * 0.45)"); shot(a, "13f-steps")
    sheet.get_by_role("button", name="Save").click(); expect(a.get_by_text("Dov · Every year · 2 weeks before Pesach · 2 steps")).to_be_visible()
    row = next(r for r in state()["tasks"][1:] if r[1] == "Kasher the kitchen")
    steps_rows = [r for r in state()["tasks"][1:] if r[15] == row[0]]
    assert [r[1] for r in steps_rows] == ["Boil the pots", "Cover the counters"] and steps_rows[1][8] == "monthly", steps_rows
    a.get_by_role("main").get_by_role("button", name="Tasks", exact=True).click()
    a.get_by_role("button", name="Add a task").click(); a.get_by_label("Title in English").fill("Clean the grill")
    sheet = a.get_by_role("dialog"); sheet.get_by_role("button", name="Urgent", exact=True).click()
    a.get_by_label("Add a step").fill("Scrape the grates"); sheet.get_by_role("button", name="Add", exact=True).click()
    sheet.get_by_role("button", name="Save").click(); expect(a.get_by_text("Dov · Urgent · 1 step")).to_be_visible()
    a.get_by_role("main").get_by_role("button", name="Routines", exact=True).click()
    ok("a yearly task can be tied to two weeks before Pesach, and a task can hold steps and be urgent")
    say = a.locator("#say-task"); expect(say).to_have_text("Say a task"); say.click()
    expect(say).to_have_text("Stop recording"); a.wait_for_timeout(1200); shot(a, "13c-saying"); say.click()
    expect(a.get_by_role("heading", name="To confirm")).to_be_visible(); shot(a, "13d-confirm")
    card = a.locator("section.attention"); expect(card.get_by_text("test words")).to_be_visible(); expect(card.get_by_text("Dov · Every week · Short · Cleaning")).to_be_visible()
    card.get_by_role("button", name="Change").click(); expect(a.get_by_label("Title in English")).to_have_value("test words")
    a.get_by_label("Title in English").fill("Dust the shelves"); a.get_by_role("dialog").get_by_role("button", name="Save").click()
    expect(a.get_by_role("heading", name="To confirm")).to_have_count(0); expect(a.get_by_text("Dov · Every week")).to_be_visible()
    say.click(); expect(say).to_have_text("Stop recording"); a.wait_for_timeout(1200); say.click()
    a.locator("section.attention").get_by_role("button", name="Add", exact=True).click()
    expect(a.get_by_role("heading", name="To confirm")).to_have_count(0); expect(a.get_by_role("main").get_by_text("test words")).to_be_visible()
    for title in ["Dust the shelves", "test words"]:
        a.get_by_role("button", name=title, exact=True).click()
        a.get_by_role("dialog").get_by_role("button", name="Switch off", exact=True).click(); a.get_by_role("dialog").get_by_role("button", name="Save").click()
        expect(a.get_by_role("dialog")).to_have_count(0)
    assert sum(1 for r in state()["tasks"][1:] if r[1] in ("Dust the shelves", "test words")) == 2
    ok("a task said out loud waits under To confirm, and is added as said or after a change")
    expect(a.get_by_text("Rosa · Every day")).to_be_visible(); shot(a, "13-tasks")
    assert a.locator("section.card.blue").count() == 1, "the Bays Chabad card is blue"
    ok("an admin builds the task library; the Bays Chabad card leans blue")

    a.get_by_role("navigation").get_by_role("button", name="My day").click()
    expect(a.get_by_text("0 of 2 done")).to_be_visible()
    a.get_by_role("button", name="Mark done: Take out the recycling").click()
    expect(a.get_by_text("1 of 2 done")).to_be_visible(); shot(a, "14-my-day")
    grill = a.locator(".row.task").filter(has_text="Clean the grill")
    expect(grill.locator("ul.steps").get_by_text("Scrape the grates")).to_be_visible(); expect(grill.locator(".tag", has_text="Urgent")).to_be_visible()
    ok("a task's steps show inside its card, and an urgent task is marked")
    expect(a.get_by_role("heading", name="Routines", exact=True)).to_be_visible(); expect(a.get_by_role("heading", name="Tasks", exact=True)).to_be_visible()
    expect(a.get_by_role("button", name="Mark done: Fix the gate")).to_be_visible()
    a.reload(); expect(a.get_by_text("1 of 2 done")).to_be_visible()
    ok("an admin's day shows cards by category; marking done is kept")
    a.get_by_role("button", name="This week").click()
    expect(a.get_by_text("Shabbos", exact=True)).to_be_visible(); shot(a, "15-week")
    expect(a.get_by_role("heading", name="Monday 14")).to_contain_text("4 Teves"); expect(a.get_by_text("Monday, December 14 · 4 Teves")).to_be_visible()
    ok("Hebrew dates show beside the English ones")
    a.get_by_role("button", name="Today", exact=True).click()

    m.reload(); expect(m.get_by_text("Barrer el porche")).to_be_visible(); expect(m.locator(".room", has_text="Porche")).to_be_visible(); expect(m.get_by_text("Devolver los libros")).to_be_visible()
    assert m.get_by_text("Sacar el reciclaje").count() == 0 and m.get_by_role("button", name="Enviar a otra persona").count() == 0
    ok("the member sees her own tasks in Spanish, and no way to send them")
    a.get_by_role("button", name="Send to someone else: Call 2 Shabbos guests").click()
    a.get_by_role("dialog").get_by_role("button", name="Rosa", exact=True).click(); shot(a, "16-send")
    a.get_by_role("dialog").get_by_role("button", name="Send", exact=True).click()
    expect(a.get_by_text("1 of 1 done")).to_be_visible()
    m.reload(); expect(m.get_by_text("Call 2 Shabbos guests")).to_be_visible(); shot(m, "17-member-tasks")
    m.get_by_role("button", name="Marcar hecha: Barrer el porche").click(); expect(m.get_by_text("1 de 3 hechas")).to_be_visible()
    ok("a task sent for today lands on her phone, and she marks her own work done")

    clock("2026-12-15T15:00:00Z")   # the next morning: the library books were not returned
    # what someone else left undone is not on the admin's day: it waits under their own tasks, closed until tapped
    a.reload(); fold = a.get_by_role("button", name="Not done by others"); expect(fold).to_be_visible(); expect(fold).to_have_attribute("aria-expanded", "false")
    expect(a.get_by_role("heading", name="Not done")).to_have_count(0); expect(a.locator("section.attention")).to_have_count(0)
    expect(a.get_by_text("Return the library books")).to_have_count(0); expect(a.get_by_role("button", name="Tomorrow")).to_have_count(0); shot(a, "18-not-done-closed")
    assert a.evaluate("(() => { const all = [...document.querySelectorAll('main > *')]; return all.indexOf(document.querySelector('section.others')) === all.length - 1; })()"), "it sits under the tasks"
    fold.click(); expect(fold).to_have_attribute("aria-expanded", "true"); shot(a, "18-not-done")
    card = a.locator("section.others")
    expect(card.get_by_text("Return the library books")).to_be_visible(); expect(card.get_by_text("Call 2 Shabbos guests")).to_have_count(0)
    expect(card.get_by_text("Fix the gate")).to_have_count(0); expect(a.get_by_role("button", name="Mark done: Fix the gate")).to_be_visible()
    card.get_by_role("button", name="Tomorrow").click()
    expect(a.get_by_role("button", name="Not done by others")).to_have_count(0)
    moved = [r for r in state()["schedule"][1:] if r[11]]
    assert len(moved) == 1 and moved[0][2] == "2026-12-16", moved
    m.reload(); expect(m.get_by_role("heading", name="Sin hacer")).to_have_count(0)
    ok("the next morning the admin is asked about what was not done and moves it to tomorrow; daily tasks are not asked about")

    # --- staff (build 34): rate, suggested hours and her answer, the hours she came, pay by week, days off, We're out of
    a.get_by_role("navigation").get_by_role("button", name="People").click()
    rosa = a.locator("section.card").filter(has=a.get_by_role("heading", name="Rosa", exact=True))
    expect(rosa.get_by_text("No rate yet")).to_be_visible()
    rosa.get_by_role("button", name="Change", exact=True).click()
    a.get_by_role("dialog").get_by_label("Rate per hour").fill("20"); a.get_by_role("dialog").get_by_label("From").fill("2026-12-01")
    a.get_by_role("dialog").get_by_role("button", name="Save", exact=True).click(); expect(rosa.get_by_text("$20.00 an hour", exact=False)).to_be_visible()
    rosa.get_by_role("button", name="Suggest hours").click()
    a.get_by_role("dialog").locator(".pills button").nth(1).click()
    a.get_by_role("dialog").get_by_label("From").fill("09:00"); a.get_by_role("dialog").get_by_label("To").fill("13:00")
    a.get_by_role("dialog").get_by_role("button", name="Send", exact=True).click(); expect(a.get_by_role("dialog").get_by_text("Sent")).to_be_visible(); shot(a, "30-suggest-hours")
    a.get_by_role("dialog").get_by_role("button", name="Close", exact=True).first.click()
    expect(rosa.get_by_text("Waiting", exact=False)).to_be_visible()
    m.reload(); offers = m.locator("section.attention").filter(has=m.get_by_role("heading", name="Horas sugeridas")); expect(offers).to_be_visible(); shot(m, "31-member-offer")
    offers.get_by_role("button", name="Otra hora").click()
    m.get_by_role("dialog").get_by_label("Desde").fill("10:00"); m.get_by_role("dialog").get_by_label("Hasta").fill("14:00")
    m.get_by_role("dialog").get_by_role("button", name="Enviar", exact=True).click(); expect(m.get_by_role("heading", name="Horas sugeridas")).to_have_count(0)
    a.reload(); a.get_by_role("navigation").get_by_role("button", name="People").click()
    expect(rosa.get_by_text("Other time · 10:00", exact=False)).to_be_visible(); rosa.get_by_role("button", name="Accept", exact=True).click()
    expect(rosa.get_by_text("Accepted", exact=False)).to_be_visible()
    ok("an admin sets a rate and suggests hours; she answers with another time, and the admin takes it")
    hours = m.locator("section.card").filter(has=m.get_by_role("heading", name="Mis horas"))
    for _ in range(8): hours.get_by_role("button", name="Más").click()
    hours.get_by_role("button", name="Guardar", exact=True).click(); expect(hours.get_by_text("Guardado")).to_be_visible(); expect(hours.get_by_text("4 h").first).to_be_visible(); shot(m, "32-member-hours")
    assert "$" not in m.locator("main").inner_text(), "she never sees money"
    a.reload(); a.get_by_role("navigation").get_by_role("button", name="People").click()
    expect(rosa.get_by_text("4 h · $80.00")).to_be_visible()
    rosa.get_by_role("button", name="Hours", exact=True).click()
    a.get_by_role("dialog").get_by_label("Date").fill("2026-12-10"); a.get_by_role("dialog").get_by_label("Hours").fill("3")
    a.get_by_role("dialog").get_by_role("button", name="Save", exact=True).click(); expect(rosa.get_by_text("3 h · $60.00")).to_be_visible()
    rosa.get_by_role("button", name="Mark paid").click(); expect(rosa.get_by_role("button", name="Not paid")).to_be_visible()
    expect(rosa.get_by_text("2026: 3 h · $60.00 paid")).to_be_visible(); shot(a, "33-staff-card")
    m.reload(); hours.locator(".pills button").filter(has_text="10").click(); hours.get_by_role("button", name="Guardar", exact=True).click()
    expect(hours.get_by_text("Esa semana ya está pagada")).to_be_visible()
    ok("she enters the hours she came; the admin sees hours and pay by week, enters hours, marks a week paid, and a paid week is closed to her")
    rosa.get_by_role("button", name="Day off", exact=True).click()
    a.get_by_role("dialog").get_by_label("From").fill("2026-12-24"); a.get_by_role("dialog").get_by_label("To").fill("2026-12-25")
    a.get_by_role("dialog").get_by_role("button", name="Save", exact=True).click(); expect(rosa.get_by_text("Vacation · Paid")).to_be_visible()
    m.reload(); expect(m.get_by_role("heading", name="Días libres")).to_be_visible()
    ok("an admin enters days off, and she sees them")
    m.get_by_role("button", name="Se acabó algo").click(); m.get_by_role("dialog").get_by_label("Buscar").fill("Detergente")
    m.get_by_role("dialog").get_by_role("button", name="Enviar: Detergente").click(); expect(m.get_by_role("dialog").get_by_text("Enviado")).to_be_visible(); shot(m, "34-out-of")
    m.get_by_role("dialog").get_by_role("button", name="Listo").click()
    a.get_by_role("navigation").get_by_role("button", name="Shopping").click()
    asked = a.locator("section.attention").filter(has=a.get_by_role("heading", name="Asked for")); expect(asked.get_by_text("Detergente")).to_be_visible(); shot(a, "35-asked-for")
    asked.get_by_role("button", name="Decline").click(); expect(a.get_by_role("heading", name="Asked for")).to_have_count(0)
    a.get_by_role("navigation").get_by_role("button", name="My day").click()
    ok("she reports what the house is out of; it waits for an admin on the shopping list")

    # --- someone else's link opened on a phone that is signed in
    admin_link = BASE + "#k=" + a.evaluate("localStorage.getItem('bch_key')")
    a.goto(link); expect(a.get_by_role("heading", name="Sign in as Rosa?")).to_be_visible(); shot(a, "19-switch")
    a.get_by_role("button", name="Stay as Dov").click()
    expect(a.get_by_role("heading", level=1)).to_contain_text("Dov"); a.reload(); expect(a.get_by_role("heading", level=1)).to_contain_text("Dov")
    assert "#k=" not in a.url
    ok("another person's link opened on a signed-in phone asks first; staying keeps the phone as it was")
    a.goto(link); a.get_by_role("button", name="Switch", exact=True).click()
    expect(a.get_by_text("Rosa")).to_be_visible(); pin(a, "7359"); expect(a.get_by_role("heading", level=1)).to_contain_text("Rosa")
    a.get_by_role("button", name="Cuenta", exact=True).click(); a.get_by_role("button", name="Cerrar sesión").click()
    a.goto(admin_link); pin(a, "4821"); expect(a.get_by_role("heading", level=1)).to_contain_text("Dov")
    ok("choosing to switch opens the other person's door, and the first person's own link brings them back")

    # --- language
    a.get_by_role("button", name="Account").click(); a.get_by_role("button", name="Español").click()
    expect(a.get_by_role("button", name="Cerrar sesión")).to_be_visible(); shot(a, "9-account-es")
    a.get_by_role("button", name="Cerrar", exact=True).first.click(); expect(a.get_by_role("navigation").get_by_role("button", name="Personas")).to_be_visible()
    a.reload(); expect(a.get_by_role("navigation").get_by_role("button", name="Personas")).to_be_visible(); ok("an admin switches to Spanish and it is remembered")
    a.get_by_role("button", name="Cuenta").click(); a.get_by_role("button", name="English").click(); a.get_by_role("button", name="Close", exact=True).first.click()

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
    a.get_by_role("button", name="Close", exact=True).first.click()

    # --- shopping: stores, a product with a main and a backup store, one list split by store, aisles, swipes
    def drag(page, row, dx):
        a.wait_for_timeout(300); row.evaluate("e => e.scrollIntoView({block: 'center'})"); a.wait_for_timeout(200)
        box = row.bounding_box(); y = box["y"] + box["height"] / 2; x = box["x"] + box["width"] / 2
        page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x + dx / 3, y, steps=4); page.mouse.move(x + dx, y, steps=6); page.mouse.up()
    a.get_by_role("navigation").get_by_role("button", name="Shopping").click()
    a.get_by_role("button", name="Stores", exact=True).click()
    for name in ["Bingo", "Costco"]:
        a.get_by_role("button", name="Add a store").click(); a.locator("#store-name").fill(name)
        a.locator(".sheet").get_by_role("button", name="Save", exact=True).click(); expect(a.locator(".sheet")).to_have_count(0)
    a.get_by_role("button", name="Products", exact=True).click()
    for name, kind in [("Sugar", "Baking"), ("Milk", "Dairy and eggs")]:
        a.get_by_role("button", name="Add a product").click(); a.locator("#item-name").fill(name)
        a.locator(".sheet .pills").nth(0).get_by_role("button", name="Bingo", exact=True).click()
        a.locator(".sheet .pills").nth(1).get_by_role("button", name="Costco", exact=True).click()
        a.locator(".sheet").get_by_role("button", name=kind, exact=True).click()
        a.locator(".sheet").get_by_role("button", name="Save", exact=True).click(); expect(a.locator(".sheet")).to_have_count(0)
    expect(a.get_by_text("backup Costco").first).to_be_visible()
    assert a.get_by_role("button", name="This week").count() == 0 and a.get_by_role("button", name="Next week").count() == 0
    bar = a.locator(".pills.scroll"); expect(bar.get_by_role("button", name="Dairy and eggs")).to_be_visible()
    bar.get_by_role("button", name="Dairy and eggs").click()
    expect(a.locator(".card").get_by_text("Milk", exact=True)).to_be_visible(); expect(a.locator(".card").get_by_text("Sugar", exact=True)).to_have_count(0); shot(a, "23-kinds")
    bar.get_by_role("button", name="All", exact=True).click(); expect(a.locator(".card").get_by_text("Sugar", exact=True)).to_be_visible()
    assert a.locator(".pills.tiny button").first.bounding_box()["height"] < 40, "the store and kind pills are small"
    ok("products: no this week or next week; a bar of kinds narrows them; the pills are small")

    milk = a.locator(".swipe").filter(has_text="Milk").locator(".swipe-top")
    drag(a, milk, 120); expect(a.get_by_role("button", name="Take Milk off the list")).to_be_visible()
    assert a.get_by_label("How many: Sugar").count() == 0, "no place for an amount until the product is on the list"
    wheel = a.get_by_label("How many: Milk"); expect(wheel).to_have_attribute("role", "spinbutton")
    wheel.click(); a.wait_for_timeout(600); expect(a.locator(".sheet")).to_have_count(0)
    assert a.locator("input.qty").count() == 0, "one tap opens neither the product nor the keyboard"
    wheel.hover(); a.mouse.wheel(0, 60); expect(wheel).to_have_attribute("aria-valuenow", "3"); a.wait_for_timeout(300); shot(a, "25-how-many")
    a.get_by_role("button", name="List", exact=True).click(); expect(a.locator(".card .small").get_by_text("3", exact=True)).to_be_visible()
    a.get_by_role("button", name="Products", exact=True).click(); expect(a.get_by_label("How many: Milk")).to_have_attribute("aria-valuenow", "3")
    ok("a product that is on the list has a little wheel of numbers for how many, right on its row, that scrolls up and down")
    a.get_by_label("How many: Milk").dblclick(); typing = a.locator("input.qty"); expect(typing).to_be_focused(); expect(typing).to_have_value("3")
    typing.fill("2 gallons"); typing.press("Enter"); expect(a.locator("input.qty")).to_have_count(0)
    expect(a.get_by_label("How many: Milk")).to_have_attribute("aria-valuetext", "2 gallons")
    a.get_by_role("button", name="List", exact=True).click(); expect(a.locator(".card").get_by_text("2 gallons")).to_be_visible()
    a.get_by_role("button", name="Products", exact=True).click(); wheel = a.get_by_label("How many: Milk")
    wheel.press("ArrowUp"); expect(wheel).to_have_attribute("aria-valuetext", "3 gallons"); a.wait_for_timeout(900)
    a.reload(); a.get_by_role("navigation").get_by_role("button", name="Shopping").click(); a.get_by_role("button", name="Products", exact=True).click()
    expect(a.get_by_label("How many: Milk")).to_have_attribute("aria-valuetext", "3 gallons")
    ok("tapped twice, the wheel opens for typing; words after the number stay as the wheel turns; the amount is kept")
    drag(a, a.locator(".swipe").filter(has_text="Milk").locator(".swipe-top"), 120); expect(a.get_by_role("button", name="Add Milk")).to_be_visible()
    ok("swiping right puts a product on the list, and swiping right again takes it off")

    a.get_by_role("button", name="List", exact=True).click()
    a.get_by_role("button", name="Add to the list").click(); a.locator(".sheet").get_by_role("button", name="Add Sugar").click()
    expect(a.locator(".sheet").get_by_text("Added: Sugar")).to_be_visible(); a.locator(".sheet").get_by_role("button", name="Add Milk").click()
    a.locator(".sheet").get_by_role("button", name="Done").click()
    expect(a.locator(".card").filter(has_text="Bingo").get_by_text("Sugar")).to_be_visible()
    a.get_by_role("button", name="More: Sugar").click(); a.locator(".sheet").get_by_role("button", name="Not there · try Costco").click()
    later = a.locator(".card.later"); expect(later.get_by_role("heading", name="Next time")).to_be_visible()
    expect(later.get_by_text("Not at Bingo · next at Costco")).to_be_visible(); shot(a, "22-shopping")
    a.get_by_role("button", name="More: Sugar").click(); a.locator(".sheet").get_by_role("button", name="Back on the list").click()
    expect(a.locator(".card.later")).to_have_count(0); expect(a.locator(".card").filter(has_text="Costco").get_by_text("Sugar")).to_be_visible()
    a.get_by_role("button", name="More: Sugar").click(); a.locator(".sheet").get_by_role("button", name="Next time", exact=True).click()
    expect(a.locator(".card.later").get_by_text("Sugar")).to_be_visible()
    a.get_by_role("button", name="Bought: Milk").click(); expect(a.get_by_role("button", name="Not bought yet: Milk")).to_be_visible()
    ok("one list: not there moves it to its backup store and to Next time; back on the list; next time; bought")

    # aisles said out loud in Bingo, then the list grouped by aisle there, and an aisle changed while shopping
    a.get_by_role("button", name="Stores", exact=True).click(); a.get_by_role("button", name="Bingo", exact=True).click()
    a.evaluate("() => { window.__mics = 0; const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = (c) => { window.__mics++; return g(c); }; }")
    a.locator(".sheet").get_by_role("button", name="Say the aisles").click(); expect(a.locator(".sheet").get_by_role("button", name="Stop recording")).to_be_visible()
    a.wait_for_timeout(1200); a.locator(".sheet").get_by_role("button", name="Stop recording").click()
    expect(a.get_by_text("2 aisles · 2 products placed")).to_be_visible(timeout=15000)
    expect(a.locator(".sheet").get_by_text("Aisle 1 - Produce · Aisle 2 - Dairy")).to_be_visible()
    a.get_by_role("button", name="Close", exact=True).first.click()
    expect(a.get_by_text("2 aisles").first).to_be_visible()
    a.get_by_role("button", name="List", exact=True).click(); a.locator(".pills.tiny").get_by_role("button", name="Bingo · 0").click()
    expect(a.locator(".card.later").get_by_text("Sugar")).to_be_visible()
    a.get_by_role("button", name="More: Sugar").click(); a.locator(".sheet").get_by_role("button", name="Bingo", exact=True).click()
    a.get_by_role("button", name="More: Sugar").click(); a.locator(".sheet").get_by_role("button", name="Back on the list").click()
    card = a.locator(".card").filter(has_text="Bingo"); expect(card.locator(".room").filter(has_text="Aisle 1 - Produce")).to_be_visible(); shot(a, "24-aisles")
    a.get_by_role("button", name="More: Sugar").click(); a.locator("#row-aisle").fill("Aisle 7 | Baking"); a.locator(".sheet").get_by_role("button", name="Add", exact=True).click()
    expect(a.locator(".sheet .pills").get_by_role("button", name="Aisle 7 - Baking")).to_have_attribute("aria-pressed", "true")
    a.get_by_role("button", name="Close", exact=True).first.click(); expect(card.locator(".room").filter(has_text="Aisle 7 - Baking")).to_be_visible()
    ok("aisles: said out loud in a store, the list there is grouped by aisle, and an aisle can be changed while shopping")

    card.get_by_role("button", name="Say the aisles").click(); a.wait_for_timeout(800); card.get_by_role("button", name="Stop recording").click()
    expect(a.get_by_text("aisles ·").first).to_be_visible(timeout=15000)
    assert a.evaluate("window.__mics") < 2, "the microphone was asked for at most once for two recordings"
    a.locator(".pills.tiny").get_by_role("button", name="All", exact=True).click()
    ok("the microphone is asked for once, not for every recording")

    # --- kitchen (build 35): a dish with its ingredients goes on the menu and feeds the list; a template; a staple
    a.get_by_role("navigation").get_by_role("button", name="Kitchen").click()
    expect(a.get_by_role("heading", name="This week")).to_be_visible()
    a.get_by_role("button", name="Dishes", exact=True).click(); a.get_by_role("button", name="Add a dish").click()
    dlg = a.get_by_role("dialog")
    dlg.get_by_label("Name", exact=True).fill("Chicken soup"); dlg.get_by_role("button", name="Soup", exact=True).click(); dlg.get_by_role("button", name="Friday night", exact=True).click()
    dlg.get_by_label("Add an ingredient").fill("Carrots"); dlg.get_by_role("button", name="New product: Carrots").click(); dlg.get_by_label("How much: Carrots").fill("3")
    dlg.get_by_label("Add an ingredient").fill("Sug"); dlg.get_by_role("button", name="Sugar", exact=True).click(); shot(a, "36-dish")
    dlg.get_by_role("button", name="Save", exact=True).click(); expect(a.locator(".sheet")).to_have_count(0)
    expect(a.get_by_text("Friday night · 2 ingredients")).to_be_visible()
    a.get_by_role("button", name="Menu", exact=True).click()
    a.get_by_role("button", name=re.compile(r"^Add to Friday 18")).click()
    dlg = a.get_by_role("dialog"); expect(dlg.get_by_role("button", name="Friday night", exact=True)).to_have_attribute("aria-pressed", "true")
    dlg.get_by_role("button", name="Put on the menu: Chicken soup").click(); expect(dlg.get_by_text("Put on the list:")).to_contain_text("Carrots")
    dlg.get_by_role("button", name="Done").click()
    expect(a.get_by_text("On the list:").first).to_contain_text("Carrots"); shot(a, "37-menu")
    a.get_by_role("navigation").get_by_role("button", name="Shopping").click(); a.get_by_role("button", name="List", exact=True).click()
    expect(a.get_by_text("For Chicken soup").first).to_be_visible(); shot(a, "38-list-for-dish")
    ok("a dish with its ingredients goes on the menu, and what it needs goes on the shopping list, marked for the dish")
    a.get_by_role("navigation").get_by_role("button", name="Kitchen").click()
    a.get_by_role("button", name="Save as a template").click(); a.get_by_role("dialog").get_by_label("Name").fill("Shabbos")
    a.get_by_role("dialog").get_by_role("button", name="Save", exact=True).click(); expect(a.locator(".sheet")).to_have_count(0)
    a.get_by_role("button", name="Take off the menu: Chicken soup").click(); expect(a.get_by_text("On the list:")).to_have_count(0)
    a.get_by_role("navigation").get_by_role("button", name="Shopping").click(); expect(a.get_by_text("For Chicken soup")).to_have_count(0)
    a.get_by_role("navigation").get_by_role("button", name="Kitchen").click()
    a.get_by_role("button", name="Later week").click(); expect(a.get_by_role("heading", name="Next week")).to_be_visible()
    a.get_by_role("button", name="Use a template").click(); a.get_by_role("dialog").get_by_role("button", name="Use Shabbos").click()
    expect(a.locator(".sheet")).to_have_count(0); expect(a.get_by_role("button", name="Take off the menu: Chicken soup")).to_be_visible()
    ok("a week's menu is saved as a template and laid on next week; a dish taken off takes its ingredients off the list")
    a.get_by_role("button", name="Staples", exact=True).click(); a.get_by_role("button", name="Add a staple").click()
    a.get_by_role("dialog").get_by_label("Search").fill("Mil"); a.get_by_role("dialog").get_by_role("button", name="Milk", exact=True).click()
    a.get_by_role("dialog").get_by_label("Keep at least").fill("2 gallons"); a.get_by_role("dialog").get_by_label("Kept where").fill("Fridge")
    a.get_by_role("dialog").get_by_role("button", name="Save", exact=True).click(); expect(a.locator(".sheet")).to_have_count(0)
    expect(a.get_by_text("Keep 2 gallons")).to_be_visible(); expect(a.locator(".room", has_text="Fridge")).to_be_visible(); shot(a, "39-staples")
    ok("a staple keeps how many to have and where it is kept")
    a.get_by_role("navigation").get_by_role("button", name="My day").click()

    # --- no link at all
    s = new_phone(); s.goto(BASE); expect(s.get_by_text("Private link needed")).to_be_visible(); shot(s, "12-closed")
    s.goto(BASE + "#k=" + "ab" * 32); expect(s.get_by_text("This link no longer works")).to_be_visible()
    ok("with no link, or a made-up one, the app stays closed")

    # --- the app on a phone's home screen has its own sign-in: a link can be pasted in
    h = new_phone(); h.goto(BASE); h.get_by_label("Paste your private link").fill("not a link"); h.get_by_role("button", name="Continue").click()
    expect(h.get_by_text("This link no longer works")).to_be_visible()
    h.get_by_label("Paste your private link").fill("  " + BASE + "#k=" + a.evaluate("localStorage.getItem('bch_key')") + " "); h.get_by_role("button", name="Continue").click(); shot(h, "21-pasted")
    expect(h.get_by_role("heading", level=1)).to_contain_text("Dov"); assert "#k=" not in h.url
    assert h.locator('link[rel="manifest"]').count() == 1 and h.locator('link[rel="apple-touch-icon"]').count() == 1
    ok("a private link pasted on the closed screen opens that person's door; the page can be added to a home screen")

    # --- an admin who lost their link
    s.goto(BASE); s.get_by_role("button", name="Lost my link").click(); shot(s, "20-lost")
    s.get_by_label("Name").fill("Dov"); s.get_by_label("Passphrase").fill("wrong"); s.get_by_role("button", name="Continue").click()
    expect(s.get_by_text("Wrong passphrase")).to_be_visible()
    s.get_by_label("Passphrase").fill("open sesame"); s.get_by_label("Name").fill("Rosa"); s.get_by_role("button", name="Continue").click()
    expect(s.get_by_text("No admin by that name")).to_be_visible()
    s.get_by_label("Name").fill("dov"); s.get_by_role("button", name="Continue").click()
    expect(s.get_by_role("heading", level=1)).to_contain_text("Dov"); pin(s, "6172"); pin(s, "6172")
    expect(s.get_by_role("navigation")).to_be_visible(); expect(s.get_by_role("heading", level=1)).to_contain_text("Dov")
    a.reload(); expect(a.get_by_role("navigation")).to_have_count(0)
    ok("an admin who lost their link gets back in with their name and the passphrase, chooses a new PIN, and their old phone is signed out")

    assert not errors, errors
    browser.close()
print(f"\n{len(steps)} checks passed in the browser")
