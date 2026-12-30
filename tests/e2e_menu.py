# The menu that comes round, on the screens: confirming, swapping, preparation on people's days, product pictures, what was bought.
# Run with the stand-in house: node tests/serve.js, then python3 tests/e2e_menu.py [folder for screenshots]
import json, sys, urllib.request, urllib.parse
from playwright.sync_api import sync_playwright, expect
SHOTS = sys.argv[1] if len(sys.argv) > 1 else ""
B = "http://localhost:8791"
def post(**b): return json.load(urllib.request.urlopen(urllib.request.Request(B + "/", data=json.dumps(b).encode())))
clock = lambda iso: urllib.request.urlopen(B + "/__at?iso=" + iso).read()
def ok(what): print("ok  " + what)
def shot(p, name):
    if SHOTS: p.screenshot(path=f"{SHOTS}/{name}.png")
clock("2026-12-16T15:00:00Z")   # a Wednesday
g = post(action="bootstrap", passphrase="open sesame", name="Gila", pin="4821", language="en"); G = g["session"]
r = post(action="addPerson", session=G, name="Rosa", role="member", language="es"); rosa = post(action="setpin", key=r["key"], pin="7359")
d2 = post(action="addPerson", session=G, name="Dov", role="admin", language="en"); dov = post(action="setpin", key=d2["key"], pin="6180")
me, ro, dv = g["me"]["id"], r["id"], d2["id"]
post(action="saveStore", session=G, name="Bingo", group="main")
item = {}
for n, c in [("Ground beef", "Meat and fish"), ("Chicken", "Meat and fish"), ("Sweet potatoes", "Produce"), ("Quinoa", "Pantry"), ("Broccoli", "Produce"), ("PopCorners", "Snacks"), ("Mangoes", "Produce"), ("Salmon", "Meat and fish")]:
    item[n] = post(action="saveItem", session=G, name=n, store="Bingo", category=c)["saved"]
dish = {}
def add(name, course, meals, ings=(), preps=()):
    dish[name] = post(action="saveDish", session=G, name=name, course=course, meals=meals, ingredients=[{"item": item[i]} for i in ings], preps=[dict(titleEn=t, titleEs=e, days=n, owners=o) for t, e, n, o in preps])["saved"]
add("Hamburgers", "main", ["supper"], ["Ground beef"], [("Shape the burgers", "Formar las hamburguesas", 3, [ro])])
add("Schnitzel", "main", ["supper"], ["Chicken"], [("Take the chicken out to defrost", "", 1, [me, dv]), ("Clean the chicken and cut it for schnitzel", "Limpiar el pollo y cortarlo para schnitzel", 0, [ro])])
add("Salmon", "main", ["supper"], ["Salmon"])
add("Sweet potato squares", "side", ["supper"], ["Sweet potatoes"], [("Cut the sweet potatoes into squares", "Cortar las batatas en cuadritos", 0, [ro])])
add("Quinoa", "side", ["supper"], ["Quinoa"], [("Put the quinoa on the counter", "", 0, [me])])
add("Broccoli", "side", ["supper"], ["Broccoli"])
add("Fish sticks and pasta", "main", ["school lunch"]); add("Mango", "fruit", ["snack"], ["Mangoes"]); add("PopCorners", "snack", ["snack"], ["PopCorners"])
for day, meal, names in [("2026-12-13", "supper", ["Hamburgers", "Broccoli"]), ("2026-12-15", "supper", ["Schnitzel", "Sweet potato squares", "Quinoa"]), ("2026-12-15", "school lunch", ["Fish sticks and pasta"]), ("2026-12-15", "snack", ["Mango", "PopCorners"]), ("2026-12-16", "supper", ["Salmon", "Quinoa"])]:
    for n in names: post(action="addToMenu", session=G, date=day, meal=meal, dish=dish[n])
