// Bays Chabad Home: the screens. Phase 1: the door (private link and PIN), the frame, People for admins.
// Who may do what is decided by the back end on every request; hiding a button here is only tidiness.
(function () {
  "use strict";

  var cfg = window.BCH_CONFIG || {};
  var TEXT = window.BCH_TEXT;
  var root = document.getElementById("app");
  var PUBLIC = { who: 1, bootstrap: 1, recover: 1, setpin: 1, signin: 1 };
  var MAX_SECONDS = 120;

  // ---- this device's memory: the link key, the session, the language
  var memory = {};
  var store = {
    get: function (k) { try { return localStorage.getItem("bch_" + k); } catch (e) { return memory[k] || null; } },
    set: function (k, v) { memory[k] = v; try { localStorage.setItem("bch_" + k, v); } catch (e) {} },
    del: function (k) { delete memory[k]; try { localStorage.removeItem("bch_" + k); } catch (e) {} }
  };

  var S = {
    screen: "loading",          // loading, closed, lost, offline, setup, pin, home
    lang: store.get("lang") === "es" ? "es" : "en",
    me: null, who: null,
    pin: "", firstPin: "", note: "", busy: false,
    tab: "day", span: "today",
    people: null, sheet: null,
    form: {},
    kind: "routine",  // which half of the task library is showing: routines or tasks
    day: null,        // what the back end says about my week: today, days, tasks, and for an admin people and notDone
    library: null,    // the task library, admins only
    shop: null,       // the shopping screen: stores, products and the list (admins only)
    shopTab: "list",  // list, items (products) or stores
    shopStore: store.get("shopStore") || "*",  // the store the list and products are narrowed to on this device, "*" for all
    shopKind: store.get("shopKind") || "*"     // the kind of product the products are narrowed to on this device
  };

  function t(key, vars) {
    var s = (TEXT[S.lang] && TEXT[S.lang][key]) || TEXT.en[key] || key;
    Object.keys(vars || {}).forEach(function (v) { s = s.replace("{" + v + "}", vars[v]); });
    return s;
  }
  function setLang(lang) {
    S.lang = lang === "es" ? "es" : "en";
    store.set("lang", S.lang);
    document.documentElement.lang = S.lang;
  }

  // ---- building the page: text is always set as text, never as markup
  function el(tag, props) {
    var node = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === undefined || v === null || v === false) return;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k === "click") node.addEventListener("click", v);
      else if (k === "input") node.addEventListener("input", v);
      else if (k === "change") node.addEventListener("change", v);
      else if (k === "submit") node.addEventListener("submit", v);
      else if (k === "value") node.value = v;
      else node.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) addKid(node, arguments[i]);
    return node;
  }
  function addKid(node, kid) {       // a child can be a node, some text, or a list of those, to any depth
    if (kid === undefined || kid === null || kid === false) return;
    if (Array.isArray(kid)) return kid.forEach(function (k) { addKid(node, k); });
    node.appendChild(typeof kid === "string" ? document.createTextNode(kid) : kid);
  }
  function icon(d, size) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    [["aria-hidden", "true"], ["width", size || 22], ["height", size || 22], ["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"]]
      .forEach(function (a) { svg.setAttribute(a[0], a[1]); });
    d.forEach(function (p) { var path = document.createElementNS(ns, "path"); path.setAttribute("d", p); svg.appendChild(path); });
    return svg;
  }
  var ICONS = {
    bell: ["M18 15V10a6 6 0 0 0-12 0v5l-2 2.5h16z", "M10 20.5a2.2 2.2 0 0 0 4 0"],
    pin: ["M9 3h6l-1 6 3 3.5H7L10 9z", "M12 12.5V21"],
    pencil: ["M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z", "M14.5 6.5l3 3"],
    swap: ["M7 4L3 8l4 4", "M3 8h14", "M17 12l4 4-4 4", "M21 16H7"],
    round: ["M20 11a8 8 0 0 0-14.5-4L3 9", "M3 4v5h5", "M4 13a8 8 0 0 0 14.5 4L21 15", "M21 20v-5h-5"],
    camera: ["M4 8h3l2-3h6l2 3h3v11H4z", "M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"],
    picture: ["M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "M3 16l5-5 5 5", "M12 15l3-3 6 6", "M15.5 8.5h.01"],
    mic: ["M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z", "M5 11a7 7 0 0 0 14 0", "M12 18v3"],
    day: ["M4 7h16", "M4 12h16", "M4 17h10"],
    people: ["M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z", "M2.5 20a6.5 6.5 0 0 1 13 0", "M16 4.5a3.5 3.5 0 0 1 0 6.5", "M18 14.5a6.5 6.5 0 0 1 3.5 5.5"],
    back: ["M19 6H9l-5 6 5 6h10z", "M16 9.5l-4 5", "M12 9.5l4 5"],
    home: ["M4 11l8-7 8 7", "M6 10v9h12v-9", "M10 19v-5h4v5"],
    tasks: ["M9 6h11", "M9 12h11", "M9 18h11", "M4 6l1 1 2-2", "M4 12l1 1 2-2", "M4 18l1 1 2-2"],
    shop: ["M5 8h14l-1.2 11.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z", "M9 8V7a3 3 0 0 1 6 0v1"],
    dots: ["M5 12h.01", "M12 12h.01", "M19 12h.01"],
    more: ["M5 5h5v5H5z", "M14 5h5v5h-5z", "M5 14h5v5H5z", "M14 14h5v5h-5z"],
    kitchen: ["M3 10h18", "M5 10v7a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-7", "M9 6.5c0-1 1-1.2 1-2.5", "M14 6.5c0-1 1-1.2 1-2.5"],
    plus: ["M12 5v14", "M5 12h14"],
    // one for each kind of thing (build 49): the picture changes with the item, the color with its category
    snow: ["M12 3v18", "M4.200 7.500l15.600 9", "M19.800 7.500l-15.600 9"],
    knife: ["M5 19L17 5c2 3 2 6-1 9l-4 1z", "M5 19l3-1"],
    broom: ["M14 4l-4 9", "M6 14h9l2 6H5z"],
    car: ["M5 16v-5l2-5h10l2 5v5", "M3 16h18", "M5 11h14", "M7.500 16v2.500", "M16.500 16v2.500"],
    chat: ["M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"],
    cal: ["M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z", "M4 10h16", "M8 3v4", "M16 3v4"],
    shirt: ["M8 4l4 2 4-2 4 4-3 3v9H7v-9L4 8z"],
    trash: ["M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13"],
    bed: ["M3 18v-8", "M3 14h18v4", "M21 14v-2a3 3 0 0 0-3-3h-7v5", "M6.500 11.500h.01"],
    bath: ["M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z", "M6 12V6a2 2 0 0 1 4 0", "M7 19l-1 2", "M17 19l1 2"],
    sparkle: ["M12 4l1.800 5.200L19 11l-5.200 1.800L12 18l-1.800-5.200L5 11l5.200-1.800z", "M19 3v3", "M17.500 4.500h3"],
    bowl: ["M3 11h18a9 8 0 0 1-18 0z", "M9 7c0-2 2-2 2-4", "M14 7c0-2 2-2 2-4"],
    burger: ["M4 11a8 6 0 0 1 16 0z", "M3 14.500h18", "M5 18h14v0a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"],
    fish: ["M3 12c4-6 11-6 15 0-4 6-11 6-15 0z", "M18 12l3-3v6z", "M8 11h.01"],
    apple: ["M12 8c-3-2-7 0-7 5s3 8 7 6c4 2 7-1 7-6s-4-7-7-5z", "M12 8c0-2 1-4 3-4"],
    bread: ["M5 10a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4c0 1-1 2-2 2v7H7v-7c-1 0-2-1-2-2z"],
    leaf: ["M5 19c0-9 5-14 14-14 0 9-5 14-14 14z", "M5 19l8-8"],
    cookie: ["M12 4a8 8 0 1 0 8 8 4 4 0 0 1-4-4 4 4 0 0 1-4-4z", "M9 10h.01", "M10 15h.01", "M15 14h.01"],
    milk: ["M9 3h6v3l2 3v11H7V9l2-3z", "M7 13h10"],
    jar: ["M8 4h8v3H8z", "M7 7h10a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"],
    cup: ["M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z", "M16 10h2a2 2 0 0 1 0 4h-2", "M9 3v2", "M12 3v2"],
    box: ["M4 8l8-4 8 4v8l-8 4-8-4z", "M4 8l8 4 8-4", "M12 12v8"],
    cart: ["M3 4h2.500l2 11h10l2-8H7", "M9 19.500h.01", "M17 19.500h.01"],
    fork: ["M7 3v8", "M5 3v5a2 2 0 0 0 4 0V3", "M7 11v10", "M17 3c-2 2-3 4-3 7h3z", "M17 10v11"],
    star: ["M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"]
  };

  // ---- talking to the back end
  var LOOKS = /^(me|who|many|notices|day|tasks|shop|kitchen|kids|upcoming|records|people|staff|trips|events|setups|outLists|guests|outOfItems|manual|myWork|pictures|setupPhoto|guestHistory|listSources|board|language|feedback|sayTask|sayAisles|readBought|readReceipt|receipts|receipt)$/;
  var changes = 0, onTheirWay = 0;          // how many changes were sent, and how many have not been answered yet
  function api(action, data) {
    if (LOOKS.test(action)) return post(action, data);
    changes++; onTheirWay++;
    return post(action, data).then(function (j) { onTheirWay--; return j; }, function (e) { onTheirWay--; throw e; });
  }
  function post(action, data) {
    var body = { action: action };
    Object.keys(data || {}).forEach(function (k) { body[k] = data[k]; });
    if (!PUBLIC[action]) body.session = store.get("session") || "";
    // text/plain keeps this a simple request, which Apps Script web apps accept from another site
    return fetch(cfg.backendUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.error === "signed_out" && !PUBLIC[action]) {
          store.del("session"); forgetViews(); S.me = null; S.sheet = null;
          start();
          throw new Error("signed_out");
        }
        return j || { ok: false, error: "failed" };
      });
  }

  // ---- quick screens (build 43): a screen opens at once with what it last showed and is refreshed behind it; several are asked for in one trip.
  // What the screens last showed is kept on the phone, for the person signed in; pay, guests and their phone numbers are not.
  var VIEWS = { day: "day", kids: "kids", upcoming: "upcoming", myWork: "work", tasks: "library", kitchen: "kitchen", shop: "shop", people: "people", staff: "staff", guests: "guests", notices: "notices", receipts: "receipts" };
  var KEPT = ["day", "kids", "upcoming", "myWork", "tasks", "kitchen", "shop"], TODAYS = ["day", "kids", "upcoming", "myWork"];
  var lookedAt = {};
  function houseToday() { try { return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }); } catch (e) { return ""; } }
  function keepView(action) {
    var v = S[VIEWS[action]];
    if (!v || !S.me || KEPT.indexOf(action) < 0 || (action === "kids" && v.date !== v.today)) return;
    store.set("view_" + action, JSON.stringify({ who: S.me.id, v: v }));
  }
  function recallViews() {
    KEPT.forEach(function (action) {
      var k = null;
      try { k = JSON.parse(store.get("view_" + action) || "null"); } catch (e) {}
      if (k && k.v && k.who === S.me.id && (TODAYS.indexOf(action) < 0 || k.v.today === houseToday())) S[VIEWS[action]] = k.v;
    });
  }
  function forgetViews() {
    Object.keys(VIEWS).forEach(function (action) { S[VIEWS[action]] = null; store.del("view_" + action); });
    store.del("view_me"); lookedAt = {}; famKept = {}; S.family = null; S.plan = null; S.kWeek = ""; S.kidsDate = "";
  }
  function keepAll() { if (S.me) KEPT.forEach(keepView); }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") keepAll(); });
  window.addEventListener("pagehide", keepAll);
  /** Puts an answer in its place. Says whether it is any different from what is showing. */
  function take(action, j) {
    if (!j || !j.ok || !S.me || (action === "kitchen" && !j.all)) return false;
    var key = VIEWS[action], now = action === "people" ? j.people : j;
    if (action === "kids") { if (S.kidsDate && S.kidsDate !== j.date) return false; S.kidsDate = j.date; }
    if (action === "kitchen" && !S.kWeek) S.kWeek = j.week;
    if (action === "myWork" && (!S.hoursForm || !S.hoursForm.date)) S.hoursForm = { date: j.today, hours: 0 };
    lookedAt[action] = { at: Date.now(), changes: changes };
    if (JSON.stringify(S[key]) === JSON.stringify(now)) return false;
    S[key] = now;
    keepView(action);
    return true;
  }
  function askAll(list) {
    var each = function () { return Promise.all(list.map(function (x) { return api(x[0], x[1]); })); };
    if (list.length === 1) return each();
    return api("many", { list: list.map(function (x) { return { action: x[0], data: x[1] || {} }; }) })
      .then(function (j) { return j.ok ? j.out : (j.error === "unknown_action" ? each() : []); });      // a back end from before build 30
  }
  var held = false;
  document.addEventListener("pointerdown", function () { held = true; }, true);
  ["pointerup", "pointercancel"].forEach(function (n) { document.addEventListener(n, function () { held = false; }, true); });
  function drawSoon() { if (held) setTimeout(drawSoon, 150); else render(); }           // not under a finger that is swiping
  /**
   * Looks at one or more screens: [[action, data], …]. An answer from before a change that was made meanwhile would undo it on the
   * screen, so then it is asked for again. quiet: nobody asked for it, so the screen is drawn again only if something is different.
   */
  function look(list, quiet) {
    var at = changes, unsettled = onTheirWay > 0;
    return askAll(list).then(function (out) {
      var late = unsettled || at !== changes, different = false;
      list.forEach(function (x, i) { if (!(late && S[VIEWS[x[0]]]) && take(x[0], out[i])) different = true; });
      if (!quiet || different) drawSoon();
      return late ? lookAgain(list) : out;
    });
  }
  function lookAgain(list) {
    return new Promise(function (go) { setTimeout(go, 600); }).then(function () { return onTheirWay > 0 ? lookAgain(list) : look(list, true); });
  }
  /** Whether a screen was looked at a moment ago and nothing was changed since. */
  function justLooked(action) { var l = lookedAt[action]; return !!l && !!S[VIEWS[action]] && l.changes === changes && Date.now() - l.at < 10000; }
  function dayLooks(role) { return role === "admin" ? [["day"], ["notices"], ["kids", { date: "" }], ["upcoming"]] : [["day"], ["notices"], ["myWork"]]; }
  function never() {}
  /** Once My day is up, the other screens are fetched in one trip, so that they are there when they are opened. */
  function lookAhead() {
    if (S.me && S.me.role === "admin") setTimeout(function () { if (S.me) look([["tasks"], ["kitchen", { week: S.kWeek || "" }], ["shop"], ["people"], ["staff"], ["guests"]], true).catch(never); }, 400);
  }
  function errorText(j) {
    if (!j) return t("no_answer");
    if (j.error === "paused") return t("paused", { n: j.minutes || 15 });
    var known = ["wrong_passphrase", "no_such_admin", "bad_name", "bad_pin", "wrong_pin", "last_admin", "yourself", "bad_title", "no_such_person", "bad_date",
      "store_exists", "item_exists", "no_such_store", "no_such_item", "no_such_row", "bad_week",
      "bad_hours", "week_paid", "bad_time", "bad_rate", "no_such_offer", "no_such_dish", "dish_exists", "empty_menu", "no_such_template",
      "rest_day", "no_such_child", "one_child", "bad_part", "bad_children", "bad_points", "bad_photo", "no_such_prize", "child_exists", "bad_choice", "bad_number", "bad_hebrew_date", "bad_kind", "empty_list", "bad_prep", "bad_store", "bad_amount"];
    if (j.error === "day_off") return t("day_off_err");
    if (/^missing_/.test(j.error || "")) return t("missing");
    return known.indexOf(j.error) > -1 ? t(j.error) : t("failed");
  }

  // ---- starting up
  var waitingDevice = null;  // a kids' board or TV link opened on a device where someone is signed in: ask first
  var waitingKey = null;     // a different person's link opened on a device where someone is signed in: ask before switching
  function takeKeyFromAddress() {
    var d = /^#([bt])=([0-9a-f]{64})$/.exec(location.hash || "");
    if (d) {
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { location.hash = ""; }
      if (store.get("session") && !store.get("device")) waitingDevice = { key: d[2], tv: d[1] === "t" };
      else store.set("device", d[2]);
      return;
    }
    var m = /^#k=([0-9a-f]{64})$/.exec(location.hash || "");
    if (!m) return;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { location.hash = ""; }
    store.del("device");
    if (store.get("key") === m[1]) return;
    if (store.get("session")) waitingKey = m[1];
    else store.set("key", m[1]);
  }
  function askAboutLink() {
    if (waitingDevice) { S.note = ""; S.sheet = { kind: "boardask", key: waitingDevice.key, tv: waitingDevice.tv }; waitingDevice = null; render(); return; }
    if (!waitingKey) return;
    var key = waitingKey; waitingKey = null;
    api("who", { key: key }).then(function (j) {
      if (j.ok && S.me) { S.note = ""; S.sheet = { kind: "switch", key: key, name: j.name }; render(); }
    }).catch(function () {});
  }
  function signedIn(j, key) {
    if (key) store.set("key", key);
    store.set("session", j.session);
    forgetViews();
    S.me = j.me; setLang(j.me.language); store.set("view_me", JSON.stringify(j.me));
    S.pin = ""; S.firstPin = ""; S.note = ""; S.form = {}; S.tab = "day"; S.day = null; S.library = null;
    show("home"); loadDay().then(lookAhead);
  }
  // The opening screen (icon, name, "Building a home for Moshiach") stays up for at least a moment when the app opens.
  var openedAt = Date.now(), SPLASH_MS = 1200, splashDone = false;
  var shownLast = 0;
  function show(screen) {
    var asked = ++shownLast;                // while the opening screen waits, the screen asked for last is the one shown
    if (!splashDone && S.screen === "loading" && screen !== "loading") {
      var wait = openedAt + SPLASH_MS - Date.now();
      if (wait > 0) return setTimeout(function () { if (asked === shownLast) show(screen); }, wait);
    }
    if (screen !== "loading") splashDone = true;
    S.screen = screen; S.busy = false; render();
  }

  function start() {
    S.note = ""; S.pin = ""; S.firstPin = "";
    if (!cfg.backendUrl) return show("offline");
    if (store.get("device")) return startBoard();
    if (!store.get("session") && waitingKey) { store.set("key", waitingKey); waitingKey = null; }   // nobody is signed in after all
    if (store.get("session")) {
      var was = null;
      try { was = JSON.parse(store.get("view_me") || "null"); } catch (e) {}
      if (was && was.id) { S.me = was; setLang(was.language); recallViews(); show("home"); } else was = null;
      var first = [["me"]].concat(dayLooks(was ? was.role : "admin")), at = changes;
      askAll(first).then(function (out) {
        var me = out[0] && out[0].ok ? out[0].me : null;
        if (!me) return was ? toast(t("no_answer")) : show("offline");
        if (was && (was.id !== me.id || was.role !== me.role)) { forgetViews(); was = null; }
        S.me = me; setLang(me.language); store.set("view_me", JSON.stringify(me));
        if (at === changes) first.slice(1).forEach(function (x, n) { take(x[0], out[n + 1]); });
        if (S.screen === "home") drawSoon(); else show("home");
        if (at !== changes || (!S.work && me.role === "member")) loadDay();
        askAboutLink(); lookAhead();
      }).catch(function (e) { if (e.message === "signed_out") return; if (was) toast(t("no_answer")); else show("offline"); });
      return;
    }
    var key = store.get("key");
    if (key) {
      api("who", { key: key }).then(function (j) {
        if (j.ok) { S.who = j; if (!store.get("lang")) setLang(j.language); show("pin"); }
        else if (j.error === "bad_key") { store.del("key"); S.note = "link_off"; show("closed"); }
        else show("offline");
      }).catch(function () { show("offline"); });
      return;
    }
    fetch(cfg.backendUrl).then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) return show("offline");
        if (!(Number(j.build) >= 6)) { S.note = "old_script"; return show("closed"); }   // the Sheet's script is older than these screens
        show(j.needsSetup ? "setup" : "closed");
      })
      .catch(function () { show("offline"); });
  }

  // ---- the door
  function langToggle() {
    return el("button", { class: "link-btn push-down", type: "button", text: S.lang === "es" ? "English" : "Español", click: function () { setLang(S.lang === "es" ? "en" : "es"); render(); } });
  }
  function doorClosed() {
    return el("div", { class: "door" },
      el("h1", { text: t("app") }),
      el("div", { class: "tag", text: t(S.note === "link_off" || S.note === "old_script" ? S.note : "private_link") }),
      // The app added to a phone's home screen keeps its own sign-in, apart from the browser's: a private link is pasted in here.
      S.note === "old_script" ? null : el("form", { class: "paste", submit: function (e) {
        e.preventDefault();
        var m = /#k=([0-9a-f]{64})/.exec(document.getElementById("paste-link").value || "");
        if (!m) { S.note = "link_off"; return show("closed"); }
        store.set("key", m[1]); store.del("session"); S.note = ""; show("loading"); start();
      } },
        el("label", { for: "paste-link", text: t("paste_link") }),
        el("input", { id: "paste-link", type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false" }),
        el("button", { class: "btn main-action wide", type: "submit", text: t("continue") })),
      S.note === "old_script" ? null : el("button", { class: "link-btn", type: "button", text: t("lost_link"), click: function () { S.form = {}; S.note = ""; show("lost"); } }),
      langToggle());
  }
  // An admin who has lost their link gets a fresh one with their name and the passphrase, then chooses a PIN.
  function doorLost() {
    var f = S.form;
    function field(id, label, type, extra) {
      var input = el("input", Object.assign({ id: id, type: type, value: f[id] || "", autocomplete: "off", input: function (e) { f[id] = e.target.value; } }, extra || {}));
      return [el("label", { for: id, text: label }), input];
    }
    return el("form", { class: "door", submit: function (e) {
      e.preventDefault();
      if (S.busy) return;
      S.busy = true; S.note = ""; render();
      api("recover", { passphrase: f.pass || "", name: f.name || "" })
        .then(function (j) {
          if (!j.ok) { S.note = errorText(j); return show("lost"); }
          store.set("key", j.key); store.del("session"); S.form = {}; show("loading"); start();
        })
        .catch(function () { S.note = t("no_answer"); show("lost"); });
    } },
      el("div", null, el("div", { class: "eyebrow", text: t("lost_link") }), el("h1", { text: t("app") })),
      el("div", { class: "card" },
        field("name", t("name"), "text", { maxlength: "40" }),
        field("pass", t("passphrase"), "password")),
      el("div", { class: "note", role: "status", text: S.note }),
      el("button", { class: "btn main-action wide", type: "submit", disabled: S.busy, text: t("continue") }),
      el("button", { class: "link-btn", type: "button", text: t("back"), click: function () { S.form = {}; S.note = ""; show("closed"); } }));
  }
  function doorOffline() {
    return el("div", { class: "door" },
      el("h1", { text: t("app") }),
      el("div", { class: "tag", text: t("no_answer") }),
      el("button", { class: "btn main-action", type: "button", text: t("retry"), click: function () { show("loading"); start(); } }),
      langToggle());
  }
  function doorSetup() {
    var f = S.form;
    function field(id, label, type, extra) {
      var input = el("input", Object.assign({ id: id, type: type, value: f[id] || "", autocomplete: "off", input: function (e) { f[id] = e.target.value; } }, extra || {}));
      return [el("label", { for: id, text: label }), input];
    }
    return el("form", { class: "door", submit: function (e) {
      e.preventDefault();
      if (S.busy) return;
      S.busy = true; S.note = ""; render();
      api("bootstrap", { passphrase: f.pass || "", name: f.name || "", pin: f.pin || "", language: S.lang })
        .then(function (j) { if (j.ok) signedIn(j, j.key); else { S.note = errorText(j); show("setup"); } })
        .catch(function () { S.note = t("no_answer"); show("setup"); });
    } },
      el("div", null, el("div", { class: "eyebrow", text: t("first_admin") }), el("h1", { text: t("app") })),
      el("div", { class: "card" },
        field("name", t("name"), "text", { maxlength: "40" }),
        field("pass", t("passphrase"), "password"),
        field("pin", t("pin4"), "password", { inputmode: "numeric", maxlength: "4", pattern: "[0-9]{4}" })),
      el("div", { class: "note", role: "status", text: S.note }),
      el("button", { class: "btn main-action wide", type: "submit", disabled: S.busy, text: t("start") }),
      langToggle());
  }
  function doorPin() {
    var choosing = !S.who.hasPin;
    var label = choosing ? (S.firstPin ? t("again") : t("choose_pin")) : t("enter_pin");
    function press(d) {
      if (S.busy || S.pin.length >= 4) return;
      S.pin += d; S.note = "";
      if (S.pin.length < 4) return render();
      if (choosing && !S.firstPin) { S.firstPin = S.pin; S.pin = ""; return render(); }
      if (choosing && S.pin !== S.firstPin) { S.pin = ""; S.firstPin = ""; S.note = t("not_same"); return render(); }
      S.busy = true; render();
      var key = store.get("key");
      api(choosing ? "setpin" : "signin", { key: key, pin: S.pin }).then(function (j) {
        if (j.ok) return signedIn(j);
        if (j.error === "bad_key") { store.del("key"); S.note = "link_off"; return show("closed"); }
        if (j.error === "has_pin" || j.error === "no_pin") return start();
        S.pin = ""; S.firstPin = ""; S.note = errorText(j); show("pin");
      }).catch(function () { S.pin = ""; S.note = t("no_answer"); show("pin"); });
    }
    var dots = el("div", { class: "dots", role: "img", "aria-label": t("digits_entered", { n: S.pin.length }) });
    for (var i = 0; i < 4; i++) dots.appendChild(el("span", { class: i < S.pin.length ? "on" : "" }));
    var pad = el("div", { class: "pad" });
    ["1", "2", "3", "4", "5", "6", "7", "8", "9"].forEach(function (d) { pad.appendChild(el("button", { type: "button", text: d, disabled: S.busy, click: function () { press(d); } })); });
    pad.appendChild(el("button", { type: "button", class: "blank", tabindex: "-1", "aria-hidden": "true", disabled: true }));
    pad.appendChild(el("button", { type: "button", text: "0", disabled: S.busy, click: function () { press("0"); } }));
    pad.appendChild(el("button", { type: "button", "aria-label": t("delete_digit"), disabled: S.busy, click: function () { S.pin = S.pin.slice(0, -1); render(); } }, icon(ICONS.back, 26)));
    return el("div", { class: "door" },
      el("div", null, el("div", { class: "eyebrow", text: label }), el("h1", { text: t("hi", { name: S.who.name }) })),
      dots,
      el("div", { class: "note", role: "status", text: S.note }),
      pad,
      langToggle());
  }

  // ---- inside
  function header(eyebrow, title, quiet) {
    return el("header", { class: "head" }, dayButton(),
      el("div", { class: "head-text" }, el("div", { class: "eyebrow" + (quiet ? " quiet" : ""), text: eyebrow }), el("h1", { text: title })),
      el("div", { class: "head-end" }, el("button", { class: "avatar", type: "button", "aria-label": t("account"), text: (S.me.name || "?").charAt(0).toUpperCase(), click: openAccount })));
  }
  // The account panel also shows which build of the Sheet's script is answering.
  function openAccount() {
    S.sheet = { kind: "account" }; render();
    fetch(cfg.backendUrl).then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.build) { S.scriptBuild = String(j.build).slice(0, 12); if (S.sheet && S.sheet.kind === "account") render(); } })
      .catch(function () {});
  }
  function greeting() {
    var h = new Date().getHours();
    return t(h < 12 ? "morning" : (h < 18 ? "afternoon" : "evening"), { name: S.me.name });
  }
  function loadDay() {
    if (!S.me) return Promise.resolve();
    if (S.me.role === "admin") S.kidsDate = "";
    return look(dayLooks(S.me.role)).catch(never);
  }
  function isBlue(area) { return area === "Bays Chabad"; }
  function niceDate(iso, opts) {
    var p = iso.split("-");
    if (opts && opts.weekday && opts.day && !opts.month) return niceDate(iso, { weekday: opts.weekday }) + " " + Number(p[2]);   // "Friday 18", not "18 Friday"
    var text = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(S.lang === "es" ? "es" : "en-US", Object.assign({ timeZone: "UTC" }, opts));
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  // The Hebrew date beside the English one, as "6 Teves" (owner, December 16, 2026). The day is the one that began the evening before.
  var HEB = { Tishri: "Tishrei", Heshvan: "Cheshvan", Tevet: "Teves", Nisan: "Nissan", Tamuz: "Tammuz" };
  function hebDate(iso) {
    try {
      var p = iso.split("-"), day = "", month = "";
      new Intl.DateTimeFormat("en-u-ca-hebrew", { day: "numeric", month: "long", timeZone: "UTC" }).formatToParts(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])))
        .forEach(function (x) { if (x.type === "day") day = x.value; if (x.type === "month") month = x.value; });
      return day && month && !/^\d+$/.test(month) ? day + " " + (HEB[month] || month) : "";
    } catch (e) { return ""; }
  }
  function withHeb(text, iso) { var h = hebDate(iso); return h ? text + " · " + h : text; }
  // A small colored square with a picture in it. The color says the category (tasks green, kitchen orange, shopping blue, children
  // purple); the picture is chosen from the words of the item itself (owner, January 1, 2027).
  function tile(d, cat) { return el("span", { class: "itile" + (cat ? " " + cat : "") }, icon(d, 22)); }
  var TASK_ICONS = [[/defrost|descongel|freez|congel/, "snow"], [/cut |chop|shape|slice|peel|cortar|formar|pelar/, "knife"], [/\b(car|cars|van|oil)\b|carro|aceite del/, "car"],
    [/message|chat|call|email|text |llamar|mensaje/, "chat"], [/menu|confirm|plan|schedule|appointment|cita/, "cal"], [/laundry|fold|iron|ropa|lavander|doblar|planchar/, "shirt"],
    [/trash|garbage|recycl|basura/, "trash"], [/\bbeds?\b|linen|sheets|cama|s\u00e1banas/, "bed"], [/bath|toilet|shower|ba\u00f1o|inodoro|ducha/, "bath"],
    [/window|door|chandelier|mirror|glass|ventana|puerta|espejo|candelabro/, "sparkle"], [/shop|buy|order|groceries|comprar|compras/, "cart"],
    [/cook|bake|supper|lunch|snack|fruit|food|dish|cocinar|cena|almuerzo|merienda|fruta/, "fork"], [/clean|mop|sweep|vacuum|wash|wipe|dust|tidy|limpiar|trapear|barrer|aspirar|lavar|sacudir|ordenar/, "broom"]];
  function taskIcon(x) {
    var words = String(x.title || x.titleEn || "").toLowerCase();
    for (var i = 0; i < TASK_ICONS.length; i++) if (TASK_ICONS[i][0].test(words)) return ICONS[TASK_ICONS[i][1]];
    return ICONS[{ Menu: "fork", Laundry: "shirt", Cleaning: "broom", Shopping: "cart", Outreach: "chat" }[x.category] || "tasks"];
  }
  var DISH_ICONS = [[/burger|hamburg/, "burger"], [/fish|salmon|tilapia|tuna|flounder|sushi|poke|lox/, "fish"], [/soup|meatball|spaghetti|pasta|lasagna|taco|pie|oatmeal|yogurt|cereal|cheerios|chex/, "bowl"],
    [/schnitzel|chicken|pita|toast|pancake|wrap|pizza|bread|challah|muffin/, "bread"], [/cookie|chip|popcorn|pretzel|straw|raisin|nuts|drizzil|snack/, "cookie"],
    [/mango|berr|orange|tangerine|banana|honeydew|apple|pear|fruit|melon|grape/, "apple"], [/broccoli|salad|potato|corn|rice|quinoa|bean|carrot|cucumber|vegetable|pepper/, "leaf"]];
  function dishIcon(d) {
    var words = String((d && d.name) || "").toLowerCase();
    for (var i = 0; i < DISH_ICONS.length; i++) if (DISH_ICONS[i][0].test(words)) return ICONS[DISH_ICONS[i][1]];
    return ICONS[{ fruit: "apple", snack: "cookie", side: "leaf", salad: "leaf", soup: "bowl", dessert: "cookie" }[d && d.course] || "fork"];
  }
  var ITEM_ICONS = { "Produce": "apple", "Dairy and eggs": "milk", "Meat and fish": "fish", "Bread and wraps": "bread", "Snacks": "cookie", "Pantry": "jar", "Baking": "jar", "Spices": "jar",
    "Sauces and condiments": "jar", "Coffee and tea": "cup", "Drinks": "cup", "Frozen": "snow", "Paper and plastic": "box", "Household": "broom", "Alcohol": "cup" };
  function itemIcon(x) {
    var known = x && x.category === undefined && x.id && S.shop ? (S.shop.items.filter(function (i) { return i.id === x.id; })[0] || x) : x;
    return ICONS[ITEM_ICONS[known && known.category] || "cart"];
  }
  // How much of today is done: a ring with the count in it. It is also the way to My day from every screen (owner, January 1, 2027).
  function ring(done, all) {
    var ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), round = 2 * Math.PI * 27;
    function add(tag, attrs, text) { var n = document.createElementNS(ns, tag); Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (text) n.textContent = text; svg.appendChild(n); }
    [["aria-hidden", "true"], ["width", 52], ["height", 52], ["viewBox", "0 0 64 64"], ["class", "ring"]].forEach(function (a) { svg.setAttribute(a[0], a[1]); });
    add("circle", { cx: 32, cy: 32, r: 27, fill: "none", "stroke-width": 7, class: "ring-bed" });
    if (all && done) add("circle", { cx: 32, cy: 32, r: 27, fill: "none", "stroke-width": 7, "stroke-linecap": "round", class: "ring-on", "stroke-dasharray": (round * done / all).toFixed(1) + " " + round.toFixed(1), transform: "rotate(-90 32 32)" });
    add("text", { x: 32, y: 38, "text-anchor": "middle", class: "ring-text" }, all ? done + "/" + all : "");
    return svg;
  }
  function dayButton() {
    var mine = S.day ? S.day.tasks.filter(function (x) { return !x.list && x.date === S.day.today; }) : [];
    var done = mine.filter(function (x) { return x.status === "done"; }).length;
    return el("div", { class: "day-nav" },
      el("button", { class: "day-btn", type: "button", "aria-label": t("my_day"), "aria-current": S.tab === "day" ? "page" : false, click: function () { goTab("day"); } }, ring(done, mine.length)));
  }
  function checkCircle(done) {
    return el("span", { class: "circle" + (done ? " on" : "") }, done ? icon(["M5 12l4 4 10-10"], 14) : null);
  }
  // What is ticked leaves My day (owner, December 29, 2026): it shows its tick for a moment, then waits in the closed Done card
  // under the tasks, where it can be unticked. A routine comes back by itself on its next day.
  var doneOpen = false;
  function leftDay(task) { return task.status === "done" && !(task.fresh && Date.now() - task.fresh < 700); }
  function setDone(task, done) {
    task.status = done ? "done" : "open";
    task.fresh = done ? Date.now() : 0;
    if (done) setTimeout(function () { if (S.screen === "home" && S.tab === "day" && !S.sheet && task.status === "done") render(); }, 750);
    render();                                                            // show it at once, then tell the back end
    api("done", { id: task.id, done: done }).then(function (j) { if (!j.ok) loadDay(); }).catch(function () { loadDay(); });
  }
  function taskRow(task, withCategory) {
    var done = task.status === "done";
    var missed = task.status === "not done";
    var give = S.me.role === "admin" && task.status === "open" ? function () { S.note = ""; S.form = { mode: "today" }; S.sheet = { kind: "send", task: task }; render(); } : null;
    var row = el("div", { class: "row task" + (done ? " is-done" : "") + (missed ? " is-missed" : "") + (give ? " swipe-top" : "") },
      tile(taskIcon(task)),
      el("div", { class: "grow" }, el("div", { class: "title", text: task.title }),
        task.dish ? el("div", { class: "small quiet", text: forMeal(task.dish, task.date) }) : null,
        productsOf(task),
        (task.steps || []).length ? el("ul", { class: "steps" }, task.steps.map(function (x) { return el("li", { text: x }); })) : null),
      task.urgency === "urgent" ? el("span", { class: "tag", text: t("urgent") }) : null,
      (task.setups || []).length ? el("button", { class: "tick", type: "button", "aria-label": t("see_setup", { title: task.title }), click: function () { showSetups(task); } }, icon(["M4 8h3l2-3h6l2 3h3v11H4z", "M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"], 20)) : null,
      withCategory ? el("span", { class: "small quiet", text: t("cat_" + task.category) }) : null,
      give ? el("button", { class: "tick", type: "button", "aria-label": t("send_label", { title: task.title }), click: give }, icon(["M4 12h14", "M13 6l6 6-6 6"], 20)) : null,
      el("button", { class: "tick", type: "button", "aria-label": t(done ? "mark_not_done" : "mark_done", { title: task.title }), click: function () { setDone(task, !done); } }, checkCircle(done)));
    // An admin swipes an open task to the left to give it to someone else (owner, December 29, 2026): the same panel as the arrow.
    return give ? swipeBox(row, "", null, { go: give, icon: icon(ICONS.people, 18), text: t("swipe_give") }) : row;
  }
  // Which meal a preparation is for: "Supper, Tuesday: Schnitzel".
  function forMeal(d, date) { return mealName(d.meal) + (d.date === date ? "" : ", " + niceDate(d.date, { weekday: "long" })) + ": " + d.name; }
  // The products a task is about: with their names when the task is a list of them, by their picture alone when its words name them.
  function productsOf(task) {
    var list = (task.products || []).filter(function (x) { return !task.dish || picOf(x); });
    return list.length ? el("div", { class: "goods" }, list.map(function (x) { return el("span", { class: "good" }, pic(x), task.dish ? null : el("span", { text: x.name })); })) : null;
  }
  // My day is a person's own tasks (owner, December 27, 2026). What an admin left undone themselves is still asked about at the top;
  // what other people left undone waits under the admin's tasks, closed until it is tapped.
  var othersOpen = false;
  function notDoneRow(item) {
    function choose(choice) {
      S.day.notDone = S.day.notDone.filter(function (x) { return x !== item; }); render();
      api("decide", { id: item.id, choice: choice }).then(loadDay).catch(loadDay);
    }
    return el("div", { class: "row wrap" + (isBlue(item.area) ? " blue" : "") },
      tile(taskIcon(item)),
      el("div", { class: "grow" }, el("div", { class: "title", text: item.title }), el("div", { class: "small quiet", text: item.who + " · " + withHeb(niceDate(item.date, { weekday: "long" }), item.date) })),
      item.task && !isMine(item) ? bellFor(item.task, item.title, item.owner, item.who) : null,
      el("div", { class: "btn-row" },
        el("button", { class: "btn small-btn" + (item.suggest === "tomorrow" ? " main-action" : ""), type: "button", text: t("tomorrow"), click: function () { choose("tomorrow"); } }),
        el("button", { class: "btn small-btn" + (item.suggest === "week" ? " main-action" : ""), type: "button", text: t("next_week"), click: function () { choose("week"); } })));
  }
  function isMine(item) { return item.who === S.me.name; }
  function notDoneCard() {
    var list = ((S.day && S.day.notDone) || []).filter(isMine);
    if (!list.length) return null;
    return el("section", { class: "card attention span" }, el("div", { class: "card-top" }, el("h2", { text: t("not_done") }), el("span", { class: "chip", text: String(list.length) })),
      list.map(notDoneRow));
  }
  function othersCard() {
    var list = ((S.day && S.day.notDone) || []).filter(function (x) { return !isMine(x); });
    if (!list.length) return null;
    return el("section", { class: "card others span" },
      el("button", { class: "card-top fold", type: "button", "aria-expanded": String(othersOpen), click: function () { othersOpen = !othersOpen; render(); } },
        el("span", { class: "fold-title", text: t("not_done_others") }),
        el("span", { class: "fold-end" }, el("span", { class: "chip", text: String(list.length) }), icon([othersOpen ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"], 20))),
      othersOpen ? list.map(notDoneRow) : null);
  }
  // Rooms (owner, December 16, 2026): inside a category, tasks are divided by room. A person reading Spanish gets the usual rooms in Spanish.
  var ROOMS_ES = { "living room": "Sala", "kitchen": "Cocina", "dining room": "Comedor", "bathroom": "Baño", "bedroom": "Dormitorio", "master bedroom": "Dormitorio principal",
    "basement": "Sótano", "playroom": "Cuarto de juegos", "office": "Oficina", "laundry room": "Lavandería", "garage": "Garaje", "backyard": "Patio", "porch": "Porche",
    "hallway": "Pasillo", "entrance": "Entrada", "guest room": "Cuarto de huéspedes", "kids' room": "Cuarto de los niños", "attic": "Ático", "stairs": "Escaleras", "upstairs": "Arriba", "downstairs": "Abajo" };
  // The house's floors and rooms come from the Rooms tab, in its order (owner, December 20, 2026): a floor first, then its rooms.
  function house() { return (S.library && S.library.rooms) || (S.day && S.day.rooms) || []; }
  function roomAt(room) {
    var key = String(room).toLowerCase(), list = house();
    for (var i = 0; i < list.length; i++) if (list[i].name.toLowerCase() === key) return i;
    return -1;
  }
  function roomName(room) {
    var i = roomAt(room);
    if (i > -1) return S.lang === "es" && house()[i].es ? house()[i].es : house()[i].name;
    return S.lang === "es" ? (ROOMS_ES[String(room).toLowerCase()] || room) : room;
  }
  function byRoom(list, row) {
    var rooms = [];
    list.forEach(function (x) { var r = x.room || ""; if (rooms.indexOf(r) < 0) rooms.push(r); });
    if (rooms.length === 1 && rooms[0] === "") return list.map(row);
    rooms.sort(function (a, b) {
      var i = roomAt(a), j = roomAt(b);
      return (a === "") - (b === "") || (i < 0) - (j < 0) || (i - j) || a.localeCompare(b);
    });
    return rooms.map(function (r) {
      return [el("div", { class: "room", text: r ? roomName(r) : t("no_room") }), list.filter(function (x) { return (x.room || "") === r; }).map(row)];
    });
  }
  function byCategory(list, today) {
    var groups = [], byKey = {};
    list.forEach(function (x) {
      var key = x.area + "|" + x.category;
      if (!byKey[key]) { byKey[key] = { area: x.area, category: x.category, tasks: [] }; groups.push(byKey[key]); }
      byKey[key].tasks.push(x);
    });
    groups.sort(function (g, h) { return (AREAS.indexOf(g.area) - AREAS.indexOf(h.area)) || (CATEGORIES.indexOf(g.category) - CATEGORIES.indexOf(h.category)); });
    return groups.map(function (g) {
      var n = g.tasks.filter(function (x) { return x.status === "done"; }).length;
      var rows = today ? g.tasks.filter(function (x) { return !leftDay(x); }) : g.tasks;
      return !rows.length ? null : el("section", { class: "card" + (isBlue(g.area) ? " blue" : "") },
        el("div", { class: "card-top" }, el("h2", { text: t("cat_" + g.category) }), el("span", { class: "chip", text: n + " / " + g.tasks.length })),
        byRoom(rows.slice().sort(function (a, b) { return (b.urgency === "urgent") - (a.urgency === "urgent"); }), function (x) { return taskRow(x, false); }));
    });
  }
  function sectionHead(key) { return el("h2", { class: "section-head span", text: t(key) }); }
  // Routines repeat and belong to a day. Tasks are done once: those with no date stay on the list until ticked.
  function todayCards() {
    var dated = S.day.tasks.filter(function (x) { return !x.list && x.date === S.day.today; });
    var routines = dated.filter(function (x) { return x.kind !== "task"; });
    var tasks = dated.filter(function (x) { return x.kind === "task"; }).concat(S.day.tasks.filter(function (x) { return x.list; }));
    if (!routines.length && !tasks.length) return [el("section", { class: "card" }, el("div", { class: "card-top" }, el("h2", { text: t("today") }), el("span", { class: "chip", text: "0" })), el("div", { class: "row quiet", text: t("nothing") }))];
    var parts = [];
    if (dated.length) {
      var done = dated.filter(function (x) { return x.status === "done"; }).length;
      parts.push(el("div", { class: "progress span" },
        el("div", { class: "small strong", text: t("done_of", { a: done, b: dated.length }) }),
        el("div", { class: "bar" }, el("div", { class: "bar-in", "data-width": String(Math.round(done / dated.length * 100)) }))));
    }
    var still = function (x) { return !leftDay(x); };
    if (routines.some(still)) parts.push(sectionHead("routines"), byCategory(routines, true));
    if (tasks.some(still)) parts.push(sectionHead("tasks"), byCategory(tasks, true));
    parts.push(doneCard(routines.concat(tasks).filter(leftDay)));
    return parts;
  }
  function doneCard(list) {
    if (!list.length) return null;
    return el("section", { class: "card done-fold span" },
      el("button", { class: "card-top fold", type: "button", "aria-expanded": String(doneOpen), click: function () { doneOpen = !doneOpen; render(); } },
        el("span", { class: "fold-title", text: t("done_fold") }),
        el("span", { class: "fold-end" }, el("span", { class: "chip", text: String(list.length) }), icon([doneOpen ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"], 20))),
      doneOpen ? list.map(function (x) { return taskRow(x, true); }) : null);
  }
  function weekCards() {
    var list = S.day.tasks.filter(function (x) { return x.list; });
    var chosen = S.day.days.some(function (d) { return d.date === S.weekDay; }) ? S.weekDay : (S.day.days.some(function (d) { return d.date === S.day.today; }) ? S.day.today : (S.day.days[0] || {}).date);
    var strip = el("div", { class: "week-strip span" }, S.day.days.map(function (d) {
      var any = S.day.tasks.some(function (x) { return !x.list && x.date === d.date && x.status !== "done"; });
      return el("button", { type: "button", "aria-pressed": String(d.date === chosen), "aria-label": niceDate(d.date, { weekday: "long", day: "numeric" }), click: function () { S.weekDay = d.date; render(); } },
        el("span", { class: "wd", text: niceDate(d.date, { weekday: "narrow" }) }), el("span", { class: "dn", text: String(+d.date.slice(8)) }), el("span", { class: "dot" + (any ? " on" : "") }));
    }));
    return [strip, S.day.days.filter(function (d) { return d.date === chosen; }).map(function (d) {
      var mine = S.day.tasks.filter(function (x) { return !x.list && x.date === d.date; });
      var today = d.date === S.day.today;
      return el("section", { class: "card" + (today ? " is-today" : "") },
        el("div", { class: "card-top" }, el("h2", null, niceDate(d.date, { weekday: "long", day: "numeric" }), el("span", { class: "heb", text: hebDate(d.date) })),
          d.off ? el("span", { class: "tag", text: t(d.off) }) : el("span", { class: "chip", text: String(mine.length) })),
        mine.map(function (x) { return taskRow(x, true); }));
    }), list.length ? [sectionHead("tasks"), byCategory(list)] : null];
  }
  // Today's meals and tomorrow's supper, for whoever has the menu, and the week's menu when it still waits for a yes (owner, December 29, 2026).
  function menuCard() {
    var v = S.day && S.day.menu;
    if (!v || (!v.today.length && !v.tomorrow.length && !v.ask)) return null;
    var lines = function (list) {
      return MEALS.filter(function (m) { return list.some(function (x) { return x.meal === m; }); }).map(function (m) {
        var mine = byCourse(list.filter(function (x) { return x.meal === m; }));
        return el("div", { class: "row meal" }, el("div", { class: "grow" }, el("div", { class: "small quiet", text: mealName(m) }), el("div", { class: "title", text: mine.map(named).join(", ") })));
      });
    };
    return el("section", { class: "card span" + (v.ask ? " attention" : "") },
      el("div", { class: "card-top" }, el("h2", { text: t(v.today.length || v.tomorrow.length ? "on_the_menu" : "menu") })),
      lines(v.today),
      v.tomorrow.length ? [el("div", { class: "room", text: t("tomorrow") }), lines(v.tomorrow)] : null,
      v.ask ? el("button", { class: "btn main-action wide", type: "button", text: t(v.askNext ? "confirm_next_week" : "confirm_this_week"), click: function () { S.kTab = "menu"; S.kWeek = v.ask; goTab("kitchen"); } }) : null);
  }
  function dayScreen() {
    var date = S.day ? withHeb(niceDate(S.day.today, { weekday: "long", month: "long", day: "numeric" }), S.day.today) : "";
    function seg(id, label) { return el("button", { type: "button", "aria-pressed": String(S.span === id), text: label, click: function () { S.span = id; render(); } }); }
    return [
      header(date, greeting(), true),
      el("main", { class: "main" + (S.me.role === "admin" ? " with-nav" : "") },
        pinLines(),
        el("div", { class: "seg" }, seg("today", t("today")), seg("week", t("this_week"))),
        S.me.role === "member" ? offersCard() : null,
        S.span === "today" ? menuCard() : null,
        S.span === "today" ? starsCard() : null,
        S.span === "today" ? upcomingCard() : null,
        S.day ? notDoneCard() : null,
        S.day ? (S.span === "today" ? todayCards() : weekCards()) : null,
        S.day ? othersCard() : null,
        staffWork())
    ];
  }

  // ---- notices (owner, December 29, 2026; build 45): an admin tells a person about a task, or pins a word to the top of their day.
  // Sending a word to anyone, and what is out: under More since build 49 (the bell left the top of the screens).
  function openNotices() { S.note = ""; S.form = { to: "", text: "" }; S.sheet = { kind: "notify" }; render(); look([["notices"]], true).catch(never); }
  function bellFor(id, title, owner, name) {
    return el("button", { class: "tick bell-row", type: "button", "aria-label": t("notify_named", { name: name, title: title }), click: function () {
      S.note = ""; S.form = { to: owner, text: "" }; S.sheet = { kind: "notify", task: id, title: title, name: name }; render(); look([["notices"]], true).catch(never);
    } }, icon(ICONS.bell, 20));
  }
  /** The person has seen a notice, or has done what it asks: it leaves the screen at once. */
  function answerNotice(n, done) {
    S.notices.mine = S.notices.mine.filter(function (x) { return done && n.row ? x.row !== n.row : x.id !== n.id; });
    if (done && n.row && S.day) S.day.tasks.forEach(function (x) { if (x.id === n.row) x.status = "done"; });
    render();
    (done && n.row ? api("done", { id: n.row, done: true }) : api("noticeSeen", { id: n.id })).then(function (j) { if (!j.ok) loadDay(); }).catch(function () { loadDay(); });
  }
  function pinLines() {
    var list = ((S.notices && S.notices.mine) || []).filter(function (n) { return n.kind === "pin"; });
    return list.length ? el("div", { class: "pins span" }, list.map(function (n) {
      var words = [n.title, n.text].filter(String).join(": ");
      return el("div", { class: "pin" }, icon(ICONS.pin, 17), el("span", { class: "grow", text: words }),
        el("button", { class: "tick", type: "button", "aria-label": t("mark_done", { title: words }), click: function () { answerNotice(n, true); } }, checkCircle(false)));
    })) : null;
  }
  // A notice comes up over whatever screen the person is on, and stays until it is tapped. It is kept outside the drawn screen, so that a redraw does not make it jump.
  var noteBox = el("div", { class: "notices", "aria-live": "assertive" }), noteShown = "";
  document.body.appendChild(noteBox);
  function drawNotices() {
    var list = S.screen === "home" && S.me && S.notices ? S.notices.mine.filter(function (n) { return n.kind === "notify"; }).slice(0, 3) : [];
    var key = JSON.stringify([S.lang, list]);
    if (key === noteShown) return;
    noteShown = key; noteBox.textContent = "";
    list.forEach(function (n) {
      noteBox.appendChild(el("div", { class: "notice", role: "group", "aria-label": t("notification") },
        el("div", { class: "notice-top" }, icon(ICONS.bell, 20), el("span", { text: n.from || t("app") })),
        n.title ? el("div", { class: "notice-title", text: n.title }) : null,
        n.text ? el("div", { class: n.title ? "notice-text" : "notice-title", text: n.text }) : null,
        el("div", { class: "btn-row" },
          el("button", { class: "btn small-btn" + (n.row ? "" : " main-action"), type: "button", text: t("got_it"), click: function () { answerNotice(n, false); } }),
          n.row ? el("button", { class: "btn small-btn main-action", type: "button", text: t("its_done"), click: function () { answerNotice(n, true); } }) : null)));
    });
  }
  function noticeWhen(at) {
    var p = /^(\d{4}-\d\d-\d\d) (\d\d):(\d\d)$/.exec(at || "");
    if (!p) return "";
    if (S.notices && p[1] !== S.notices.today) return niceDate(p[1], { month: "short", day: "numeric" });
    return (+p[2] % 12 || 12) + ":" + p[3] + (+p[2] < 12 ? " am" : " pm");
  }
  // While the app is open it looks for new notices every 45 seconds, and at once when it is brought back to the front.
  function lookForNotices(list) { if (S.screen === "home" && S.me && document.visibilityState === "visible" && !S.sheet && rec.state !== "recording") look(list, true).catch(never); }
  setInterval(function () { lookForNotices([["notices"]]); }, 45000);
  document.addEventListener("visibilitychange", function () {
    if (S.me) lookForNotices(lookedAt.day && Date.now() - lookedAt.day.at > 60000 ? dayLooks(S.me.role) : [["notices"]]);
  });
  function notifyBody(sh) {
    var nf = S.form, folk = ((S.library && S.library.people) || (S.day && S.day.people) || []), sent = ((S.notices && S.notices.sent) || []).filter(function (n) { return !sh.task || n.task === sh.task; });
    var ready = nf.to && (sh.task || (nf.text || "").trim());
    var send = function (kind) {
      if (S.busy) return;
      var name = sh.name || (folk.filter(function (x) { return x.id === nf.to; })[0] || {}).name || "";
      S.busy = true; S.note = ""; render();
      api("notify", { to: nf.to, kind: kind, task: sh.task || "", text: nf.text || "" }).then(function (j) {
        S.busy = false;
        if (!j.ok) { S.note = errorText(j); return render(); }
        S.notices = j;
        if (S.sheet === sh && sh.task) { S.sheet = null; S.form = {}; } else if (S.sheet === sh) S.form = { to: nf.to, text: "" };
        render(); toast(t(kind === "pin" ? "pinned_for" : "sent_to", { name: name }));
      }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
    };
    return [
      el("h2", { text: sh.task ? sh.title : t("notifications") }),
      sh.task ? el("div", { class: "small quiet", text: sh.name }) : pills(folk.map(function (x) { return [x.id, x.name]; }), nf.to, function (id) { nf.to = id; render(); }),
      el("input", { id: "notice-text", type: "text", maxlength: "200", autocomplete: "off", "aria-label": t("message"), placeholder: t("message"), value: nf.text || "", input: function (e) {
        var had = !!(nf.text || "").trim(); nf.text = e.target.value; if (!sh.task && had !== !!nf.text.trim()) render();
      } }),
      el("div", { class: "note", role: "status", text: S.note }),
      el("div", { class: "btn-row" },
        el("button", { class: "btn", type: "button", disabled: S.busy || !ready, click: function () { send("pin"); } }, icon(ICONS.pin, 18), el("span", { text: t("pin_on_top") })),
        el("button", { class: "btn main-action", type: "button", disabled: S.busy || !ready || nf.to === S.me.id, click: function () { send("notify"); } }, icon(ICONS.bell, 18), el("span", { text: t("notify") }))),
      sent.length ? el("div", { class: "sent" }, sent.map(function (n) {
        var words = [n.title, n.text].filter(String).join(": ");
        return el("div", { class: "row" }, icon(ICONS[n.kind === "pin" ? "pin" : "bell"], 17),
          el("div", { class: "grow" }, el("div", { class: "side", text: sh.task ? n.text || n.name : words }), el("div", { class: "small quiet", text: [sh.task && !n.text ? "" : n.name, noticeWhen(n.at), n.seen ? t("seen_at", { at: noticeWhen(n.seen) }) : t("not_seen")].filter(String).join(" · ") })),
          el("button", { class: "tick", type: "button", "aria-label": t("remove_item", { item: words }), click: function () {
            S.notices.sent = S.notices.sent.filter(function (x) { return x !== n; }); render();
            api("noticeOff", { id: n.id }).then(function (j) { if (j.ok) { S.notices = j; render(); } }).catch(never);
          } }, icon(["M6 6l12 12", "M18 6L6 18"], 18)));
      })) : null,
      el("button", { class: "btn wide", type: "button", text: t("close"), click: closeSheet })
    ];
  }

  // ---- the task library (admins)
  var AREAS = ["Home", "Family", "Bays Chabad"];
  var CATEGORIES = ["Cleaning", "Organization", "Maintenance", "Fixing", "Upgrade", "Appointment", "Gift", "Event", "Guests", "Outreach", "Menu", "Shopping"];
  var FREQUENCIES = ["daily", "weekly", "monthly", "quarterly", "yearly", "one-time"];
  // Categories sit in groups: each belongs to an area (owner, December 16, 2026). The area can still be changed on a task.
  var GROUPS = { "Home": ["Cleaning", "Organization", "Maintenance", "Fixing", "Upgrade"], "Family": ["Menu", "Shopping", "Appointment", "Gift"], "Bays Chabad": ["Guests", "Event", "Outreach"] };
  var AREA_OF = {};
  Object.keys(GROUPS).forEach(function (area) { GROUPS[area].forEach(function (c) { AREA_OF[c] = area; }); });
  var CUSTOM = /^every (\d{1,2}) (days|weeks|months)$/;
  var TIMES = /^(\d{1,2}) times a year$/;     // so many times a year (build 33)
  // A yearly, so-many-times-a-year or one-time task can be tied to a Jewish day, a season or a date, and come up days ahead of it (build 33).
  var JEWISH_DAYS = ["rosh-hashana", "yom-kippur", "sukkos", "simchas-torah", "yud-tes-kislev", "chanukah", "yud-shevat", "tu-bishvat", "purim", "yud-alef-nissan", "pesach", "lag-baomer", "shavuos", "gimmel-tammuz", "tisha-bav", "elul"];
  var SEASONS = ["spring", "summer", "fall", "winter"];
  var LEADS = [0, 3, 7, 14, 30];
  var STEP_FREQS = ["", "every 2 weeks", "monthly", "every 2 months", "quarterly", "yearly"];
  function anchorable(f, date) { return f === "yearly" || TIMES.test(f || "") || (f === "one-time" && !date); }
  function anchorName(type, value) {
    if (type === "jewish") return t("jd_" + value);
    if (type === "season") return t("season_" + value);
    if (type === "date" && /^\d\d-\d\d$/.test(value)) return niceDate("2028-" + value, { month: "short", day: "numeric" });
    return "";
  }
  function whenText(x) {
    var name = anchorName(x.anchorType, x.anchorValue);
    if (!name) return "";
    return x.lead ? t("before_x", { lead: t("lead_" + (LEADS.indexOf(x.lead) > -1 ? x.lead : "n"), { n: x.lead }), what: name }) : name;
  }
  function stepFreqText(f) { return f ? freqText(f) : t("each_time"); }
  function stepsText(n) { return n === 1 ? t("one_step") : t("n_steps", { n: n }); }
  // Set days of the week for a routine every week or every N weeks (owner, December 20, 2026). Shabbos is never a working day.
  var DAYS = ["sun", "mon", "tue", "wed", "thu", "fri"];
  function onDays(f) { var m = CUSTOM.exec(f || ""); return f === "weekly" || f === "monthly" || !!(m && m[2] !== "days"); }
  function dayShort(d) { return niceDate("2026-12-" + (20 + DAYS.indexOf(d)), { weekday: "short" }).replace(/\.$/, ""); }
  function freqText(f, days) {
    var m = CUSTOM.exec(f || ""), y = TIMES.exec(f || "");
    var base = y ? t("times_a_year", { n: y[1] }) : (m ? t("every_n", { n: m[1], unit: t("unit_" + m[2]).toLowerCase() }) : t("freq_" + f));
    if (!days || !days.length || !onDays(f)) return base;
    var names = days.map(dayShort).join(", ");
    return f === "weekly" ? t("every") + " " + names : base + " · " + names;
  }
  function loadLibrary() { return look([["tasks"]]).catch(never); }
  function personName(id) {
    var list = (S.library && S.library.people) || (S.day && S.day.people) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].name;
    return "";
  }
  function tasksScreen() {
    var parts = [];
    function openTask(x, confirm) {
      S.note = ""; S.form = { id: x.id, titleEn: x.titleEn, titleEs: x.titleEs, area: x.area, category: x.category, owner: x.owner, frequency: x.frequency, days: (x.days || []).slice(), weight: x.weight, date: x.date, room: x.room || "", active: confirm ? true : x.active,
        anchorType: x.anchorType || "", anchorValue: x.anchorValue || "", lead: x.lead || 0, urgency: x.urgency || "",
        steps: (x.steps || []).map(function (st) { return { id: st.id, titleEn: st.titleEn, titleEs: st.titleEs, frequency: st.frequency || "" }; }), newStep: "" };
      S.sheet = { kind: "task" }; render();
    }
    if (S.library) {
      var waiting = S.library.tasks.filter(function (x) { return x.pending; });
      if (waiting.length) parts.push(el("section", { class: "card attention span" },
        el("div", { class: "card-top" }, el("h2", { text: t("to_confirm") }), el("span", { class: "chip", text: String(waiting.length) })),
        waiting.map(function (x) {
          var title = (S.lang === "es" && x.titleEs) ? x.titleEs : (x.titleEn || x.titleEs);
          function answer(yes) {
            S.library.tasks = S.library.tasks.filter(function (y) { return y !== x; }); render();
            api("saveTask", { id: x.id, titleEn: x.titleEn, titleEs: x.titleEs, area: x.area, category: x.category, owner: x.owner, frequency: x.frequency, days: x.days || [], weight: x.weight, date: x.date || "", room: x.room || "", active: yes })
              .then(function () { loadLibrary(); S.day = null; }).catch(loadLibrary);
          }
          return el("div", { class: "row wrap" + (isBlue(x.area) ? " blue" : "") },
            el("div", { class: "grow" }, el("div", { class: "title", text: title }),
              el("div", { class: "small quiet", text: [personName(x.owner), freqText(x.frequency, x.days), whenText(x), t("w" + x.weight), t("cat_" + x.category), x.room ? roomName(x.room) : "", (x.steps || []).length ? stepsText(x.steps.length) : ""].filter(String).join(" · ") })),
            el("div", { class: "btn-row" },
              el("button", { class: "btn small-btn", type: "button", text: t("remove"), click: function () { answer(false); } }),
              el("button", { class: "btn small-btn", type: "button", text: t("change"), click: function () { openTask(x, true); } }),
              el("button", { class: "btn small-btn main-action", type: "button", text: t("add"), click: function () { answer(true); } })));
        })));
      var groups = [], byKey = {}, lastArea = "";
      S.library.tasks.filter(function (x) { return !x.pending && (x.frequency === "one-time") === (S.kind === "task"); }).forEach(function (x) {
        var key = x.area + "|" + x.category;
        if (!byKey[key]) { byKey[key] = { area: x.area, category: x.category, tasks: [] }; groups.push(byKey[key]); }
        byKey[key].tasks.push(x);
      });
      groups.sort(function (g, h) { return (AREAS.indexOf(g.area) - AREAS.indexOf(h.area)) || (CATEGORIES.indexOf(g.category) - CATEGORIES.indexOf(h.category)); });
      groups.forEach(function (g) {
        if (g.area !== lastArea) { lastArea = g.area; parts.push(el("h2", { class: "section-head span" + (isBlue(g.area) ? " blue" : ""), text: t("area_" + g.area) })); }
        parts.push(el("section", { class: "card" + (isBlue(g.area) ? " blue" : "") },
          el("div", { class: "card-top" }, el("h2", { text: t("cat_" + g.category) }), el("span", { class: "chip", text: String(g.tasks.length) })),
          byRoom(g.tasks, function (x) {
            var title = (S.lang === "es" && x.titleEs) ? x.titleEs : (x.titleEn || x.titleEs);
            var when = x.frequency === "one-time" ? (x.date ? withHeb(niceDate(x.date, { month: "short", day: "numeric" }), x.date) : whenText(x)) : [freqText(x.frequency, x.days), whenText(x)].filter(String).join(" · ");
            var sub = [personName(x.owner), when, x.urgency === "urgent" ? t("urgent") : "", (x.steps || []).length ? stepsText(x.steps.length) : "", x.active ? "" : t("off")].filter(String).join(" · ");
            return el("div", { class: "row" },
              tile(taskIcon({ title: x.titleEn + " " + (x.titleEs || ""), category: x.category })),
              el("div", { class: "grow" }, el("div", { class: "title", text: title }),
                el("div", { class: "small quiet", text: sub })),
              x.active && x.owner !== S.me.id && personName(x.owner) ? bellFor(x.id, title, x.owner, personName(x.owner)) : null,
              el("button", { class: "btn small-btn", type: "button", "aria-label": title, click: function () { openTask(x, false); } }, icon(["M5 12h.01", "M12 12h.01", "M19 12h.01"], 22)));
          })));
      });
    }
    return [
      header(t("house"), t("tasks")),
      el("main", { class: "main with-nav" },
        el("div", { class: "btn-row span small-words" },
        el("button", { id: "say-task", class: "btn say", type: "button", "aria-pressed": "false", click: function () {
          if (rec.state === "recording") stopRec(); else if (rec.state !== "sending") startRec("task");
        } }, icon(ICONS.mic, 16), el("span", { text: t("say_task") })),
        el("button", { class: "btn say", type: "button", "data-say": "walk", "data-store": "", "aria-pressed": "false", click: function () {
          if (rec.state === "recording") stopRec(); else if (rec.state !== "sending") startRec("walk");
        } }, icon(["M12 4a2 2 0 1 0 0 .01", "M10 21l2-6 2 3v3", "M8 12l3-3 3 2 2 3", "M11 9l-1 5"], 16), el("span", { class: "say-label", "data-label": "walk_through", text: t("walk_through") })),
        el("button", { class: "btn main-action", type: "button", text: t("add_task"), click: function () {
          S.note = ""; S.form = S.kind === "task" ? { area: "Home", category: "Fixing", owner: S.me.id, frequency: "one-time", weight: 2, active: true }
            : { area: "Home", category: "Cleaning", owner: S.me.id, frequency: "weekly", days: [], weight: 2, active: true };
          S.sheet = { kind: "task" }; render();
        } })),
        el("div", { class: "seg" },
          el("button", { type: "button", "aria-pressed": String(S.kind !== "task"), text: t("routines"), click: function () { S.kind = "routine"; render(); } }),
          el("button", { type: "button", "aria-pressed": String(S.kind === "task"), text: t("tasks"), click: function () { S.kind = "task"; render(); } })),
        parts)
    ];
  }

  function personStatus(p) {
    if (!p.active) return t("off");
    return p.hasPin ? t("pin_set") : (p.hasLink ? t("link_waiting") : t("no_link"));
  }
  function loadPeople() { return look([["people"], ["staff"]]).catch(never); }
  function peopleScreen() {
    var list = el("section", { class: "card" });
    (S.people || []).forEach(function (p) {
      list.appendChild(el("div", { class: "row" },
        el("div", { class: "grow" },
          el("div", { class: "title", text: p.name }),
          el("div", { class: "small quiet", text: t(p.role) + " · " + (p.language === "es" ? "Español" : "English") + " · " + personStatus(p) })),
        el("button", { class: "btn small-btn", type: "button", "aria-label": p.name, click: function () { S.note = ""; S.sheet = { kind: "person", person: p }; render(); } }, icon(["M5 12h.01", "M12 12h.01", "M19 12h.01"], 22))));
    });
    return [
      header(t("house"), t("people")),
      el("main", { class: "main with-nav" },
        S.people ? list : null,
        staffCards(),
        el("button", { class: "btn main-action wide push-down", type: "button", text: t("add_person"), click: function () { S.note = ""; S.form = { role: "member", language: "en" }; S.sheet = { kind: "add" }; render(); } }))
    ];
  }

  // ---- guests (admins; build 39, from the plan): Bays Chabad, in blue
  var GUEST_MEALS = ["friday night", "shabbos lunch"];
  var INVITE_STATUS = ["planned", "to call", "accepted", "another week", "declined"];
  function loadGuests() { return look([["guests"]]).catch(never); }
  function guestDo(action, data, after) {
    S.busy = true; render();
    return api(action, data).then(function (j) {
      S.busy = false;
      if (j.ok && j.guests) S.guests = j;
      if (after) after(j); else if (!j.ok) S.note = errorText(j);
      render();
    }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
  }
  function guestOf(id) { var l = (S.guests && S.guests.guests) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function sinceText(d) { return d ? t("last_came", { d: niceDate(d, { month: "short", day: "numeric", year: "numeric" }) }) : t("not_yet_came"); }
  function guestsScreen() {
    var v = S.guests, tab = S.guestTab || "plan";
    function seg(id, label) { return el("button", { type: "button", "aria-pressed": String(tab === id), text: label, click: function () { S.guestTab = id; S.note = ""; render(); } }); }
    return [
      header(t("area_Bays Chabad"), t("guests")),
      el("main", { class: "main with-nav blue" },
        tab === "list" ? el("div", { class: "btn-row span" },
          el("button", { class: "btn", type: "button", disabled: !v, text: t("paste_list"), click: function () { S.note = ""; S.form = { text: "" }; S.sheet = { kind: "guestimport" }; render(); } }),
          el("button", { class: "btn main-action", type: "button", disabled: !v, text: t("add_guest"), click: function () { openGuest(null); } })) : null,
        el("div", { class: "seg span" }, seg("plan", t("plan_shabbos")), seg("list", t("guest_list"))),
        S.note && !S.sheet ? el("div", { class: "note span", role: "status", text: S.note }) : null,
        v ? (tab === "list" ? guestList(v) : guestPlan(v)) : null)
    ];
  }
  function guestPlan(v) {
    return v.weeks.map(function (sat) {
      return el("section", { class: "card blue" }, el("h2", { text: withHeb(t("shabbos_of", { d: niceDate(sat, { month: "short", day: "numeric" }) }), sat) }),
        GUEST_MEALS.map(function (meal) {
          var mine = v.invites.filter(function (i) { return i.date === sat && i.meal === meal; });
          var seats = mine.filter(function (i) { return i.status !== "declined" && i.status !== "another week"; }).reduce(function (n, i) { var g = guestOf(i.guest); return n + (g ? g.size : 1); }, 0);
          var planned = mine.some(function (i) { return i.status === "planned"; });
          return [el("div", { class: "card-top" }, el("div", { class: "room", text: mealName(meal) }), el("span", { class: "chip" + (seats > v.seats ? " over" : ""), text: t("seats_n", { n: seats, m: v.seats }) })),
            mine.map(function (i) {
              var g = guestOf(i.guest) || { name: "?", size: 1 };
              return el("div", { class: "row wrap" },
                el("button", { class: "grow plain-text", type: "button", click: function () { S.note = ""; S.sheet = { kind: "invite", invite: i }; render(); } },
                  el("div", { class: "title", text: g.name + (g.size > 1 ? " · " + g.size : "") }), el("div", { class: "small quiet", text: t("st_" + slug(i.status)) })),
                i.status === "to call" && g.phone ? el("a", { class: "btn small-btn", href: "tel:" + g.phone.replace(/[^0-9+]/g, ""), text: t("call") }) : null);
            }),
            el("div", { class: "btn-row" },
              el("button", { class: "btn small-btn", type: "button", text: t("add_guests"), click: function () { S.note = ""; S.form = { q: "" }; S.sheet = { kind: "guestpick", date: sat, meal: meal }; render(); } }),
              planned ? el("button", { class: "btn small-btn main-action", type: "button", disabled: S.busy, text: t("start_inviting"), click: function () { guestDo("startInviting", { date: sat, meal: meal }); } }) : null)];
        }));
    }).concat([el("div", { class: "inline-add span" },
      el("label", { for: "seats-in", text: t("seats_at_table") }),
      el("input", { id: "seats-in", type: "number", inputmode: "numeric", min: "1", max: "100", value: String(v.seats), change: function (e) { guestDo("setSeats", { seats: e.target.value }); } }))]);
  }
  function guestList(v) {
    var q = (S.guestQ || "").toLowerCase();
    var list = v.guests.filter(function (g) { return !q || g.name.toLowerCase().indexOf(q) > -1; });
    return [el("input", { id: "guest-q", class: "span", type: "text", maxlength: "60", autocomplete: "off", "aria-label": t("search"), placeholder: t("search"), value: S.guestQ || "", input: function (e) { S.guestQ = e.target.value; render(); } }),
      list.length ? el("section", { class: "card blue span" }, list.map(function (g) {
        return el("button", { class: "row plain" + (g.active ? "" : " quiet"), type: "button", click: function () { openGuest(g); } },
          el("div", { class: "grow" }, el("div", { class: "title", text: g.name + (g.size > 1 ? " · " + g.size : "") }), el("div", { class: "small quiet", text: [sinceText(g.lastVisit), g.food].filter(String).join(" · ") })));
      })) : null];
  }
  function openGuest(g) {
    S.note = ""; S.history = null;
    S.form = g ? { id: g.id, name: g.name, size: String(g.size), phone: g.phone, email: g.email, food: g.food, children: g.children, notes: g.notes, active: g.active }
      : { id: "", name: "", size: "1", phone: "", email: "", food: "", children: "", notes: "", active: true };
    S.sheet = { kind: "guest" }; render();
    if (g) api("guestHistory", { id: g.id }).then(function (j) { if (j.ok && S.form.id === j.id) { S.history = j.visits; render(); } }).catch(function () {});
  }
  function guestPopups(sh) {
    if (sh.kind === "guest") {
      var gf = S.form, input = function (key, label, type, max) {
        return [el("label", { for: "g-" + key, text: label }), el("input", { id: "g-" + key, type: type || "text", maxlength: String(max || 120), autocomplete: "off", value: gf[key] || "", input: function (e) { gf[key] = e.target.value; } })];
      };
      return [el("h2", { text: gf.id ? gf.name : t("add_guest") }),
        input("name", t("name"), "text", 80), input("size", t("household_size"), "number", 2), input("phone", t("f_phone"), "tel", 40), input("email", t("f_email"), "email", 80),
        input("food", t("food_needs"), "text", 300), input("children", t("f_children"), "text", 200), input("notes", t("f_notes"), "text", 500),
        gf.id ? pills([[true, t("on")], [false, t("switched_off")]], gf.active, function (x) { gf.active = x; render(); }) : null,
        S.history && S.history.length ? [el("div", { class: "room", text: t("visits") }), S.history.map(function (h) {
          return el("div", { class: "row" }, el("div", { class: "grow" }, el("div", { class: "title", text: niceDate(h.date, { month: "short", day: "numeric", year: "numeric" }) + " · " + mealName(h.meal) }),
            h.dishes.length ? el("div", { class: "small quiet", text: t("served", { dishes: h.dishes.join(", ") }) }) : null));
        })] : null,
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" }, el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            guestDo("saveGuest", gf, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
          } }))];
    }
    if (sh.kind === "guestimport") {
      return [el("h2", { text: t("paste_list") }),
        el("textarea", { id: "guest-paste", rows: "10", "aria-label": t("paste_list"), placeholder: t("paste_hint"), value: S.form.text, input: function (e) { S.form.text = e.target.value; } }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" }, el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("add"), click: function () {
            guestDo("importGuests", { text: S.form.text }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; S.note = t("n_added", { n: j.imported }); } else S.note = errorText(j); });
          } }))];
    }
    if (sh.kind === "guestpick") {
      var v = S.guests, q = (S.form.q || "").toLowerCase();
      var taken = v.invites.filter(function (i) { return i.date === sh.date && i.meal === sh.meal; }).map(function (i) { return i.guest; });
      var again = v.invites.filter(function (i) { return i.status === "another week"; }).map(function (i) { return i.guest; });
      var list = v.guests.filter(function (g) { return g.active && taken.indexOf(g.id) < 0 && (!q || g.name.toLowerCase().indexOf(q) > -1); })
        .sort(function (a, b) { var x = again.indexOf(a.id) > -1, y = again.indexOf(b.id) > -1; return x !== y ? (x ? -1 : 1) : (a.lastVisit || "") < (b.lastVisit || "") ? -1 : (a.lastVisit || "") > (b.lastVisit || "") ? 1 : a.name.localeCompare(b.name); });
      return [el("h2", { text: mealName(sh.meal) + " · " + niceDate(sh.date, { month: "short", day: "numeric" }) }),
        el("input", { id: "pick-q", type: "text", maxlength: "60", autocomplete: "off", "aria-label": t("search"), placeholder: t("search"), value: S.form.q || "", input: function (e) { S.form.q = e.target.value; render(); } }),
        el("div", { class: "room", text: t("not_lately") }),
        list.slice(0, 30).map(function (g) {
          return el("button", { class: "row plain", type: "button", disabled: S.busy, "aria-label": t("plan_guest", { name: g.name }), click: function () { guestDo("planGuest", { guest: g.id, date: sh.date, meal: sh.meal }); } },
            el("div", { class: "grow" }, el("div", { class: "title", text: g.name + (g.size > 1 ? " · " + g.size : "") }), el("div", { class: "small quiet", text: (again.indexOf(g.id) > -1 ? t("st_another_week") + " · " : "") + sinceText(g.lastVisit) })), icon(ICONS.plus, 20));
        }),
        el("button", { class: "btn wide", type: "button", text: t("done"), click: closeSheet })];
    }
    if (sh.kind === "invite") {
      var i = sh.invite, g = guestOf(i.guest) || { name: "?" };
      return [el("h2", { text: g.name }), el("div", { class: "small quiet", text: mealName(i.meal) + " · " + niceDate(i.date, { month: "short", day: "numeric" }) }),
        g.food ? el("div", { class: "tag", text: g.food }) : null,
        pills(INVITE_STATUS.map(function (x) { return [x, t("st_" + slug(x))]; }), i.status, function (x) { guestDo("inviteStatus", { id: i.id, status: x }, function (j) { if (j.ok) S.sheet = null; }); }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", disabled: S.busy, text: t("remove"), click: function () { guestDo("removeInvite", { id: i.id }, function (j) { if (j.ok) S.sheet = null; }); } }),
          el("button", { class: "btn main-action", type: "button", text: t("close"), click: closeSheet }))];
    }
    return null;
  }

  // ---- trips, events, setups and lists for others (admins; build 38, from the plan)
  var PLAN_KINDS = { trips: "trips", events: "events", setups: "setups", lists: "outLists" };
  var famKept = {};           // each list as it last was, while the app is open
  function loadPlan(kind) {
    return api(PLAN_KINDS[kind], {}).then(function (j) { if (j.ok) famKept[kind] = j; if (j.ok && (S.famKind || "") === kind) { S.plan = j; render(); } }).catch(function () {});
  }
  function planDo(action, data, after) {
    S.busy = true; render();
    return api(action, data).then(function (j) {
      S.busy = false;
      if (j.ok && (j.trips || j.events || j.setups || j.lists)) S.plan = j;
      if (after) after(j); else if (!j.ok) S.note = errorText(j);
      render();
    }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
  }
  function xBtn(label, fn) { return el("button", { class: "tick", type: "button", "aria-label": label, disabled: S.busy, click: fn }, icon(["M6 6l12 12", "M18 6L6 18"], 18)); }
  function planView(kind) {
    var v = S.plan;
    if (!v) return null;
    if (kind === "trips") return S.tripOpen ? tripView(v) : v.trips.map(function (tr) {
      var packed = tr.items.filter(function (i) { return i.packed; }).length;
      return el("button", { class: "card plain-card-btn span", type: "button", click: function () { S.tripOpen = tr.id; render(); } },
        el("div", { class: "title", text: tr.name }), el("div", { class: "small quiet", text: [rangeText(tr.from, tr.to), t("n_of_m_packed", { n: packed, m: tr.items.length })].join(" · ") }));
    });
    if (kind === "events") return v.events.map(function (e) {
      return el("button", { class: "card plain-card-btn span", type: "button", click: function () { openEvent(e); } },
        el("div", { class: "title", text: e.name }), el("div", { class: "small quiet", text: [niceDate(e.date, { weekday: "short", month: "short", day: "numeric" }), optName(e.type), e.prep.length ? t("n_prep", { n: e.prep.length }) : ""].filter(String).join(" · ") }));
    });
    if (kind === "setups") return v.setups.map(function (s) {
      return el("button", { class: "card plain-card-btn span", type: "button", click: function () { openSetup(s); } },
        el("div", { class: "title", text: named({ name: s.title, nameEs: s.titleEs }) }), el("div", { class: "small quiet", text: [s.room, s.tasks.length ? t("n_tasks", { n: s.tasks.length }) : ""].filter(String).join(" · ") }));
    });
    return v.lists.map(function (l) {
      return el("button", { class: "card plain-card-btn span", type: "button", click: function () { openOutList(l); } },
        el("div", { class: "title", text: l.title }), el("div", { class: "small quiet", text: [l.forWhom, t("n_lines", { n: l.lines.length }), l.template ? t("template") : ""].filter(String).join(" · ") }));
    });
  }
  function planAdd(kind) {
    S.note = "";
    if (kind === "trips") { S.form = { name: "", from: "", to: "", who: [], start: "" }; S.sheet = { kind: "trip" }; }
    else if (kind === "events") openEvent(null);
    else if (kind === "setups") openSetup(null);
    else openOutList(null);
    render();
  }
  function tripView(v) {
    var tr = v.trips.filter(function (x) { return x.id === S.tripOpen; })[0];
    if (!tr) { S.tripOpen = null; return null; }
    var people = [{ id: "", name: t("everyone") }].concat(v.people.filter(function (p) { return tr.who.indexOf(p.id) > -1; }));
    var f = S.packForm || (S.packForm = { item: "", person: "", quantity: "", toTemplate: false });
    return [
      el("button", { class: "btn small-btn span back", type: "button", text: "‹ " + t("k_trips"), click: function () { S.tripOpen = null; render(); } }),
      el("section", { class: "card span" }, el("h2", { text: tr.name }), el("div", { class: "small quiet", text: rangeText(tr.from, tr.to) + (tr.template ? " · " + tr.template : "") })),
      people.map(function (p) {
        var mine = tr.items.filter(function (i) { return i.person === p.id || (!p.id && people.every(function (q) { return q.id !== i.person; })); });
        if (!mine.length) return null;
        return el("section", { class: "card span" }, el("div", { class: "card-top" }, el("h2", { text: p.name }), el("span", { class: "chip", text: mine.filter(function (i) { return i.packed; }).length + "/" + mine.length })),
          mine.map(function (i) {
            return el("div", { class: "row" },
              el("button", { class: "tick", type: "button", "aria-label": t(i.packed ? "unpack" : "pack", { item: i.item }), disabled: S.busy, click: function () { planDo("packLine", { op: "packed", id: i.id, packed: !i.packed }); } }, checkCircle(i.packed)),
              el("span", { class: "grow" + (i.packed ? " quiet" : ""), text: i.item + (i.quantity ? " · " + i.quantity : "") }),
              xBtn(t("remove_item", { item: i.item }), function () { planDo("packLine", { op: "remove", id: i.id }); }));
          }));
      }),
      el("section", { class: "card span" },
        el("label", { for: "pack-item", text: t("add_item") }),
        el("input", { id: "pack-item", type: "text", maxlength: "80", autocomplete: "off", value: f.item, input: function (e) { f.item = e.target.value; } }),
        pills(people.map(function (p) { return [p.id, p.name]; }), f.person, function (id) { f.person = id; render(); }),
        tr.template ? pills([[false, t("this_trip_only")], [true, t("also_template", { name: tr.template })]], f.toTemplate, function (x) { f.toTemplate = x; render(); }) : null,
        el("button", { class: "btn main-action wide", type: "button", disabled: S.busy, text: t("add"), click: function () {
          planDo("packLine", { op: "add", trip: tr.id, item: f.item, person: f.person, toTemplate: f.toTemplate }, function (j) { if (j.ok) f.item = ""; else S.note = errorText(j); });
        } })),
      tr.items.length ? el("button", { class: "btn wide span", type: "button", text: t("save_template"), click: function () { S.note = ""; S.form = { name: tr.template || "" }; S.sheet = { kind: "tripTemplate", trip: tr.id }; render(); } }) : null
    ];
  }
  function openEvent(e) {
    S.note = "";
    S.form = e ? { id: e.id, name: e.name, date: e.date, type: e.type || "we host", place: e.place, gift: e.gift, prep: e.prep.map(function (p) { return { title: p.title, days: p.days, owner: p.owner }; }), template: "" }
      : { id: "", name: "", date: "", type: "we host", place: "", gift: false, prep: [], template: "" };
    S.sheet = { kind: "event" }; render();
  }
  function openSetup(s) {
    S.note = ""; S.photo = null;
    S.form = s ? { id: s.id, title: s.title, titleEs: s.titleEs, room: s.room, note: s.note, noteEs: s.noteEs, tasks: s.tasks.slice(), q: "" } : { id: "", title: "", titleEs: "", room: "", note: "", noteEs: "", tasks: [], q: "" };
    S.sheet = { kind: "setup" }; render();
    if (s) api("setupPhoto", { id: s.id }).then(function (j) { if (j.ok && S.sheet && S.sheet.kind === "setup" && S.form.id === s.id) { S.photo = j.photo; render(); } }).catch(function () {});
  }
  function openOutList(l) {
    S.note = "";
    S.form = l ? { id: l.id, title: l.title, forWhom: l.forWhom, language: l.language, opening: l.opening, closing: l.closing, template: l.template, lines: l.lines.map(function (x) { return { heading: x.heading, source: x.source, text: x.text }; }), add: "", from: "" }
      : { id: "", title: "", forWhom: "", language: "en", opening: "", closing: "", template: false, lines: [], add: "", from: "" };
    S.sheet = { kind: "outlist" }; render();
    if (!S.sources) api("listSources", {}).then(function (j) { if (j.ok) { S.sources = j; render(); } }).catch(function () {});
  }
  function listText(f) {
    var out = [], last = null;
    if (f.opening) out.push(f.opening, "");
    f.lines.forEach(function (x) {
      if (x.heading && x.heading !== last) { if (out.length && out[out.length - 1] !== "") out.push(""); out.push(x.heading); }
      last = x.heading || last;
      out.push("• " + x.text);
    });
    if (f.closing) out.push("", f.closing);
    return out.join("\n");
  }
  // A photo for a setup, made smaller on the phone (longest side 1000 pixels, or the given size) before it is sent.
  function shrinkBig(file, done, longest) {
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, (longest || 1000) / Math.max(w, h)), c = document.createElement("canvas");
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); done(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = function () { URL.revokeObjectURL(url); done(""); };
    img.src = url;
  }
  // Pictures of products (build 42): asked for once, a few at a time, and kept on the phone until the picture changes.
  var pics = {}, picsAsked = {}, picsWait = null, picsNext = [];
  function picOf(x) {
    if (!x || !x.pic) return "";
    var c = pics[x.id];
    if (!c) { try { c = JSON.parse(store.get("pic_" + x.id) || "null"); } catch (e) { c = null; } if (c) pics[x.id] = c; }
    if (c && c.v === x.pic) return c.d;
    if (picsAsked[x.id] !== x.pic) {
      picsAsked[x.id] = x.pic; picsNext.push({ id: x.id, v: x.pic });
      if (!picsWait) picsWait = setTimeout(function () {
        var ask = picsNext.splice(0, 60); picsWait = null;
        api("pictures", { ids: ask.map(function (a) { return a.id; }) }).then(function (j) {
          if (!j.ok) return;
          ask.forEach(function (a) { if (j.pictures[a.id]) { pics[a.id] = { v: a.v, d: j.pictures[a.id] }; store.set("pic_" + a.id, JSON.stringify(pics[a.id])); } });
          render();
        }).catch(function () { ask.forEach(function (a) { delete picsAsked[a.id]; }); });
      }, 60);
    }
    return "";
  }
  function pic(x, big) { var src = picOf(x); return src ? el("img", { class: "pic" + (big ? " big" : ""), src: src, alt: "" }) : (big || !x ? null : tile(itemIcon(x), "s")); }
  function showSetups(task) {
    S.note = ""; S.sheet = { kind: "seesetup", shots: [] }; render();
    task.setups.forEach(function (id) {
      api("setupPhoto", { id: id }).then(function (j) { if (j.ok && S.sheet && S.sheet.kind === "seesetup") { S.sheet.shots.push(j); render(); } }).catch(function () {});
    });
  }

  // ---- house and family lists (admins; build 37, from the plan): appointments, returns, dates, school, renewals, contacts, the manual
  var FAM_KINDS = ["appointments", "returns", "dates", "school", "renewals", "trips", "events", "setups", "lists", "contacts", "manual"];
  var HEB_MONTHS = ["tishrei", "cheshvan", "kislev", "teves", "shevat", "adar", "adar i", "adar ii", "nissan", "iyar", "sivan", "tammuz", "av", "elul"];
  function slug(x) { return String(x).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""); }
  function optName(o) { return t("o_" + slug(o)); }
  function fieldName(kind, key) { return t("f_" + key); }
  function loadFamily() {
    var kind = S.famKind || "appointments";
    if (PLAN_KINDS[kind]) return loadPlan(kind);
    return api("records", { kind: kind }).then(function (j) { if (j.ok) famKept[kind] = j; if (j.ok && j.kind === (S.famKind || "appointments")) { S.family = j; render(); } }).catch(function () {});
  }
  function famDo(action, data, after) {
    S.busy = true; render();
    return api(action, Object.assign({ kind: S.famKind || "appointments" }, data)).then(function (j) {
      S.busy = false;
      if (j.ok && j.list && j.fields) S.family = j;
      if (after) after(j); else if (!j.ok) S.note = errorText(j);
      render();
    }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
  }
  function recWhen(r) {
    if (!r.when) return "";
    var today = (S.family && S.family.today) || (S.upcoming && S.upcoming.today);
    var d = r.when === today ? t("today") : r.when === addIso(today, 1) ? t("tomorrow") : niceDate(r.when, { weekday: "short", month: "short", day: "numeric" });
    return [d, r.time ? timeText(r.time) : ""].filter(String).join(" ");
  }
  function recordSub(kind, r) {
    var bits = [];
    if (kind === "contacts") bits = [r.role ? optName(r.role) : "", r.phone];
    else if (kind === "manual") bits = [r.section, r.everyone ? t("f_everyone") : ""];
    else {
      bits = [recWhen(r), r.type ? optName(r.type) : "", r.about || r.store || r.school || ""];
      var hm = kind === "dates" && r.follows !== "english" ? /^(\d{1,2}) (.+)$/.exec(String(r.hebrew || "").toLowerCase()) : null;
      if (hm) bits.push(hm[1] + " " + t("m_" + slug(hm[2])));
      if (kind === "school" && r.to && r.to !== r.from) bits[0] = rangeText(r.from, r.to);
      if (kind === "appointments" && r.status === "to book") bits.push(t("o_to_book") + (r.bookBy ? " · " + t("by_date", { d: niceDate(r.bookBy, { month: "short", day: "numeric" }) }) : ""));
    }
    return bits.filter(Boolean).join(" · ");
  }
  function familyScreen() {
    var v = S.family, kind = S.famKind || "appointments";
    var bar = el("div", { class: "pills tiny fam-kinds" });      // every choice in sight, on a few lines, not one line that slides sideways (owner, December 29, 2026)
    FAM_KINDS.forEach(function (k) { bar.appendChild(el("button", { type: "button", "aria-pressed": String(k === kind), text: t("k_" + k), click: function () { S.famKind = k; S.family = PLAN_KINDS[k] ? null : famKept[k] || null; S.plan = PLAN_KINDS[k] ? famKept[k] || null : null; S.tripOpen = null; S.note = ""; render(); loadFamily(); } })); });
    var done = { returns: "o_returned", appointments: "o_done", renewals: "renewed" }[kind];
    return [
      header(t("area_Family"), t("family_lists")),
      el("main", { class: "main with-nav" },
        el("div", { class: "span" }, bar),
        PLAN_KINDS[kind] && S.tripOpen ? null : el("div", { class: "btn-row span" }, el("button", { class: "btn main-action", type: "button", disabled: PLAN_KINDS[kind] ? !S.plan : !v, text: t("add_" + kind),
          click: function () { if (PLAN_KINDS[kind]) planAdd(kind); else openRecord(null); } })),
        S.note && !S.sheet ? el("div", { class: "note span", role: "status", text: S.note }) : null,
        PLAN_KINDS[kind] ? planView(kind) : null,
        !PLAN_KINDS[kind] && v && v.kind === kind && v.list.length ? el("section", { class: "card span" }, v.list.map(function (r) {
          var open = !(r.status === "done" || r.status === "returned");
          return el("div", { class: "row" + (open ? "" : " quiet") },
            el("button", { class: "grow plain-text", type: "button", click: function () { openRecord(r); } },
              el("div", { class: "title", text: r[{ appointments: "title", returns: "item", dates: "person", school: "what", renewals: "item", contacts: "name", manual: "title" }[kind]] }),
              el("div", { class: "small quiet", text: recordSub(kind, r) })),
            r.soon ? el("span", { class: "tag", text: t("soon") }) : null,
            done && open ? el("button", { class: "btn small-btn", type: "button", disabled: S.busy, text: t(done), click: function () { famDo("recordDone", { id: r.id }); } }) : null);
        })) : null)
    ];
  }
  function openRecord(r) {
    var v = S.family, vals = {};
    v.fields.forEach(function (f) {
      var x = r ? r[f.key] : undefined;
      vals[f.key] = x != null ? (Array.isArray(x) ? x.slice() : x) : (f.type === "yesno" ? false : f.type === "children" ? [] : f.type === "select" ? f.options[0] : "");
    });
    if (!r && S.famKind === "dates") vals.follows = "hebrew";
    S.note = ""; S.form = { id: r ? r.id : "", vals: vals }; S.sheet = { kind: "record" }; render();
  }
  function recordForm() {
    var v = S.family, f0 = S.form, vals = f0.vals, kind = v.kind, out = [el("h2", { text: f0.id ? t("change") : t("add_" + kind) })];
    v.fields.forEach(function (f) {
      if (kind === "dates" && ((f.key === "hebrew" && vals.follows === "english") || (f.key === "english" && vals.follows !== "english"))) return;
      var id = "rec-" + f.key, label = fieldName(kind, f.key);
      if (f.type === "select") { out.push(el("div", { class: "room", text: label }), pills(f.options.map(function (o) { return [o, optName(o)]; }), vals[f.key], function (o) { vals[f.key] = o; render(); })); return; }
      if (f.type === "yesno") { out.push(el("div", { class: "room", text: label }), pills([[true, t("yes")], [false, t("no")]], vals[f.key], function (o) { vals[f.key] = o; render(); })); return; }
      if (f.type === "member") { out.push(el("div", { class: "room", text: label }), pills([["", t("nobody")]].concat(v.members.map(function (m) { return [m.id, m.name]; })), vals[f.key] || "", function (o) { vals[f.key] = o; render(); })); return; }
      if (f.type === "children") {
        var box = el("div", { class: "pills" });
        v.children.forEach(function (k) {
          box.appendChild(el("button", { type: "button", "aria-pressed": String(vals[f.key].indexOf(k.id) > -1), text: k.name, click: function () {
            var at = vals[f.key].indexOf(k.id); if (at > -1) vals[f.key].splice(at, 1); else vals[f.key].push(k.id); render();
          } }));
        });
        out.push(el("div", { class: "room", text: label }), box); return;
      }
      if (f.type === "hebdate") {
        var m = /^(\d{1,2}) (.+)$/.exec(String(vals[f.key] || "").toLowerCase()) || [null, "", "tishrei"];
        var setHeb = function (day, month) { vals[f.key] = day ? day + " " + month : ""; };
        out.push(el("label", { for: id, text: label }),
          el("input", { id: id, type: "number", inputmode: "numeric", min: "1", max: "30", "aria-label": t("day_of_month"), value: m[1], input: function (e) {
            var now = /^\d{1,2} (.+)$/.exec(String(vals[f.key] || "")); setHeb(e.target.value, now ? now[1] : m[2]);
          } }),
          pills(HEB_MONTHS.map(function (x) { return [x, t("m_" + slug(x))]; }), m[2], function (x) {
            var now = /^(\d{1,2}) /.exec(String(vals[f.key] || "")); setHeb(now ? now[1] : "1", x); render();
          }));
        return;
      }
      var common = { id: id, value: vals[f.key] == null ? "" : String(vals[f.key]), input: function (e) { vals[f.key] = e.target.value; } };
      if (f.type === "long") out.push(el("label", { for: id, text: label }), el("textarea", Object.assign({ rows: "4", maxlength: "2000" }, common)));
      else out.push(el("label", { for: id, text: label }), el("input", Object.assign({ type: f.type === "date" ? "date" : f.type === "time" ? "time" : f.type === "number" ? "number" : f.key === "phone" ? "tel" : f.key === "email" ? "email" : "text",
        maxlength: "120", autocomplete: "off" }, common)));
    });
    out.push(el("div", { class: "note", role: "status", text: S.note }),
      el("div", { class: "btn-row" },
        f0.id ? el("button", { class: "btn", type: "button", disabled: S.busy, text: t("remove"), click: function () { famDo("removeRecord", { id: f0.id }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); }); } })
          : el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
        el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
          famDo("saveRecord", { id: f0.id, values: vals }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
        } })));
    return out;
  }
  // On an admin's day: what is coming up across the lists.
  function loadUpcoming() { return look([["upcoming"]]).catch(never); }
  function upcomingCard() {
    var v = S.upcoming;
    if (!S.me || S.me.role !== "admin" || !v || !v.list.length) return null;
    return el("section", { class: "card span" }, el("div", { class: "card-top" }, el("h2", { text: t("coming_up") }), el("span", { class: "chip", text: String(v.list.length) })),
      v.list.map(function (r) {
        return el("button", { class: "row plain", type: "button", click: function () { S.famKind = r.kind; S.family = famKept[r.kind] || null; goTab("family"); } },
          el("div", { class: "grow" }, el("div", { class: "title", text: r.title }), el("div", { class: "small quiet", text: [t("k_" + r.kind), r.type ? optName(r.type) : "", r.status === "to book" ? t("o_to_book") : ""].filter(Boolean).join(" · ") })),
          el("span", { class: "small strong", text: recWhen(r) }));
      }));
  }
  // For Maria (and an admin): the house manual, in her language.
  function openManual() {
    S.note = ""; S.sheet = { kind: "manual" }; render();
    api("manual", {}).then(function (j) { if (j.ok) { S.manual = j; render(); } }).catch(function () {});
  }
  function manualBody() {
    var v = S.manual;
    if (!v) return [el("h2", { text: t("k_manual") })];
    var es = S.lang === "es", sections = [];
    v.pages.forEach(function (p) { if (sections.indexOf(p.section) < 0) sections.push(p.section); });
    return [el("h2", { text: t("k_manual") }),
      sections.map(function (sec) {
        return [sec ? el("div", { class: "room", text: sec }) : null, v.pages.filter(function (p) { return p.section === sec; }).map(function (p) {
          return el("div", { class: "manual-page" }, el("div", { class: "title", text: es && p.titleEs ? p.titleEs : p.title }), el("div", { class: "manual-text", text: es && p.textEs ? p.textEs : p.text }));
        })];
      }),
      v.contacts.length ? [el("div", { class: "room", text: t("k_contacts") }), v.contacts.map(function (x) {
        return el("div", { class: "row" }, el("div", { class: "grow" }, el("div", { class: "title", text: x.name }), el("div", { class: "small quiet", text: x.role ? optName(x.role) : "" })),
          x.phone ? el("a", { class: "btn small-btn", href: "tel:" + x.phone.replace(/[^0-9+]/g, ""), text: x.phone }) : null);
      })] : null,
      el("button", { class: "btn wide", type: "button", text: t("close"), click: closeSheet })];
  }

  // ---- children (build 36, from the plan): stars, the program, prizes, and the kids' board and TV links; all in the kids' design
  var PARTS = ["chinuch", "manners", "hygiene", "chores"];
  var KID_TIMES = ["morning", "after school", "bedtime", "any"];
  var KID_ICONS = ["⭐", "🙏", "📖", "🕯️", "🍽️", "🗣️", "🤝", "🪥", "🛁", "🧼", "🛏️", "👕", "🧹", "🧺", "🗑️", "🐟", "🌱", "🎒"];
  var PRIZE_ICONS = ["🎁", "🍦", "🍕", "🚲", "📚", "🎨", "⚽", "🧸", "🧩", "🎟️", "🏊", "🎮", "💰", "🦁"];
  function partName(p) { return t("part_" + p); }
  function kidTime(x) { return t("time_" + x.replace(/ /g, "_")); }
  function itemTitle(x) { return S.lang === "es" && x.titleEs ? x.titleEs : x.title; }
  function timeNow(v) {
    var h = v && v.hour != null ? v.hour : Number(new Date().toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/New_York" }));
    return h < 12 ? "morning" : (h < 18 ? "after school" : "bedtime");
  }
  function loadKids(date) { return look([["kids", { date: date || S.kidsDate || "" }]]).catch(never); }
  function kidsDo(action, data, after) {
    S.busy = true; render();
    return api(action, Object.assign({ date: S.kidsDate || "" }, data)).then(function (j) {
      S.busy = false;
      if (j.ok && j.children) { S.kids = j; S.kidsDate = j.date; }
      if (after) after(j); else if (!j.ok) S.note = errorText(j);
      render();
    }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
  }
  function kidName(id) {
    if (id === "all") return t("all_children");
    var l = (S.kids && S.kids.children) || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i].name;
    return "";
  }
  function face(k, size) {
    var box = el("span", { class: "face", "data-kid": k.color || "#7A5BC7", "data-size": String(size) });
    if (k.photo) box.appendChild(el("img", { src: k.photo, alt: "" }));
    else box.appendChild(el("span", { text: (k.name || "?").charAt(0) }));
    return box;
  }
  function starBtn(k, x, date, can) {
    if (!can) return el("span", { class: "star" + (x.done ? " on" : ""), role: "img", "aria-label": t(x.done ? "star_given" : "no_star_yet") }, icon(["M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"], 22));
    var label = t(x.done ? "take_star" : "give_star", { item: itemTitle(x), name: k.name });
    return el("button", { class: "star" + (x.done ? " on" : ""), type: "button", "aria-label": label, "aria-pressed": String(x.done), disabled: !can || S.busy,
      click: function () { kidsDo(x.done ? "takeStar" : "giveStar", { child: k.id, item: x.id, date: date }); } }, icon(["M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"], 22));
  }
  function progress(k) {
    if (!k.next) return null;
    var pct = Math.max(4, Math.round(100 * (k.next.points - k.next.left) / k.next.points));
    return el("div", { class: "prize-line" },
      el("span", { class: "prize-icon", text: k.next.icon || "🎁" }),
      el("div", { class: "bar" }, el("i", { "data-width": String(pct) })),
      el("span", { class: "small", text: t("n_more", { n: k.next.left }) }));
  }
  function kidCard(k, date, can, onlyTime) {
    var items = k.items.filter(function (x) { return !onlyTime || x.time === onlyTime || x.time === "any"; });
    if (onlyTime) items = items.filter(function (x) { return !x.done; });
    if (onlyTime && !items.length) return null;
    return el("section", { class: "kid-card", "data-kid": k.color || "#7A5BC7" },
      el("div", { class: "kid-top" }, face(k, 44), el("div", { class: "grow" }, el("h3", { text: k.name }),
        el("div", { class: "small", text: t("week_stars", { n: k.week.stars, p: k.total }) }))),
      onlyTime ? null : progress(k),
      PARTS.map(function (p) {
        var mine = items.filter(function (x) { return x.part === p; });
        if (!mine.length) return null;
        return [onlyTime ? null : el("div", { class: "kid-part", text: partName(p) }), mine.map(function (x) {
          return el("div", { class: "kid-row" }, el("span", { class: "kid-icon", text: x.icon || "⭐" }), el("span", { class: "grow", text: itemTitle(x) }), starBtn(k, x, date, can));
        })];
      }));
  }
  // On a parent's day: what there is to give now, by time of day.
  function starsCard() {
    var v = S.kids;
    if (!S.me || S.me.role !== "admin" || !v || v.date !== v.today || v.off || !v.children.length) return null;
    var now = timeNow(v), cards = v.children.map(function (k) { return kidCard(k, v.today, true, now); }).filter(Boolean);
    if (!cards.length) return null;
    return el("section", { class: "kids-panel span" }, el("h2", { class: "kids-title", text: t("stars_now", { time: kidTime(now) }) }), cards);
  }

  function moreScreen() {
    function tile(id, label, cls, d) {
      return el("button", { class: "more-tile " + cls, type: "button", click: function () { goTab(id); } }, icon(d, 26), el("span", { text: label }));
    }
    return [header(t("app"), t("more")), el("main", { class: "main with-nav" },
      el("div", { class: "more-grid span" }, tile("family", t("family_lists"), "", ICONS.home), tile("guests", t("guests"), "blue", ICONS.people), tile("people", t("people"), "", ICONS.people),
        el("button", { class: "more-tile", type: "button", click: openNotices }, icon(ICONS.bell, 26), el("span", { text: t("notifications") }))))];
  }
  function kidsScreen() {
    var v = S.kids, tab = S.kidsTab || "stars";
    function seg(id, label) { return el("button", { type: "button", "aria-pressed": String(tab === id), text: label, click: function () { S.kidsTab = id; S.note = ""; render(); } }); }
    var main = tab === "program" ? [t("add_item"), function () { openProgramItem(null); }]
      : tab === "prizes" ? [t("add_prize"), function () { S.note = ""; S.form = { name: "", points: "", icon: "🎁", children: ["all"] }; S.sheet = { kind: "prize" }; render(); }] : null;
    return [
      el("header", { class: "head" }, dayButton(), el("div", { class: "head-text" }, el("div", { class: "eyebrow", text: t("area_Family") }), el("h1", { text: t("children") })),
        el("button", { class: "avatar", type: "button", "aria-label": t("account"), text: (S.me.name || "?").charAt(0).toUpperCase(), click: openAccount })),
      el("main", { class: "main with-nav" },
        main ? el("div", { class: "btn-row span" }, el("button", { class: "btn gold-action", type: "button", disabled: !v, text: main[0], click: main[1] })) : null,
        el("div", { class: "seg kids-seg span" }, seg("stars", t("stars")), seg("program", t("program")), seg("prizes", t("prizes")), seg("board", t("boards"))),
        S.note && !S.sheet ? el("div", { class: "note span", role: "status", text: S.note }) : null,
        v ? (tab === "program" ? programList(v) : tab === "prizes" ? prizeList(v) : tab === "board" ? boardsTab(v) : starsTab(v)) : null)
    ];
  }
  function starsTab(v) {
    var days = [];
    for (var i = 0; i < 7; i++) days.push(addIso(v.today, -i));
    return [
      el("div", { class: "span" }, pills(days.map(function (d) { return [d, dayLabel(d, v.today)]; }), v.date, function (d) { S.kidsDate = d; loadKids(d); })),
      v.focus ? el("div", { class: "focus span", text: v.focus }) : null,
      v.off ? el("div", { class: "span" }, el("span", { class: "tag", text: t(v.off) })) : null,
      v.children.map(function (k) { return kidCard(k, v.date, !v.todayOff); })
    ];
  }
  function programList(v) {
    var rows = [el("div", { class: "kid-card span plain-card" },
      el("label", { for: "focus-in", class: "kid-part", text: t("week_focus") }),
      el("div", { class: "inline-add" },
        el("input", { id: "focus-in", type: "text", maxlength: "120", autocomplete: "off", value: S.form.focus != null ? S.form.focus : v.focus, input: function (e) { S.form.focus = e.target.value; } }),
        el("button", { class: "btn small-btn", type: "button", disabled: S.busy, text: t("save"), click: function () { kidsDo("setFocus", { focus: S.form.focus != null ? S.form.focus : v.focus }, function (j) { if (j.ok) { S.form.focus = null; S.note = t("saved"); } }); } })))];
    PARTS.forEach(function (p) {
      var mine = v.program.filter(function (x) { return x.part === p && x.active; });
      if (!mine.length) return;
      if (p === "chores") {
        v.children.forEach(function (k) {
          var his = mine.filter(function (x) { return x.children[0] === k.id; });
          if (!his.length) return;
          rows.push(el("section", { class: "kid-card", "data-kid": k.color || "#7A5BC7" }, el("h3", { text: partName(p) + " · " + k.name }),
            his.map(function (x, i) {
              return el("div", { class: "kid-row" },
                el("button", { class: "grow plain-text", type: "button", click: function () { openProgramItem(x); } }, el("span", { text: (x.icon ? x.icon + " " : "") + itemTitle(x) }),
                  el("div", { class: "small", text: [t("often_" + x.often), kidTime(x.time), t("n_points", { n: x.points })].join(" · ") })),
                el("button", { class: "tick", type: "button", "aria-label": t("move_up", { item: itemTitle(x) }), disabled: i === 0 || S.busy, click: function () { kidsDo("moveProgramItem", { id: x.id, dir: -1 }); } }, icon(["M6 15l6-6 6 6"], 18)),
                el("button", { class: "tick", type: "button", "aria-label": t("move_down", { item: itemTitle(x) }), disabled: i === his.length - 1 || S.busy, click: function () { kidsDo("moveProgramItem", { id: x.id, dir: 1 }); } }, icon(["M6 9l6 6 6-6"], 18)));
            })));
        });
        return;
      }
      rows.push(el("section", { class: "kid-card plain-card" }, el("h3", { text: partName(p) }), mine.map(function (x) {
        return el("button", { class: "kid-row plain-text wide-row", type: "button", click: function () { openProgramItem(x); } },
          el("span", { class: "kid-icon", text: x.icon || "⭐" }),
          el("div", { class: "grow" }, el("div", { text: itemTitle(x) }), el("div", { class: "small", text: [x.children.map(kidName).join(", "), t("often_" + x.often), kidTime(x.time), t("n_points", { n: x.points })].join(" · ") })));
      })));
    });
    var off = v.program.filter(function (x) { return !x.active; });
    if (off.length) rows.push(el("section", { class: "kid-card plain-card" }, el("h3", { text: t("switched_off") }),
      off.map(function (x) { return el("button", { class: "kid-row plain-text wide-row", type: "button", click: function () { openProgramItem(x); } }, el("span", { class: "grow", text: itemTitle(x) })); })));
    return rows;
  }
  function prizeList(v) {
    return v.prizes.map(function (p) {
      var reached = v.children.map(function (k) { return { k: k, r: k.reached.filter(function (x) { return x.id === p.id; })[0] }; }).filter(function (x) { return x.r; });
      return el("section", { class: "kid-card plain-card" + (p.active ? "" : " faded") },
        el("button", { class: "kid-row plain-text wide-row", type: "button", click: function () { S.note = ""; S.form = { id: p.id, name: p.name, points: String(p.points), icon: p.icon, children: p.children.slice(), active: p.active }; S.sheet = { kind: "prize" }; render(); } },
          el("span", { class: "prize-icon big", text: p.icon || "🎁" }),
          el("div", { class: "grow" }, el("h3", { text: p.name }), el("div", { class: "small", text: t("n_points", { n: p.points }) + " · " + p.children.map(kidName).join(", ") }))),
        reached.map(function (x) {
          return el("div", { class: "kid-row" }, face(x.k, 28), el("span", { class: "grow", text: x.k.name }),
            el("button", { class: "btn small-btn" + (x.r.given ? "" : " gold-action"), type: "button", disabled: S.busy, text: t(x.r.given ? "given" : "mark_given"),
              click: function () { kidsDo("givePrize", { child: x.k.id, prize: p.id, given: !x.r.given }); } }));
        }));
    });
  }
  function boardsTab(v) {
    function linkRow(kind, label) {
      return el("div", { class: "kid-row" }, el("span", { class: "grow", text: label }),
        v.links[kind] ? el("button", { class: "btn small-btn", type: "button", disabled: S.busy, text: t("switch_off"), click: function () { kidsDo("stopDeviceLink", { kind: kind }); } }) : null,
        el("button", { class: "btn small-btn gold-action", type: "button", disabled: S.busy, text: t(v.links[kind] ? "new_link" : "make_link"), click: function () {
          kidsDo("makeDeviceLink", { kind: kind }, function (j) {
            if (!j.ok) { S.note = errorText(j); return; }
            S.kids.links[kind] = true;
            S.sheet = { kind: "link", name: label, link: location.origin + location.pathname + "#" + (kind === "tv" ? "t" : "b") + "=" + j.key };
          });
        } }));
    }
    return [
      el("section", { class: "kid-card plain-card span" }, linkRow("board", t("kids_board")), linkRow("tv", t("tv_display")),
        el("label", { for: "welcome-in", class: "kid-part", text: t("shabbos_welcome") }),
        el("div", { class: "inline-add" },
          el("input", { id: "welcome-in", type: "text", maxlength: "200", autocomplete: "off", value: S.form.welcome != null ? S.form.welcome : v.welcome, input: function (e) { S.form.welcome = e.target.value; } }),
          el("button", { class: "btn small-btn", type: "button", disabled: S.busy, text: t("save"), click: function () { kidsDo("setWelcome", { welcome: S.form.welcome != null ? S.form.welcome : v.welcome }, function (j) { if (j.ok) { S.form.welcome = null; S.note = t("saved"); } }); } }))),
      v.children.map(function (k) {
        return el("button", { class: "kid-card kid-row plain-text wide-row", "data-kid": k.color || "#7A5BC7", type: "button", click: function () { S.note = ""; S.form = { color: k.color }; S.sheet = { kind: "child", child: k }; render(); } },
          face(k, 52), el("h3", { class: "grow", text: k.name }));
      }),
      el("button", { class: "btn wide span", type: "button", text: t("add_child"), click: function () { S.note = ""; S.form = { name: "", color: "#7A5BC7" }; S.sheet = { kind: "child", child: null }; render(); } })
    ];
  }
  function openProgramItem(x) {
    S.note = "";
    S.form = x ? { id: x.id, title: x.title, titleEs: x.titleEs, part: x.part, children: x.children.slice(), often: x.often, time: x.time, points: x.points, icon: x.icon, active: x.active }
      : { id: "", title: "", titleEs: "", part: "chinuch", children: ["all"], often: "daily", time: "any", points: 1, icon: "⭐", active: true };
    S.sheet = { kind: "pitem" };
    render();
  }
  // A photo is made small on the phone before it is kept.
  function shrinkPhoto(file, done) {
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () {
      var c = document.createElement("canvas"), s = 200, w = img.naturalWidth, h = img.naturalHeight, m = Math.min(w, h);
      c.width = s; c.height = s;
      c.getContext("2d").drawImage(img, (w - m) / 2, (h - m) / 2, m, m, 0, 0, s, s);
      URL.revokeObjectURL(url);
      done(c.toDataURL("image/jpeg", 0.78));
    };
    img.onerror = function () { URL.revokeObjectURL(url); done(""); };
    img.src = url;
  }

  // ---- the kids' board and the TV display: opened from a link set up once on that device; they only look
  var SUN = { lat: 40.5884, lon: -73.6579 };   // Long Beach, New York
  function sunset(iso) {
    var p = iso.split("-"), rad = Math.PI / 180;
    var n = Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000 + 2440587.5 - 2451545 + 0.0008);
    var j = n - SUN.lon / 360, M = (357.5291 + 0.98560028 * j) % 360;
    var C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
    var L = (M + C + 180 + 102.9372) % 360, transit = 2451545 + j + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);
    var dec = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad));
    var w = Math.acos((Math.sin(-0.833 * rad) - Math.sin(SUN.lat * rad) * Math.sin(dec)) / (Math.cos(SUN.lat * rad) * Math.cos(dec))) / rad;
    return (transit + w / 360 - 2440587.5) * 86400000;
  }
  // From 18 minutes before sunset on the eve until 50 minutes after sunset on the last day, the board is set and does not change.
  function restNow(v) {
    if (!v.rest || !v.rest.length) return false;
    var now = Date.now(), start = v.rest[0] === v.today ? -Infinity : sunset(v.today) - 18 * 60000;
    return now >= start && now < sunset(v.rest[v.rest.length - 1]) + 50 * 60000;
  }
  var boardTimer = null;
  function loadBoard() {
    api("board", { device: store.get("device") }).then(function (j) {
      if (j.ok) { S.board = j; S.rest = restNow(j); render(); }
      else if (j.error === "bad_key") { store.del("device"); S.board = null; S.note = "link_off"; show("closed"); }
    }).catch(function () {});
  }
  function startBoard() {
    show("board"); loadBoard();
    clearInterval(boardTimer);
    boardTimer = setInterval(function () {
      if (S.screen !== "board") return clearInterval(boardTimer);
      if (S.rest && S.board) { if (!restNow(S.board)) location.reload(); return; }
      loadBoard();
    }, 60000);
  }
  function boardScreen() {
    var v = S.board;
    if (!v) return [el("div", { class: "kids-frame" })];
    if (v.kind === "tv") return tvScreen(v);
    return [el("div", { class: "kids-frame board" },
      el("header", { class: "board-head" }, el("h1", { text: niceDate(v.today, { weekday: "long", month: "long", day: "numeric" }) }), el("div", { class: "heb-big", text: hebDate(v.today) })),
      v.focus ? el("div", { class: "focus", text: v.focus }) : null,
      el("div", { class: "kid-grid" }, v.children.map(function (k) { return kidCard(k, v.today, false); })))];
  }
  function tvScreen(v) {
    var now = new Date();
    var meal = function (title, list) {
      return el("section", { class: "card" }, el("div", { class: "room", text: title }),
        list.length ? list.map(function (d) { return el("div", { class: "tv-dish", text: named(d) }); }) : el("div", { class: "tv-dish quiet", text: "—" }));
    };
    var tiles = v.children.map(function (k) {
      return el("section", { class: "kid-card tv-kid", "data-kid": k.color || "#7A5BC7" },
        el("div", { class: "kid-top" }, face(k, 64), el("div", { class: "grow" }, el("h3", { text: k.name }),
          el("div", { class: "tv-stars", text: "★ " + k.week.stars }))),
        k.items.slice(0, 8).map(function (x) {
          return el("div", { class: "kid-row" + (x.done ? " done" : "") }, el("span", { class: "kid-icon", text: x.icon || "⭐" }), el("span", { class: "grow", text: itemTitle(x) }), x.done ? el("span", { class: "gold-star", text: "★" }) : null);
        }));
    });
    return [el("div", { class: "tv" },
      el("header", { class: "tv-head" },
        el("div", null, el("div", { class: "tv-date", text: niceDate(v.today, { weekday: "long", month: "long", day: "numeric" }) }), el("div", { class: "heb-big", text: hebDate(v.today) })),
        S.rest ? el("div", { class: "tv-welcome", text: v.welcome || t("good_shabbos") })
          : el("div", { class: "tv-clock", text: now.toLocaleTimeString(S.lang === "es" ? "es" : "en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) })),
      el("div", { class: "tv-body" },
        el("div", { class: "kids-panel tv-kids" }, tiles),
        el("div", { class: "tv-side" }, meal(t(v.off || v.tomorrowOff ? "tonight" : "tonights_supper"), v.tonight || []), meal(t("tomorrows_lunch"), v.tomorrowLunch || []))))];
  }
  setInterval(function () { if (S.screen === "board" && S.board && S.board.kind === "tv" && !S.rest) render(); }, 30000);

  // ---- kitchen (admins; build 35, from the plan): a menu by day and meal that feeds the shopping list, dishes, templates, staples
  var COURSES = ["fish", "soup", "salad", "main", "side", "dessert", "breakfast", "fruit", "snack", "other"];
  var MEALS = ["breakfast", "school lunch", "snack", "lunch", "supper", "friday night", "shabbos lunch", "yom tov"];
  var ON_PLATE = ["main", "fish", "soup", "side", "salad", "fruit", "snack", "breakfast", "other", "dessert"];     // the order dishes are named in a meal
  function byCourse(list) { return list.slice().sort(function (a, b) { return at(a) - at(b); }); function at(x) { var i = ON_PLATE.indexOf(x.course); return i < 0 ? 8 : i; } }
  function mealName(m) { return t("meal_" + m.replace(/ /g, "_")); }
  function courseName(c) { return c ? t("course_" + c) : t("course_other"); }
  function loadKitchen() { return look([["kitchen", { week: S.kWeek || "" }]]).catch(never); }
  // A short word at the top of the screen, for something done further down on it.
  var toastBox = el("div", { class: "toast", role: "status", hidden: true }), toastEnd = null;
  document.body.appendChild(toastBox);
  function toast(text) {
    toastBox.textContent = text; toastBox.hidden = false;
    clearTimeout(toastEnd); toastEnd = setTimeout(function () { toastBox.hidden = true; }, 5000);
  }
  function kitchenDo(action, data, after) {
    S.busy = true; render();
    data = Object.assign({ week: S.kWeek || "" }, data);
    return api(action, data).then(function (j) {
      S.busy = false;
      if (j.ok && j.dishes && j.all) { S.kitchen = j; if (!S.kWeek) S.kWeek = j.week; }
      if (after) after(j); else if (!j.ok) S.note = errorText(j);
      render();
    }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
  }
  function kItem(id) { var l = (S.kitchen && S.kitchen.items) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function kDish(id) { var l = (S.kitchen && S.kitchen.dishes) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function named(x) { return x ? (S.lang === "es" && x.nameEs ? x.nameEs : x.name) : ""; }
  function addedText(ids) { return ids.map(function (id) { return named(kItem(id)); }).filter(String).join(", "); }

  function kitchenScreen() {
    var v = S.kitchen, tab = S.kTab || "menu";
    function seg(id, label) { return el("button", { type: "button", "aria-pressed": String(tab === id), text: label, click: function () { S.kTab = id; S.note = ""; render(); } }); }
    var main = tab === "dishes" ? [t("add_dish"), function () { openDish(null); }]
      : tab === "staples" ? [t("add_staple"), function () { S.note = ""; S.form = { q: "" }; S.sheet = { kind: "stapleadd" }; render(); }]
      : [t("use_template"), function () { S.note = ""; S.sheet = { kind: "templates" }; render(); }];
    var editing = tab === "menu" && v && v.templates.filter(function (x) { return x.id === S.kTpl; })[0];
    if (editing) return [header(t("kitchen"), t("edit_template")), el("main", { class: "main with-nav" }, templateWeek(v, editing))];
    return [
      header(t("area_Family"), t("kitchen")),
      el("main", { class: "main with-nav" },
        el("div", { class: "btn-row span" }, el("button", { class: "btn main-action", type: "button", disabled: !v, text: main[0], click: main[1] })),
        el("div", { class: "seg" }, seg("menu", t("menu")), seg("dishes", t("dishes")), seg("staples", t("staples"))),
        v ? (tab === "dishes" ? dishList(v) : (tab === "staples" ? stapleList(v) : menuWeek(v))) : null)
    ];
  }
  function weekShown() { var v = S.kitchen; return S.kWeek || addIso(v.today, -weekdayOf(v.today)); }
  function weekName(v) {
    var now = addIso(v.today, -weekdayOf(v.today)), wk = weekShown();
    if (wk === now) return t("this_week");
    if (wk === addIso(now, 7)) return t("next_week");
    return t("week_of", { d: niceDate(wk, { month: "short", day: "numeric" }) });
  }
  var SIDES = ["side", "salad", "soup"];
  // One day's meals, on the menu or in a template. o: label (for the ear), sides (offer a side and a dessert), swap(line), add(meal, courses).
  function dayMeals(rows, o) {
    return MEALS.filter(function (m) { return rows.some(function (r) { return r.meal === m; }); }).map(function (meal) {
      var mine = byCourse(rows.filter(function (r) { return r.meal === meal; }).map(function (r) { return Object.assign({ course: (kDish(r.dish) || {}).course }, r); }));
      var add = function (key, courses) { return el("button", { type: "button", text: t(key), "aria-label": t(key + "_to", { d: o.label }), click: function () { o.add(meal, courses); } }); };
      var sides = mine.filter(function (r) { return SIDES.indexOf(r.course) > -1; }).length, more = [];
      if (meal === "supper" && o.sides) { if (sides < 2) more.push(add("add_side", SIDES)); if (!mine.some(function (r) { return r.course === "dessert"; })) more.push(add("add_dessert", ["dessert"])); }
      return [el("div", { class: "room", text: mealName(meal) }), mine.map(function (r) {
        var dish = kDish(r.dish), list = r.proposed || !r.added ? "" : addedText(r.added), lead = SIDES.indexOf(r.course) < 0;
        return el("button", { class: "row plain dish-row", type: "button", "aria-label": t("swap_named", { dish: named(dish) }), click: function () { o.swap(r); } },
          tile(dishIcon(dish), "k"),
          el("div", { class: "grow" }, el("div", { class: lead ? "title" : "side", text: named(dish) || "?" }), list ? el("div", { class: "small quiet", text: t("on_the_list", { items: list }) }) : null),
          icon(ICONS.swap, 18));
      }), more.length ? el("div", { class: "pills tiny more-dishes" }, more) : null];
    });
  }
  function usualMeal(wd) { return wd === 5 ? "friday night" : (wd === 6 ? "shabbos lunch" : "supper"); }
  function openMenuSheet(sheet, form) { S.note = ""; S.form = form; S.sheet = sheet; render(); }
  function editTemplateOf(id) { S.note = ""; S.sheet = null; S.kTpl = id; window.scrollTo(0, 0); render(); }
  // Swiping a whole day (owner, December 29, 2026): right to put it in a template, left to make it tomorrow. Tapping the day's name offers both.
  var MOVES = ["breakfast", "school lunch", "snack", "lunch", "supper"];
  function openDay(d, label, part) { openMenuSheet({ kind: "day", date: d, label: label, part: part }, { tpl: S.kitchen.templateOf[weekShown()] || (S.kitchen.templates[0] || {}).id || "" }); }
  function menuWeek(v) {
    var wk = weekShown(), days = [];
    var go = function (n) { S.kWeek = addIso(wk, n); S.note = ""; if (S.kWeek >= v.from && S.kWeek <= v.to) render(); else loadKitchen(); };
    for (var i = 0; i < 7; i++) days.push(addIso(wk, i));
    var menu = v.all.filter(function (m) { return m.date >= wk && m.date <= days[6]; }), waiting = menu.filter(function (m) { return m.proposed; }).length;
    var tpl = v.templates.filter(function (x) { return x.id === v.templateOf[wk]; })[0], soon = wk <= addIso(v.today, 7 - weekdayOf(v.today));
    return [
      el("div", { class: "week-bar span" },
        el("button", { class: "btn round", type: "button", "aria-label": t("earlier_week"), click: function () { go(-7); } }, icon(["M15 6l-6 6 6 6"], 20)),
        el("h2", { text: weekName(v) }),
        el("button", { class: "btn round", type: "button", "aria-label": t("later_week"), click: function () { go(7); } }, icon(["M9 6l6 6-6 6"], 20))),
      v.templates.length ? el("div", { class: "tpl-line span" }, tpl ? el("span", { class: "chip", text: tpl.name }) : null,
        el("button", { class: "btn tiny-btn", type: "button", click: function () { editTemplateOf((tpl || v.templates[0]).id); } }, icon(ICONS.pencil, 15), el("span", { text: t("edit_template") }))) : null,
      S.note && !S.sheet ? el("div", { class: "note span", role: "status", text: S.note }) : null,
      waiting && soon ? el("section", { class: "card attention span" }, el("div", { class: "card-top" }, el("h2", { text: t("to_confirm") }), el("span", { class: "chip", text: t(waiting === 1 ? "one_dish" : "n_dishes", { n: waiting }) })),
        el("button", { class: "btn main-action wide", type: "button", disabled: S.busy, text: t("confirm_menu"), click: function () {
          kitchenDo("confirmMenu", {}, function (j) { S.note = !j.ok ? errorText(j) : (j.added.length ? t("added_to_list", { items: addedText(j.added) }) : t("menu_confirmed")); });
        } })) : null,
      days.map(function (d) {
        var rows = menu.filter(function (m) { return m.date === d; });
        var label = withHeb(niceDate(d, { weekday: "long", day: "numeric" }), d);
        var toTpl = rows.length && v.templates.length ? function () { openDay(d, label, "template"); } : null;
        var toNext = d !== v.nextDay && rows.some(function (r) { return MOVES.indexOf(r.meal) > -1; }) ? function () { openDay(d, label, "tomorrow"); } : null;
        var card = el("section", { class: "card swipe-top" + (d === v.today ? " is-today" : "") },
          el("div", { class: "card-top" }, toTpl || toNext ? el("h2", null, el("button", { class: "day-name", type: "button", text: label, click: function () { openDay(d, label, ""); } })) : el("h2", { text: label }),
            el("button", { class: "btn round", type: "button", "aria-label": t("add_to_day", { d: label }), click: function () { openMenuSheet({ kind: "menuadd", date: d, label: label }, { q: "", meal: usualMeal(weekdayOf(d)) }); } }, icon(ICONS.plus, 20))),
          dayMeals(rows, { label: label, sides: d >= v.today, swap: function (r) { openMenuSheet({ kind: "swap", line: r, label: label }, { q: "" }); },
            add: function (meal, courses) { openMenuSheet({ kind: "menuadd", date: d, label: label }, { q: "", meal: meal, courses: courses }); } }));
        return swipeBox(card, " day", toTpl && { go: toTpl, icon: icon(ICONS.pencil, 18), text: t("template") }, toNext && { go: toNext, icon: icon(["M5 12h14", "M13 6l6 6-6 6"], 18), text: nextName(v) });
      }),
      menu.length ? el("button", { class: "btn wide span", type: "button", text: t("save_template"), click: function () { S.note = ""; S.form = { name: "", id: "" }; S.sheet = { kind: "savetemplate" }; render(); } }) : null
    ];
  }
  function nextName(v) { return v.nextDay === addIso(v.today, 1) ? t("tomorrow") : niceDate(v.nextDay, { weekday: "long" }); }
  function dishNames(rows) { return byCourse(rows.map(function (r) { return Object.assign({}, kDish(r.dish)); })).map(named).filter(String).join(", "); }
  // A template, day by day (owner, December 29, 2026). What is changed here also changes the weeks ahead that still follow it.
  function templateWeek(v, x) {
    var edit = function (day, op, data, after) { kitchenDo("editTemplate", Object.assign({ id: x.id, op: op, day: day }, data), after); };
    return [
      el("div", { class: "btn-row span" }, el("button", { class: "btn main-action", type: "button", text: t("done"), click: function () { S.kTpl = ""; S.note = ""; window.scrollTo(0, 0); render(); } })),
      el("div", { class: "span" }, pills(v.templates.map(function (y) { return [y.id, y.name]; }), x.id, function (id) { S.kTpl = id; S.note = ""; render(); })),
      el("input", { id: "tpl-rename-" + x.id, class: "span", type: "text", maxlength: "60", autocomplete: "off", "aria-label": t("name"), value: x.name, change: function (e) {
        var name = e.target.value.trim();
        if (name && name !== x.name) edit(0, "name", { name: name }); else render();
      } }),
      S.note && !S.sheet ? el("div", { class: "note span", role: "status", text: S.note }) : null,
      [0, 1, 2, 3, 4, 5, 6].map(function (day) {
        var label = niceDate("2026-12-" + (20 + day), { weekday: "long" }), rows = x.rows.filter(function (r) { return r.day === day; });
        var add = function (meal, courses) { openMenuSheet({ kind: "menuadd", tpl: x.id, day: day, label: x.name + " · " + label }, { q: "", meal: meal, courses: courses }); };
        return el("section", { class: "card" },
          el("div", { class: "card-top" }, el("h2", { text: label }), el("button", { class: "btn round", type: "button", "aria-label": t("add_to_day", { d: label }), click: function () { add(usualMeal(day)); } }, icon(ICONS.plus, 20))),
          dayMeals(rows, { label: label, sides: true, add: add, swap: function (r) { openMenuSheet({ kind: "swap", tpl: x.id, line: r, label: x.name + " · " + label }, { q: "" }); } }));
      })
    ];
  }
  function dishList(v) {
    var list = v.dishes.filter(function (d) { return d.active; });
    var off = v.dishes.filter(function (d) { return !d.active; });
    if (!v.dishes.length) return null;
    return COURSES.concat([""]).map(function (c) {
      var mine = list.filter(function (d) { return (d.course || "") === c || (!c && COURSES.indexOf(d.course) < 0); }).sort(function (a, b) { return named(a).localeCompare(named(b)); });
      if (!mine.length) return null;
      return el("section", { class: "card" }, el("div", { class: "card-top" }, el("h2", { text: c ? courseName(c) : t("course_none") })),
        mine.map(function (d) {
          return el("button", { class: "row plain", type: "button", click: function () { openDish(d); } },
            tile(dishIcon(d), "k"),
            el("div", { class: "grow" }, el("div", { class: "title", text: named(d) }),
              el("div", { class: "small quiet", text: [d.meals.map(mealName).join(", "), d.ingredients.length ? t(d.ingredients.length === 1 ? "one_ingredient" : "n_ingredients", { n: d.ingredients.length }) : "", d.preps.length ? t("prepared_before") : ""].filter(String).join(" · ") })));
        }));
    }).concat(off.length ? [el("section", { class: "card" }, el("div", { class: "card-top" }, el("h2", { text: t("switched_off") })),
      off.map(function (d) { return el("button", { class: "row plain", type: "button", click: function () { openDish(d); } }, el("span", { class: "grow quiet", text: named(d) })); }))] : []);
  }
  function stapleList(v) {
    var list = v.items.filter(function (x) { return x.staple; });
    if (!list.length) return null;
    var places = [];
    list.forEach(function (x) { if (places.indexOf(x.where) < 0) places.push(x.where); });
    places.sort(function (a, b) { return !a ? 1 : (!b ? -1 : a.localeCompare(b)); });
    return el("section", { class: "card span" }, places.map(function (p) {
      return [el("div", { class: "room", text: p || t("no_place") }), list.filter(function (x) { return x.where === p; }).sort(function (a, b) { return named(a).localeCompare(named(b)); }).map(function (x) {
        var on = v.onList.indexOf(x.id) > -1;
        return el("div", { class: "row" },
          el("button", { class: "grow plain-text", type: "button", click: function () { S.note = ""; S.form = { minimum: x.minimum, where: x.where }; S.sheet = { kind: "staple", item: x }; render(); } },
            el("div", { class: "title", text: named(x) }), x.minimum ? el("div", { class: "small quiet", text: t("keep_n", { n: x.minimum }) }) : null),
          on ? el("span", { class: "chip", text: t("on_list") })
            : el("button", { class: "btn small-btn", type: "button", disabled: S.busy, text: t("were_low"), click: function () {
              S.busy = true; render();
              api("outOf", { item: x.id }).then(function () { S.busy = false; loadKitchen(); }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
            } }));
      })];
    }));
  }
  function openDish(d, after) {
    S.note = "";
    S.form = d ? { id: d.id, name: d.name, nameEs: d.nameEs, course: d.course, meals: d.meals.slice(), notes: d.notes, active: d.active,
      ings: d.ingredients.map(function (g) { return { item: g.item, quantity: g.quantity }; }), q: "",
      preps: d.preps.map(function (p) { return { id: p.id, titleEn: p.titleEn, titleEs: p.titleEs, days: p.days, owners: p.owners.slice() }; }) }
      : { id: "", name: (after && after.name) || "", nameEs: "", course: "", meals: after && after.meal ? [after.meal] : [], notes: "", active: true, ings: [], q: "", preps: [] };
    if (!d && after && after.course) S.form.course = after.course;
    S.sheet = { kind: "dish", after: after || null };
    render();
  }

  // ---- staff (build 34, from the plan): Maria enters the hours she came, answers suggested hours, sees her days off and
  // reports what the house is out of. Admins see hours and pay by week, the rate, suggested hours with their answers, and days off.
  function addIso(iso, n) { var p = iso.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)).toISOString().slice(0, 10); }
  function weekdayOf(iso) { var p = iso.split("-"); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay(); }
  function money(n) { return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n || 0); }
  function hoursText(h) { return t("n_hours", { n: (h || 0).toLocaleString(S.lang === "es" ? "es" : "en-US", { maximumFractionDigits: 2 }) }); }
  function timeText(v) {
    var m = /^(\d\d):(\d\d)$/.exec(v || "");
    if (!m) return v || "";
    return new Date(Date.UTC(2026, 0, 1, +m[1], +m[2])).toLocaleTimeString(S.lang === "es" ? "es" : "en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
  }
  function span(a, b) { return timeText(a) + " – " + timeText(b); }
  function dayLabel(iso, today) { return iso === today ? t("today") : niceDate(iso, { weekday: "short" }) + " " + Number(iso.slice(8)); }
  function rangeText(from, to) {
    var a = niceDate(from, { month: "short", day: "numeric" });
    return from === to ? a : a + " – " + niceDate(to, { month: "short", day: "numeric" });
  }
  function loadWork() { return look([["myWork"]]).catch(never); }
  function workDo(action, data, after) {
    S.busy = true; render();
    return api(action, data).then(function (j) {
      S.busy = false;
      if (j.ok && j.hours) S.work = j;
      if (after) after(j);
      render();
    }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
  }
  // Suggested hours waiting for her answer. Once she answers, the suggestion leaves her screen.
  function offersCard() {
    var list = (S.work && S.work.offers) || [];
    if (!list.length) return null;
    return el("section", { class: "card attention span" },
      el("div", { class: "card-top" }, el("h2", { text: t("suggested_hours") }), el("span", { class: "chip", text: String(list.length) })),
      list.map(function (o) {
        return el("div", { class: "row wrap" },
          el("div", { class: "grow" }, el("div", { class: "title", text: niceDate(o.date, { weekday: "long", day: "numeric", month: "long" }) }),
            el("div", { class: "small quiet", text: [span(o.start, o.end), o.note].filter(String).join(" · ") })),
          el("div", { class: "btn-row" },
            el("button", { class: "btn small-btn", type: "button", disabled: S.busy, text: t("cant"), click: function () { workDo("answerOffer", { id: o.id, answer: "cant" }); } }),
            el("button", { class: "btn small-btn", type: "button", disabled: S.busy, text: t("other_time"), click: function () { S.note = ""; S.form = { start: o.start, end: o.end }; S.sheet = { kind: "othertime", offer: o }; render(); } }),
            el("button", { class: "btn small-btn main-action", type: "button", disabled: S.busy, text: t("accept"), click: function () { workDo("answerOffer", { id: o.id, answer: "accept" }); } })));
      }));
  }
  // The hours she came: a day, and how many hours, in half hours or typed.
  function hoursCard() {
    var w = S.work;
    if (!w) return null;
    var f = S.hoursForm || (S.hoursForm = { date: w.today, hours: 0 });
    var days = [];
    for (var i = 0; days.length < 6 && i < 10; i++) { var d = addIso(w.today, -i); if (weekdayOf(d) !== 6) days.push(d); }
    var had = function (iso) { var x = w.hours.filter(function (h) { return h.date === iso; })[0]; return x ? x.hours : 0; };
    var step = function (n) { f.hours = Math.max(0, Math.min(16, Math.round(((+f.hours || 0) + n) * 2) / 2)); render(); };
    return el("section", { class: "card span" },
      el("div", { class: "card-top" }, el("h2", { text: t("my_hours") })),
      pills(days.map(function (d) { return [d, dayLabel(d, w.today)]; }), f.date, function (d) { f.date = d; f.hours = had(d) || f.hours; render(); }),
      el("div", { class: "stepper" },
        el("button", { class: "btn round", type: "button", "aria-label": t("less"), click: function () { step(-0.5); } }, icon(["M5 12h14"], 20)),
        el("input", { id: "hours-n", type: "number", inputmode: "decimal", min: "0", max: "16", step: "0.25", "aria-label": t("hours"), value: String(f.hours || 0), input: function (e) { f.hours = e.target.value; } }),
        el("button", { class: "btn round", type: "button", "aria-label": t("more"), click: function () { step(0.5); } }, icon(["M12 5v14", "M5 12h14"], 20)),
        el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
          workDo("logHours", { date: f.date, hours: f.hours }, function (j) { S.note = j.ok ? t("saved") : errorText(j); });
        } })),
      S.note && !S.sheet ? el("div", { class: "note", role: "status", text: S.note }) : null,
      w.hours.filter(function (h) { return h.date >= addIso(w.today, -13); }).map(function (h) {
        return el("button", { class: "row plain", type: "button", click: function () { f.date = h.date; f.hours = h.hours; render(); } },
          el("span", { class: "grow", text: withHeb(niceDate(h.date, { weekday: "long", day: "numeric" }), h.date) }), el("span", { class: "strong", text: hoursText(h.hours) }));
      }));
  }
  function daysOffCard() {
    var list = (S.work && S.work.daysOff) || [];
    if (!list.length) return null;
    return el("section", { class: "card span" }, el("div", { class: "card-top" }, el("h2", { text: t("days_off") })),
      list.map(function (x) { return el("div", { class: "row" }, el("span", { class: "grow", text: rangeText(x.from, x.to) }), el("span", { class: "small quiet", text: t("off_" + x.type) })); }));
  }
  function outOfButton() {
    return el("button", { class: "btn wide span", type: "button", text: t("out_of"), click: function () {
      S.note = ""; S.form = { q: "" }; S.sheet = { kind: "outof" }; render();
      if (!S.outOfItems) api("outOfItems").then(function (j) { if (j.ok) { S.outOfItems = j.items; render(); } }).catch(function () {});
    } });
  }
  function staffWork() {
    if (!S.me || S.me.role !== "member") return null;
    return [hoursCard(), daysOffCard(), outOfButton(), el("button", { class: "btn wide span", type: "button", text: t("k_manual"), click: openManual })];
  }

  // For admins, under People: each staff member's hours and pay, rate, suggested hours and days off.
  function loadStaff() { return look([["staff"]]).catch(never); }
  function staffDo(action, data, after) {
    S.busy = true; render();
    return api(action, data).then(function (j) {
      S.busy = false;
      if (j.ok && j.people) S.staff = j;
      if (after) after(j);
      render();
    }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
  }
  var OFFER_STATUS = { offered: "waiting", accepted: "accepted", declined: "declined", "new time suggested": "other_time" };
  function staffCard(p) {
    var today = S.staff.today, week = addIso(today, -weekdayOf(today));
    var now = p.weeks.filter(function (w) { return w.week === week; })[0] || { hours: 0, amount: 0 };
    return el("section", { class: "card span" },
      el("div", { class: "card-top" }, el("h2", { text: p.name }), el("span", { class: "chip", text: hoursText(now.hours) })),
      el("div", { class: "row" },
        el("div", { class: "grow" }, el("div", { class: "title", text: t("this_week") }), el("div", { class: "small quiet", text: hoursText(now.hours) + (p.rate ? " · " + money(now.amount) : "") })),
        el("button", { class: "btn small-btn", type: "button", text: t("hours"), click: function () { S.note = ""; S.form = { member: p.id, date: today, hours: "" }; S.sheet = { kind: "hours", person: p }; render(); } })),
      el("div", { class: "row" },
        el("div", { class: "grow" }, el("div", { class: "title", text: t("rate") }), el("div", { class: "small quiet", text: p.rate ? t("per_hour", { m: money(p.rate) }) + (p.rateFrom ? " · " + t("since", { d: niceDate(p.rateFrom, { month: "short", day: "numeric" }) }) : "") : t("no_rate") })),
        el("button", { class: "btn small-btn", type: "button", text: t("change"), click: function () { S.note = ""; S.form = { member: p.id, rate: p.rate || "", from: today }; S.sheet = { kind: "rate", person: p }; render(); } })),
      p.weeks.filter(function (w) { return w.week !== week; }).slice(0, 6).map(function (w) {
        return el("div", { class: "row" },
          el("div", { class: "grow" }, el("div", { class: "title", text: t("week_of", { d: niceDate(w.week, { month: "short", day: "numeric" }) }) }),
            el("div", { class: "small quiet", text: [hoursText(w.hours), p.rate || w.amount ? money(w.amount) : "", w.paid ? t("paid_on", { d: niceDate(w.paidOn || today, { month: "short", day: "numeric" }) }) : ""].filter(String).join(" · ") })),
          el("button", { class: "btn small-btn" + (w.paid ? "" : " main-action"), type: "button", disabled: S.busy, text: t(w.paid ? "not_paid" : "mark_paid"),
            click: function () { staffDo("markPaid", { member: p.id, week: w.week, paid: !w.paid }); } }));
      }),
      p.offers.length ? el("div", { class: "room", text: t("suggested_hours") }) : null,
      p.offers.length ? p.offers.map(function (o) {
        var other = o.status === "new time suggested";
        return el("div", { class: "row wrap" },
          el("div", { class: "grow" }, el("div", { class: "title", text: niceDate(o.date, { weekday: "short", month: "short", day: "numeric" }) + " · " + span(o.start, o.end) }),
            el("div", { class: "small quiet", text: [t(OFFER_STATUS[o.status] || "waiting"), other ? span(o.suggestedStart, o.suggestedEnd) : "", o.note].filter(String).join(" · ") })),
          other ? el("div", { class: "btn-row" },
            el("button", { class: "btn small-btn", type: "button", disabled: S.busy, text: t("decline"), click: function () { staffDo("decideOffer", { id: o.id, accept: false }); } }),
            el("button", { class: "btn small-btn main-action", type: "button", disabled: S.busy, text: t("accept"), click: function () { staffDo("decideOffer", { id: o.id, accept: true }); } }))
            : (o.status === "offered" ? el("button", { class: "tick", type: "button", "aria-label": t("cancel_offer"), click: function () { staffDo("cancelOffer", { id: o.id }); } }, icon(["M6 6l12 12", "M18 6L6 18"], 18)) : null));
      }) : null,
      p.daysOff.length ? el("div", { class: "room", text: t("days_off") }) : null,
      p.daysOff.map(function (x) {
        return el("div", { class: "row" },
          el("div", { class: "grow" }, el("div", { class: "title", text: rangeText(x.from, x.to) }), el("div", { class: "small quiet", text: [t("off_" + x.type), x.paid ? t("paid") : t("unpaid"), x.note].filter(String).join(" · ") })),
          el("button", { class: "tick", type: "button", "aria-label": t("remove_day_off"), click: function () { staffDo("removeTimeOff", { id: x.id }); } }, icon(["M6 6l12 12", "M18 6L6 18"], 18)));
      }),
      el("div", { class: "row" }, el("span", { class: "grow small quiet", text: t("year_total", { y: today.slice(0, 4), h: hoursText(p.year.hours), m: money(p.year.paid) }) })),
      el("div", { class: "btn-row" },
        el("button", { class: "btn", type: "button", text: t("day_off"), click: function () { S.note = ""; S.form = { member: p.id, from: today, to: today, type: "vacation", paid: true, note: "" }; S.sheet = { kind: "dayoff", person: p }; render(); } }),
        el("button", { class: "btn main-action", type: "button", text: t("suggest_hours"), click: function () { S.note = ""; S.form = { member: p.id, date: "", start: "09:00", end: "13:00", note: "" }; S.sheet = { kind: "offer", person: p }; render(); } })));
  }
  function staffCards() { return S.staff ? S.staff.people.map(staffCard) : null; }

  // Requests from "We're out of", waiting for an admin, at the top of the shopping list.
  function requestsCard(v) {
    var list = v.requests || [];
    if (!list.length) return null;
    return el("section", { class: "card attention" },
      el("div", { class: "card-top" }, el("h2", { text: t("requests") }), el("span", { class: "chip", text: String(list.length) })),
      list.map(function (r) {
        var x = r.item ? itemOf(r.item) : null;
        return el("div", { class: "row wrap" },
          el("div", { class: "grow" }, el("div", { class: "title", text: x ? itemName(x) : r.text }), el("div", { class: "small quiet", text: r.by })),
          el("div", { class: "btn-row" },
            el("button", { class: "btn small-btn", type: "button", disabled: S.busy, text: t("decline"), click: function () { shopDo("decideRequest", { id: r.id, approve: false }); } }),
            el("button", { class: "btn small-btn main-action", type: "button", disabled: S.busy, text: t("approve"), click: function () { shopDo("decideRequest", { id: r.id, approve: true }); } })));
      }));
  }

  // ---- shopping (admins; owner, December 22, 2026): stores, products with a main and a backup store and an aisle at each
  // store, and one running list split by store. No this week or next week: an item is on the list or it is not, and what is
  // not bought goes to Next time, which shows for the rest of the day like a summary of the shop.
  var PCATS = ["Produce", "Dairy and eggs", "Meat and fish", "Bread and wraps", "Snacks", "Pantry", "Baking", "Spices", "Sauces and condiments", "Coffee and tea", "Drinks", "Frozen", "Paper and plastic", "Household", "Alcohol"];
  var STORE_GROUPS = ["main", "secondary", "meat"];
  function pcatAt(c) { var i = PCATS.indexOf(c); return i < 0 ? 99 : i; }
  function pcat(c) { var i = PCATS.indexOf(c); return i > -1 ? t("pcat_" + i) : (c || t("pcat_other")); }
  function kindOf(x) { return PCATS.indexOf(x.category) > -1 ? x.category : ""; }
  function loadShop() { return look([["shop"]]).catch(never); }
  // Every change answers with the screen as it now stands.
  function shopDo(action, data, after) {
    S.busy = true;
    return api(action, data).then(function (j) {
      S.busy = false;
      if (j.ok) S.shop = j;
      if (after) after(j); else if (!j.ok) loadShop();
      render();
    }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); loadShop(); });
  }
  function itemOf(id) {
    var list = (S.shop && S.shop.items) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function storeOf(name) {
    var list = (S.shop && S.shop.stores) || [];
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
  }
  function itemName(x) { return x ? (S.lang === "es" && x.nameEs ? x.nameEs : x.name) : ""; }
  function aisleAt(x, storeName) { return (x && x.aisles && storeName && x.aisles[storeName]) || ""; }
  function openStores() { return S.shop.stores.filter(function (s) { return s.active; }).map(function (s) { return s.name; }); }
  function nextStore(r) {               // where "not there" sends it: the backup store, else the main store, if not tried yet
    var x = itemOf(r.item) || {}, tried = r.notFoundAt.concat(r.store ? [r.store] : []), open = openStores();
    return [x.backup, x.store].filter(function (s) { return s && tried.indexOf(s) < 0 && open.indexOf(s) > -1; })[0] || "";
  }
  function bySort(a, b) { return (pcatAt(a.category) - pcatAt(b.category)) || itemName(a).localeCompare(itemName(b)); }
  function byRow(a, b) { return bySort(itemOf(a.item) || {}, itemOf(b.item) || {}); }
  function openItem(x, name, addTo, storeName) {
    S.note = "";
    S.form = x ? { id: x.id, name: x.name, nameEs: x.nameEs, category: x.category, store: x.store, backup: x.backup, quantity: x.quantity, everyWeek: x.everyWeek, active: x.active, aisle: aisleAt(x, x.store), newAisle: "" }
      : { name: name || "", nameEs: "", category: "Pantry", store: storeName || "", backup: "", quantity: "", everyWeek: false, active: true, addTo: !!addTo, aisle: "", newAisle: "" };
    S.sheet = { kind: "item" }; render();
  }
  function savePic(id, data) {
    var x = itemOf(id), before = x && x.pic;
    if (!x) return;
    x.pic = data ? "new" : ""; pics[id] = data ? { v: "new", d: data } : null; S.note = ""; render();              // shown at once
    api("savePicture", { item: id, picture: data }).then(function (j) {
      if (!j.ok) { x.pic = before; pics[id] = null; S.note = errorText(j); return render(); }
      x = itemOf(id) || x; x.pic = j.pic;
      if (data) { pics[id] = { v: j.pic, d: data }; store.set("pic_" + id, JSON.stringify(pics[id])); } else { pics[id] = null; store.del("pic_" + id); }
      render();
    }).catch(function () { x.pic = before; pics[id] = null; S.note = t("no_answer"); render(); });
  }
  // What was bought (owner, December 29, 2026): a picture of the groceries or the receipt. The products in it are ticked off the
  // list, and what has to be done with them becomes the helper's tasks for the day chosen.
  var AT_HOME = ["bag", "cut", "wash", "freeze"];
  var boughtFile = el("input", { id: "bought-file", class: "hidden-file", type: "file", accept: "image/*", tabindex: "-1", "aria-hidden": "true", change: function () {
    var file = boughtFile.files && boughtFile.files[0];
    boughtFile.value = "";
    if (!file) return;
    if (!S.sheet || S.sheet.kind !== "bought") { S.sheet = { kind: "bought", found: [], days: [] }; S.form = { date: "" }; }
    var sh = S.sheet;
    S.note = ""; sh.reading = true; render();
    var stop = function (note) { sh.reading = false; S.note = note; render(); };
    shrinkBig(file, function (d) {
      if (!d) return stop(t("bad_photo"));
      api("readBought", { image: d }).then(function (j) {
        if (S.sheet !== sh) return;
        if (!j.ok) return stop(errorText(j));
        var have = {};
        sh.found.forEach(function (g) { have[g.item || g.name.toLowerCase()] = 1; });
        j.found.forEach(function (g) { if (!have[g.item || g.name.toLowerCase()]) sh.found.push(g); });
        sh.days = j.days; sh.today = j.today; sh.helper = j.helper;
        if (!S.form.date) S.form.date = j.days[1] || j.days[0];
        stop(sh.found.length ? "" : t("nothing_seen"));
      }).catch(function () { stop(t("no_answer")); });
    }, 1800);
  } });
  document.body.appendChild(boughtFile);
  function boughtBody(sh) {
    var jobs = sh.found.some(function (g) { return g.home; });
    return [
      el("h2", { text: t("what_i_bought") }),
      sh.found.map(function (g, i) {
        return el("div", { class: "bought" },
          el("div", { class: "ing-line" }, pic({ id: g.item, pic: g.pic }), el("span", { class: "grow title", text: S.lang === "es" && g.nameEs ? g.nameEs : g.name }), g.onList ? el("span", { class: "chip", text: t("on_list") }) : (g.item ? null : el("span", { class: "chip", text: t("new_word") })),
            el("button", { class: "tick", type: "button", "aria-label": t("remove_item", { item: g.name }), click: function () { sh.found.splice(i, 1); render(); } }, icon(["M6 6l12 12", "M18 6L6 18"], 18))),
          el("div", { class: "pills tiny" }, AT_HOME.map(function (k) { return el("button", { type: "button", "aria-pressed": String(g.home === k), text: t("home_" + k), click: function () { g.home = g.home === k ? "" : k; render(); } }); })));
      }),
      sh.reading ? el("div", { class: "row quiet", role: "status", text: t("reading_picture") }) : el("div", { class: "note", role: "status", text: S.note }),
      jobs && sh.days.length ? [el("div", { class: "room", text: sh.helper }), pills(sh.days.map(function (d) { return [d, dayLabel(d, sh.today)]; }), S.form.date, function (d) { S.form.date = d; render(); })] : null,
      el("button", { class: "btn wide", type: "button", disabled: !!sh.reading, text: t("another_picture"), click: function () { boughtFile.click(); } }),
      el("div", { class: "btn-row" },
        el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
        el("button", { class: "btn main-action", type: "button", disabled: S.busy || !!sh.reading || !sh.found.length, text: t("save"), click: function () {
          shopDo("putAway", { date: S.form.date, items: sh.found.map(function (g) { return { item: g.item, name: g.item ? "" : g.name, home: g.home }; }) }, function (j) {
            if (!j.ok) { S.note = errorText(j); return; }
            S.sheet = null; S.form = {}; S.shopTab = "list";
          });
        } }))
    ];
  }
  // ---- receipts (owner, January 1, 2027; build 47): a picture of a receipt is read into its lines, looked over and kept. What was
  // paid gives each product its price, shown on the list with a sum for each store.
  function rowCost(r) {
    var p = S.shop && S.shop.prices && S.shop.prices[r.item], m = /^\s*(\d{1,2})(?![\d\/.,:])/.exec(r.quantity || "");
    return p ? p.each * (m ? +m[1] : 1) : null;
  }
  function aboutCost(rows) {
    var sum = 0, any = false;
    rows.forEach(function (r) { var c = rowCost(r); if (c !== null) { sum += c; any = true; } });
    return any ? el("span", { class: "small quiet", text: t("about_money", { sum: money(sum) }) }) : null;
  }
  function loadReceipts() { return look([["receipts"]]).catch(never); }
  var receiptFile = el("input", { id: "receipt-file", class: "hidden-file", type: "file", accept: "image/*", tabindex: "-1", "aria-hidden": "true", change: function () {
    var file = receiptFile.files && receiptFile.files[0];
    receiptFile.value = "";
    if (!file) return;
    var sh = { kind: "receipt", lines: [], reading: true };
    S.sheet = sh; S.form = { store: "", date: "", total: "" }; S.note = ""; render();
    var stop = function (note) { sh.reading = false; S.note = note; render(); };
    shrinkBig(file, function (d) {
      if (!d) return stop(t("bad_photo"));
      api("readReceipt", { image: d }).then(function (j) {
        if (S.sheet !== sh) return;
        if (!j.ok) return stop(errorText(j));
        sh.lines = j.lines.map(function (l) { l.product = true; return l; }); sh.file = j.file; sh.today = j.today; sh.tax = j.tax;
        S.form = { store: j.store, date: j.today, total: j.total.toFixed(2) };
        stop(sh.lines.length ? "" : t("nothing_seen"));
      }).catch(function () { stop(t("no_answer")); });
    }, 2200);
  } });
  document.body.appendChild(receiptFile);
  function receiptLine(l, tools) {
    var name = S.lang === "es" && l.nameEs ? l.nameEs : l.name, many = l.quantity !== 1 ? t("n_at", { n: l.quantity, each: money(l.amount / l.quantity) }) : "";
    return el("div", { class: "ing-line receipt-line" }, pic({ id: l.item, pic: l.pic }),
      el("div", { class: "grow" }, el("div", { class: "title", text: name }), many ? el("div", { class: "small quiet", text: many }) : null),
      tools, el("span", { class: "price", text: money(l.amount) }));
  }
  function receiptBody(sh) {
    var rf = S.form, names = openStores().slice();
    if (rf.store && names.indexOf(rf.store) < 0) names.unshift(rf.store);
    if (sh.reading) return [el("h2", { text: t("receipt") }), el("div", { class: "row quiet", role: "status", text: t("reading_picture") }), el("button", { class: "btn wide", type: "button", text: t("close"), click: closeSheet })];
    return [
      el("h2", { text: t("receipt") }),
      pills(names.map(function (n) { return [n, n]; }), rf.store, function (n) { rf.store = n; render(); }),
      el("input", { id: "receipt-date", type: "date", "aria-label": t("receipt_date"), max: sh.today || "", value: rf.date || "", input: function (e) { rf.date = e.target.value; } }),
      sh.lines.map(function (l, i) {
        return receiptLine(l, [
          l.item ? (l.onList ? el("span", { class: "chip", text: t("on_list") }) : null)
            : el("button", { class: "chip chip-btn", type: "button", "aria-pressed": String(!!l.product), text: t(l.product ? "new_word" : "not_product"), click: function () { l.product = !l.product; render(); } }),
          el("button", { class: "tick", type: "button", "aria-label": t("remove_item", { item: l.name }), click: function () { sh.lines.splice(i, 1); render(); } }, icon(["M6 6l12 12", "M18 6L6 18"], 18))]);
      }),
      sh.lines.length ? el("div", { class: "ing-line receipt-total" }, el("label", { class: "grow title", for: "receipt-total", text: t("total") }),
        el("input", { id: "receipt-total", type: "text", inputmode: "decimal", autocomplete: "off", value: rf.total || "", input: function (e) { rf.total = e.target.value; } })) : null,
      el("div", { class: "note", role: "status", text: S.note }),
      el("button", { class: "btn wide", type: "button", text: t("another_picture"), click: function () { receiptFile.click(); } }),
      el("div", { class: "btn-row" },
        el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
        el("button", { class: "btn main-action", type: "button", disabled: S.busy || !sh.lines.length || !rf.store || !rf.date, text: t("save"), click: function () {
          S.note = "";
          shopDo("saveReceipt", { file: sh.file, store: rf.store, date: rf.date, total: rf.total, tax: sh.tax, lines: sh.lines.map(function (l) {
            return { text: l.text, item: l.item, name: l.item ? "" : l.name, product: l.product, quantity: l.quantity, amount: l.amount };
          }) }, function (j) {
            if (!j.ok) { S.note = errorText(j); return; }
            S.sheet = null; S.form = {}; S.shopTab = "receipts"; loadReceipts(); toast(t("receipt_saved"));
          });
        } }))
    ];
  }
  function openReceipt(x) {
    var sh = { kind: "receiptView", head: x };
    S.note = ""; S.sheet = sh; render();
    api("receipt", { id: x.id }).then(function (j) { if (S.sheet !== sh) return; if (j.ok) sh.data = j; else S.note = errorText(j); render(); }).catch(function () { if (S.sheet === sh) { S.note = t("no_answer"); render(); } });
  }
  function receiptViewBody(sh) {
    var x = sh.data || sh.head;
    return [
      el("h2", { text: x.store }),
      el("div", { class: "small quiet", text: [niceDate(x.date, { weekday: "long", month: "long", day: "numeric" }), x.by].filter(String).join(" · ") }),
      sh.data ? sh.data.lines.map(function (l) { return receiptLine(l, null); }) : el("div", { class: "row quiet", role: "status", text: S.note || "…" }),
      x.tax ? el("div", { class: "ing-line receipt-line" }, el("span", { class: "grow quiet", text: t("tax") }), el("span", { class: "price", text: money(x.tax) })) : null,
      el("div", { class: "ing-line receipt-total" }, el("span", { class: "grow title", text: t("total") }), el("span", { class: "price title", text: money(x.total) })),
      sh.data && sh.data.photo ? el("a", { class: "btn wide link-btn", href: sh.data.photo, target: "_blank", rel: "noopener", text: t("photo") }) : null,
      el("div", { class: "btn-row" },
        el("button", { class: "btn", type: "button", text: t(sh.sure ? "remove_for_sure" : "remove"), click: function () {
          if (!sh.sure) { sh.sure = true; return render(); }
          S.sheet = null;
          api("removeReceipt", { id: x.id }).then(function (j) { if (j.ok) S.receipts = j; loadShop(); render(); }).catch(never);
          render();
        } }),
        el("button", { class: "btn main-action", type: "button", text: t("close"), click: closeSheet }))
    ];
  }
  function shopReceipts() {
    var v = S.receipts;
    if (!v) return null;
    return el("section", { class: "card" },
      el("div", { class: "card-top" }, el("h2", { text: t("this_month") }), el("span", { class: "price title", text: money(v.spent) })),
      v.list.length ? v.list.map(function (x) {
        return el("button", { class: "row row-btn", type: "button", click: function () { openReceipt(x); } },
          el("div", { class: "grow" }, el("div", { class: "title", text: x.store }), el("div", { class: "small quiet", text: niceDate(x.date, { month: "short", day: "numeric" }) + " · " + t("n_items", { n: x.items }) })),
          el("span", { class: "price", text: money(x.total) }));
      }) : el("div", { class: "row quiet", text: t("empty_list") }));
  }
  function openStore(s) {
    S.note = "";
    S.form = s ? { oldName: s.name, name: s.name, group: s.group, active: s.active } : { name: "", group: "main", active: true };
    S.sheet = { kind: "store" }; render();
  }
  // A row that can be swiped (owner, December 22, 2026): right to put the product on the list (or take it off again),
  // left to change its store. Buttons in the row and a tap on it still work; a swipe that does not go far enough springs back.
  function swipeRow(cls, content, onRight, onLeft, onTap, rightOff) {
    return swipeBox(el("div", { class: "row swipe-top " + cls }, content), rightOff ? " right-off" : "",
      onRight && { go: onRight, icon: icon(rightOff ? ["M6 6l12 12", "M18 6L6 18"] : ICONS.plus, 18), text: t(rightOff ? "swipe_off" : "swipe_add") },
      onLeft && { go: onLeft, icon: icon(ICONS.shop, 18), text: t("swipe_store") }, onTap);
  }
  function swipeBox(top, cls, right, left, onTap) {
    var onRight = right && right.go, onLeft = left && left.go;
    var box = el("div", { class: "swipe" + cls },
      el("div", { class: "swipe-under", "aria-hidden": "true" },
        el("span", { class: "swipe-add" }, right ? [right.icon, el("span", { text: right.text })] : null),
        el("span", { class: "swipe-store" }, left ? [el("span", { text: left.text }), left.icon] : null)),
      top);
    var x0 = 0, y0 = 0, dx = 0, id = null, mode = "", swiped = false;
    top.addEventListener("pointerdown", function (e) { if (e.button > 0) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = 0; mode = ""; });
    top.addEventListener("pointermove", function (e) {
      if (e.pointerId !== id) return;
      var mx = e.clientX - x0, my = e.clientY - y0;
      if (!mode) {
        if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.3) { mode = "h"; box.classList.add("dragging"); try { top.setPointerCapture(id); } catch (err) {} }
        else if (Math.abs(my) > 10) mode = "v";
      }
      if (mode !== "h") return;
      dx = mx;
      if ((dx > 0 && !onRight) || (dx < 0 && !onLeft)) dx = dx / 4;           // no action that way: it only gives a little
      dx = Math.max(-150, Math.min(150, dx));
      top.style.transform = "translateX(" + dx + "px)";
      box.classList.toggle("go-right", dx > 0);
      box.classList.toggle("go-left", dx < 0);
      box.classList.toggle("armed", (dx >= 80 && !!onRight) || (dx <= -80 && !!onLeft));
    });
    function end(e) {
      if (e.pointerId !== id) return;
      id = null;
      var was = mode;
      mode = "";
      box.classList.remove("dragging", "armed");
      top.style.transform = "";
      setTimeout(function () { box.classList.remove("go-right", "go-left"); }, 220);
      if (was !== "h") return;
      swiped = true;
      setTimeout(function () { swiped = false; }, 80);
      if (dx >= 80 && onRight) onRight(); else if (dx <= -80 && onLeft) onLeft();
    }
    top.addEventListener("pointerup", end);
    top.addEventListener("pointercancel", end);
    top.addEventListener("click", function (e) { if (swiped) { e.stopPropagation(); e.preventDefault(); } }, true);
    if (onTap) top.addEventListener("click", function (e) { if (!e.target.closest("button, input, .qty")) onTap(); });
    return box;
  }
  function rowOf(itemId) {
    var list = (S.shop && S.shop.list) || [];
    for (var i = 0; i < list.length; i++) if (list[i].item === itemId) return list[i];
    return null;
  }
  // Swipe right (or the round button) puts a product on the list; on the list already, it takes it off again.
  // Added from one store's own plus (build 48), it goes on that store's list.
  function toggleOnList(x, at) {
    var r = rowOf(x.id);
    if (r && !r.bought) {
      S.shop.list = S.shop.list.filter(function (y) { return y !== r; });
      delete qtyTyped[x.id];
      S.note = t("taken_off", { name: itemName(x) }); render();               // show it at once, then tell the back end
      return shopDo("shopOff", { item: x.id }, function (j) { if (!j.ok) { S.note = errorText(j); loadShop(); } });
    }
    if (r) { r.bought = false; r.next = false; if (at) r.store = at; } else S.shop.list.push({ id: "", item: x.id, quantity: x.quantity, store: at || x.store, bought: false, next: false, notFoundAt: [] });
    S.note = t("added", { name: itemName(x) }); render();
    adding[x.id] = (adding[x.id] || 0) + 1;
    shopDo("shopAdd", at ? { item: x.id, store: at } : { item: x.id }, function (j) { if (!j.ok) { S.note = errorText(j); loadShop(); } }).then(function () { adding[x.id]--; saveTyped(); });
  }
  // How many, on a product's row once it is on the list (owner, December 22, 2026: a place for an amount when adding; then,
  // the same day: a little wheel of numbers that scrolls up and down, and tapped twice it opens the keyboard).
  // What is chosen or typed is kept here until it is saved, so the screen redrawing itself (the list refreshes while it is open) loses nothing.
  var qtyTyped = {}, adding = {};
  var qtyOpen = "";                             // the product whose amount is open for typing
  var qtyTap = { id: "", at: 0 }, wheelTimer = {}, wheelMoved = 0, WHEEL_MAX = 99;
  function saveQty(itemId) {
    if (!(itemId in qtyTyped)) return;
    var r = rowOf(itemId);
    if (!r || r.bought || !r.id) {              // not on the list any more, or still on its way there: then it is saved once it has arrived
      if (!adding[itemId]) delete qtyTyped[itemId];
      return;
    }
    var q = qtyTyped[itemId].trim();
    delete qtyTyped[itemId];
    if (q === r.quantity) return;
    r.quantity = q;
    shopDo("shopRow", { id: r.id, op: "quantity", quantity: q }, function (j) { if (!j.ok) { S.note = errorText(j); loadShop(); } });
  }
  function saveTyped() {                        // everything chosen or typed whose field is no longer being typed in
    var at = document.activeElement && document.activeElement.id;
    Object.keys(qtyTyped).forEach(function (id) { if (at !== "qty-" + id) saveQty(id); });
  }
  function qtyNow(x, r) { return x.id in qtyTyped ? qtyTyped[x.id] : (r.quantity || ""); }
  function qtyControl(x, r) { return qtyOpen === x.id ? qtyField(x, r) : qtyWheel(x, r); }
  // The wheel: an empty place, then 1 to 99. Words after the number ("2 gallons") stay as the number turns; an amount that
  // is not a plain number ("1/2") sits in the first place.
  function qtyWheel(x, r) {
    var now = qtyNow(x, r).trim(), m = /^([1-9]\d?)(?![\d\/.,:\-])(.*)$/.exec(now);
    var at = m ? +m[1] : 0, rest = m ? m[2] : "", base = m ? "" : now;
    function valueAt(i) { return i ? (i + rest).slice(0, 30) : base; }
    var places = [el("div", { class: base ? null : "none", text: base || t("quantity") })];
    for (var i = 1; i <= WHEEL_MAX; i++) places.push(el("div", { text: valueAt(i) }));
    var inner = el("div", { id: "qtyw-" + x.id, class: "wheel-in", role: "spinbutton", tabindex: "0", "aria-label": t("quantity_named", { name: itemName(x) }),
      "aria-valuemin": "0", "aria-valuemax": String(WHEEL_MAX), "aria-valuenow": String(at), "aria-valuetext": now || null, "data-at": String(at) }, places);
    var wheel = el("div", { class: "qty wheel" }, inner);
    function place() { return inner.firstChild.offsetHeight || 1; }
    inner.addEventListener("scroll", function () {
      if (!inner.isConnected) return;
      var i = Math.max(0, Math.min(WHEEL_MAX, Math.round(inner.scrollTop / place())));
      if (i !== at) {
        at = i;
        qtyTyped[x.id] = valueAt(i);
        inner.setAttribute("data-at", String(i)); inner.setAttribute("aria-valuenow", String(i));
        if (valueAt(i)) inner.setAttribute("aria-valuetext", valueAt(i)); else inner.removeAttribute("aria-valuetext");
      }
      if (!(x.id in qtyTyped)) return;
      wheelMoved = Date.now();                  // saved once the wheel has come to rest
      clearTimeout(wheelTimer[x.id]);
      wheelTimer[x.id] = setTimeout(function () { saveQty(x.id); }, 600);
    });
    inner.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); return openQty(x, wheel); }
      var step = e.key === "ArrowUp" ? 1 : (e.key === "ArrowDown" ? -1 : 0);
      if (!step) return;
      e.preventDefault();
      inner.scrollTop = Math.max(0, Math.min(WHEEL_MAX, at + step)) * place();
    });
    wheel.addEventListener("click", function () {       // tapped twice: the keyboard
      var t0 = Date.now();
      if (qtyTap.id === x.id && t0 - qtyTap.at < 450) { qtyTap = { id: "", at: 0 }; openQty(x, wheel); }
      else qtyTap = { id: x.id, at: t0 };
    });
    return wheel;
  }
  function setWheels(scope) {                   // each wheel turned to its amount, once it is on the page
    Array.prototype.forEach.call(scope.querySelectorAll(".wheel-in"), function (w) { w.scrollTop = (+w.getAttribute("data-at") || 0) * (w.firstChild.offsetHeight || 0); });
  }
  function openQty(x, wheel) {
    var r = rowOf(x.id);
    if (!r) return;
    clearTimeout(wheelTimer[x.id]);
    qtyOpen = x.id;
    var box = qtyField(x, r);
    wheel.replaceWith(box);
    box.focus();
    try { box.setSelectionRange(box.value.length, box.value.length); } catch (e) {}
  }
  function qtyField(x, r) {
    var box = el("input", { id: "qty-" + x.id, class: "qty", type: "text", maxlength: "30", autocomplete: "off", enterkeyhint: "done", placeholder: t("quantity"), "aria-label": t("quantity_named", { name: itemName(x) }),
      value: qtyNow(x, r), input: function (e) { qtyTyped[x.id] = e.target.value; } });
    box.addEventListener("blur", function () {
      if (drawing) return;
      saveQty(x.id);
      if (qtyOpen !== x.id) return;
      qtyOpen = "";                             // typing is over: the wheel again, in the same place
      var row = rowOf(x.id);
      if (!row || !box.isConnected) return;
      var wheel = qtyWheel(x, row);
      box.replaceWith(wheel);
      setWheels(wheel);
    });
    box.addEventListener("keydown", function (e) { if (e.key === "Enter") box.blur(); });
    return box;
  }
  function openSwipeStore(x) {
    var r = rowOf(x.id);
    S.note = ""; S.form = { store: (r && r.store) || x.store || "" }; S.sheet = { kind: "swipestore", item: x.id }; render();
  }
  // Small pills along the top (owner, December 22, 2026: the store buttons much smaller). Kept on this device.
  function smallPills(options, current, pick, scroll) {
    var box = pills(options, current, pick);
    box.classList.add("tiny");
    if (scroll) box.classList.add("scroll");
    return box;
  }
  // Narrow the list and the products to one store, for the store you are going to.
  function storeFilter(counts) {
    var options = [["*", t("all_stores")]];
    openStores().forEach(function (n) { if (counts[n] != null || S.shopStore === n) options.push([n, n + " · " + (counts[n] || 0)]); });
    if (counts[""] != null || S.shopStore === "") options.push(["", t("needs_store") + " · " + (counts[""] || 0)]);
    return smallPills(options, S.shopStore, function (v) { S.shopStore = S.shopStore === v ? "*" : v; store.set("shopStore", S.shopStore); render(); });
  }
  // A bar of kinds at the top of the products, such as produce or dairy (owner, December 22, 2026).
  function kindFilter(counts) {
    var options = [["*", t("all_kinds")]];
    PCATS.forEach(function (c, i) { if (counts[c] || S.shopKind === c) options.push([c, t("pcat_" + i)]); });
    if (counts[""] || S.shopKind === "") options.push(["", t("pcat_other")]);
    return smallPills(options, S.shopKind, function (v) { S.shopKind = S.shopKind === v ? "*" : v; store.set("shopKind", S.shopKind); render(); }, true);
  }
  // The microphone for saying a store's aisles while walking it. It sits in the store's own pop-up (Stores); it is no longer on the store's card on the list (owner, December 29, 2026).
  function sayAislesButton(storeName, withLabel) {
    var on = rec.state === "recording" && rec.purpose === "aisles" && rec.store === storeName;
    return el("button", { class: "btn say" + (withLabel ? " wide" : " say-icon"), type: "button", "data-say": "aisles", "data-store": storeName, "aria-pressed": String(on),
      "aria-label": withLabel ? null : t(on ? "stop" : "say_aisles"),
      click: function () { if (rec.state === "recording") stopRec(); else if (rec.state !== "sending") startRec("aisles", storeName); } },
      icon(ICONS.mic, 20), withLabel ? el("span", { class: "say-label", "data-label": "say_aisles", text: t(on ? "stop" : "say_aisles") }) : null);
  }
  function shopRowEl(r) {
    var x = itemOf(r.item), name = itemName(x);
    var sub = [r.quantity, r.dishes && r.dishes.length ? t("for_dishes", { dishes: r.dishes.map(named).join(", ") }) : "", r.notFoundAt.length ? t("not_at", { store: r.notFoundAt.join(", ") }) : "", r.next && r.notFoundAt.length && r.store ? t("next_at", { store: r.store }) : ""].filter(String).join(" · ");
    var tickIt = el("button", { class: "tick", type: "button", "aria-label": t(r.bought ? "mark_not_bought" : "mark_bought", { title: name }), click: function () {
      r.bought = !r.bought; if (r.bought) r.next = false; render();     // show it at once, then tell the back end
      shopDo("shopRow", { id: r.id, op: r.bought ? "bought" : "unbought" });
    } }, checkCircle(r.bought));
    return swipeRow("task" + (r.bought ? " is-done" : ""), [
      pic(x || { id: r.item }),
      el("div", { class: "grow" }, el("div", { class: "title", text: name }), sub ? el("div", { class: "small quiet", text: sub }) : null),
      rowCost(r) === null ? null : el("span", { class: "price", text: money(rowCost(r)) }),
      el("button", { class: "tick", type: "button", "aria-label": t("more_about", { title: name }), click: function () {
        S.note = ""; S.form = { quantity: r.quantity, newAisle: "" }; S.sheet = { kind: "shoprow", row: r }; render();
      } }, icon(ICONS.dots, 22)), tickIt], null, x ? function () { openSwipeStore(x); } : null);
  }
  // A product in the products list or the Add panel: swipe right to put it on the list or take it off, left to change its store.
  // Once it is on the list, its row has a small wheel for how many.
  function productRow(x, sub, at) {
    var r = rowOf(x.id), on = !!(r && !r.bought);
    return swipeRow("", [
      pic(x), el("div", { class: "grow" }, el("div", { class: "title", text: itemName(x) }), sub ? el("div", { class: "small quiet", text: sub }) : null),
      on ? qtyControl(x, r) : null,
      el("button", { class: "tick", type: "button", "aria-pressed": String(on), "aria-label": t(on ? "take_off_named" : "add_named", { name: itemName(x) }), click: function () { toggleOnList(x, at); } },
        on ? checkCircle(true) : icon(ICONS.plus, 22))],
      function () { toggleOnList(x, at); }, function () { openSwipeStore(x); }, S.sheet ? null : function () { openItem(x); }, on);
  }
  // The panel for adding to the list: every product, or one store's own products when it is opened from that store's plus (build 48).
  function openAdd(at) { S.note = ""; S.form = { q: "", at: at || "*" }; S.sheet = { kind: "shopadd" }; render(); }
  // One store's card. With that one store chosen, its items are grouped by aisle, in the store's order of aisles.
  function storeCard(k, rows, one) {
    var s = storeOf(k), aisles = (s && s.aisles) || [];
    var open = rows.filter(function (r) { return !r.bought; }), got = rows.filter(function (r) { return r.bought; });
    var byAisle = one && k && open.some(function (r) { return aisleAt(itemOf(r.item), k); });
    var body;
    if (byAisle) {
      var heads = {}, names = [];
      open.forEach(function (r) { var a = aisleAt(itemOf(r.item), k); if (!heads[a]) { heads[a] = []; names.push(a); } heads[a].push(r); });
      var rank = function (a) { return a === "" ? 1e6 : (aisles.indexOf(a) < 0 ? 1e5 : aisles.indexOf(a)); };
      names.sort(function (a, b) { return rank(a) - rank(b) || a.localeCompare(b); });
      body = names.map(function (a) { return [el("div", { class: "room", text: a || t("no_aisle") }), heads[a].sort(byRow).map(shopRowEl)]; });
      if (got.length) body.push([el("div", { class: "room", text: t("in_cart") }), got.sort(byRow).map(shopRowEl)]);
    } else body = open.sort(byRow).concat(got.sort(byRow)).map(shopRowEl);
    return el("section", { class: "card" + (k ? "" : " attention") },
      el("div", { class: "card-top" }, el("h2", { text: k || t("needs_store") }),
        el("div", { class: "card-tools" }, aboutCost(open), el("span", { class: "chip", text: String(open.length) }),
          k ? el("button", { class: "btn card-plus", type: "button", "aria-label": t("add_to_store", { store: k }), click: function () { openAdd(k); } }, icon(ICONS.plus, 20)) : null)),
      body);
  }
  function shopList(v) {
    var order = openStores();
    var groups = {}, keys = [], later = [];
    v.list.forEach(function (r) {
      if (r.next) { later.push(r); return; }
      var k = order.indexOf(r.store) > -1 ? r.store : "";
      if (!groups[k]) { groups[k] = []; keys.push(k); }
      groups[k].push(r);
    });
    keys.sort(function (a, b) { return (a !== "") - (b !== "") || order.indexOf(a) - order.indexOf(b); });
    var counts = {};
    keys.forEach(function (k) { counts[k] = groups[k].filter(function (r) { return !r.bought; }).length; });
    var one = S.shopStore !== "*";
    var shown = keys.filter(function (k) { return !one || S.shopStore === k; });
    var after = later.filter(function (r) { return !one || r.store === S.shopStore || r.notFoundAt.indexOf(S.shopStore) > -1; }).sort(byRow);
    return [
      requestsCard(v),
      v.list.length ? el("div", { class: "span" }, storeFilter(counts)) : null,
      shown.length || after.length ? null : el("section", { class: "card" }, el("div", { class: "row quiet", text: t("list_empty") })),
      shown.map(function (k) { return storeCard(k, groups[k], one); }),
      after.length ? el("section", { class: "card later" },
        el("div", { class: "card-top" }, el("h2", { text: t("next_time") }), el("span", { class: "chip", text: String(after.length) })),
        after.map(shopRowEl)) : null
    ];
  }
  function shopItems(v) {
    var q = (S.itemQ || "").trim().toLowerCase();
    var order = openStores();
    var found = v.items.filter(function (x) { return !q || (x.name + " " + x.nameEs).toLowerCase().indexOf(q) > -1; });
    var kinds = {};
    found.forEach(function (x) { var k = kindOf(x); kinds[k] = (kinds[k] || 0) + 1; });
    var list = found.filter(function (x) { return S.shopKind === "*" || kindOf(x) === S.shopKind; }).sort(bySort);
    var groups = {}, keys = [], counts = {};
    list.forEach(function (x) {
      var k = order.indexOf(x.store) > -1 ? x.store : "";
      if (!groups[k]) { groups[k] = []; keys.push(k); }
      groups[k].push(x);
      if (x.active) counts[k] = (counts[k] || 0) + 1;
    });
    keys.sort(function (a, b) { return (a === "") - (b === "") || order.indexOf(a) - order.indexOf(b); });
    return [
      el("input", { id: "item-search", class: "span", type: "text", "aria-label": t("search"), placeholder: t("search"), autocomplete: "off", value: S.itemQ || "", input: function (e) { S.itemQ = e.target.value; render(); } }),
      el("div", { class: "span" }, kindFilter(kinds)),
      el("div", { class: "span" }, storeFilter(counts)),
      keys.filter(function (k) { return S.shopStore === "*" || S.shopStore === k; }).map(function (k) {
        return el("section", { class: "card" + (k ? "" : " attention") },
          el("div", { class: "card-top" }, el("h2", { text: k || t("needs_store") }), el("span", { class: "chip", text: String(groups[k].length) })),
          groups[k].map(function (x) {
            return productRow(x, [pcat(x.category), aisleAt(x, x.store), x.backup ? t("backup_is", { store: x.backup }) : "", x.everyWeek ? t("every_week") : "", x.active ? "" : t("off")].filter(String).join(" · "));
          }));
      })
    ];
  }
  function shopStores(v) {
    return STORE_GROUPS.map(function (g) {
      var rows = v.stores.filter(function (s) { return s.group === g; });
      if (!rows.length) return null;
      return el("section", { class: "card" },
        el("div", { class: "card-top" }, el("h2", { text: t("group_" + g) }), el("span", { class: "chip", text: String(rows.length) })),
        rows.map(function (s) {
          var n = v.items.filter(function (x) { return x.active && (x.store === s.name || x.backup === s.name); }).length;
          var sub = [t("n_products", { n: n }), s.aisles.length ? t("n_aisles", { n: s.aisles.length }) : "", s.active ? "" : t("off")].filter(String).join(" · ");
          return el("div", { class: "row" },
            el("div", { class: "grow" }, el("div", { class: "title", text: s.name }), el("div", { class: "small quiet", text: sub })),
            el("button", { class: "btn small-btn", type: "button", "aria-label": s.name, click: function () { openStore(s); } }, icon(ICONS.dots, 22)));
        }));
    });
  }
  function shopScreen() {
    var v = S.shop, tab = S.shopTab || "list";
    if (v && S.shopStore !== "*" && S.shopStore !== "" && openStores().indexOf(S.shopStore) < 0) { S.shopStore = "*"; store.set("shopStore", "*"); }
    function seg(id, label) { return el("button", { type: "button", "aria-pressed": String(tab === id), text: label, click: function () { S.shopTab = id; if (id === "receipts") loadReceipts(); render(); } }); }
    var main = tab === "receipts" ? [t("add_receipt"), function () { receiptFile.click(); }]
      : tab === "items" ? [t("add_product"), function () { openItem(null); }]
      : tab === "stores" ? [t("add_store"), function () { openStore(null); }]
      : [t("add_to_list"), function () { openAdd(S.shopStore !== "*" && S.shopStore !== "" ? S.shopStore : "*"); }];
    var plus = tab === "list";                  // on the list the main button is a plus, with no words (build 48)
    return [
      header(t("area_Family"), t("shopping")),
      el("main", { class: "main with-nav" },
        el("div", { class: "btn-row span" }, el("button", { class: "btn main-action" + (plus ? " plus-only" : ""), type: "button", disabled: !v, "aria-label": plus ? main[0] : null, text: plus ? null : main[0], click: main[1] }, plus ? icon(ICONS.plus, 24) : null),
          tab === "list" ? el("button", { class: "btn bought-btn", type: "button", disabled: !v, click: function () { boughtFile.click(); } }, icon(ICONS.camera, 24), el("span", { text: t("what_i_bought") })) : null),
        el("div", { class: "seg seg-4" }, seg("list", t("shop_list")), seg("items", t("products")), seg("stores", t("stores")), seg("receipts", t("receipts"))),
        v ? (tab === "receipts" ? shopReceipts() : (tab === "items" ? shopItems(v) : (tab === "stores" ? shopStores(v) : shopList(v)))) : null)
    ];
  }
  // Two people can shop at once in different stores: the list refreshes itself while it is open.
  setInterval(function () {
    if (S.screen === "home" && S.me && S.me.role === "admin" && S.tab === "shop" && !S.sheet && !S.busy && rec.state !== "recording" && document.visibilityState === "visible" && Date.now() - wheelMoved > 3000) loadShop();
  }, 20000);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && S.screen === "home" && S.me && S.me.role === "admin" && S.tab === "shop" && !S.sheet) loadShop();
  });

  function goTab(id) {
    S.tab = id; S.kTpl = "";
    var needs = { people: "staff", tasks: "tasks", day: "day", shop: "shop", kitchen: "kitchen", guests: "guests" }[id], load = { people: loadPeople, tasks: loadLibrary, day: loadDay, shop: loadShop, kitchen: loadKitchen, children: loadKids, family: loadFamily, guests: loadGuests }[id];
    var other = id === "day" && S.kids && S.kids.date !== S.kids.today;               // another day of the children's stars was open
    if (load && (other || !needs || !justLooked(needs))) load();
    render();
  }
  // On a computer the bottom bar is replaced by a bar across the top (see app.css); both are drawn, one is shown.
  // The bars hold My day, Kitchen, Shopping and Children; everything else is under More (owner, December 29, 2026).
  var UNDER_MORE = ["family", "guests", "people"];
  function topbar() {
    var admin = S.me.role === "admin";
    function item(id, label, d, cat) {
      var here = S.tab === id || (id === "more" && UNDER_MORE.indexOf(S.tab) > -1);
      return el("button", { type: "button", "aria-current": here ? "page" : false, click: function () { goTab(id); } }, tile(d, cat), el("span", { text: label }));
    }
    return el("div", { class: "topbar" },
      el("div", { class: "brand" }, el("span", { text: t("app") })),
      admin ? el("nav", { class: "topnav", "aria-label": t("app") }, item("day", t("my_day"), ICONS.home, ""), item("tasks", t("tasks"), ICONS.tasks, ""), item("kitchen", t("kitchen"), ICONS.fork, "k"), item("shop", t("shopping"), ICONS.cart, "s"), item("children", t("kids"), ICONS.star, "c"), item("more", t("more"), ICONS.more, "m")) : null,
      el("div", { class: "head-end" }, el("button", { class: "avatar", type: "button", "aria-label": t("account"), text: (S.me.name || "?").charAt(0).toUpperCase(), click: openAccount })));
  }
  function nav() {
    function item(id, label, d, cat) {
      var here = S.tab === id || (id === "more" && UNDER_MORE.indexOf(S.tab) > -1);
      return el("button", { class: cat, type: "button", "aria-current": here ? "page" : false, click: function () { goTab(id); } }, el("span", { class: "nav-ico" }, icon(d)), el("span", { text: label }));
    }
    return el("nav", { class: "nav", "aria-label": t("app") }, el("div", { class: "nav-in" }, item("tasks", t("tasks"), ICONS.tasks, "g"), item("kitchen", t("kitchen"), ICONS.fork, "k"), item("shop", t("shopping"), ICONS.cart, "s"), item("children", t("kids"), ICONS.star, "c"), item("more", t("more"), ICONS.more, "m")));
  }

  // ---- panels
  function closeSheet() { S.sheet = null; S.note = ""; render(); }
  function pills(options, current, pick) {
    var box = el("div", { class: "pills" });
    options.forEach(function (o) { box.appendChild(el("button", { type: "button", "aria-pressed": String(current === o[0]), text: o[1], click: function () { pick(o[0]); } })); });
    return box;
  }
  function linkFor(key) { return location.origin + location.pathname + "#k=" + key; }
  function sheetBody() {
    var sh = S.sheet;
    if (sh.kind === "account") {
      return [
        el("h2", { text: S.me.name }),
        el("div", { class: "small quiet", text: t(S.me.role) + " · " + t("build", { n: cfg.build || "" }) + (S.scriptBuild ? " · " + t("script", { n: S.scriptBuild }) : "") }),
        el("label", { text: t("language") }),
        pills([["en", "English"], ["es", "Español"]], S.lang, function (lang) {
          setLang(lang); render();
          api("language", { language: lang }).then(function (j) { if (j.ok) { S.me = j.me; store.set("view_me", JSON.stringify(j.me)); } }).catch(function () {});
        }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("sign_out"), click: function () {
            api("signout").catch(function () {}).then(function () { store.del("session"); forgetViews(); S.me = null; S.sheet = null; start(); });
          } }),
          el("button", { class: "btn main-action", type: "button", text: t("close"), click: closeSheet }))
      ];
    }
    if (sh.kind === "add") {
      var f = S.form;
      return [
        el("h2", { text: t("add_person") }),
        el("label", { for: "new-name", text: t("name") }),
        el("input", { id: "new-name", type: "text", maxlength: "40", autocomplete: "off", value: f.name || "", input: function (e) { f.name = e.target.value; } }),
        el("label", { text: t("role") }),
        pills([["member", t("member")], ["admin", t("admin")]], f.role, function (v) { f.role = v; render(); }),
        el("label", { text: t("language") }),
        pills([["en", "English"], ["es", "Español"]], f.language, function (v) { f.language = v; render(); }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("add"), click: function () {
            if (S.busy) return;
            S.busy = true; S.note = ""; render();
            api("addPerson", { name: f.name || "", role: f.role, language: f.language }).then(function (j) {
              S.busy = false;
              if (!j.ok) { S.note = errorText(j); return render(); }
              S.sheet = { kind: "link", name: (f.name || "").trim(), link: linkFor(j.key) }; S.form = {};
              render(); loadPeople();
            }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
          } }))
      ];
    }
    if (sh.kind === "switch") {
      return [
        el("h2", { text: t("switch_q", { name: sh.name }) }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("switch_to"), click: function () {
            api("signout").catch(function () {}).then(function () {
              store.del("session"); store.set("key", sh.key);
              forgetViews(); S.me = null; S.sheet = null; show("loading"); start();
            });
          } }),
          el("button", { class: "btn main-action", type: "button", text: t("stay_as", { name: S.me.name }), click: closeSheet }))
      ];
    }
    if (sh.kind === "notify") return notifyBody(sh);
    if (sh.kind === "send") {
      var others = ((S.day && S.day.people) || []).filter(function (x) { return x.id !== S.me.id; });
      var sf = S.form;
      return [
        el("h2", { text: sh.task.title }),
        el("label", { text: t("who") }),
        pills(others.map(function (x) { return [x.id, x.name]; }), sf.to, function (v) { sf.to = v; render(); }),
        el("label", { text: t("how_often") }),
        pills([["today", t("just_today")], ["always", t("from_now_on")]], sf.mode, function (v) { sf.mode = v; render(); }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy || !sf.to, text: t("send"), click: function () {
            if (S.busy) return;
            S.busy = true; S.note = ""; render();
            api("send", { id: sh.task.id, to: sf.to, mode: sf.mode }).then(function (j) {
              S.busy = false;
              if (!j.ok) { S.note = errorText(j); return render(); }
              S.sheet = null; S.form = {}; render(); loadDay();
            }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
          } }))
      ];
    }
    if (sh.kind === "task") {
      var tf = S.form;
      var own = CUSTOM.exec(tf.frequency || ""), times = TIMES.exec(tf.frequency || "");
      var once = tf.frequency === "one-time";
      var knownRooms = [], floors = [];
      ((S.library && S.library.tasks) || []).forEach(function (x) { if (x.room && roomAt(x.room) < 0 && knownRooms.indexOf(x.room) < 0) knownRooms.push(x.room); });
      knownRooms.sort();
      house().forEach(function (x) { if (floors.indexOf(x.floor) < 0) floors.push(x.floor); });
      var pickRoom = function (v) { tf.room = tf.room === v ? "" : v; render(); };
      var people = ((S.library && S.library.people) || (S.day && S.day.people) || []).map(function (x) { return [x.id, x.name]; });
      var field = function (id, key, label) {
        return [el("label", { for: id, text: label }), el("input", { id: id, type: "text", maxlength: "120", autocomplete: "off", value: tf[key] || "", input: function (e) { tf[key] = e.target.value; } })];
      };
      return [
        el("h2", { text: t(tf.id ? "tasks" : "add_task") }),
        field("task-en", "titleEn", t("title_en")),
        field("task-es", "titleEs", t("title_es")),
        el("div", { class: "seg" },
          el("button", { type: "button", "aria-pressed": String(!once), text: t("routine"), click: function () { if (once) { tf.frequency = "weekly"; tf.date = ""; render(); } } }),
          el("button", { type: "button", "aria-pressed": String(once), text: t("task_one"), click: function () { if (!once) { tf.frequency = "one-time"; render(); } } })),
        AREAS.map(function (area) {
          return [el("label", { text: t("area_" + area) }),
            pills(GROUPS[area].map(function (c) { return [c, t("cat_" + c)]; }), tf.category, function (v) { tf.category = v; tf.area = area; render(); })];
        }),
        el("label", { text: t("area") }),
        pills(AREAS.map(function (a) { return [a, t("area_" + a)]; }), tf.area, function (v) { tf.area = v; render(); }),
        el("label", { for: "task-room", text: t("room") }),
        floors.map(function (f) {
          return [el("div", { class: "room", text: roomName(f) }),
            pills(house().filter(function (x) { return x.floor === f; }).map(function (x) { return [x.name, x.name === x.floor ? t("whole_floor") : roomName(x.name)]; }), tf.room, pickRoom)];
        }),
        knownRooms.length ? pills(knownRooms.map(function (r) { return [r, roomName(r)]; }), tf.room, pickRoom) : null,
        el("input", { id: "task-room", type: "text", maxlength: "40", autocomplete: "off", value: tf.room || "", input: function (e) { tf.room = e.target.value; } }),
        el("label", { text: t("who") }),
        pills(people, tf.owner, function (v) { tf.owner = v; render(); }),
        once ? null : el("label", { text: t("how_often") }),
        once ? null : pills(FREQUENCIES.filter(function (f) { return f !== "one-time"; }).map(function (f) { return [f, t("freq_" + f)]; }).concat([["times", t("times_pill")], ["custom", t("custom")]]),
          own ? "custom" : (times ? "times" : tf.frequency), function (v) {
            tf.frequency = v === "custom" ? "every 2 weeks" : (v === "times" ? "3 times a year" : v); render();
          }),
        times ? el("div", { class: "every" },
          el("input", { id: "task-times", type: "number", inputmode: "numeric", min: "2", max: "12", "aria-label": t("times_pill"), value: times[1], input: function (e) {
            var n = parseInt(e.target.value, 10);
            if (n >= 2 && n <= 12) tf.frequency = n + " times a year";
          } }),
          el("span", { class: "small quiet", text: t("times_pill").toLowerCase() })) : null,
        own ? el("div", { class: "every" },
          el("label", { for: "task-every", text: t("every") }),
          el("input", { id: "task-every", type: "number", inputmode: "numeric", min: "2", max: "52", value: own[1], input: function (e) {
            var n = parseInt(e.target.value, 10);
            if (n >= 2 && n <= 52) tf.frequency = "every " + n + " " + own[2];
          } }),
          pills(["days", "weeks", "months"].map(function (u) { return [u, t("unit_" + u)]; }), own[2], function (u) {
            var now = CUSTOM.exec(tf.frequency);
            tf.frequency = "every " + Math.min(+now[1], { days: 30, weeks: 52, months: 24 }[u]) + " " + u; render();
          })) : null,
        !once && onDays(tf.frequency) ? [el("label", { text: t("which_days") }),
          el("div", { class: "pills" }, DAYS.map(function (d) {
            var on = (tf.days || []).indexOf(d) > -1;
            return el("button", { type: "button", "aria-pressed": String(on), text: dayShort(d), click: function () {
              tf.days = DAYS.filter(function (x) { return x === d ? !on : (tf.days || []).indexOf(x) > -1; }); render();
            } });
          }))] : null,
        tf.frequency === "one-time" ? [el("label", { for: "task-date", text: t("on_date") }), el("input", { id: "task-date", type: "date", value: tf.date || "", input: function (e) { tf.date = e.target.value; var h = document.getElementById("task-heb"); if (h) h.textContent = /^\d{4}-\d\d-\d\d$/.test(tf.date) ? hebDate(tf.date) : ""; } }),
          el("div", { id: "task-heb", class: "small quiet", text: tf.date ? hebDate(tf.date) : "" })] : null,
        anchorable(tf.frequency, tf.date) ? [
          el("label", { text: t("when") }),
          pills([["", t("any_time")], ["jewish", t("jewish_date")], ["season", t("season")]].concat(once ? [] : [["date", t("on_a_date")]]), tf.anchorType || "", function (v) {
            tf.anchorType = v; tf.anchorValue = v === "jewish" ? "pesach" : (v === "season" ? "spring" : (v === "date" ? "01-01" : "")); render();
          }),
          tf.anchorType === "jewish" ? pills(JEWISH_DAYS.map(function (k) { return [k, t("jd_" + k)]; }), tf.anchorValue, function (v) { tf.anchorValue = v; render(); }) : null,
          tf.anchorType === "season" ? pills(SEASONS.map(function (k) { return [k, t("season_" + k)]; }), tf.anchorValue, function (v) { tf.anchorValue = v; render(); }) : null,
          tf.anchorType === "date" ? el("input", { id: "task-day", type: "date", "aria-label": t("on_a_date"), value: /^\d\d-\d\d$/.test(tf.anchorValue || "") ? "2028-" + tf.anchorValue : "", input: function (e) {
            if (/^\d{4}-\d\d-\d\d$/.test(e.target.value)) tf.anchorValue = e.target.value.slice(5);
          } }) : null,
          tf.anchorType || times ? [el("label", { text: t("ahead") }),
            pills(LEADS.map(function (n) { return [n, t("lead_" + n)]; }), LEADS.indexOf(tf.lead || 0) > -1 ? (tf.lead || 0) : -1, function (n) { tf.lead = n; render(); })] : null
        ] : null,
        el("label", { text: t("priority") }),
        pills([["", t("normal")], ["urgent", t("urgent")], ["start of week", t("start_of_week")]], tf.urgency || "", function (v) { tf.urgency = v; render(); }),
        el("label", { text: t("steps") }),
        (tf.steps || []).map(function (st, i) {
          return el("div", { class: "step-edit" },
            el("div", { class: "step-line" },
              el("input", { type: "text", maxlength: "120", autocomplete: "off", "aria-label": t("step_n", { n: i + 1 }), value: st.titleEn || "", input: function (e) { st.titleEn = e.target.value; } }),
              el("button", { class: "tick", type: "button", "aria-label": t("remove_step", { n: i + 1 }), click: function () { tf.steps.splice(i, 1); render(); } }, icon(["M6 6l12 12", "M18 6L6 18"], 18))),
            el("input", { type: "text", maxlength: "120", autocomplete: "off", class: "step-es", "aria-label": t("step_es", { n: i + 1 }), placeholder: t("in_spanish"), value: st.titleEs || "", input: function (e) { st.titleEs = e.target.value; } }),
            el("select", { "aria-label": t("step_often", { n: i + 1 }), change: function (e) { st.frequency = e.target.value; } },
              STEP_FREQS.concat(STEP_FREQS.indexOf(st.frequency || "") < 0 ? [st.frequency] : []).map(function (f) {
                var o = el("option", { value: f, text: stepFreqText(f) });
                if ((st.frequency || "") === f) o.selected = true;
                return o;
              })));
        }),
        (tf.steps || []).length < 20 ? el("div", { class: "inline-add" },
          el("input", { id: "task-step", type: "text", maxlength: "120", autocomplete: "off", placeholder: t("add_step"), "aria-label": t("add_step"), value: tf.newStep || "", input: function (e) { tf.newStep = e.target.value; } }),
          el("button", { class: "btn", type: "button", text: t("add"), click: function () {
            var v = (tf.newStep || "").trim();
            if (!v) return;
            tf.steps = (tf.steps || []).concat([{ titleEn: v, titleEs: "", frequency: "" }]); tf.newStep = ""; render();
            var box = document.getElementById("task-step"); if (box) box.focus();
          } })) : null,
        el("label", { text: t("how_long") }),
        el("div", { class: "pills two-line" }, [1, 2, 3, 4, 5].map(function (w) {
          return el("button", { type: "button", "aria-pressed": String(tf.weight === w), click: function () { tf.weight = w; render(); } },
            el("span", { text: t("w" + w) }), el("span", { class: "sub", text: t("w" + w + "_time") }));
        })),
        tf.id ? pills([[true, t("switch_on")], [false, t("switch_off")]], tf.active, function (v) { tf.active = v; render(); }) : null,
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            if (S.busy) return;
            S.busy = true; S.note = ""; render();
            var anchored = anchorable(tf.frequency, tf.date) && tf.anchorType;
            api("saveTask", { id: tf.id || "", titleEn: tf.titleEn || "", titleEs: tf.titleEs || "", area: tf.area, category: tf.category, owner: tf.owner, frequency: tf.frequency, days: onDays(tf.frequency) ? (tf.days || []) : [], weight: tf.weight, date: tf.date || "", room: tf.room || "", active: tf.active !== false,
              anchorType: anchored ? tf.anchorType : "", anchorValue: anchored ? tf.anchorValue : "", lead: anchored || TIMES.test(tf.frequency || "") ? (tf.lead || 0) : 0, urgency: tf.urgency || "",
              steps: (tf.steps || []).filter(function (st) { return (st.titleEn || "").trim() || (st.titleEs || "").trim(); }) })
              .then(function (j) {
                S.busy = false;
                if (!j.ok) { S.note = errorText(j); return render(); }
                S.kind = tf.frequency === "one-time" ? "task" : "routine";
                S.sheet = null; S.form = {}; render(); loadLibrary(); S.day = null;
              }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
          } }))
      ];
    }
    if (["guest", "guestimport", "guestpick", "invite"].indexOf(sh.kind) > -1) return guestPopups(sh);
    if (sh.kind === "trip") {
      var tf = S.form, tv = S.plan;
      var whoBox = el("div", { class: "pills" });
      tv.people.forEach(function (p) { whoBox.appendChild(el("button", { type: "button", "aria-pressed": String(tf.who.indexOf(p.id) > -1), text: p.name, click: function () { var at = tf.who.indexOf(p.id); if (at > -1) tf.who.splice(at, 1); else tf.who.push(p.id); render(); } })); });
      return [el("h2", { text: t("add_trips") }),
        el("label", { for: "trip-name", text: t("name") }), el("input", { id: "trip-name", type: "text", maxlength: "60", autocomplete: "off", value: tf.name, input: function (e) { tf.name = e.target.value; } }),
        el("label", { for: "trip-from", text: t("from_day") }), el("input", { id: "trip-from", type: "date", value: tf.from, input: function (e) { tf.from = e.target.value; } }),
        el("label", { for: "trip-to", text: t("to_day") }), el("input", { id: "trip-to", type: "date", value: tf.to, input: function (e) { tf.to = e.target.value; } }),
        el("div", { class: "room", text: t("who_is_going") }), whoBox,
        el("div", { class: "room", text: t("start_from") }),
        pills([["", t("empty_list")], ["last", t("last_trip")]].concat(tv.templates.map(function (n) { return ["tpl:" + n, n]; })), tf.start, function (x) { tf.start = x; render(); }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" }, el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            planDo("saveTrip", { name: tf.name, from: tf.from, to: tf.to, who: tf.who, fromLast: tf.start === "last", template: tf.start.indexOf("tpl:") === 0 ? tf.start.slice(4) : "" },
              function (j) { if (j.ok) { S.sheet = null; S.form = {}; S.tripOpen = j.saved; } else S.note = errorText(j); });
          } }))];
    }
    if (sh.kind === "tripTemplate" || sh.kind === "eventTemplate") {
      var nf = S.form;
      return [el("h2", { text: t("save_template") }),
        el("label", { for: "tpl-n", text: t("name") }), el("input", { id: "tpl-n", type: "text", maxlength: "60", autocomplete: "off", value: nf.name, input: function (e) { nf.name = e.target.value; } }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" }, el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            planDo(sh.kind === "tripTemplate" ? "saveTripTemplate" : "saveEventTemplate", sh.kind === "tripTemplate" ? { trip: sh.trip, name: nf.name } : { event: sh.event, name: nf.name },
              function (j) { if (j.ok) { S.sheet = null; S.form = {}; S.note = t("saved"); } else S.note = errorText(j); });
          } }))];
    }
    if (sh.kind === "event") {
      var ef = S.form, ev = S.plan;
      return [el("h2", { text: ef.id ? ef.name : t("add_events") }),
        el("label", { for: "ev-name", text: t("name") }), el("input", { id: "ev-name", type: "text", maxlength: "80", autocomplete: "off", value: ef.name, input: function (e) { ef.name = e.target.value; } }),
        el("label", { for: "ev-date", text: t("f_date") }), el("input", { id: "ev-date", type: "date", value: ef.date, input: function (e) { ef.date = e.target.value; } }),
        pills([["we host", t("o_we_host")], ["we attend", t("o_we_attend")]], ef.type, function (x) { ef.type = x; render(); }),
        el("label", { for: "ev-place", text: t("f_place") }), el("input", { id: "ev-place", type: "text", maxlength: "120", autocomplete: "off", value: ef.place, input: function (e) { ef.place = e.target.value; } }),
        el("div", { class: "room", text: t("f_gift") }), pills([[true, t("yes")], [false, t("no")]], ef.gift, function (x) { ef.gift = x; render(); }),
        !ef.id && ev.templates.length ? el("div", { class: "room", text: t("start_from") }) : null,
        !ef.id && ev.templates.length ? pills([["", t("empty_list")]].concat(ev.templates.map(function (n) { return [n, n]; })), ef.template, function (x) { ef.template = x; ef.prep = []; render(); }) : null,
        el("div", { class: "room", text: t("preparation") }),
        ef.prep.map(function (p, i) {
          return el("div", { class: "step-edit" },
            el("div", { class: "step-line" },
              el("input", { id: "prep-" + i, type: "text", maxlength: "120", autocomplete: "off", "aria-label": t("prep_n", { n: i + 1 }), value: p.title, input: function (e) { p.title = e.target.value; } }),
              xBtn(t("remove_item", { item: p.title || String(i + 1) }), function () { ef.prep.splice(i, 1); render(); })),
            el("div", { class: "every" }, el("input", { id: "prep-d-" + i, type: "number", inputmode: "numeric", min: "0", max: "120", "aria-label": t("days_before_n", { n: i + 1 }), value: String(p.days), input: function (e) { p.days = e.target.value; } }),
              el("span", { class: "small quiet", text: t("days_before") })),
            pills([["", t("me")]].concat(ev.members.map(function (m) { return [m.id, m.name]; })), p.owner || "", function (x) { p.owner = x; render(); }));
        }),
        el("button", { class: "btn wide", type: "button", text: t("add_prep"), click: function () { ef.prep.push({ title: "", days: 1, owner: "" }); render(); } }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          ef.id ? el("button", { class: "btn", type: "button", disabled: S.busy, text: t("remove"), click: function () { planDo("removeEvent", { id: ef.id }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } }); } }) : el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            planDo("saveEvent", { id: ef.id, name: ef.name, date: ef.date, type: ef.type, place: ef.place, gift: ef.gift, template: ef.template, prep: ef.template && !ef.prep.length ? null : ef.prep },
              function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
          } })),
        ef.id && ef.prep.length ? el("button", { class: "btn wide", type: "button", text: t("save_template"), click: function () { var id = ef.id; S.form = { name: "" }; S.note = ""; S.sheet = { kind: "eventTemplate", event: id }; render(); } }) : null];
    }
    if (sh.kind === "setup") {
      var sf2 = S.form, all = S.plan.tasks, q2 = (sf2.q || "").trim().toLowerCase();
      var title = function (id) { var x = all.filter(function (a) { return a.id === id; })[0]; return x ? x.title : ""; };
      return [el("h2", { text: sf2.id ? sf2.title : t("add_setups") }),
        S.photo ? el("img", { class: "setup-photo", src: S.photo, alt: sf2.title }) : null,
        el("label", { class: "btn wide", for: "setup-file", text: t(S.photo ? "new_photo" : "take_photo") }),
        el("input", { id: "setup-file", class: "hidden-file", type: "file", accept: "image/*", change: function (e) {
          var file = e.target.files && e.target.files[0];
          if (file) shrinkBig(file, function (d) { if (d) { S.photo = d; sf2.newPhoto = true; } else S.note = t("failed"); render(); });
        } }),
        el("label", { for: "su-title", text: t("name") }), el("input", { id: "su-title", type: "text", maxlength: "80", autocomplete: "off", value: sf2.title, input: function (e) { sf2.title = e.target.value; } }),
        el("label", { for: "su-es", text: t("in_spanish") }), el("input", { id: "su-es", type: "text", maxlength: "80", autocomplete: "off", value: sf2.titleEs, input: function (e) { sf2.titleEs = e.target.value; } }),
        el("label", { for: "su-room", text: t("room") }), el("input", { id: "su-room", type: "text", maxlength: "40", autocomplete: "off", value: sf2.room, input: function (e) { sf2.room = e.target.value; } }),
        el("label", { for: "su-note", text: t("note") }), el("input", { id: "su-note", type: "text", maxlength: "500", autocomplete: "off", value: sf2.note, input: function (e) { sf2.note = e.target.value; } }),
        el("label", { for: "su-note-es", text: t("f_textEs") }), el("input", { id: "su-note-es", type: "text", maxlength: "500", autocomplete: "off", value: sf2.noteEs, input: function (e) { sf2.noteEs = e.target.value; } }),
        el("div", { class: "room", text: t("tasks") }),
        sf2.tasks.map(function (id) { return el("div", { class: "row" }, el("span", { class: "grow", text: title(id) }), xBtn(t("remove_item", { item: title(id) }), function () { sf2.tasks.splice(sf2.tasks.indexOf(id), 1); render(); })); }),
        el("input", { id: "su-q", type: "text", maxlength: "80", autocomplete: "off", "aria-label": t("add_task_to_setup"), placeholder: t("add_task_to_setup"), value: sf2.q, input: function (e) { sf2.q = e.target.value; render(); } }),
        q2 ? all.filter(function (a) { return sf2.tasks.indexOf(a.id) < 0 && String(a.title).toLowerCase().indexOf(q2) > -1; }).slice(0, 8).map(function (a) {
          return el("button", { class: "row plain", type: "button", click: function () { sf2.tasks.push(a.id); sf2.q = ""; render(); } }, el("span", { class: "grow", text: a.title }), icon(ICONS.plus, 20));
        }) : null,
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          sf2.id ? el("button", { class: "btn", type: "button", disabled: S.busy, text: t("remove"), click: function () { planDo("removeSetup", { id: sf2.id }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } }); } }) : el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            planDo("saveSetup", { id: sf2.id, title: sf2.title, titleEs: sf2.titleEs, room: sf2.room, note: sf2.note, noteEs: sf2.noteEs, tasks: sf2.tasks, photo: sf2.newPhoto ? S.photo : "" },
              function (j) { if (j.ok) { S.sheet = null; S.form = {}; S.photo = null; } else S.note = errorText(j); });
          } }))];
    }
    if (sh.kind === "seesetup") {
      return [el("h2", { text: t("how_it_looks") }),
        sh.shots.map(function (j) {
          return el("div", { class: "manual-page" }, el("img", { class: "setup-photo", src: j.photo, alt: "" }),
            el("div", { class: "title", text: S.lang === "es" && j.titleEs ? j.titleEs : j.title }), el("div", { class: "manual-text", text: S.lang === "es" && j.noteEs ? j.noteEs : j.note }));
        }),
        el("button", { class: "btn wide", type: "button", text: t("close"), click: closeSheet })];
    }
    if (sh.kind === "outlist") {
      var lf = S.form, src = S.sources, tpls = S.plan.lists.filter(function (x) { return x.template && x.id !== lf.id; });
      var choices = !src || !lf.from ? [] : lf.from === "menu" ? src.menu.map(function (m) { return niceDate(m.date, { weekday: "short" }) + " · " + mealName(m.meal) + ": " + m.dish; })
        : lf.from === "manual" ? src.manual.map(function (m) { return m.title + (m.text ? ": " + m.text : ""); }) : (src[lf.from] || []);
      var heads = { tasks: "task", menu: "menu", contacts: "contact", manual: "manual", appointments: "appointment", routines: "routine" };
      return [el("h2", { text: lf.id ? lf.title : t("add_lists") }),
        !lf.id && tpls.length ? pills([["", t("empty_list")]].concat(tpls.map(function (x) { return [x.id, x.title]; })), "", function (id) {
          var x = tpls.filter(function (y) { return y.id === id; })[0];
          if (x) { lf.lines = x.lines.map(function (l) { return { heading: l.heading, source: l.source, text: l.text }; }); lf.opening = x.opening; lf.closing = x.closing; lf.language = x.language; }
          render();
        }) : null,
        el("label", { for: "ol-title", text: t("name") }), el("input", { id: "ol-title", type: "text", maxlength: "80", autocomplete: "off", value: lf.title, input: function (e) { lf.title = e.target.value; } }),
        el("label", { for: "ol-who", text: t("for_whom") }), el("input", { id: "ol-who", type: "text", maxlength: "60", autocomplete: "off", value: lf.forWhom, input: function (e) { lf.forWhom = e.target.value; } }),
        pills([["en", "English"], ["es", "Español"]], lf.language, function (x) { lf.language = x; render(); }),
        el("label", { for: "ol-open", text: t("opening_line") }), el("input", { id: "ol-open", type: "text", maxlength: "300", autocomplete: "off", value: lf.opening, input: function (e) { lf.opening = e.target.value; } }),
        el("div", { class: "room", text: t("lines") }),
        lf.lines.map(function (x, i) {
          return el("div", { class: "step-edit" }, el("div", { class: "step-line" },
            el("input", { id: "ol-line-" + i, type: "text", maxlength: "600", autocomplete: "off", "aria-label": t("line_n", { n: i + 1 }), value: x.text, input: function (e) { x.text = e.target.value; } }),
            el("button", { class: "tick", type: "button", "aria-label": t("move_up", { item: x.text }), disabled: i === 0, click: function () { lf.lines.splice(i - 1, 0, lf.lines.splice(i, 1)[0]); render(); } }, icon(["M6 15l6-6 6 6"], 18)),
            xBtn(t("remove_item", { item: x.text }), function () { lf.lines.splice(i, 1); render(); })),
            el("input", { id: "ol-head-" + i, class: "step-es", type: "text", maxlength: "60", autocomplete: "off", "aria-label": t("heading_n", { n: i + 1 }), placeholder: t("heading"), value: x.heading, input: function (e) { x.heading = e.target.value; } }));
        }),
        el("div", { class: "inline-add" },
          el("input", { id: "ol-add", type: "text", maxlength: "600", autocomplete: "off", "aria-label": t("add_line"), placeholder: t("add_line"), value: lf.add, input: function (e) { lf.add = e.target.value; } }),
          el("button", { class: "btn small-btn", type: "button", text: t("add"), click: function () { if ((lf.add || "").trim()) { lf.lines.push({ heading: "", source: "typed", text: lf.add.trim() }); lf.add = ""; render(); } } })),
        el("div", { class: "room", text: t("from_the_app") }),
        pills(Object.keys(heads).map(function (k) { return [k, t("src_" + k)]; }), lf.from, function (x) { lf.from = lf.from === x ? "" : x; render(); }),
        choices.slice(0, 30).map(function (text) {
          return el("button", { class: "row plain", type: "button", click: function () { lf.lines.push({ heading: t("src_" + lf.from), source: heads[lf.from], text: text }); render(); } }, el("span", { class: "grow", text: text }), icon(ICONS.plus, 20));
        }),
        el("label", { for: "ol-close", text: t("closing_line") }), el("input", { id: "ol-close", type: "text", maxlength: "300", autocomplete: "off", value: lf.closing, input: function (e) { lf.closing = e.target.value; } }),
        pills([[false, t("just_this_once")], [true, t("keep_as_template")]], lf.template, function (x) { lf.template = x; render(); }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          lf.id ? el("button", { class: "btn", type: "button", disabled: S.busy, text: t("remove"), click: function () { planDo("removeOutList", { id: lf.id }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } }); } }) : el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save_and_send"), click: function () {
            planDo("saveOutList", { id: lf.id, title: lf.title, forWhom: lf.forWhom, language: lf.language, opening: lf.opening, closing: lf.closing, template: lf.template, lines: lf.lines },
              function (j) { if (j.ok) { lf.id = j.saved; S.sheet = { kind: "sendlist", text: listText(lf) }; } else S.note = errorText(j); });
          } }))];
    }
    if (sh.kind === "sendlist") {
      var body = encodeURIComponent(sh.text);
      return [el("h2", { text: t("send") }),
        el("textarea", { id: "send-text", rows: "10", readonly: true, value: sh.text }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("copy"), click: function () { try { navigator.clipboard.writeText(sh.text).then(function () { S.note = t("copied"); render(); }); } catch (e) {} } }),
          el("a", { class: "btn", href: "sms:?&body=" + body, text: t("messages_app") }),
          el("a", { class: "btn main-action", href: "https://wa.me/?text=" + body, target: "_blank", rel: "noopener", text: "WhatsApp" })),
        el("button", { class: "btn wide", type: "button", text: t("done"), click: closeSheet })];
    }
    if (sh.kind === "record") return recordForm();
    if (sh.kind === "manual") return manualBody();
    if (sh.kind === "pitem") {
      var pf = S.form, kids = S.kids.children;
      var whoBox = el("div", { class: "pills" });
      var choices = (pf.part === "chores" ? [] : [["all", t("all_children")]]).concat(kids.map(function (k) { return [k.id, k.name]; }));
      choices.forEach(function (o) {
        whoBox.appendChild(el("button", { type: "button", "aria-pressed": String(pf.children.indexOf(o[0]) > -1), text: o[1], click: function () {
          if (pf.part === "chores" || o[0] === "all") pf.children = [o[0]];
          else {
            pf.children = pf.children.filter(function (x) { return x !== "all"; });
            var at = pf.children.indexOf(o[0]);
            if (at > -1) pf.children.splice(at, 1); else pf.children.push(o[0]);
            if (!pf.children.length) pf.children = ["all"];
          }
          render();
        } }));
      });
      var swaps = pf.id && pf.part === "chores" ? S.kids.program.filter(function (x) { return x.active && x.part === "chores" && x.id !== pf.id && x.children[0] !== pf.children[0]; }) : [];
      return [
        el("h2", { text: pf.id ? pf.title : t("add_item") }),
        el("label", { for: "pi-title", text: t("name") }),
        el("input", { id: "pi-title", type: "text", maxlength: "80", autocomplete: "off", value: pf.title, input: function (e) { pf.title = e.target.value; } }),
        el("label", { for: "pi-es", text: t("in_spanish") }),
        el("input", { id: "pi-es", type: "text", maxlength: "80", autocomplete: "off", value: pf.titleEs, input: function (e) { pf.titleEs = e.target.value; } }),
        el("div", { class: "room", text: t("part") }),
        pills(PARTS.map(function (p) { return [p, partName(p)]; }), pf.part, function (p) {
          pf.part = p;
          if (p === "chores" && (pf.children.length !== 1 || pf.children[0] === "all")) pf.children = kids.length ? [kids[0].id] : [];
          render();
        }),
        el("div", { class: "room", text: t("for_whom") }), whoBox,
        el("div", { class: "room", text: t("how_often") }),
        pills([["daily", t("often_daily")], ["weekly", t("often_weekly")], ["once", t("often_once")]], pf.often, function (o) { pf.often = o; render(); }),
        el("div", { class: "room", text: t("time_of_day") }),
        pills(KID_TIMES.map(function (x) { return [x, kidTime(x)]; }), pf.time, function (x) { pf.time = x; render(); }),
        el("div", { class: "room", text: t("points") }),
        pills([1, 2, 3, 5, 10].map(function (n) { return [n, String(n)]; }), pf.points, function (n) { pf.points = n; render(); }),
        el("div", { class: "room", text: t("picture") }),
        pills(KID_ICONS.map(function (x) { return [x, x]; }), pf.icon, function (x) { pf.icon = x; render(); }),
        pf.id ? pills([[true, t("on")], [false, t("switched_off")]], pf.active, function (a) { pf.active = a; render(); }) : null,
        swaps.length ? el("div", { class: "room", text: t("swap_with") }) : null,
        swaps.length ? pills(swaps.map(function (x) { return [x.id, itemTitle(x) + " · " + kidName(x.children[0])]; }), "", function (id) {
          kidsDo("swapChores", { id: pf.id, with: id }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
        }) : null,
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn gold-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            kidsDo("saveProgramItem", { id: pf.id, title: pf.title, titleEs: pf.titleEs, part: pf.part, children: pf.children, often: pf.often, time: pf.time, points: pf.points, icon: pf.icon, active: pf.active },
              function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
          } }))
      ];
    }
    if (sh.kind === "prize") {
      var zf = S.form, zkids = S.kids.children, zwho = el("div", { class: "pills" });
      [["all", t("all_children")]].concat(zkids.map(function (k) { return [k.id, k.name]; })).forEach(function (o) {
        zwho.appendChild(el("button", { type: "button", "aria-pressed": String(zf.children.indexOf(o[0]) > -1), text: o[1], click: function () {
          if (o[0] === "all") zf.children = ["all"];
          else {
            zf.children = zf.children.filter(function (x) { return x !== "all"; });
            var at = zf.children.indexOf(o[0]);
            if (at > -1) zf.children.splice(at, 1); else zf.children.push(o[0]);
            if (!zf.children.length) zf.children = ["all"];
          }
          render();
        } }));
      });
      return [
        el("h2", { text: zf.id ? zf.name : t("add_prize") }),
        el("label", { for: "pz-name", text: t("name") }),
        el("input", { id: "pz-name", type: "text", maxlength: "60", autocomplete: "off", value: zf.name, input: function (e) { zf.name = e.target.value; } }),
        el("label", { for: "pz-points", text: t("points_to_reach") }),
        el("input", { id: "pz-points", type: "number", inputmode: "numeric", min: "1", step: "1", value: zf.points, input: function (e) { zf.points = e.target.value; } }),
        el("div", { class: "room", text: t("picture") }),
        pills(PRIZE_ICONS.map(function (x) { return [x, x]; }), zf.icon, function (x) { zf.icon = x; render(); }),
        el("div", { class: "room", text: t("for_whom") }), zwho,
        zf.id ? pills([[true, t("on")], [false, t("switched_off")]], zf.active, function (a) { zf.active = a; render(); }) : null,
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn gold-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            kidsDo("savePrize", { id: zf.id, name: zf.name, points: Number(zf.points), icon: zf.icon, children: zf.children, active: zf.active !== false },
              function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
          } }))
      ];
    }
    if (sh.kind === "child") {
      var ck = sh.child || { id: "", name: "", photo: "" }, cf = S.form;
      var colors = ["#B4236A", "#B5400C", "#0B7A6E", "#1F5FCC", "#7A5BC7", "#B8860B", "#2E7D32", "#C2185B"];
      var colorBox = el("div", { class: "swatches" });
      colors.forEach(function (c) {
        colorBox.appendChild(el("button", { type: "button", class: "swatch", "data-bg": c, "aria-label": c, "aria-pressed": String((cf.color || "").toUpperCase() === c), click: function () { cf.color = c; render(); } }));
      });
      return [
        el("h2", { text: ck.id ? ck.name : t("add_child") }),
        el("label", { for: "child-name", text: t("name") }),
        el("input", { id: "child-name", type: "text", maxlength: "40", autocomplete: "off", value: cf.name != null ? cf.name : ck.name, input: function (e) { cf.name = e.target.value; } }),
        ck.id ? el("div", { class: "kid-row" }, face({ name: ck.name, color: cf.color, photo: cf.photo != null ? cf.photo : ck.photo }, 72),
          el("label", { class: "btn small-btn", for: "child-photo", text: t("photo") }),
          el("input", { id: "child-photo", class: "hidden-file", type: "file", accept: "image/*", change: function (e) {
            var f = e.target.files && e.target.files[0];
            if (f) shrinkPhoto(f, function (data) { if (data) { cf.photo = data; render(); } else { S.note = t("failed"); render(); } });
          } })) : null,
        el("div", { class: "room", text: t("color") }), colorBox,
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn gold-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            var data = { id: ck.id, color: cf.color };
            if (cf.photo != null) data.photo = cf.photo;
            if (cf.name != null) data.name = cf.name;
            kidsDo(ck.id ? "saveChild" : "addChild", data, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
          } }))
      ];
    }
    if (sh.kind === "boardask") {
      return [
        el("h2", { text: t(sh.tv ? "tv_here_q" : "board_here_q") }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("show_here"), click: function () { store.set("device", sh.key); S.sheet = null; startBoard(); } }),
          el("button", { class: "btn main-action", type: "button", text: t("stay_as", { name: S.me.name }), click: closeSheet }))
      ];
    }
    if (sh.kind === "menuadd") {
      var mf = S.form, mq = (mf.q || "").trim().toLowerCase(), kv = S.kitchen;
      var dishes = kv.dishes.filter(function (d) { return d.active && (!mq || (d.name + " " + (d.nameEs || "")).toLowerCase().indexOf(mq) > -1); });
      if (!mq) dishes = dishes.filter(function (d) { return (!d.meals.length || d.meals.indexOf(mf.meal) > -1) && (!mf.courses || mf.courses.indexOf(d.course) > -1); });
      dishes.sort(function (a, b) { return named(a).localeCompare(named(b)); });
      var exact = kv.dishes.some(function (d) { return d.name.toLowerCase() === mq || (d.nameEs || "").toLowerCase() === mq; });
      var put = function (d) {
        kitchenDo(sh.tpl ? "editTemplate" : "addToMenu", { id: sh.tpl, op: "add", day: sh.day, date: sh.date, meal: mf.meal, dish: d.id }, function (j) {
          if (j.ok && mf.courses) { S.sheet = null; S.form = {}; S.note = ""; if (j.already) toast(t("already_on_menu")); return; }     // a side or a dessert: one tap and it is on, no Done (owner, December 29, 2026)
          S.note = !j.ok ? errorText(j) : (j.already ? t("already_on_menu") : (j.added && j.added.length ? t("added_to_list", { items: addedText(j.added) }) : t("put_on")));
        });
      };
      return [
        el("h2", { text: sh.label }),
        mf.courses ? el("div", { class: "small quiet", text: mealName(mf.meal) }) : pills(MEALS.map(function (m) { return [m, mealName(m)]; }), mf.meal, function (m) { mf.meal = m; render(); }),
        el("input", { id: "menu-q", type: "text", maxlength: "80", autocomplete: "off", "aria-label": t("search"), placeholder: t("search"), value: mf.q || "", input: function (e) { mf.q = e.target.value; S.note = ""; render(); } }),
        el("div", { class: "note", role: "status", text: S.note }),
        dishes.slice(0, 30).map(function (d) {
          return el("button", { class: "row plain", type: "button", disabled: S.busy, "aria-label": t("put_on_menu", { dish: named(d) }), click: function () { put(d); } },
            el("span", { class: "grow title", text: named(d) }), icon(ICONS.plus, 20));
        }),
        mq && !exact ? el("button", { class: "btn wide", type: "button", text: t("new_dish_named", { name: mf.q.trim() }), click: function () { openDish(null, { name: mf.q.trim(), date: sh.date, tpl: sh.tpl, day: sh.day, meal: mf.meal, label: sh.label, course: mf.courses ? mf.courses[0] : "", quick: !!mf.courses }); } }) : null,
        el("button", { class: "btn wide", type: "button", text: t("done"), click: closeSheet })
      ];
    }
    if (sh.kind === "day") {
      var dk = S.kitchen, ds = S.form, wdNow = weekdayOf(sh.date), dayRows = dk.all.filter(function (m) { return m.date === sh.date; });
      var chosen = dk.templates.filter(function (x) { return x.id === ds.tpl; })[0];
      var movable = dayRows.filter(function (r) { return MOVES.indexOf(r.meal) > -1; }), hasSupper = movable.some(function (r) { return r.meal === "supper"; });
      var intoTpl = function (add) {
        kitchenDo("dayToTemplate", { id: ds.tpl, date: sh.date, add: add }, function (j) { if (!j.ok) { S.note = errorText(j); return; } S.sheet = null; S.form = {}; S.note = ""; toast(t("template_updated", { name: chosen.name })); });
      };
      var makeNext = function (meals) {
        kitchenDo("doTomorrow", { date: sh.date, meals: meals }, function (j) {
          if (!j.ok) { S.note = errorText(j); return; }
          S.sheet = null; S.form = {}; S.note = "";
          toast(niceDate(j.movedTo, { weekday: "long" }) + ": " + dishNames(j.nextMenu.filter(function (m) { return meals === "all" || m.meal === "supper"; })));
        });
      };
      return [
        el("h2", { text: sh.label }),
        sh.part !== "tomorrow" && dk.templates.length ? [
          el("div", { class: "room", text: t("template") }),
          pills(dk.templates.map(function (x) { return [x.id, x.name]; }), ds.tpl, function (id) { ds.tpl = id; render(); }),
          chosen ? el("div", { class: "small quiet", text: niceDate(sh.date, { weekday: "long" }) + ": " + (dishNames(chosen.rows.filter(function (r) { return r.day === wdNow; })) || "–") }) : null,
          el("div", { class: "btn-row" },
            el("button", { class: "btn", type: "button", disabled: S.busy || !chosen, text: t("add_to_template"), click: function () { intoTpl(true); } }),
            el("button", { class: "btn main-action", type: "button", disabled: S.busy || !chosen, text: t("update_template"), click: function () { intoTpl(false); } }))] : null,
        sh.part !== "template" && sh.date !== dk.nextDay && movable.length ? [
          el("div", { class: "room", text: dk.nextDay === addIso(dk.today, 1) ? t("make_it") : t("make_it_on", { d: nextName(dk) }) }),
          el("div", { class: "small quiet", text: niceDate(dk.nextDay, { weekday: "long", day: "numeric" }) + ": " + (dishNames(dk.nextMenu) || "–") }),
          el("div", { class: "btn-row" },
            hasSupper ? el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("meal_supper"), click: function () { makeNext("supper"); } }) : null,
            movable.some(function (r) { return r.meal !== "supper"; }) ? el("button", { class: "btn" + (hasSupper ? "" : " main-action"), type: "button", disabled: S.busy, text: t("whole_day"), click: function () { makeNext("all"); } }) : null)] : null,
        el("div", { class: "note", role: "status", text: S.note }),
        el("button", { class: "btn wide", type: "button", text: t("close"), click: closeSheet })
      ];
    }
    if (sh.kind === "swap") {
      var line = sh.line, was = kDish(line.dish), wq = (S.form.q || "").trim().toLowerCase(), group = was && SIDES.indexOf(was.course) > -1 ? SIDES : (was ? [was.course] : []);
      var tplNow = sh.tpl ? S.kitchen.templates.filter(function (x) { return x.id === sh.tpl; })[0] : null;
      var there = (tplNow ? tplNow.rows.filter(function (m) { return m.day === line.day && m.meal === line.meal; }) : S.kitchen.all.filter(function (m) { return m.date === line.date && m.meal === line.meal; })).map(function (m) { return m.dish; });
      var others = S.kitchen.dishes.filter(function (d) { return d.active && there.indexOf(d.id) < 0 && (wq ? (d.name + " " + (d.nameEs || "")).toLowerCase().indexOf(wq) > -1 : (!d.meals.length || d.meals.indexOf(line.meal) > -1) && group.indexOf(d.course) > -1); })
        .sort(function (a, b) { return named(a).localeCompare(named(b)); });
      var swapped = function (j) { if (!j.ok) { S.note = errorText(j); return; } S.sheet = null; S.form = {}; S.note = j.added && j.added.length ? t("added_to_list", { items: addedText(j.added) }) : ""; };
      return [
        el("h2", { text: named(was) || "?" }),
        el("div", { class: "small quiet", text: sh.label + " · " + mealName(line.meal) }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", disabled: S.busy, text: t("swipe_off"), "aria-label": t("take_off_menu", { dish: named(was) }), click: function () {
            if (sh.tpl) kitchenDo("editTemplate", { id: sh.tpl, op: "remove", day: line.day, meal: line.meal, dish: line.dish }, swapped);
            else kitchenDo("removeFromMenu", { id: line.id }, swapped);
          } }),
          was ? el("button", { class: "btn", type: "button", text: t("open_dish"), click: function () { openDish(was); } }) : null),
        el("div", { class: "room", text: t("swap_for") }),
        el("input", { id: "swap-q", type: "text", maxlength: "80", autocomplete: "off", "aria-label": t("search"), placeholder: t("search"), value: S.form.q || "", input: function (e) { S.form.q = e.target.value; render(); } }),
        el("div", { class: "note", role: "status", text: S.note }),
        others.slice(0, 40).map(function (d) {
          return el("button", { class: "row plain", type: "button", disabled: S.busy, "aria-label": t("swap_for_named", { dish: named(d) }), click: function () {
            if (sh.tpl) kitchenDo("editTemplate", { id: sh.tpl, op: "swap", day: line.day, meal: line.meal, dish: line.dish, to: d.id }, swapped);
            else kitchenDo("swapMenu", { id: line.id, dish: d.id }, swapped);
          } },
            el("span", { class: "grow title", text: named(d) }), icon(ICONS.swap, 18));
        }),
        el("button", { class: "btn wide", type: "button", text: t("close"), click: closeSheet })
      ];
    }
    if (sh.kind === "dish") {
      var df = S.form, dq = (df.q || "").trim().toLowerCase(), items = S.kitchen.items;
      var has = function (id) { return df.ings.some(function (g) { return g.item === id; }); };
      var found = dq ? items.filter(function (x) { return !has(x.id) && (x.name + " " + (x.nameEs || "")).toLowerCase().indexOf(dq) > -1; }).slice(0, 8) : [];
      var exactItem = items.some(function (x) { return x.name.toLowerCase() === dq || (x.nameEs || "").toLowerCase() === dq; }) || df.ings.some(function (g) { return (g.name || "").toLowerCase() === dq; });
      var toggleMeal = function (m) { var at = df.meals.indexOf(m); if (at > -1) df.meals.splice(at, 1); else df.meals.push(m); render(); };
      var mealBox = el("div", { class: "pills" });
      MEALS.forEach(function (m) { mealBox.appendChild(el("button", { type: "button", "aria-pressed": String(df.meals.indexOf(m) > -1), text: mealName(m), click: function () { toggleMeal(m); } })); });
      return [
        el("h2", { text: df.id ? named({ name: df.name, nameEs: df.nameEs }) : t("add_dish") }),
        el("label", { for: "dish-name", text: t("name") }),
        el("input", { id: "dish-name", type: "text", maxlength: "80", autocomplete: "off", value: df.name, input: function (e) { df.name = e.target.value; } }),
        el("label", { for: "dish-es", text: t("in_spanish") }),
        el("input", { id: "dish-es", type: "text", maxlength: "80", autocomplete: "off", value: df.nameEs, input: function (e) { df.nameEs = e.target.value; } }),
        el("div", { class: "room", text: t("course") }),
        pills(COURSES.map(function (c) { return [c, courseName(c)]; }), df.course, function (c) { df.course = df.course === c ? "" : c; render(); }),
        el("div", { class: "room", text: t("meals") }),
        mealBox,
        el("div", { class: "room", text: t("ingredients") }),
        df.ings.map(function (g, i) {
          var x = g.item ? kItem(g.item) : null;
          return el("div", { class: "ing-line" },
            pic(x), el("span", { class: "grow", text: x ? named(x) : g.name }),
            el("input", { id: "ing-q-" + i, type: "text", maxlength: "30", autocomplete: "off", "aria-label": t("how_much", { item: x ? named(x) : g.name }), placeholder: t("how_much_short"), value: g.quantity || "", input: function (e) { g.quantity = e.target.value; } }),
            el("button", { class: "tick", type: "button", "aria-label": t("remove_item", { item: x ? named(x) : g.name }), click: function () { df.ings.splice(i, 1); render(); } }, icon(["M6 6l12 12", "M18 6L6 18"], 18)));
        }),
        el("input", { id: "ing-q", type: "text", maxlength: "80", autocomplete: "off", "aria-label": t("add_ingredient"), placeholder: t("add_ingredient"), value: df.q || "", input: function (e) { df.q = e.target.value; render(); } }),
        found.map(function (x) {
          return el("button", { class: "row plain", type: "button", click: function () { df.ings.push({ item: x.id, quantity: "" }); df.q = ""; render(); } },
            el("span", { class: "grow", text: named(x) }), icon(ICONS.plus, 20));
        }),
        dq && !exactItem ? el("button", { class: "btn wide", type: "button", text: t("new_product_named", { name: df.q.trim() }), click: function () { df.ings.push({ name: df.q.trim(), quantity: "" }); df.q = ""; render(); } }) : null,
        el("div", { class: "room", text: t("preparation") }),
        df.preps.map(function (p, i) {
          var folk = S.kitchen.people, es = p.titleEs || p.owners.some(function (o) { return folk.some(function (f) { return f.id === o && f.language === "es"; }); });
          return el("div", { class: "prep" },
            el("div", { class: "ing-line" },
              el("input", { id: "prep-" + i, class: "grow", type: "text", maxlength: "120", autocomplete: "off", "aria-label": t("preparation"), value: p.titleEn || "", input: function (e) { p.titleEn = e.target.value; } }),
              el("button", { class: "tick", type: "button", "aria-label": t("remove_item", { item: p.titleEn || t("preparation") }), click: function () { df.preps.splice(i, 1); render(); } }, icon(["M6 6l12 12", "M18 6L6 18"], 18))),
            es ? el("input", { id: "prep-es-" + i, type: "text", maxlength: "120", autocomplete: "off", "aria-label": t("in_spanish"), placeholder: t("in_spanish"), value: p.titleEs || "", input: function (e) { p.titleEs = e.target.value; } }) : null,
            el("div", { class: "pills tiny" }, [0, 1, 2, 3].map(function (n) { return el("button", { type: "button", "aria-pressed": String(p.days === n), text: t(n === 0 ? "same_day" : (n === 1 ? "one_day_before" : "n_days_before"), { n: n }), click: function () { p.days = n; render(); } }); })),
            el("div", { class: "pills tiny" }, folk.map(function (f) { return el("button", { type: "button", "aria-pressed": String(p.owners.indexOf(f.id) > -1), text: f.name, click: function () { var k = p.owners.indexOf(f.id); if (k > -1) p.owners.splice(k, 1); else p.owners.push(f.id); render(); } }); })));
        }),
        el("button", { class: "btn wide", type: "button", text: t("add_preparation"), click: function () { df.preps.push({ id: "", titleEn: "", titleEs: "", days: 1, owners: [S.me.id] }); render(); } }),
        el("label", { for: "dish-notes", text: t("note") }),
        el("input", { id: "dish-notes", type: "text", maxlength: "300", autocomplete: "off", value: df.notes || "", input: function (e) { df.notes = e.target.value; } }),
        df.id ? pills([[true, t("on")], [false, t("switched_off")]], df.active, function (a) { df.active = a; render(); }) : null,
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            var after = sh.after;
            kitchenDo("saveDish", { id: df.id, name: df.name, nameEs: df.nameEs, course: df.course, meals: df.meals, notes: df.notes, active: df.active,
              ingredients: df.ings.map(function (g) { return g.item ? { item: g.item, quantity: g.quantity } : { name: g.name, quantity: g.quantity }; }),
              preps: df.preps.map(function (p) { return { id: p.id, titleEn: p.titleEn, titleEs: p.titleEs, days: p.days, owners: p.owners }; }) }, function (j) {
              if (!j.ok) { S.note = errorText(j); return; }
              if (after && (after.date || after.tpl)) {
                if (after.quick) { S.sheet = null; S.form = {}; S.note = ""; }       // a new side or dessert goes straight on too
                else { S.form = { q: "", meal: after.meal }; S.sheet = { kind: "menuadd", date: after.date, tpl: after.tpl, day: after.day, label: after.label }; }
                kitchenDo(after.tpl ? "editTemplate" : "addToMenu", { id: after.tpl, op: "add", day: after.day, date: after.date, meal: after.meal, dish: j.saved }, function (k) {
                  if (after.quick) { if (!k.ok) toast(errorText(k)); return; }
                  S.note = !k.ok ? errorText(k) : (k.added && k.added.length ? t("added_to_list", { items: addedText(k.added) }) : t("put_on"));
                });
              } else { S.sheet = null; S.form = {}; }
            });
          } }))
      ];
    }
    if (sh.kind === "templates") {
      var tl = S.kitchen.templates;
      return [
        el("h2", { text: t("use_template") + " · " + weekName(S.kitchen) }),
        el("div", { class: "note", role: "status", text: S.note }),
        tl.map(function (x) {
          return el("div", { class: "row" },
            el("button", { class: "grow plain-text", type: "button", disabled: S.busy, "aria-label": t("use_named", { name: x.name }), click: function () {
              kitchenDo("useTemplate", { id: x.id }, function (j) {
                if (!j.ok) { S.note = errorText(j); return; }
                S.sheet = null; S.note = j.added && j.added.length ? t("added_to_list", { items: addedText(j.added) }) : t("put_on");
              });
            } }, el("div", { class: "title", text: x.name }), el("div", { class: "small quiet", text: t(x.lines === 1 ? "one_dish" : "n_dishes", { n: x.lines }) })),
            el("button", { class: "btn small-btn turn", type: "button", "aria-pressed": String(x.turn > 0), disabled: S.busy, "aria-label": t(x.turn ? "out_of_rotation" : "into_rotation", { name: x.name }), click: function () { kitchenDo("setTurn", { id: x.id, on: !x.turn }); } }, icon(ICONS.round, 18), x.turn ? el("span", { text: String(x.turn) }) : null),
            el("button", { class: "tick", type: "button", "aria-label": t("remove_item", { item: x.name }), disabled: S.busy, click: function () { kitchenDo("removeTemplate", { id: x.id }); } }, icon(["M6 6l12 12", "M18 6L6 18"], 18)));
        }),
        tl.length ? null : el("div", { class: "small quiet", text: t("no_templates") }),
        el("button", { class: "btn wide", type: "button", text: t("close"), click: closeSheet })
      ];
    }
    if (sh.kind === "savetemplate") {
      var sf = S.form, tps = S.kitchen.templates;
      return [
        el("h2", { text: t("save_template") }),
        el("label", { for: "tpl-name", text: t("name") }),
        el("input", { id: "tpl-name", type: "text", maxlength: "60", autocomplete: "off", value: sf.name || "", input: function (e) { sf.name = e.target.value; sf.id = ""; render(); } }),
        tps.length ? el("div", { class: "room", text: t("or_replace") }) : null,
        tps.length ? pills(tps.map(function (x) { return [x.id, x.name]; }), sf.id, function (id) { sf.id = sf.id === id ? "" : id; sf.name = ""; render(); }) : null,
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy || !(sf.id || (sf.name || "").trim()), text: t("save"), click: function () {
            kitchenDo("saveTemplate", { name: sf.name, id: sf.id }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; S.note = t("saved"); } else S.note = errorText(j); });
          } }))
      ];
    }
    if (sh.kind === "stapleadd") {
      var aq = (S.form.q || "").trim().toLowerCase();
      var choices = aq ? S.kitchen.items.filter(function (x) { return !x.staple && (x.name + " " + (x.nameEs || "")).toLowerCase().indexOf(aq) > -1; }).slice(0, 12) : [];
      return [
        el("h2", { text: t("add_staple") }),
        el("input", { id: "staple-q", type: "text", maxlength: "80", autocomplete: "off", "aria-label": t("search"), placeholder: t("search"), value: S.form.q || "", input: function (e) { S.form.q = e.target.value; render(); } }),
        choices.map(function (x) {
          return el("button", { class: "row plain", type: "button", disabled: S.busy, click: function () {
            kitchenDo("setStaple", { item: x.id, staple: true }, function (j) { if (j.ok) { S.form = { minimum: "", where: "" }; S.sheet = { kind: "staple", item: x }; } else S.note = errorText(j); });
          } }, el("span", { class: "grow", text: named(x) }), icon(ICONS.plus, 20));
        }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("button", { class: "btn wide", type: "button", text: t("close"), click: closeSheet })
      ];
    }
    if (sh.kind === "staple") {
      var stf = S.form;
      return [
        el("h2", { text: named(sh.item) }),
        el("label", { for: "st-min", text: t("keep_at_least") }),
        el("input", { id: "st-min", type: "text", maxlength: "20", autocomplete: "off", value: stf.minimum || "", input: function (e) { stf.minimum = e.target.value; } }),
        el("label", { for: "st-where", text: t("kept_where") }),
        el("input", { id: "st-where", type: "text", maxlength: "60", autocomplete: "off", value: stf.where || "", input: function (e) { stf.where = e.target.value; } }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", disabled: S.busy, text: t("not_a_staple"), click: function () { kitchenDo("setStaple", { item: sh.item.id, staple: false }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } }); } }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            kitchenDo("setStaple", { item: sh.item.id, staple: true, minimum: stf.minimum, where: stf.where }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
          } }))
      ];
    }
    if (sh.kind === "othertime") {
      var ot = S.form;
      return [
        el("h2", { text: t("other_time") }),
        el("div", { class: "small quiet", text: niceDate(sh.offer.date, { weekday: "long", day: "numeric", month: "long" }) + " · " + span(sh.offer.start, sh.offer.end) }),
        el("label", { for: "ot-start", text: t("from_time") }),
        el("input", { id: "ot-start", type: "time", value: ot.start || "", input: function (e) { ot.start = e.target.value; } }),
        el("label", { for: "ot-end", text: t("to_time") }),
        el("input", { id: "ot-end", type: "time", value: ot.end || "", input: function (e) { ot.end = e.target.value; } }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("send"), click: function () {
            workDo("answerOffer", { id: sh.offer.id, answer: "other", start: ot.start, end: ot.end }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
          } }))
      ];
    }
    if (sh.kind === "outof") {
      var oq = (S.form.q || "").trim(), ol = oq.toLowerCase();
      var matches = (S.outOfItems || []).filter(function (x) { return ol ? (x.name + " " + (x.nameEs || "")).toLowerCase().indexOf(ol) > -1 : x.staple; })
        .sort(function (a, b) { return named(a).localeCompare(named(b)); }).slice(0, ol ? 12 : 40);
      var exact = matches.some(function (x) { return x.name.toLowerCase() === ol || (x.nameEs || "").toLowerCase() === ol; });
      var report = function (data) {
        if (S.busy) return;
        S.busy = true; render();
        api("outOf", data).then(function (j) { S.busy = false; S.note = j.ok ? t(j.already ? "already_asked" : "sent") : errorText(j); S.form.q = ""; render(); })
          .catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
      };
      return [
        el("h2", { text: t("out_of") }),
        el("input", { id: "outof-q", type: "text", maxlength: "80", autocomplete: "off", "aria-label": t("search"), placeholder: t("search"), value: S.form.q || "", input: function (e) { S.form.q = e.target.value; S.note = ""; render(); } }),
        el("div", { class: "note", role: "status", text: S.note }),
        matches.map(function (x) {
          return el("button", { class: "row plain", type: "button", disabled: S.busy, click: function () { report({ item: x.id }); } },
            el("span", { class: "grow title", text: named(x) }), icon(ICONS.plus, 20));
        }),
        oq && !exact ? el("button", { class: "btn wide", type: "button", disabled: S.busy, text: t("send_named", { name: oq }), click: function () { report({ text: oq }); } }) : null,
        el("button", { class: "btn wide", type: "button", text: t("done"), click: closeSheet })
      ];
    }
    if (sh.kind === "hours") {
      var hf = S.form;
      return [
        el("h2", { text: sh.person.name }),
        el("label", { for: "h-date", text: t("on_date") }),
        el("input", { id: "h-date", type: "date", value: hf.date || "", input: function (e) { hf.date = e.target.value; } }),
        el("label", { for: "h-n", text: t("hours") }),
        el("input", { id: "h-n", type: "number", inputmode: "decimal", min: "0", max: "16", step: "0.25", value: hf.hours, input: function (e) { hf.hours = e.target.value; } }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            staffDo("logHours", { member: hf.member, date: hf.date, hours: hf.hours }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
          } }))
      ];
    }
    if (sh.kind === "rate") {
      var rf = S.form;
      return [
        el("h2", { text: sh.person.name }),
        el("label", { for: "r-rate", text: t("rate_per_hour") }),
        el("input", { id: "r-rate", type: "number", inputmode: "decimal", min: "0", step: "0.25", value: rf.rate, input: function (e) { rf.rate = e.target.value; } }),
        el("label", { for: "r-from", text: t("from_day") }),
        el("input", { id: "r-from", type: "date", value: rf.from || "", input: function (e) { rf.from = e.target.value; } }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            staffDo("setRate", { member: rf.member, rate: rf.rate, from: rf.from }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
          } }))
      ];
    }
    if (sh.kind === "dayoff") {
      var df = S.form;
      return [
        el("h2", { text: t("day_off") + " · " + sh.person.name }),
        el("label", { for: "d-from", text: t("from_day") }),
        el("input", { id: "d-from", type: "date", value: df.from || "", input: function (e) { df.from = e.target.value; if (!df.to || df.to < df.from) { df.to = df.from; render(); } } }),
        el("label", { for: "d-to", text: t("to_day") }),
        el("input", { id: "d-to", type: "date", value: df.to || "", input: function (e) { df.to = e.target.value; } }),
        pills([["vacation", t("off_vacation")], ["sick", t("off_sick")], ["holiday", t("off_holiday")]], df.type, function (v) { df.type = v; render(); }),
        pills([[true, t("paid")], [false, t("unpaid")]], df.paid, function (v) { df.paid = v; render(); }),
        el("label", { for: "d-note", text: t("note") }),
        el("input", { id: "d-note", type: "text", maxlength: "200", autocomplete: "off", value: df.note || "", input: function (e) { df.note = e.target.value; } }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            staffDo("addTimeOff", { member: df.member, from: df.from, to: df.to, type: df.type, paid: df.paid, note: df.note }, function (j) { if (j.ok) { S.sheet = null; S.form = {}; } else S.note = errorText(j); });
          } }))
      ];
    }
    if (sh.kind === "offer") {
      var of = S.form, today = S.staff.today, choices = [];
      for (var i = 0; choices.length < 12 && i < 16; i++) { var d = addIso(today, i); if (weekdayOf(d) !== 6) choices.push(d); }
      return [
        el("h2", { text: t("suggest_hours") + " · " + sh.person.name }),
        pills(choices.map(function (d) { return [d, dayLabel(d, today)]; }), of.date, function (d) { of.date = d; render(); }),
        el("label", { for: "o-start", text: t("from_time") }),
        el("input", { id: "o-start", type: "time", value: of.start || "", input: function (e) { of.start = e.target.value; } }),
        el("label", { for: "o-end", text: t("to_time") }),
        el("input", { id: "o-end", type: "time", value: of.end || "", input: function (e) { of.end = e.target.value; } }),
        el("label", { for: "o-note", text: t("note") }),
        el("input", { id: "o-note", type: "text", maxlength: "200", autocomplete: "off", value: of.note || "", input: function (e) { of.note = e.target.value; } }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy || !of.date, text: t("send"), click: function () {
            staffDo("offerHours", { member: of.member, date: of.date, start: of.start, end: of.end, note: of.note }, function (j) { if (j.ok) { of.date = ""; S.note = t("sent"); } else S.note = errorText(j); });
          } }))
      ];
    }
    if (sh.kind === "shoprow") {
      var r = sh.row, rx = itemOf(r.item), rowName = itemName(rx), to = nextStore(r);
      var rowOp = function (data, stay) {
        if (S.busy) return;
        data.id = r.id;
        shopDo("shopRow", data, function (j) {
          if (!j.ok) { S.note = errorText(j); return; }
          if (!stay) { S.sheet = null; S.form = {}; }
        });
      };
      var rs = storeOf(r.store), rowAisles = (rs && rs.aisles) || [], here = aisleAt(rx, r.store);
      var setAisle = function (a) {
        if (S.busy || !rx || !r.store) return;
        shopDo("setAisle", { item: rx.id, store: r.store, aisle: a }, function (j) { if (!j.ok) S.note = errorText(j); else S.form.newAisle = ""; });
      };
      return [
        el("h2", { text: rowName }),
        el("div", { class: "small quiet", text: [r.store || t("needs_store"), r.notFoundAt.length ? t("not_at", { store: r.notFoundAt.join(", ") }) : ""].filter(String).join(" · ") }),
        el("button", { class: "btn main-action wide", type: "button", disabled: S.busy, text: t(r.bought ? "not_bought" : "bought"), click: function () { rowOp({ op: r.bought ? "unbought" : "bought" }); } }),
        r.bought ? null : el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", disabled: S.busy, text: to ? t("not_found_try", { store: to }) : t("not_found"), click: function () { rowOp({ op: "notfound" }); } }),
          el("button", { class: "btn", type: "button", disabled: S.busy, text: t(r.next ? "back_on_list" : "next_time"), click: function () { rowOp({ op: r.next ? "back" : "next" }); } })),
        el("label", { text: t("move_to") }),
        pills(openStores().map(function (n) { return [n, n]; }), r.store, function (n) { if (n !== r.store) rowOp({ op: "store", store: n }); }),
        r.store ? [
          el("label", { text: t("aisle") }),
          pills([["", t("no_aisle")]].concat(rowAisles.map(function (a) { return [a, a]; })), here, function (a) { if (a !== here) setAisle(a); }),
          el("div", { class: "inline-add" },
            el("input", { id: "row-aisle", type: "text", maxlength: "40", autocomplete: "off", placeholder: t("new_aisle"), "aria-label": t("new_aisle"), value: S.form.newAisle || "", input: function (e) { S.form.newAisle = e.target.value; } }),
            el("button", { class: "btn", type: "button", disabled: S.busy, text: t("add_aisle"), click: function () { var a = (S.form.newAisle || "").trim(); if (a) setAisle(a); } }))
        ] : null,
        el("label", { for: "row-qty", text: t("quantity") }),
        el("input", { id: "row-qty", type: "text", maxlength: "30", autocomplete: "off", value: S.form.quantity || "", input: function (e) { S.form.quantity = e.target.value; },
          change: function () { if (S.form.quantity !== r.quantity) { r.quantity = S.form.quantity; rowOp({ op: "quantity", quantity: S.form.quantity }, true); } } }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("button", { class: "btn wide", type: "button", disabled: S.busy, text: t("take_off"), click: function () { rowOp({ op: "remove" }); } })
      ];
    }
    if (sh.kind === "swipestore") {
      var sx = itemOf(sh.item) || {}, onRow = rowOf(sh.item), pick = S.form.store || "";
      var setStore = function (always) {
        if (S.busy) return;
        if (!pick) { S.note = t("no_such_store"); return render(); }
        var after = function (j) { if (!j.ok) { S.note = errorText(j); return; } S.sheet = null; S.form = {}; };
        if (always) {
          var backup = sx.backup === pick ? sx.store : sx.backup;         // the old main store becomes the backup when they swap
          shopDo("saveItem", { id: sx.id, name: sx.name, nameEs: sx.nameEs, category: sx.category, store: pick, backup: backup === pick ? "" : (backup || ""), quantity: sx.quantity, everyWeek: sx.everyWeek, active: sx.active }, after);
        }
        else if (onRow && !onRow.bought) shopDo("shopRow", { id: onRow.id, op: "store", store: pick }, after);
        else shopDo("shopAdd", { item: sx.id, store: pick }, after);
      };
      return [
        el("h2", { text: itemName(sx) }),
        el("div", { class: "small quiet", text: sx.store ? sx.store + (sx.backup ? " · " + t("backup_is", { store: sx.backup }) : "") : t("needs_store") }),
        pills(openStores().map(function (n) { return [n, n]; }), pick, function (n) { S.form.store = n; S.note = ""; render(); }),
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", disabled: S.busy, text: t("just_this_once"), click: function () { setStore(false); } }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("from_now_on"), click: function () { setStore(true); } }))
      ];
    }
    if (sh.kind === "shopadd") {
      var q = (S.form.q || "").trim(), ql = q.toLowerCase();
      var shops = openStores(), at = shops.indexOf(S.form.at) > -1 ? S.form.at : "*";
      // With one store chosen: that store's own products (main or backup); a search looks through every product. What is added goes on that store's list.
      var found = S.shop.items.filter(function (x) { return x.active && (ql ? (x.name + " " + x.nameEs).toLowerCase().indexOf(ql) > -1 : (at === "*" || x.store === at || x.backup === at)); }).sort(bySort);
      var exact = S.shop.items.some(function (x) { return x.name.toLowerCase() === ql; });
      var lastCat = null;
      var where = function (x) {
        if (at === "*") return x.store || t("needs_store");
        var r = rowOf(x.id);
        if (r && !r.bought && r.store !== at) return t("on_list") + " · " + (r.store || t("needs_store"));
        return aisleAt(x, at);
      };
      return [
        el("h2", { text: at === "*" ? t("add_to_list") : at }),
        shops.length > 1 ? smallPills([["*", t("all_stores")]].concat(shops.map(function (n) { return [n, n]; })), at, function (n) { S.form.at = at === n ? "*" : n; S.note = ""; render(); }, true) : null,
        el("input", { id: "shop-search", type: "text", "aria-label": t("search"), placeholder: t("search"), autocomplete: "off", value: S.form.q || "", input: function (e) { S.form.q = e.target.value; S.note = ""; render(); } }),
        el("div", { class: "note", role: "status", text: S.note }),
        q && !exact ? el("button", { class: "btn wide", type: "button", text: t("new_product", { name: q }), click: function () { openItem(null, q, true, at === "*" ? "" : at); } }) : null,
        el("div", null, found.map(function (x) {
          var head = x.category !== lastCat ? el("div", { class: "room", text: pcat(x.category) }) : null;
          lastCat = x.category;
          return [head, productRow(x, where(x), at === "*" ? "" : at)];
        })),
        el("button", { class: "btn wide", type: "button", text: t("done"), click: closeSheet })
      ];
    }
    if (sh.kind === "bought") return boughtBody(sh);
    if (sh.kind === "receipt") return receiptBody(sh);
    if (sh.kind === "receiptView") return receiptViewBody(sh);
    if (sh.kind === "item") {
      var f = S.form;
      var names = S.shop.stores.filter(function (s) { return s.active || s.name === f.store || s.name === f.backup; }).map(function (s) { return s.name; });
      var itemField = function (id, key, label, max) {
        return [el("label", { for: id, text: label }), el("input", { id: id, type: "text", maxlength: String(max), autocomplete: "off", value: f[key] || "", input: function (e) { f[key] = e.target.value; } })];
      };
      var fs = storeOf(f.store), itemAisles = (fs && fs.aisles) || [];
      return [
        el("h2", { text: f.id ? f.name : t("add_product") }),
        f.id ? el("div", { class: "pic-row" }, pic(itemOf(f.id), true),
          el("label", { class: "btn small-btn", for: "item-pic", text: t((itemOf(f.id) || {}).pic ? "new_photo" : "add_picture") }),
          el("input", { id: "item-pic", class: "hidden-file", type: "file", accept: "image/*", change: function (e) {
            var file = e.target.files && e.target.files[0];
            if (file) shrinkPhoto(file, function (data) { if (data) savePic(f.id, data); else { S.note = t("bad_photo"); render(); } });
          } }),
          (itemOf(f.id) || {}).pic ? el("button", { class: "btn small-btn", type: "button", text: t("remove"), click: function () { savePic(f.id, ""); } }) : null) : null,
        itemField("item-name", "name", t("name"), 80),
        itemField("item-es", "nameEs", t("name_es"), 80),
        el("label", { text: t("main_store") }),
        pills(names.map(function (n) { return [n, n]; }), f.store, function (n) { f.store = n; if (f.backup === n) f.backup = ""; f.aisle = aisleAt(itemOf(f.id), n); f.newAisle = ""; render(); }),
        el("label", { text: t("backup_store") }),
        pills([["", t("no_store")]].concat(names.filter(function (n) { return n !== f.store; }).map(function (n) { return [n, n]; })), f.backup || "", function (n) { f.backup = n; render(); }),
        f.store ? [
          el("label", { text: t("aisle") + " · " + f.store }),
          itemAisles.length ? pills([["", t("no_aisle")]].concat(itemAisles.map(function (a) { return [a, a]; })), f.aisle || "", function (a) { f.aisle = a; f.newAisle = ""; render(); }) : null,
          el("input", { id: "item-aisle", type: "text", maxlength: "40", autocomplete: "off", placeholder: t("new_aisle"), "aria-label": t("new_aisle"), value: f.newAisle || "", input: function (e) { f.newAisle = e.target.value; } })
        ] : null,
        el("label", { text: t("product_kind") }),
        pills(PCATS.map(function (c, i) { return [c, t("pcat_" + i)]; }), f.category, function (c) { f.category = c; render(); }),
        itemField("item-qty", "quantity", t("quantity"), 30),
        el("div", { class: "pills" }, el("button", { type: "button", "aria-pressed": String(!!f.everyWeek), text: t("every_week"), click: function () { f.everyWeek = !f.everyWeek; render(); } })),
        f.id ? pills([[true, t("switch_on")], [false, t("switch_off")]], f.active, function (a) { f.active = a; render(); }) : null,
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            if (S.busy) return;
            S.note = "";
            shopDo("saveItem", { id: f.id || "", name: f.name || "", nameEs: f.nameEs || "", category: f.category, store: f.store, backup: f.backup || "", quantity: f.quantity || "", everyWeek: !!f.everyWeek, active: f.active !== false, addTo: !!f.addTo,
              aisle: (f.newAisle || "").trim() || f.aisle || "" }, function (j) {
              if (!j.ok) { S.note = errorText(j); return; }
              S.sheet = null; S.form = {};
            });
          } }))
      ];
    }
    if (sh.kind === "store") {
      var sf = S.form, sfo = sf.oldName ? storeOf(sf.oldName) : null;
      return [
        el("h2", { text: sf.oldName || t("add_store") }),
        el("label", { for: "store-name", text: t("name") }),
        el("input", { id: "store-name", type: "text", maxlength: "40", autocomplete: "off", value: sf.name || "", input: function (e) { sf.name = e.target.value; } }),
        el("label", { text: t("store_group") }),
        pills(STORE_GROUPS.map(function (g) { return [g, t("group_" + g)]; }), sf.group, function (g) { sf.group = g; render(); }),
        sf.oldName ? pills([[true, t("switch_on")], [false, t("switch_off")]], sf.active, function (a) { sf.active = a; render(); }) : null,
        sfo ? [el("label", { text: t("aisles") }), sfo.aisles.length ? el("div", { class: "small quiet", text: sfo.aisles.join(" · ") }) : null, sayAislesButton(sfo.name, true)] : null,
        el("div", { class: "note", role: "status", text: S.note }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }),
          el("button", { class: "btn main-action", type: "button", disabled: S.busy, text: t("save"), click: function () {
            if (S.busy) return;
            S.note = "";
            shopDo("saveStore", { oldName: sf.oldName || "", name: sf.name || "", group: sf.group, active: sf.active !== false }, function (j) {
              if (!j.ok) { S.note = errorText(j); return; }
              S.sheet = null; S.form = {};
            });
          } }))
      ];
    }
    if (sh.kind === "person") {
      var p = sh.person;
      function act(action, data, after) {
        if (S.busy) return;
        S.busy = true; S.note = ""; render();
        api(action, data).then(function (j) {
          S.busy = false;
          if (!j.ok) { S.note = errorText(j); return render(); }
          after(j);
        }).catch(function () { S.busy = false; S.note = t("no_answer"); render(); });
      }
      return [
        el("h2", { text: p.name }),
        el("div", { class: "small quiet", text: t(p.role) + " · " + personStatus(p) }),
        el("div", { class: "note", role: "status", text: S.note }),
        p.active && p.role === "admin" ? pills([[true, t("asks_not_done")]], !!p.notDoneTo, function () {
          act("notDoneTo", { id: p.notDoneTo ? "" : p.id }, function () { p.notDoneTo = !p.notDoneTo; render(); loadPeople(); });
        }) : null,
        p.active ? el("button", { class: "btn main-action wide", type: "button", disabled: S.busy, text: t("new_link"), click: function () {
          act("newLink", { id: p.id }, function (j) { S.sheet = { kind: "link", name: p.name, link: linkFor(j.key) }; render(); loadPeople(); });
        } }) : null,
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", disabled: S.busy, text: t(p.active ? "switch_off" : "switch_on"), click: function () {
            act("setActive", { id: p.id, active: !p.active }, function () { S.sheet = null; render(); loadPeople(); });
          } }),
          el("button", { class: "btn", type: "button", text: t("close"), click: closeSheet }))
      ];
    }
    // the link, shown once: it cannot be read again later
    return [
      el("h2", { text: t("link_for", { name: sh.name }) }),
      el("div", { class: "note", role: "status", text: S.note }),
      el("div", { class: "btn-row" },
        navigator.share ? el("button", { class: "btn main-action", type: "button", text: t("share"), click: function () {
          navigator.share({ title: t("app"), url: sh.link }).catch(function () {});
        } }) : null,
        el("button", { class: "btn" + (navigator.share ? "" : " main-action"), type: "button", id: "copy-link", text: t("copy"), click: function () {
          var done = function () { S.note = t("copied"); render(); };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(sh.link).then(done, function () {});
        } })),
      el("button", { class: "btn wide", type: "button", text: t("done"), click: closeSheet })
    ];
  }

  // ---- the round feedback button (admins): keeps recording while the person moves around the app
  var rec = { recorder: null, chunks: [], stream: null, startedAt: 0, tick: null, state: "idle", blob: null, secs: 0, fab: null, pill: null, hide: null, purpose: "feedback", store: "", doneText: "",
    side: null, add: null, thumb: null, send: null, pic: "", picking: false, waiting: null };   // purpose: feedback about the app, a task said out loud, or a store's aisles
  var AISLE_SECONDS = 600;    // walking a store takes longer than a note about the app
  var WALK_SECONDS = 900;     // a walk through the whole house, room by room (build 40)
  // The microphone stays open between recordings while the app is in front, so the iPhone does not ask again every time
  // (owner, December 22, 2026). It is let go when the app is put away, or after 30 quiet minutes.
  var mic = { stream: null, idle: null };
  function micLive() { return !!mic.stream && mic.stream.getAudioTracks().some(function (track) { return track.readyState === "live"; }); }
  function micStream() {
    clearTimeout(mic.idle);
    if (micLive()) return Promise.resolve(mic.stream);
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) { mic.stream = stream; return stream; });
  }
  function keepMic() { clearTimeout(mic.idle); mic.idle = setTimeout(dropMic, 30 * 60 * 1000); }
  function dropMic() {
    clearTimeout(mic.idle);
    if (mic.stream) mic.stream.getTracks().forEach(function (track) { track.stop(); });
    mic.stream = null;
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden" && rec.state !== "recording") dropMic(); });
  function pickType() {
    var types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
    for (var i = 0; i < types.length; i++) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(types[i])) return types[i];
    return "";
  }
  function fmt(s) { return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  function paintRec() {
    if (!rec.fab) return;
    var on = rec.state === "recording";
    rec.fab.setAttribute("aria-pressed", String(on));
    rec.fab.setAttribute("aria-label", t(on ? "stop" : "record"));
    var label = { recording: t("recording") + " " + fmt(Math.floor((Date.now() - rec.startedAt) / 1000)), sending: t("sending"), sent: rec.doneText || t("sent"), failed: t("not_sent"), blocked: t("mic_blocked"), unheard: t("no_words") }[rec.state];
    var say = document.getElementById("say-task");
    if (say) { say.setAttribute("aria-pressed", String(on && rec.purpose === "task")); say.lastChild.textContent = t(on && rec.purpose === "task" ? "stop" : "say_task"); }
    Array.prototype.forEach.call(document.querySelectorAll("[data-say]"), function (b) {
      var mine = on && rec.purpose === b.getAttribute("data-say") && rec.store === b.getAttribute("data-store");
      b.setAttribute("aria-pressed", String(mine));
      var words = b.querySelector(".say-label");
      if (words) words.textContent = t(mine ? "stop" : words.getAttribute("data-label"));
      else b.setAttribute("aria-label", t(mine ? "stop" : "say_aisles"));
    });
    rec.pill.hidden = !label;
    rec.pill.disabled = rec.state !== "failed";
    rec.pill.textContent = "";
    if (on) rec.pill.appendChild(el("span", { class: "dot" }));
    rec.pill.appendChild(document.createTextNode(label || ""));
    var busy = rec.state === "sending", ours = !on || rec.purpose === "feedback";      // a picture goes with feedback, not with a task or an aisle said out loud
    rec.add.hidden = !!rec.pic || busy || !ours;
    rec.thumb.hidden = !rec.pic || !ours;
    rec.thumb.disabled = busy;
    if (rec.pic && rec.thumb.firstChild.getAttribute("src") !== rec.pic) rec.thumb.firstChild.setAttribute("src", rec.pic);
    rec.send.hidden = !rec.pic || on || busy || rec.state === "failed";
  }
  function setRec(state) {
    rec.state = state; clearTimeout(rec.hide);
    if (state === "sent" || state === "blocked" || state === "unheard") rec.hide = setTimeout(function () { rec.state = "idle"; rec.doneText = ""; paintRec(); }, rec.doneText ? 8000 : 4000);
    paintRec();
  }
  function startRec(purpose, storeName) {
    rec.purpose = purpose === "task" || purpose === "aisles" || purpose === "walk" ? purpose : "feedback";
    rec.store = rec.purpose === "aisles" ? storeName || "" : "";
    rec.doneText = "";
    if (!navigator.mediaDevices || !window.MediaRecorder) return setRec("blocked");
    micStream().then(function (stream) {
      rec.stream = stream; rec.chunks = [];
      var type = pickType();
      rec.recorder = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
      rec.recorder.ondataavailable = function (e) { if (e.data && e.data.size) rec.chunks.push(e.data); };
      rec.recorder.onstop = function () {
        clearInterval(rec.tick);
        if (document.visibilityState === "hidden") dropMic(); else keepMic();     // kept open for the next recording
        rec.secs = Math.max(1, Math.round((Date.now() - rec.startedAt) / 1000));
        rec.blob = new Blob(rec.chunks, { type: rec.recorder.mimeType || "audio/webm" });
        // Taking a picture can end the recording on an iPhone: wait for the picture, so the two still go together.
        if (rec.picking && rec.purpose === "feedback") { setRec("sending"); rec.waiting = setTimeout(pickDone, 90000); }
        else sendRec();
      };
      rec.recorder.start();
      rec.startedAt = Date.now();
      rec.tick = setInterval(function () { if (Date.now() - rec.startedAt >= (rec.purpose === "aisles" ? AISLE_SECONDS : rec.purpose === "walk" ? WALK_SECONDS : MAX_SECONDS) * 1000) stopRec(); else paintRec(); }, 500);
      setRec("recording");
    }).catch(function () { dropMic(); setRec("blocked"); });
  }
  function stopRec() { if (rec.recorder && rec.recorder.state !== "inactive") rec.recorder.stop(); }
  function sendRec() {
    var pic = rec.purpose === "feedback" ? rec.pic : "";
    if (!rec.blob && !pic) return;
    setRec("sending");
    if (!rec.blob) return postRec("", pic);
    var reader = new FileReader();
    reader.onloadend = function () { postRec(String(reader.result).split(",")[1], pic); };
    reader.readAsDataURL(rec.blob);
  }
  function postRec(audio, pic) {
    var walk = rec.purpose === "walk", task = rec.purpose === "task" || walk, aisles = rec.purpose === "aisles";
    var body = { screen: S.tab, build: cfg.build || "", seconds: rec.blob ? rec.secs : 0, mime: rec.blob ? rec.blob.type : "", audio: audio, store: rec.store, walk: walk };
    if (pic) body.image = pic;
    api(task ? "sayTask" : (aisles ? "sayAisles" : "feedback"), body)
      .then(function (j) {
        if (j.ok && aisles) { rec.blob = null; S.shop = j; rec.doneText = t("aisles_heard", { a: j.aislesHeard || 0, n: j.placed || 0 }); setRec("sent"); render(); }
        else if (j.ok) { rec.blob = null; if (pic) rec.pic = ""; rec.doneText = walk ? t("walk_heard", { n: j.added || 0 }) : ""; setRec("sent"); if (task) loadLibrary(); }
        else if (j.error === "not_heard") { rec.blob = null; setRec("unheard"); }
        else setRec("failed");
      })
      .catch(function () { setRec("failed"); });
  }
  // The picture that goes with a voice note, or alone (owner, December 29, 2026). One chooser for the whole app,
  // outside the drawn screen, so a redraw while the phone's camera is open does not lose the picture.
  var picker = el("input", { id: "rec-file", class: "hidden-file", type: "file", accept: "image/*", tabindex: "-1", "aria-hidden": "true", change: function () {
    var file = picker.files && picker.files[0];
    picker.value = "";
    if (!file) return pickDone();
    shrinkBig(file, function (d) {
      if (d) { rec.pic = d; if (rec.state === "sent") rec.state = "idle"; }
      else if (rec.state !== "recording") { rec.doneText = t("bad_photo"); if (!rec.waiting) setRec("sent"); }
      pickDone();
    }, 1800);
  } });
  picker.addEventListener("cancel", pickDone);
  document.body.appendChild(picker);
  function pickDone() {
    rec.picking = false;
    if (rec.waiting) { clearTimeout(rec.waiting); rec.waiting = null; sendRec(); }
    else paintRec();
  }
  function recParts() {
    rec.pill = el("button", { class: "rec-pill", type: "button", hidden: true, click: sendRec });
    rec.add = el("button", { class: "rec-add", type: "button", "aria-label": t("add_picture"), click: function () { rec.picking = true; picker.click(); } }, icon(ICONS.picture, 22));
    rec.thumb = el("button", { class: "rec-thumb", type: "button", "aria-label": t("remove_picture"), click: function () {
      rec.pic = "";
      if (rec.state === "failed" && !rec.blob) rec.state = "idle";
      paintRec();
    } }, el("img", { alt: "" }), el("span", { class: "rec-x" }, icon(["M6 6l12 12", "M18 6L6 18"], 12)));
    rec.send = el("button", { class: "rec-send", type: "button", text: t("send"), click: function () { rec.purpose = "feedback"; rec.blob = null; sendRec(); } });
    rec.side = el("div", { class: "rec-side" }, rec.pill, rec.add, rec.thumb, rec.send);
    rec.fab = el("button", { class: "fab", type: "button", click: function () { rec.picking = false; rec.state === "recording" ? stopRec() : (rec.state === "sending" ? null : startRec()); } }, icon(ICONS.mic, 26));
    paintRec();
    return [rec.side, rec.fab];
  }

  // ---- drawing
  var drawing = false;                          // true while the screen is being redrawn
  function render() {
    var parts;
    var active = document.activeElement && document.activeElement.id;
    if (qtyOpen && active !== "qty-" + qtyOpen) qtyOpen = "";
    if (S.screen === "loading") parts = [el("div", { class: "splash" },
      el("img", { class: "splash-icon", src: "home-icon-512.png", alt: "" }),
      el("h1", { text: t("app") }),
      el("p", { class: "tagline", text: t("tagline") }))];
    else if (S.screen === "closed") parts = [doorClosed()];
    else if (S.screen === "offline") parts = [doorOffline()];
    else if (S.screen === "setup") parts = [doorSetup()];
    else if (S.screen === "lost") parts = [doorLost()];
    else if (S.screen === "pin") parts = [doorPin()];
    else if (S.screen === "board") parts = boardScreen();
    else {
      var admin = S.me.role === "admin";
      parts = [topbar()].concat(admin && S.tab === "more" ? moreScreen() : admin && S.tab === "children" ? kidsScreen() : admin && S.tab === "family" ? familyScreen() : admin && S.tab === "guests" ? guestsScreen() : admin && S.tab === "people" ? peopleScreen() : (admin && S.tab === "tasks" ? tasksScreen() : (admin && S.tab === "shop" ? shopScreen() : (admin && S.tab === "kitchen" ? kitchenScreen() : dayScreen()))));
      if (admin) parts = parts.concat([nav()], recParts());
      if (S.sheet) parts.push(el("div", { class: "veil", click: function (e) { if (e.target === e.currentTarget) closeSheet(); } }, el("div", { class: "sheet", role: "dialog", "aria-modal": "true" },
        el("button", { class: "x", type: "button", "aria-label": t("close"), click: closeSheet }, icon(["M6 6l12 12", "M18 6L6 18"], 20)), sheetBody())));
    }
    var kidsLook = S.screen === "board" || (S.screen === "home" && S.me && S.me.role === "admin" && S.tab === "children");
    document.body.classList.toggle("kids-mode", kidsLook && !(S.screen === "board" && S.board && S.board.kind === "tv"));
    root.classList.toggle("full", S.screen === "board");
    document.body.classList.toggle("blue", S.screen === "home" && !!S.me && S.me.role === "admin" && S.tab === "guests");
    drawing = true;
    root.textContent = "";
    addKid(root, parts);
    var empty = S.screen === "home" && S.me && { day: "day", tasks: "library", kitchen: "kitchen", shop: "shop", children: "kids", guests: "guests", people: "people", family: PLAN_KINDS[S.famKind || "appointments"] ? "plan" : "family" }[S.tab];
    if (empty && !S[empty] && root.querySelector("main")) [1, 2].forEach(function () { root.querySelector("main").appendChild(el("div", { class: "card soon", "aria-hidden": "true" })); });
    setWheels(root);
    Array.prototype.forEach.call(root.querySelectorAll("[data-width]"), function (bar) { bar.style.width = bar.getAttribute("data-width") + "%"; });
    Array.prototype.forEach.call(root.querySelectorAll("[data-kid]"), function (x) { x.style.setProperty("--kid", x.getAttribute("data-kid")); });
    Array.prototype.forEach.call(root.querySelectorAll("[data-size]"), function (x) { x.style.width = x.style.height = x.getAttribute("data-size") + "px"; });
    Array.prototype.forEach.call(root.querySelectorAll("[data-bg]"), function (x) { x.style.background = x.getAttribute("data-bg"); });
    if (active) { var again = document.getElementById(active); if (again && again.focus) again.focus(); }
    drawing = false;
    saveTyped();
    drawNotices();
  }

  document.documentElement.lang = S.lang;
  takeKeyFromAddress();
  window.addEventListener("hashchange", function () { if (/^#k=/.test(location.hash)) { takeKeyFromAddress(); S.me = null; show("loading"); start(); } });
  render();
  start();
})();
