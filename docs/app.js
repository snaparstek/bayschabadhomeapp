// Bays Chabad Home: the screens. Phase 1: the door (private link and PIN), the frame, People for admins.
// Who may do what is decided by the back end on every request; hiding a button here is only tidiness.
(function () {
  "use strict";

  var cfg = window.BCH_CONFIG || {};
  var TEXT = window.BCH_TEXT;
  var root = document.getElementById("app");
  var PUBLIC = { who: 1, bootstrap: 1, setpin: 1, signin: 1 };
  var MAX_SECONDS = 120;

  // ---- this device's memory: the link key, the session, the language
  var memory = {};
  var store = {
    get: function (k) { try { return localStorage.getItem("bch_" + k); } catch (e) { return memory[k] || null; } },
    set: function (k, v) { memory[k] = v; try { localStorage.setItem("bch_" + k, v); } catch (e) {} },
    del: function (k) { delete memory[k]; try { localStorage.removeItem("bch_" + k); } catch (e) {} }
  };

  var S = {
    screen: "loading",          // loading, closed, offline, setup, pin, home
    lang: store.get("lang") === "es" ? "es" : "en",
    me: null, who: null,
    pin: "", firstPin: "", note: "", busy: false,
    tab: "day", span: "today",
    people: null, sheet: null,
    form: {}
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
      else if (k === "submit") node.addEventListener("submit", v);
      else if (k === "value") node.value = v;
      else node.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var kid = arguments[i];
      if (kid === undefined || kid === null || kid === false) continue;
      (Array.isArray(kid) ? kid : [kid]).forEach(function (c) { if (c) node.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    }
    return node;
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
    mic: ["M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z", "M5 11a7 7 0 0 0 14 0", "M12 18v3"],
    day: ["M4 7h16", "M4 12h16", "M4 17h10"],
    people: ["M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z", "M2.5 20a6.5 6.5 0 0 1 13 0", "M16 4.5a3.5 3.5 0 0 1 0 6.5", "M18 14.5a6.5 6.5 0 0 1 3.5 5.5"],
    back: ["M19 6H9l-5 6 5 6h10z", "M16 9.5l-4 5", "M12 9.5l4 5"],
    home: ["M4 11l8-7 8 7", "M6 10v9h12v-9", "M10 19v-5h4v5"]
  };

  // ---- talking to the back end
  function api(action, data) {
    var body = { action: action };
    Object.keys(data || {}).forEach(function (k) { body[k] = data[k]; });
    if (!PUBLIC[action]) body.session = store.get("session") || "";
    // text/plain keeps this a simple request, which Apps Script web apps accept from another site
    return fetch(cfg.backendUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.error === "signed_out" && !PUBLIC[action]) {
          store.del("session"); S.me = null; S.sheet = null;
          start();
          throw new Error("signed_out");
        }
        return j || { ok: false, error: "failed" };
      });
  }
  function errorText(j) {
    if (!j) return t("no_answer");
    if (j.error === "paused") return t("paused", { n: j.minutes || 15 });
    var known = ["wrong_passphrase", "bad_name", "bad_pin", "wrong_pin", "last_admin", "yourself"];
    return known.indexOf(j.error) > -1 ? t(j.error) : t("failed");
  }

  // ---- starting up
  function takeKeyFromAddress() {
    var m = /^#k=([0-9a-f]{64})$/.exec(location.hash || "");
    if (!m) return;
    if (store.get("key") !== m[1]) { store.set("key", m[1]); store.del("session"); }
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { location.hash = ""; }
  }
  function signedIn(j, key) {
    if (key) store.set("key", key);
    store.set("session", j.session);
    S.me = j.me; setLang(j.me.language);
    S.pin = ""; S.firstPin = ""; S.note = ""; S.form = {}; S.tab = "day";
    show("home");
  }
  function show(screen) { S.screen = screen; S.busy = false; render(); }

  function start() {
    S.note = ""; S.pin = ""; S.firstPin = "";
    if (!cfg.backendUrl) return show("offline");
    if (store.get("session")) {
      api("me").then(function (j) {
        if (j.ok) { S.me = j.me; setLang(j.me.language); show("home"); }
        else show("offline");
      }).catch(function (e) { if (e.message !== "signed_out") show("offline"); });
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
      langToggle());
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
    return el("header", { class: "head" },
      el("div", null, el("div", { class: "eyebrow" + (quiet ? " quiet" : ""), text: eyebrow }), el("h1", { text: title })),
      el("button", { class: "avatar", type: "button", "aria-label": t("account"), text: (S.me.name || "?").charAt(0).toUpperCase(), click: openAccount }));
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
  function dayScreen() {
    var date = new Date().toLocaleDateString(S.lang === "es" ? "es" : "en-US", { weekday: "long", month: "long", day: "numeric" });
    date = date.charAt(0).toUpperCase() + date.slice(1);
    function seg(id, label) { return el("button", { type: "button", "aria-pressed": String(S.span === id), text: label, click: function () { S.span = id; render(); } }); }
    return [
      header(date, greeting(), true),
      el("main", { class: "main" + (S.me.role === "admin" ? " with-nav" : "") },
        el("div", { class: "seg" }, seg("today", t("today")), seg("week", t("this_week"))),
        el("section", { class: "card" },
          el("div", { class: "card-top" }, el("h2", { text: t(S.span === "today" ? "today" : "this_week") }), el("span", { class: "chip", text: "0" })),
          el("div", { class: "row quiet", text: t("nothing") })))
    ];
  }
  function personStatus(p) {
    if (!p.active) return t("off");
    return p.hasPin ? t("pin_set") : (p.hasLink ? t("link_waiting") : t("no_link"));
  }
  function loadPeople() {
    return api("people").then(function (j) { if (j.ok) { S.people = j.people; render(); } }).catch(function () {});
  }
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
        el("button", { class: "btn main-action wide push-down", type: "button", text: t("add_person"), click: function () { S.note = ""; S.form = { role: "member", language: "en" }; S.sheet = { kind: "add" }; render(); } }))
    ];
  }
  // On a computer the bottom bar is replaced by a bar across the top (see app.css); both are drawn, one is shown.
  function topbar() {
    var admin = S.me.role === "admin";
    function item(id, label) {
      return el("button", { type: "button", "aria-current": S.tab === id ? "page" : false, text: label, click: function () { S.tab = id; if (id === "people") loadPeople(); render(); } });
    }
    return el("div", { class: "topbar" },
      el("div", { class: "brand" }, el("span", { class: "brand-mark" }, icon(ICONS.home, 22)), el("span", { text: t("app") })),
      admin ? el("nav", { class: "topnav", "aria-label": t("app") }, item("day", t("my_day")), item("people", t("people"))) : null,
      el("button", { class: "avatar", type: "button", "aria-label": t("account"), text: (S.me.name || "?").charAt(0).toUpperCase(), click: openAccount }));
  }
  function nav() {
    function item(id, label, d) {
      return el("button", { type: "button", "aria-current": S.tab === id ? "page" : false, click: function () { S.tab = id; if (id === "people") loadPeople(); render(); } }, icon(d), el("span", { text: label }));
    }
    return el("nav", { class: "nav", "aria-label": t("app") }, el("div", { class: "nav-in" }, item("day", t("my_day"), ICONS.day), item("people", t("people"), ICONS.people)));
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
          api("language", { language: lang }).then(function (j) { if (j.ok) S.me = j.me; }).catch(function () {});
        }),
        el("div", { class: "btn-row" },
          el("button", { class: "btn", type: "button", text: t("sign_out"), click: function () {
            api("signout").catch(function () {}).then(function () { store.del("session"); S.me = null; S.sheet = null; S.people = null; start(); });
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
  var rec = { recorder: null, chunks: [], stream: null, startedAt: 0, tick: null, state: "idle", blob: null, secs: 0, fab: null, pill: null, hide: null };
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
    var label = { recording: t("recording") + " " + fmt(Math.floor((Date.now() - rec.startedAt) / 1000)), sending: t("sending"), sent: t("sent"), failed: t("not_sent"), blocked: t("mic_blocked") }[rec.state];
    rec.pill.hidden = !label;
    rec.pill.disabled = rec.state !== "failed";
    rec.pill.textContent = "";
    if (on) rec.pill.appendChild(el("span", { class: "dot" }));
    rec.pill.appendChild(document.createTextNode(label || ""));
  }
  function setRec(state) {
    rec.state = state; clearTimeout(rec.hide);
    if (state === "sent" || state === "blocked") rec.hide = setTimeout(function () { rec.state = "idle"; paintRec(); }, 4000);
    paintRec();
  }
  function startRec() {
    if (!navigator.mediaDevices || !window.MediaRecorder) return setRec("blocked");
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      rec.stream = stream; rec.chunks = [];
      var type = pickType();
      rec.recorder = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
      rec.recorder.ondataavailable = function (e) { if (e.data && e.data.size) rec.chunks.push(e.data); };
      rec.recorder.onstop = function () {
        clearInterval(rec.tick);
        rec.stream.getTracks().forEach(function (track) { track.stop(); });
        rec.secs = Math.max(1, Math.round((Date.now() - rec.startedAt) / 1000));
        rec.blob = new Blob(rec.chunks, { type: rec.recorder.mimeType || "audio/webm" });
        sendRec();
      };
      rec.recorder.start();
      rec.startedAt = Date.now();
      rec.tick = setInterval(function () { if (Date.now() - rec.startedAt >= MAX_SECONDS * 1000) stopRec(); else paintRec(); }, 500);
      setRec("recording");
    }).catch(function () { setRec("blocked"); });
  }
  function stopRec() { if (rec.recorder && rec.recorder.state !== "inactive") rec.recorder.stop(); }
  function sendRec() {
    if (!rec.blob) return;
    setRec("sending");
    var reader = new FileReader();
    reader.onloadend = function () {
      api("feedback", { screen: S.tab, build: cfg.build || "", seconds: rec.secs, mime: rec.blob.type, audio: String(reader.result).split(",")[1] })
        .then(function (j) { if (j.ok) { rec.blob = null; setRec("sent"); } else setRec("failed"); })
        .catch(function () { setRec("failed"); });
    };
    reader.readAsDataURL(rec.blob);
  }
  function recParts() {
    rec.pill = el("button", { class: "rec-pill", type: "button", hidden: true, click: sendRec });
    rec.fab = el("button", { class: "fab", type: "button", click: function () { rec.state === "recording" ? stopRec() : (rec.state === "sending" ? null : startRec()); } }, icon(ICONS.mic, 26));
    paintRec();
    return [rec.pill, rec.fab];
  }

  // ---- drawing
  function render() {
    var parts;
    if (S.screen === "loading") parts = [el("div", { class: "door" }, el("h1", { text: t("app") }))];
    else if (S.screen === "closed") parts = [doorClosed()];
    else if (S.screen === "offline") parts = [doorOffline()];
    else if (S.screen === "setup") parts = [doorSetup()];
    else if (S.screen === "pin") parts = [doorPin()];
    else {
      var admin = S.me.role === "admin";
      parts = [topbar()].concat(admin && S.tab === "people" ? peopleScreen() : dayScreen());
      if (admin) parts = parts.concat([nav()], recParts());
      if (S.sheet) parts.push(el("div", { class: "veil", click: function (e) { if (e.target === e.currentTarget) closeSheet(); } }, el("div", { class: "sheet", role: "dialog", "aria-modal": "true" }, sheetBody())));
    }
    var active = document.activeElement && document.activeElement.id;
    root.textContent = "";
    parts.forEach(function (p) { root.appendChild(p); });
    if (active) { var again = document.getElementById(active); if (again && again.focus) again.focus(); }
  }

  document.documentElement.lang = S.lang;
  takeKeyFromAddress();
  window.addEventListener("hashchange", function () { if (/^#k=/.test(location.hash)) { takeKeyFromAddress(); S.me = null; show("loading"); start(); } });
  render();
  start();
})();