one = post(action="saveTemplate", session=G, week="2026-12-13", name="Week 1")["savedTemplate"]
for m in post(action="kitchen", session=G, week="2026-12-13")["menu"]: post(action="removeFromMenu", session=G, id=m["id"])
for x in post(action="shop", session=G)["list"]: post(action="shopRow", session=G, id=x["id"], op="remove")
with sync_playwright() as p:
    browser = p.chromium.launch(); errors = []
    def phone(session, lang="en", size=(390, 844)):
        c = browser.new_context(viewport={"width": size[0], "height": size[1]}, device_scale_factor=2); page = c.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None); page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("http://localhost:8790/"); page.evaluate("([s, l]) => { localStorage.setItem('bch_session', s); localStorage.setItem('bch_lang', l); }", [session, lang]); page.reload(); return page
    a = phone(G); nav = lambda n: a.get_by_role("navigation").get_by_role("button", name=n).click()
    nav("Kitchen"); a.get_by_role("button", name="Use a template").click(); dlg = a.get_by_role("dialog")
    dlg.get_by_role("button", name="Put Week 1 in the rotation").click(); expect(dlg.get_by_role("button", name="Take Week 1 out of the rotation")).to_be_visible(); shot(a, "m1-templates")
    dlg.get_by_role("button", name="Close", exact=True).last.click(); nav("My day")
    ask = a.get_by_role("button", name="Confirm next week's menu"); expect(ask).to_be_visible(); shot(a, "m2-ask"); ask.click()
    expect(a.get_by_role("heading", name="Next week")).to_be_visible(); expect(a.get_by_role("button", name="Confirm the menu")).to_be_visible(); expect(a.get_by_text("Sweet potato squares")).to_be_visible(); shot(a, "m3-waiting")
    if SHOTS: a.screenshot(path=f"{SHOTS}/m3-waiting-full.png", full_page=True)
    ok("a week template in the rotation lays out next week by itself, and My day asks for the yes")
    a.get_by_role("button", name="Swap Salmon").click(); dlg = a.get_by_role("dialog"); expect(dlg.get_by_role("button", name="Swap for Schnitzel")).to_be_visible(); expect(dlg.get_by_role("button", name="Swap for Broccoli")).to_have_count(0); shot(a, "m4-swap")
    dlg.get_by_role("button", name="Swap for Hamburgers").click(); expect(a.locator(".sheet")).to_have_count(0); expect(a.get_by_role("button", name="Swap Salmon")).to_have_count(0); expect(a.get_by_role("button", name="Swap Hamburgers")).to_have_count(2)
    a.get_by_role("button", name="Add a side to Wednesday 23").click(); dlg = a.get_by_role("dialog"); expect(dlg.get_by_role("button", name="Put on the menu: Hamburgers")).to_have_count(0)
    dlg.get_by_role("button", name="Put on the menu: Broccoli").click(); expect(a.locator(".sheet")).to_have_count(0); expect(a.get_by_role("button", name="Swap Broccoli")).to_have_count(2)      # one tap: no Done (build 44)
    ok("any dish is swapped with two taps, for one of its kind; a side can be added")
    assert post(action="shop", session=G)["list"] == []
    a.get_by_role("button", name="Confirm the menu").click(); expect(a.get_by_text("Put on the list:")).to_be_visible(); expect(a.get_by_role("button", name="Confirm the menu")).to_have_count(0); shot(a, "m5-confirmed")
    on = {x["item"] for x in post(action="shop", session=G)["list"]}; assert on == {item[n] for n in item if n != "Salmon"}, on
    ok("the yes puts what the whole week needs on the shopping list")
    clock("2026-12-21T14:00:00Z"); nav("My day"); expect(a.get_by_text("Schnitzel, Sweet potato squares, Quinoa")).to_be_visible(); expect(a.get_by_text("Take the chicken out to defrost")).to_be_visible(); shot(a, "m6-day")
    m = phone(rosa["session"], "es"); expect(m.get_by_text("Vacaciones")).to_have_count(0); clock("2026-12-22T14:00:00Z"); m.reload()
    expect(m.get_by_text("Limpiar el pollo y cortarlo para schnitzel")).to_be_visible(); expect(m.get_by_text("Cortar las batatas en cuadritos")).to_be_visible(); expect(m.get_by_text("En el menú")).to_have_count(0); shot(m, "m7-rosa")
    ok("tomorrow's supper shows the day before; the preparation is on each person's day, in their language")
    nav("My day"); nav("Kitchen"); a.get_by_role("button", name="Dishes", exact=True).click(); a.get_by_role("button", name="Schnitzel").click(); dlg = a.get_by_role("dialog"); expect(dlg.get_by_label("Preparation").first).to_have_value("Take the chicken out to defrost")
    dlg.get_by_label("Preparation").first.scroll_into_view_if_needed(); shot(a, "m8-dish"); dlg.get_by_role("button", name="Add preparation").click(); dlg.locator("#prep-2").fill("Make the crumbs"); dlg.get_by_role("button", name="Save", exact=True).click(); expect(a.locator(".sheet")).to_have_count(0)
    k = post(action="kitchen", session=G); assert len([d for d in k["dishes"] if d["name"] == "Schnitzel"][0]["preps"]) == 3; ok("a dish's preparation is changed in the dish")
    nav("Shopping"); a.get_by_role("button", name="Products", exact=True).click(); a.get_by_text("Sweet potatoes", exact=True).click(); dlg = a.get_by_role("dialog"); a.locator("#item-pic").set_input_files("docs/home-icon-512.png"); expect(dlg.locator("img.pic.big")).to_be_visible(); shot(a, "m9-product")
    dlg.get_by_role("button", name="Close", exact=True).last.click(); expect(a.locator("img.pic")).to_have_count(1); a.get_by_role("button", name="List", exact=True).click(); expect(a.locator("img.pic")).to_have_count(1)
    m.reload(); expect(m.locator("img.pic")).to_have_count(1); shot(m, "m10-rosa-picture"); ok("a product's picture shows in the products, on the list and on the helper's task")
    seen = json.dumps({"found": [{"id": item["PopCorners"]}, {"id": item["Mangoes"]}, {"id": "", "name": "Corn chips"}]}); urllib.request.urlopen(B + "/__seen?text=" + urllib.parse.quote(seen)).read()
    expect(a.get_by_role("button", name="What I bought")).to_be_visible(); a.locator("#bought-file").set_input_files("docs/home-icon-512.png"); dlg = a.get_by_role("dialog"); expect(dlg.get_by_text("Corn chips")).to_be_visible()
    for n, job in [(0, "Bag"), (1, "Cut"), (2, "Bag")]: dlg.locator(".bought").nth(n).get_by_role("button", name=job).click()
    shot(a, "m11-bought"); dlg.get_by_role("button", name="Save", exact=True).click(); expect(a.locator(".sheet")).to_have_count(0)
    clock("2026-12-23T14:00:00Z"); m.reload(); expect(m.get_by_text("Poner en bolsitas para merienda")).to_be_visible(); expect(m.get_by_text("PopCorners")).to_be_visible(); expect(m.get_by_text("Lavar y cortar")).to_be_visible(); shot(m, "m12-rosa-bought")
    ok("a picture of what was bought ticks it off the list and tells the helper what to bag and cut")
    w = phone(G, size=(1200, 800)); w.get_by_role("navigation").get_by_role("button", name="Kitchen").first.click(); expect(w.get_by_role("heading", name="This week")).to_be_visible(); shot(w, "m13-wide")
    # --- weeks ahead, editing a template, swiping a day (build 43)
    slow = lambda ms: json.load(urllib.request.urlopen(B + f"/__slow?ms={ms}"))
    clock("2026-12-23T14:00:00Z"); a.reload(); nav("Kitchen"); a.get_by_role("button", name="Menu", exact=True).click(); expect(a.get_by_role("heading", name="This week")).to_be_visible(); a.wait_for_timeout(700)
    slow(1500)
    for n in range(3): a.get_by_role("button", name="Later week").click()
    expect(a.get_by_role("heading", name="Week of Jan 10")).to_be_visible(timeout=300); expect(a.get_by_role("button", name="Swap Schnitzel")).to_be_visible(timeout=300); expect(a.locator(".tpl-line .chip")).to_have_text("Week 1"); expect(a.get_by_role("button", name="Confirm the menu")).to_have_count(0); shot(a, "n1-ahead")
    ok("the weeks ahead are filled in, and moving between them needs no waiting"); slow(0)
    a.get_by_role("button", name="Edit template").click(); expect(a.get_by_role("heading", name="Edit template")).to_be_visible(); shot(a, "n2-template")
    a.locator("section.card", has=a.get_by_role("heading", name="Wednesday")).get_by_role("button", name="Swap Salmon").click(); a.get_by_role("dialog").get_by_role("button", name="Swap for Schnitzel").click(); expect(a.locator(".sheet")).to_have_count(0); expect(a.get_by_role("button", name="Swap Schnitzel")).to_have_count(2)
    a.get_by_role("button", name="Add to Thursday").click(); a.get_by_role("dialog").get_by_role("button", name="Put on the menu: Salmon").click(); a.get_by_role("dialog").get_by_role("button", name="Done").click()
    a.get_by_label("Name").fill("First week"); a.get_by_label("Name").blur(); expect(a.get_by_role("button", name="First week")).to_be_visible(); a.get_by_role("button", name="Done").click()
    expect(a.locator(".tpl-line .chip")).to_have_text("First week"); expect(a.get_by_role("button", name="Swap Schnitzel")).to_have_count(2); expect(a.get_by_role("button", name="Swap Salmon")).to_have_count(1)
    ok("a template is changed on its own screen, and the weeks ahead follow")
    def swipe(day, dx):
        box = a.locator(".swipe.day", has=a.get_by_role("button", name=day)).bounding_box(); x, y = box["x"] + box["width"] / 2, box["y"] + 30
        a.mouse.move(x, y); a.mouse.down(); a.mouse.move(x + dx / 2, y, steps=4); a.mouse.move(x + dx, y, steps=4)
        if dx > 0: shot(a, "n3-swipe-right")
        else: shot(a, "n4-swipe-left")
        a.mouse.up()
    swipe("Sunday 10", 130); dlg = a.get_by_role("dialog"); expect(dlg.get_by_role("button", name="Update template")).to_be_visible(); expect(dlg.get_by_text("Make it tomorrow")).to_have_count(0); shot(a, "n5-to-template"); dlg.get_by_role("button", name="Update template").click(); expect(a.locator(".toast")).to_have_text("First week is updated")
    swipe("Sunday 10", -130); dlg = a.get_by_role("dialog"); expect(dlg.get_by_role("button", name="Update template")).to_have_count(0); expect(dlg.get_by_role("button", name="Supper", exact=True)).to_be_visible(); shot(a, "n6-tomorrow"); dlg.get_by_role("button", name="Supper", exact=True).click()
    expect(a.locator(".toast")).to_contain_text("Thursday: Hamburgers"); shot(a, "n7-toast")
    for n in range(3): a.get_by_role("button", name="Earlier week").click()
    thu = a.locator(".swipe.day", has=a.get_by_role("button", name="Thursday 24")); expect(thu.get_by_role("button", name="Swap Hamburgers")).to_be_visible(); expect(thu.get_by_text("On the list: Ground beef")).to_be_visible()
    thu.locator(".day-name").click(); expect(a.get_by_role("dialog").get_by_role("button", name="Update template")).to_be_visible(); expect(a.get_by_role("dialog").get_by_text("Make it")).to_have_count(0); a.get_by_role("dialog").get_by_role("button", name="Close", exact=True).last.click()
    ok("a day swiped right goes into a template, swiped left it is made tomorrow; tapping its name offers the same")

    # --- quick screens (build 43): with a back end that takes 2 seconds
    a.clock.install(time="2026-12-23T14:00:00Z"); a.wait_for_timeout(500); nav("My day"); a.wait_for_timeout(800); slow(2000); a.reload(); expect(a.get_by_role("heading", name="Good", exact=False)).to_be_visible(timeout=1900); expect(a.get_by_text("On the menu")).to_be_visible(timeout=400)
    for tab, word in [("Kitchen", "Thursday 24"), ("Shopping", "What I bought"), ("Tasks", "Say a task")]:
        if tab == "Tasks": nav("More"); a.locator(".more-tile", has_text="Tasks").click()      # Tasks sits under More since build 44
        else: nav(tab)
        expect(a.get_by_text(word).first).to_be_visible(timeout=300)
    expect(a.locator(".card.soon")).to_have_count(0); a.wait_for_timeout(5200); made = slow(0); assert made.count("many") == 2 and len(made) <= 6, made
    ok("the app and its tabs open at once with what they last showed; opening asks the back end twice, not once per screen")
    nav("My day"); a.wait_for_timeout(300); slow(1200); first = a.get_by_role("button", name="Mark done:").first; name = first.get_attribute("aria-label")
    first.click(); nav("Kitchen"); nav("My day"); a.wait_for_timeout(200); a.locator("section.done-fold button.fold").click()      # what is ticked waits in the Done card since build 46
    expect(a.get_by_role("button", name=name.replace("Mark done", "Mark not done"))).to_be_visible(); a.wait_for_timeout(4500); expect(a.get_by_role("button", name=name.replace("Mark done", "Mark not done"))).to_be_visible(); slow(0)
    ok("a tick is not undone on the screen by an answer from before it")
    a.get_by_role("button", name="Account").click(); a.get_by_role("button", name="Sign out").click(); a.wait_for_timeout(1500); left = a.evaluate("Object.keys(localStorage).filter((k) => k.indexOf('bch_view_') === 0)"); assert left == [], left
    ok("signing out clears what the screens kept on the phone")
    assert not errors, errors
print("menu checks passed")
