/*! WebLogic.UIKit 0.1.0 | MIT | Copyright (c) 2026 Zyntal.com */
(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __export = (target2, all2) => {
    for (var name in all2)
      __defProp(target2, name, { get: all2[name], enumerable: true });
  };

  // src/js/shared/dom.js
  function h(tag, attributes2 = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes2)) {
      if (value === null || value === void 0 || value === false) continue;
      if (name === "on") for (const [type, handler] of Object.entries(value)) node.addEventListener(type, handler);
      else node.setAttribute(name, value === true ? "" : String(value));
    }
    node.append(...children.flat(3).filter((child3) => child3 !== null && child3 !== void 0 && child3 !== false));
    return node;
  }
  function change(control, value) {
    if (control.value === value) return;
    control.value = value;
    control.dispatchEvent(new Event("input", { bubbles: true }));
    control.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function anchor(button, panel) {
    if (!CSS.supports("position-area: block-end")) return () => {
    };
    const name = button.style.getPropertyValue("anchor-name") || "--" + id("anchor");
    button.style.setProperty("anchor-name", name);
    const place2 = () => panel.style.setProperty("position-anchor", name);
    place2();
    return place2;
  }
  function noteSide(list3, parent) {
    const [here, there] = [list3.getBoundingClientRect(), parent.getBoundingClientRect()];
    const left = here.x + here.width / 2 < there.x + there.width / 2;
    if (left !== (getComputedStyle(list3).direction === "rtl")) list3.dataset.side = "start";
    else delete list3.dataset.side;
  }
  function follow(visit) {
    let last4 = null;
    return {
      begin: ({ clientX, clientY }) => {
        last4 = [clientX, clientY];
      },
      move({ clientX, clientY }) {
        const [x, y] = last4 || [clientX, clientY];
        const steps = Math.max(1, Math.ceil(Math.hypot(clientX - x, clientY - y) / 8));
        for (let i = 1; i <= steps; i++) visit(x + (clientX - x) * i / steps, y + (clientY - y) * i / steps);
        last4 = [clientX, clientY];
      }
    };
  }
  function closeOnLeave(panel, button, signal) {
    panel.addEventListener("focusout", ({ relatedTarget }) => {
      if (relatedTarget && !panel.contains(relatedTarget) && relatedTarget !== button && panel.matches(":popover-open")) panel.hidePopover();
    }, { signal });
  }
  function keepDrawn(element, control, draw2, signal) {
    element.addEventListener("wui:refresh", () => draw2(), { signal });
    control?.form?.addEventListener("reset", () => setTimeout(draw2), { signal });
    draw2();
  }
  function watchState(control, run, signal) {
    const observer2 = new MutationObserver(run);
    observer2.observe(control, { attributes: true, attributeFilter: ["disabled", "readonly", "min", "max", "step", "required", "aria-invalid", "aria-describedby"] });
    for (let set2 = control.closest("fieldset"); set2; set2 = set2.parentElement.closest("fieldset")) observer2.observe(set2, { attributes: true, attributeFilter: ["disabled"] });
    signal.addEventListener("abort", () => observer2.disconnect());
  }
  function target(link2) {
    const name = link2.hash.slice(1);
    try {
      return document.getElementById(decodeURIComponent(name));
    } catch {
      return document.getElementById(name);
    }
  }
  function rove(event, items2, { horizontal = false } = {}) {
    const rtl = horizontal && getComputedStyle(event.currentTarget).direction === "rtl";
    const [next2, previous] = horizontal ? rtl ? ["ArrowLeft", "ArrowRight"] : ["ArrowRight", "ArrowLeft"] : ["ArrowDown", "ArrowUp"];
    const at = items2.indexOf(document.activeElement);
    const to = { [next2]: (at + 1) % items2.length, [previous]: (at - 1 + items2.length) % items2.length, Home: 0, End: items2.length - 1 }[event.key];
    if (to === void 0 || items2.length === 0) return false;
    event.preventDefault();
    items2[to].focus();
    return true;
  }
  var count, id, locked;
  var init_dom = __esm({
    "src/js/shared/dom.js"() {
      count = 0;
      id = (prefix) => `wui-${prefix}-${++count}`;
      locked = (control) => control.matches(":disabled") || control.readOnly === true;
    }
  });

  // src/js/behaviours/between.js
  var between_exports = {};
  __export(between_exports, {
    start: () => start
  });
  function start(holder) {
    const [from2, to] = holder.querySelectorAll('input[type="range"]');
    if (!to) return;
    const inside = holder.querySelectorAll("output");
    const pairs2 = holder.parentElement.querySelectorAll(':scope > [data-wui="between"]').length;
    const outputs = inside.length || pairs2 > 1 ? inside : holder.parentElement.querySelectorAll("output");
    const stop = new AbortController();
    const draw2 = (event) => {
      if (+from2.value > +to.value) {
        if (event?.target === from2) from2.value = to.value;
        else to.value = from2.value;
      }
      const share = (input) => (input.value - input.min) / ((input.max || 100) - input.min || 1);
      holder.style.setProperty("--from", String(share(from2)));
      holder.style.setProperty("--to", String(share(to)));
      from2.style.zIndex = share(from2) > 0.5 ? "1" : "";
      [from2, to].forEach((input, i) => {
        if (outputs[i]) outputs[i].textContent = input.value;
      });
    };
    holder.addEventListener("input", draw2, { signal: stop.signal });
    keepDrawn(holder, from2, draw2, stop.signal);
    return () => stop.abort();
  }
  var init_between = __esm({
    "src/js/behaviours/between.js"() {
      init_dom();
    }
  });

  // src/js/shared/ask.js
  async function askServer(address, values2, { signal, keep: keep2 = 0, html = false } = {}) {
    const url = new URL(address, document.baseURI);
    if (url.origin !== location.origin && location.origin !== "null") throw new Error("wui: questions go to this site only.");
    for (const [name, value] of Object.entries(values2)) url.searchParams.set(name, value);
    const old = kept.get(url.href);
    if (old && old.until > Date.now()) return old.data;
    const answer = await (ways.get(url.pathname) || fetch)(url, { signal, headers: { Accept: html ? "application/json, text/html;q=0.9" : "application/json", "X-Requested-With": "WebLogic" } });
    if (!answer.ok) throw Object.assign(new Error(String(answer.status)), { status: answer.status });
    const data2 = html && /text\/html/.test(answer.headers.get("content-type") || "") ? { html: await answer.text() } : await answer.json();
    if (keep2) kept.set(url.href, { data: data2, until: Date.now() + keep2 * 1e3 });
    if (kept.size > 200) kept.delete(kept.keys().next().value);
    return data2;
  }
  function calm(run, ms2 = 350) {
    let timer2 = 0;
    let stop = null;
    const call = (...values2) => {
      clearTimeout(timer2);
      stop?.abort();
      stop = new AbortController();
      const { signal } = stop;
      timer2 = setTimeout(() => run(signal, ...values2), ms2);
    };
    call.cancel = () => {
      clearTimeout(timer2);
      stop?.abort();
    };
    return call;
  }
  var kept, ways, answerFor;
  var init_ask = __esm({
    "src/js/shared/ask.js"() {
      kept = /* @__PURE__ */ new Map();
      ways = /* @__PURE__ */ new Map();
      answerFor = (path4, answer) => void ways.set(new URL(path4, document.baseURI).pathname, answer);
    }
  });

  // src/js/shared/link.js
  function link(address, { map = (data2) => data2, onvalues } = {}) {
    const url = new URL(address, document.baseURI);
    if (url.protocol.startsWith("http")) url.protocol = url.protocol.replace("http", "ws");
    const known2 = links.get(url.href);
    if (known2) return known2;
    const asked = /* @__PURE__ */ new Map();
    const listeners2 = new Set(onvalues ? [onvalues] : []);
    let socket = null;
    let tries = 0;
    let timer2 = 0;
    let closed = false;
    function open() {
      socket = new WebSocket(url);
      socket.onopen = () => {
        tries = 0;
        asked.forEach(({ text: text2 }) => socket.send(text2));
      };
      socket.onmessage = ({ data: data2 }) => {
        let message;
        try {
          message = map(JSON.parse(data2));
        } catch (error) {
          return console.warn("wui: a message could not be read.", error);
        }
        if (!message || typeof message !== "object") return;
        const waiting3 = message.id !== void 0 && asked.get(message.id);
        if (waiting3) {
          asked.delete(message.id);
          if (message.ok === false) waiting3.reject(Object.assign(new Error(message.message || ""), { answer: message }));
          else waiting3.resolve(message);
        } else if (message.id === void 0) listeners2.forEach((listener) => listener(message));
      };
      socket.onclose = () => {
        if (!closed) timer2 = setTimeout(open, Math.min(3e4, 500 * 2 ** tries++) * (0.7 + Math.random() * 0.6));
      };
    }
    open();
    const self = Object.freeze({
      /** Asks for changes; resolves with the answer. A signal that aborts forgets the question. */
      ask(changes, { signal } = {}) {
        const id2 = ++last;
        const text2 = JSON.stringify({ id: id2, set: changes });
        return new Promise((resolve, reject) => {
          asked.set(id2, { text: text2, resolve, reject });
          signal?.addEventListener("abort", () => {
            asked.delete(id2);
            reject(signal.reason);
          }, { once: true });
          if (socket.readyState === 1) socket.send(text2);
        });
      },
      listen(listener) {
        listeners2.add(listener);
        return () => listeners2.delete(listener);
      },
      get online() {
        return socket.readyState === 1;
      },
      close() {
        closed = true;
        clearTimeout(timer2);
        links.delete(url.href);
        asked.forEach(({ reject }) => reject(new DOMException("Closed", "AbortError")));
        asked.clear();
        socket.close();
      }
    });
    links.set(url.href, self);
    return self;
  }
  var links, last;
  var init_link = __esm({
    "src/js/shared/link.js"() {
      links = /* @__PURE__ */ new Map();
      last = 0;
    }
  });

  // src/js/shared/text.js
  var WORDS, own, language, t, setText;
  var init_text = __esm({
    "src/js/shared/text.js"() {
      WORDS = {
        en: { close: "Close", open: "Choose a date", previous: "Previous month", next: "Next month", search: "Search", nothing: "Nothing found", found: "found", selected: "selected", choose: "Choose…", show: "Show the password", weak: "Easy to guess", fair: "Could be stronger", good: "Good", strong: "Strong", sure: "Press again to confirm", remove: "Remove", less: "Less", plus: "More", back: "Previous", forward: "Next", more: "More", fold: "Fold", unfold: "Unfold", wide: "Make wider", narrow: "Make narrower", full: "Full screen", leaveFull: "Leave full screen", move: "Move", closed: "closed", undo: "Undo", copied: "Copied", notCopied: "Could not copy", notMoved: "It could not be moved", pickedUp: "picked up. Arrows move it, Space lets go, Escape puts it back", putBack: "Put back", dragHelp: "Space picks it up", menu: "Menu", noAnswer: "No answer. It may not have happened", notDone: "It did not work", again: "Try again", loading: "Loading…", notLoaded: "It could not be loaded.", times: "Free times", free: "free", full_: "nothing free", chooseDay: "Choose a day to see the free times.", noTimes: "No free times on this day.", timeGone: "That time has just been taken. Choose another one.", yes: "Yes", no: "No", allRight: "Is everything right?", howFar: "How far you are", goBack: "Back", goNext: "Next", enterHint: "or press Enter", startOver: "Start over", begin: "Begin", sendIt: "Send", change: "Change", checking: "Checking…", needed: "we need this one", others: "Others", series: "Series", asTable: "Show as table", asChart: "Show as chart", chart: "chart", noData: "No data yet", noChart: "The data could not be loaded", total: "Total", count: "Count", span: "Range", chartHelp: "Arrow keys go through the values.", fileType: "This type of file is not allowed", fileSize: "Larger than", fileEmpty: "The file is empty", fileContent: "The content does not match the name", fileCount: "At most", fileTotal: "Together larger than", pictureSize: "The picture is larger than", pause: "Pause", goOn: "Go on", paused: "Paused", offline: "Waiting for the connection…", ready: "Ready", notSent: "Could not be sent", formWaits: "The form is sent when the files have arrived", openIt: "Open", stopIt: "Stop", closeIt: "Close", opening: "Opening", closing: "Closing", sMotion: "Motion", sQuiet: "Quiet", sOpen: "Open", sClosed: "Closed", sWet: "Water", sDry: "Dry", sSmoke: "Smoke", sClear: "Clear", sGas: "Gas", sTampered: "Tampered with", sNormal: "Normal", sVibration: "Vibration", sTilted: "Tilted", sUpright: "Not tilted", sOccupied: "Occupied", sEmpty: "Empty", sOn: "On", sOff: "Off", sLocked: "Locked", sUnlocked: "Unlocked", sAlarm: "Alarm", sCalm: "Calm", sJammed: "Jammed", sOnline: "Online", sOffline: "Offline", sPressed: "Pressed", sReleased: "Released", unknown: "Unknown", rising: "rising", falling: "falling", steady: "steady", unit: "Change the unit", compass: "N NE E SE S SW W NW", charging: "charging", batteryLow: "nearly empty", signalWeak: "weak", deleteLast: "Delete the last one", ok: "OK", play: "Play", previousOne: "Previous", nextOne: "Next", upKey: "Up", downKey: "Down", leftKey: "Left", rightKey: "Right", key_back: "Back", key_home: "Home", key_menu: "Menu", key_power: "Power", key_mute: "Mute", key_play: "Play", key_pause: "Pause", key_next: "Next", key_previous: "Previous", key_search: "Search", key_settings: "Settings", wholeDay: "the whole day", nothingYet: "Nothing yet", pictureChange: "Change the picture", pictureSaved: "Your picture is saved.", settingsName: "Settings", settingsSaved: "Your settings are saved.", settingsUnsaved: "You have changes that are not saved.", settingsAsk: "Save them, or press close once more to drop them.", settingsDiscard: "Drop the changes", notes: "Notifications", noteNew: "new", noteAll: "Mark all as read", noteNone: "Nothing new", noteEvery: "Show all", layoutEdit: "Edit layout", layoutSave: "Save", layoutCancel: "Cancel", layoutDefault: "Default", layoutAdd: "Add a group", layoutGroup: "New group", layoutName: "Name of the group", layoutUp: "Move the group up", layoutDown: "Move the group down", layoutRemove: "Remove the group", layoutSaved: "The layout is saved.", layoutEmpty: "Pull something here", logLevels: "Levels", logError: "Error", logWarning: "Warning", logInfo: "Info", logDebug: "Debug", logWaits: "waiting", logNew: "new", logEnd: "To the end", logCopy: "Copy the lines", ipStates: "States", ipUsed: "In use", ipFree: "Free", ipReserved: "Reserved", ipConflict: "Conflict", ipNet: "Network address", ipAll: "Broadcast address", ipNext: "First free", ipAddress: "Address", ipState: "State", ipName: "Name", wifiQuiet: "Least crowded", wifiYours: "Yours", wifiChannel: "channel", wifiNetworks: "networks", netUp: "Up", netSlow: "Slow", netDown: "Down", netLoad: "load", netDevices: "devices", netAlso: "also linked to", netZoomIn: "Zoom in", netZoomOut: "Zoom out", netFit: "Show everything", netAsList: "Show as list", netAsMap: "Show as map", port: "Port", pUp: "Connected", pDown: "No cable", pOff: "Switched off", pError: "Error", pWarning: "Unstable", rUp: "Running", rWarning: "Needs a look", rDown: "No reply", choosePort: "Choose a port to see more.", chooseDevice: "Choose a device to see more.", speed: "Speed", load: "Load", overCable: "Power over the cable", temperature: "Temperature", value: "Value", height: "Height", unitAt: "unit", devices: "devices", warmest: "Warmest", warm: "Warm", hot: "Hot", flowDown: "Down", flowUp: "Up", flowPeak: "peak", flowNow: "now", flowFine: "No interruption", flowOut: "Out", flowOutFor: "out for", flowUnknown: "Not measured", flowLastOutage: "Last outage", flowNoOutage: "No outages", flowLowest: "Lowest", flowAverage: "Average", flowHighest: "Highest", flowJitter: "Jitter", flowLost: "Lost", flowNoAnswer: "No answer", flowNewest: "The latest", flowBefore: "{n} before the latest", shown: "shown" },
        da: { close: "Luk", open: "Vælg en dato", previous: "Forrige måned", next: "Næste måned", search: "Søg", nothing: "Ingen resultater", found: "fundet", selected: "valgt", choose: "Vælg…", show: "Vis adgangskoden", weak: "Let at gætte", fair: "Kunne være stærkere", good: "God", strong: "Stærk", sure: "Tryk igen for at bekræfte", remove: "Fjern", less: "Mindre", plus: "Mere", back: "Forrige", forward: "Næste", more: "Mere", fold: "Fold sammen", unfold: "Fold ud", wide: "Gør bredere", narrow: "Gør smallere", full: "Fuld skærm", leaveFull: "Forlad fuld skærm", move: "Flyt", closed: "lukket", undo: "Fortryd", copied: "Kopieret", notCopied: "Kunne ikke kopieres", notMoved: "Den kunne ikke flyttes", pickedUp: "løftet. Piletaster flytter, mellemrum slipper, Escape lægger tilbage", putBack: "Lagt tilbage", dragHelp: "Mellemrum løfter den", menu: "Menu", noAnswer: "Intet svar. Det er måske ikke sket", notDone: "Det lykkedes ikke", again: "Prøv igen", loading: "Henter…", notLoaded: "Det kunne ikke hentes.", times: "Ledige tider", free: "ledige", full_: "intet ledigt", chooseDay: "Vælg en dag for at se de ledige tider.", noTimes: "Ingen ledige tider den dag.", timeGone: "Tiden er netop blevet taget. Vælg en anden.", yes: "Ja", no: "Nej", allRight: "Er alt rigtigt?", howFar: "Hvor langt du er", goBack: "Tilbage", goNext: "Næste", enterHint: "eller tryk Enter", startOver: "Begynd forfra", begin: "Begynd", sendIt: "Send", change: "Ret", checking: "Tjekker…", needed: "den har vi brug for", others: "Andre", series: "Serier", asTable: "Vis som tabel", asChart: "Vis som diagram", chart: "diagram", noData: "Ingen data endnu", noChart: "Data kunne ikke hentes", total: "I alt", count: "Antal", span: "Spænd", chartHelp: "Piletaster går gennem værdierne.", fileType: "Den filtype er ikke tilladt", fileSize: "Større end", fileEmpty: "Filen er tom", fileContent: "Indholdet passer ikke til navnet", fileCount: "Højst", fileTotal: "Tilsammen større end", pictureSize: "Billedet er større end", pause: "Pause", goOn: "Fortsæt", paused: "På pause", offline: "Venter på forbindelsen…", ready: "Klar", notSent: "Kunne ikke sendes", formWaits: "Formularen sendes, når filerne er fremme", openIt: "Åbn", stopIt: "Stop", closeIt: "Luk", opening: "Åbner", closing: "Lukker", sMotion: "Bevægelse", sQuiet: "Roligt", sOpen: "Åben", sClosed: "Lukket", sWet: "Vand", sDry: "Tør", sSmoke: "Røg", sClear: "Fri", sGas: "Gas", sTampered: "Pillet ved", sNormal: "Normal", sVibration: "Vibration", sTilted: "Vippet", sUpright: "Ikke vippet", sOccupied: "Optaget", sEmpty: "Tom", sOn: "Tændt", sOff: "Slukket", sLocked: "Låst", sUnlocked: "Låst op", sAlarm: "Alarm", sCalm: "Rolig", sJammed: "Sidder fast", sOnline: "Online", sOffline: "Offline", sPressed: "Trykket", sReleased: "Sluppet", unknown: "Ukendt", rising: "stiger", falling: "falder", steady: "uændret", unit: "Skift enhed", compass: "N NØ Ø SØ S SV V NV", charging: "oplader", batteryLow: "næsten tomt", signalWeak: "svagt", deleteLast: "Slet den sidste", ok: "OK", play: "Afspil", previousOne: "Forrige", nextOne: "Næste", upKey: "Op", downKey: "Ned", leftKey: "Venstre", rightKey: "Højre", key_back: "Tilbage", key_home: "Hjem", key_menu: "Menu", key_power: "Tænd og sluk", key_mute: "Lyd fra", key_play: "Afspil", key_pause: "Pause", key_next: "Næste", key_previous: "Forrige", key_search: "Søg", key_settings: "Indstillinger", wholeDay: "hele dagen", nothingYet: "Intet endnu", pictureChange: "Skift billede", pictureSaved: "Dit billede er gemt.", settingsName: "Indstillinger", settingsSaved: "Dine indstillinger er gemt.", settingsUnsaved: "Du har ændringer, der ikke er gemt.", settingsAsk: "Gem dem, eller tryk luk en gang til for at droppe dem.", settingsDiscard: "Drop ændringerne", notes: "Notifikationer", noteNew: "nye", noteAll: "Markér alle som læst", noteNone: "Intet nyt", noteEvery: "Vis alle", layoutEdit: "Ret layout", layoutSave: "Gem", layoutCancel: "Annuller", layoutDefault: "Standard", layoutAdd: "Tilføj en gruppe", layoutGroup: "Ny gruppe", layoutName: "Gruppens navn", layoutUp: "Flyt gruppen op", layoutDown: "Flyt gruppen ned", layoutRemove: "Fjern gruppen", layoutSaved: "Layoutet er gemt.", layoutEmpty: "Træk noget herhen", logLevels: "Niveauer", logError: "Fejl", logWarning: "Advarsel", logInfo: "Info", logDebug: "Debug", logWaits: "venter", logNew: "nye", logEnd: "Til slutningen", logCopy: "Kopiér linjerne", ipStates: "Tilstande", ipUsed: "I brug", ipFree: "Ledig", ipReserved: "Reserveret", ipConflict: "Konflikt", ipNet: "Netværksadresse", ipAll: "Broadcastadresse", ipNext: "Første ledige", ipAddress: "Adresse", ipState: "Tilstand", ipName: "Navn", wifiQuiet: "Mindst trængsel", wifiYours: "Dit", wifiChannel: "kanal", wifiNetworks: "netværk", netUp: "Kører", netSlow: "Langsom", netDown: "Nede", netLoad: "belastning", netDevices: "enheder", netAlso: "også forbundet med", netZoomIn: "Zoom ind", netZoomOut: "Zoom ud", netFit: "Vis det hele", netAsList: "Vis som liste", netAsMap: "Vis som kort", port: "Port", pUp: "Forbundet", pDown: "Intet kabel", pOff: "Slået fra", pError: "Fejl", pWarning: "Ustabil", rUp: "Kører", rWarning: "Skal ses efter", rDown: "Svarer ikke", choosePort: "Vælg en port for at se mere.", chooseDevice: "Vælg en enhed for at se mere.", speed: "Hastighed", load: "Belastning", overCable: "Strøm gennem kablet", temperature: "Temperatur", value: "Værdi", height: "Højde", unitAt: "plads", devices: "enheder", warmest: "Varmest", warm: "Varm", hot: "For varm", flowDown: "Ned", flowUp: "Op", flowPeak: "højest", flowNow: "nu", flowFine: "Ingen afbrydelse", flowOut: "Nede", flowOutFor: "nede i", flowUnknown: "Ikke målt", flowLastOutage: "Seneste udfald", flowNoOutage: "Ingen udfald", flowLowest: "Laveste", flowAverage: "Gennemsnit", flowHighest: "Højeste", flowJitter: "Udsving", flowLost: "Tabt", flowNoAnswer: "Intet svar", flowNewest: "Det seneste", flowBefore: "{n} før det seneste", shown: "vises" }
      };
      own = {};
      language = () => document.documentElement.lang || "en";
      t = (key) => own[key] ?? WORDS[language().split("-")[0]]?.[key] ?? WORDS.en[key];
      setText = (words4) => void Object.assign(own, words4);
    }
  });

  // src/js/shared/units.js
  function format(value, options) {
    const key = language() + JSON.stringify(options);
    if (!made.has(key)) made.set(key, new Intl.NumberFormat(language(), options));
    return made.get(key).format(value);
  }
  function sized(value, name, trim) {
    let [step, size2] = [0, Math.abs(value)];
    while (step < STEPS.length - 1 && Number(size2.toFixed(size2 < 100 && step ? 1 : 0)) >= 1e3) [step, size2] = [step + 1, size2 / 1e3];
    const digits2 = step && Number(size2.toFixed(1)) < 100 ? 1 : 0;
    return { number: format(Math.sign(value) * size2, { minimumFractionDigits: trim ? 0 : digits2, maximumFractionDigits: digits2 }), unit: STEPS[step] + UNITS[name] };
  }
  function duration(seconds) {
    const size2 = Math.abs(seconds);
    const sign = seconds < 0 ? "−" : "";
    if (size2 === 0) return unit(0, "second");
    if (size2 < 0.9995) return sign + unit(size2 * 1e3, "millisecond", size2 < 995e-5 ? 1 : 0);
    if (size2 < 9.95) return sign + unit(size2, "second", 1);
    const at = TIMES.findIndex(([, one4], i) => {
      const small = TIMES[i + 1]?.[1] ?? 1;
      return Math.round(size2 / small) * small >= one4;
    });
    const [[name, one3], next2] = [TIMES[at], TIMES[at + 1]];
    if (!next2) return sign + unit(Math.round(size2), name);
    const all2 = Math.round(size2 / next2[1]) * next2[1];
    const rest = Math.round(all2 % one3 / next2[1]);
    return sign + unit(Math.floor(all2 / one3), name) + (rest ? ` ${unit(rest, next2[0])}` : "");
  }
  function parts(value, kind, { trim = false } = {}) {
    const number5 = value === null || value === "" ? NaN : Number(value);
    if (!Number.isFinite(number5)) return { number: "–", unit: "" };
    if (Object.hasOwn(UNITS, kind)) return sized(number5, kind, trim);
    if (kind === "duration") return { number: duration(number5), unit: "" };
    if (kind === "share") return { number: format(Math.floor(number5 * 1e4 + 1e-6) / 1e4, { style: "percent", maximumFractionDigits: 2 }), unit: "" };
    if (kind === "count") return { number: format(number5, { notation: "compact", maximumFractionDigits: 1 }), unit: "" };
    return { number: format(number5, { maximumFractionDigits: 2 }), unit: "" };
  }
  function say(value, kind, options) {
    const { number: number5, unit: name } = parts(value, kind, options);
    return name ? `${number5} ${name}` : number5;
  }
  var STEPS, UNITS, TIMES, made, unit;
  var init_units = __esm({
    "src/js/shared/units.js"() {
      init_text();
      STEPS = ["", "k", "M", "G", "T", "P"];
      UNITS = { bits: "bit", bytes: "B", rate: "bit/s", byterate: "B/s" };
      TIMES = [["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]];
      made = /* @__PURE__ */ new Map();
      unit = (value, name, digits2 = 0) => format(value, { style: "unit", unit: name, unitDisplay: "short", maximumFractionDigits: digits2 });
    }
  });

  // src/js/shared/wrap.js
  function wrap(element, selector, className) {
    if (!element.matches(selector)) {
      const control = element.querySelector(selector);
      if (!control) return null;
      const added = className.split(" ").filter((name) => !element.classList.contains(name));
      element.classList.add(...added);
      return { box: element, control, unwrap: () => element.classList.remove(...added) };
    }
    const box = h("div", { class: className, "data-wui-size": element.dataset.wuiSize });
    element.replaceWith(box);
    box.append(element);
    return { box, control: element, unwrap() {
      if (box.contains(element)) box.replaceWith(element);
      else box.replaceWith(...box.childNodes);
    } };
  }
  function classes(element, ...names) {
    const added = names.filter((name) => name && !element.classList.contains(name));
    element.classList.add(...added);
    return () => element.classList.remove(...added);
  }
  function hold(element, on2) {
    if (on2) element.dataset.wuiBusy = "";
    else {
      delete element.dataset.wuiBusy;
      element.dispatchEvent(new CustomEvent("wui:release", { bubbles: true }));
    }
  }
  function svg(tag, attributes2, ...children) {
    const node = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes2)) node.setAttribute(name, String(value));
    node.append(...children);
    return node;
  }
  function arc(sweep, radius, className) {
    const [from2, to] = [point(-sweep / 2, radius), point(sweep / 2, radius)];
    return svg("path", { d: `M${from2} A${radius} ${radius} 0 ${sweep > 180 ? 1 : 0} 1 ${to}`, pathLength: 100, class: className });
  }
  var nameOf, SVG, point, fillArc;
  var init_wrap = __esm({
    "src/js/shared/wrap.js"() {
      init_dom();
      nameOf = (control) => control.getAttribute("aria-label") || control.labels?.[0]?.textContent.trim() || control.name || "";
      SVG = "http://www.w3.org/2000/svg";
      point = (degrees, radius) => {
        const angle = (degrees - 90) * Math.PI / 180;
        return [50 + radius * Math.cos(angle), 50 + radius * Math.sin(angle)].map((n) => Number(n.toFixed(2)));
      };
      fillArc = (path4, share) => path4.setAttribute("stroke-dasharray", `${(share * 100).toFixed(2)} 200`);
    }
  });

  // src/js/shared/live.js
  function set(name, value, { local = false } = {}) {
    const several = typeof name === "object" && name !== null;
    const entries = several ? Object.entries(name) : [[name, value]];
    const here = (several ? value?.local : local) === true;
    for (const [key, next2] of entries) {
      if (!simple(next2)) continue;
      if (!here) {
        if (guards.get(key)?.(next2) === false) continue;
        known.set(key, next2);
        every.get(key)?.forEach((listener) => safely(() => listener(next2)));
      }
      values.set(key, next2);
      changed.add(key);
    }
    if (changed.size && !frame) frame = document.hidden ? setTimeout(flush) : requestAnimationFrame(flush);
  }
  function on(name, listener) {
    if (!listeners.has(name)) listeners.set(name, /* @__PURE__ */ new Set());
    listeners.get(name).add(listener);
    return () => listeners.get(name).delete(listener);
  }
  function each(name, listener) {
    if (!every.has(name)) every.set(name, /* @__PURE__ */ new Set());
    every.get(name).add(listener);
    return () => every.get(name).delete(listener);
  }
  function flush() {
    frame = 0;
    const names = new Set(changed);
    changed.clear();
    for (const element of document.querySelectorAll("[data-wui-live]")) if (names.has(element.dataset.wuiLive)) safely(() => show(element, values.get(element.dataset.wuiLive)));
    for (const name of names) for (const key of [name, "*"]) listeners.get(key)?.forEach((listener) => safely(() => listener(values.get(name), name)));
  }
  function safely(run) {
    try {
      run();
    } catch (error) {
      console.error("wui: a live value could not be shown.", error);
    }
  }
  function show(element, value) {
    if (inUse(element)) {
      waiting.set(element, value);
      return;
    }
    waiting.delete(element);
    seen.set(element, Date.now());
    element.classList.remove("wui-stale");
    const before2 = element.dataset.wuiValue;
    element.dataset.wuiValue = String(value);
    write(element, value);
    tone(element, value);
    if ("wuiFlash" in element.dataset && before2 !== void 0 && before2 !== String(value) && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      element.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 500 });
    }
  }
  function write(element, value) {
    const to = element.dataset.wuiLiveTo;
    if ("wuiDraws" in element.dataset) return;
    if (to === "hidden" || to === "disabled") element.toggleAttribute(to, yes(value));
    else if (to && (/^(data|aria)-[a-z-]+$/.test(to) || to === "title")) element.setAttribute(to, String(value));
    else if (element.type === "checkbox") element.checked = yes(value);
    else if (element.type === "radio") element.checked = element.value === String(value);
    else if (element.matches("select[multiple]")) for (const option of element.options) option.selected = String(value).split(",").includes(option.value);
    else if (element.matches("meter, progress")) {
      if (value === null || value === "" || !Number.isFinite(Number(value))) return void element.classList.add("wui-stale");
      element.value = Number(value);
    } else if (element.matches("input, select, textarea")) element.value = value ?? "";
    else if (element.hasAttribute("aria-pressed")) element.setAttribute("aria-pressed", String(yes(value)));
    else if (element.matches('[data-wui="spark"]')) {
      const list3 = (element.dataset.values || "").split(",").filter(Boolean);
      element.dataset.values = [...list3, Number(value)].slice(-(Number(element.dataset.keep) || Math.max(list3.length, 20))).join(",");
    } else return words(element, value);
    for (let box = element; box; box = box.parentElement?.closest("[data-wui-ready]")) box.dispatchEvent(new Event("wui:refresh"));
  }
  function words(element, value) {
    const word3 = pairs(element.dataset.wuiWords).find(([key]) => key === String(value));
    if (word3) element.textContent = word3[1];
    else if (element.dataset.format && value !== null && Number.isFinite(Number(value))) element.textContent = say(Number(value), element.dataset.format);
    else if (typeof value === "number") {
      const digits2 = Number(element.dataset.decimals ?? (Number.isInteger(value) ? 0 : 1));
      element.textContent = value.toLocaleString(language(), { minimumFractionDigits: digits2, maximumFractionDigits: digits2 }) + (element.dataset.unit || "");
    } else element.textContent = value === null ? "–" : String(value) + (element.dataset.unit || "");
  }
  function tone(element, value) {
    const rules = pairs(element.dataset.wuiTones);
    if (rules.length === 0) return;
    let chosen3 = rules.find(([key]) => key === String(value))?.[1];
    if (!chosen3 && Number.isFinite(Number(value))) chosen3 = rules.filter(([key]) => Number(key) <= Number(value)).sort(([a], [b]) => b - a)[0]?.[1];
    element.classList.remove(...TONES.map((name) => `wui-${name}`));
    if (TONES.includes(chosen3)) element.classList.add(`wui-${chosen3}`);
  }
  function read(element) {
    if (element.type === "checkbox") return element.checked;
    if (element.matches("select[multiple]")) return [...element.selectedOptions].map((option) => option.value).join(",");
    return ["range", "number"].includes(element.type) && element.value !== "" ? Number(element.value) : element.value;
  }
  function release() {
    setTimeout(() => {
      for (const [element, value] of [...waiting]) {
        if (!element.isConnected) waiting.delete(element);
        else if (!inUse(element)) show(element, value);
      }
    });
  }
  function start2() {
    for (const type of ["input", "change"]) {
      document.addEventListener(type, ({ target: target2 }) => {
        const name = target2.dataset?.wuiLive;
        if (!name || target2.type === "radio" && !target2.checked) return;
        waiting.delete(target2);
        seen.set(target2, Date.now());
        set(name, read(target2), { local: true });
      });
    }
    document.addEventListener("pointerdown", ({ target: target2 }) => {
      if (!target2.matches?.('input[type="range"][data-wui-live]')) return;
      hold(target2, true);
      const end2 = new AbortController();
      for (const type of ["pointerup", "pointercancel", "blur"]) addEventListener(type, () => {
        end2.abort();
        hold(target2, false);
      }, { signal: end2.signal });
    });
    for (const type of ["wui:release", "focusout"]) document.addEventListener(type, release);
    document.addEventListener("wl:save-error", ({ target: target2 }) => setTimeout(() => {
      const name = target2.dataset?.wuiLive;
      if (name) set(name, read(target2));
    }));
    setInterval(() => {
      for (const element of document.querySelectorAll("[data-wui-stale]")) {
        if (!seen.has(element)) seen.set(element, Date.now());
        element.classList.toggle("wui-stale", Date.now() - seen.get(element) > Number(element.dataset.wuiStale) * 1e3);
      }
    }, 1e3);
  }
  function from(address, { type, every: every2 = 10, map = (data2) => data2 } = {}) {
    const url = new URL(address, document.baseURI);
    const kind = type || (/^wss?:$/.test(url.protocol) ? "websocket" : "events");
    const take = (text2) => {
      try {
        const data2 = map(typeof text2 === "string" ? JSON.parse(text2) : text2);
        if (data2 && typeof data2 === "object") set(data2);
      } catch (error) {
        console.warn("wui: a live message could not be read.", error);
      }
    };
    let stopped = false;
    let timer2 = 0;
    let source = null;
    if (kind === "tab") {
      source = new BroadcastChannel(address);
      source.onmessage = ({ data: data2 }) => take(data2);
    } else if (kind === "events") {
      source = new EventSource(url);
      source.onmessage = ({ data: data2 }) => take(data2);
    } else if (kind === "poll") {
      const ask2 = async () => {
        if (!document.hidden) await fetch(url, { headers: { Accept: "application/json" } }).then((answer) => answer.ok ? answer.json() : null).then((data2) => data2 && take(data2)).catch(() => {
        });
        if (!stopped) timer2 = setTimeout(ask2, Math.max(1, every2) * 1e3);
      };
      ask2();
    } else if (kind === "websocket") {
      const line2 = link(address);
      const end2 = line2.listen(take);
      source = { close: () => {
        end2();
        line2.close();
      } };
    } else throw new Error(`wui: there is no kind of source called '${kind}'.`);
    return () => {
      stopped = true;
      clearTimeout(timer2);
      source?.close();
    };
  }
  var TONES, values, listeners, seen, changed, waiting, known, guards, every, frame, simple, yes, get, truth, guard, isText, inUse, pairs;
  var init_live = __esm({
    "src/js/shared/live.js"() {
      init_link();
      init_text();
      init_units();
      init_wrap();
      TONES = ["primary", "second", "success", "warning", "danger", "info", "neutral"];
      values = /* @__PURE__ */ new Map();
      listeners = /* @__PURE__ */ new Map();
      seen = /* @__PURE__ */ new WeakMap();
      changed = /* @__PURE__ */ new Set();
      waiting = /* @__PURE__ */ new Map();
      known = /* @__PURE__ */ new Map();
      guards = /* @__PURE__ */ new Map();
      every = /* @__PURE__ */ new Map();
      frame = 0;
      simple = (value) => value === null || ["string", "number", "boolean"].includes(typeof value);
      yes = (value) => value === true || value === 1 || ["true", "on", "1", "yes"].includes(String(value).toLowerCase());
      get = (name) => values.get(name);
      truth = (name) => known.get(name);
      guard = (name, check) => void (check ? guards.set(name, check) : guards.delete(name));
      isText = (element) => element.matches('textarea, input:not([type="range"], [type="checkbox"], [type="radio"], [type="color"], [type="button"])');
      inUse = (element) => Boolean(element.closest("[data-wui-busy]")) || isText(element) && element === document.activeElement;
      pairs = (text2) => (text2 || "").split(text2?.includes(";") ? ";" : /\s+/).map((pair) => pair.trim().split(/:(.*)/s).slice(0, 2)).filter(([key, word3]) => key && word3);
    }
  });

  // src/js/shared/notify.js
  function region() {
    const dialog = [...document.querySelectorAll("dialog:modal")].at(-1);
    const home = dialog || document.body;
    let node = [...home.children].find((child3) => child3.matches(".wui-toasts[data-wui-region]"));
    if (!node) {
      node = h("div", { class: "wui-toasts", role: "status", "aria-live": "polite", "data-wui-region": true });
      home.append(node);
      dialog?.addEventListener("close", () => {
        const left = [...node.children];
        node.remove();
        if (left.length) region().append(...left);
      }, { once: true });
    }
    return node;
  }
  function notify(message, { tone: tone2 = "info", duration: duration2 = 6e3, action = null } = {}) {
    let timer2;
    let before2 = null;
    const close = () => {
      clearTimeout(timer2);
      if (toast.contains(document.activeElement)) (before2?.isConnected ? before2 : document.querySelector("main a[href], main button"))?.focus();
      toast.classList.remove("wui-shown");
      setTimeout(() => toast.remove(), 300);
    };
    const toast = h(
      "div",
      { class: `wui-toast wui-${tone2 === "error" ? "danger" : TONES2.has(tone2) ? tone2 : "info"}`, "aria-atomic": "true" },
      h("div", {}, String(message)),
      action && h("button", { type: "button", class: "wui-button wui-small wui-line", on: { click: () => {
        action.run?.();
        close();
      } } }, action.text),
      h("button", { type: "button", class: "wui-close", "aria-label": t("close"), on: { click: close } })
    );
    const wait2 = () => {
      clearTimeout(timer2);
      if (duration2 > 0) timer2 = setTimeout(() => toast.matches(":hover, :focus-within") ? wait2() : close(), duration2);
    };
    toast.addEventListener("focusin", ({ relatedTarget }) => {
      if (relatedTarget && !toast.contains(relatedTarget)) before2 = relatedTarget;
    });
    for (const type of ["pointerenter", "focusin"]) toast.addEventListener(type, () => clearTimeout(timer2));
    for (const type of ["pointerleave", "focusout"]) toast.addEventListener(type, wait2);
    region().append(toast);
    toast.getBoundingClientRect();
    toast.classList.add("wui-shown");
    wait2();
    return toast;
  }
  var TONES2;
  var init_notify = __esm({
    "src/js/shared/notify.js"() {
      init_dom();
      init_text();
      TONES2 = /* @__PURE__ */ new Set(["success", "info", "warning", "danger", "primary", "neutral"]);
    }
  });

  // src/js/behaviours/booking.js
  var booking_exports = {};
  __export(booking_exports, {
    start: () => start3
  });
  function start3(box) {
    const date2 = box.querySelector('input[type="date"]');
    const time = box.querySelector('input[type="time"], select');
    const { src, hold: hold2 } = box.dataset;
    if (!date2 || !time || !src) return;
    const undo = classes(box, "wui-booking");
    const covered = [date2, time].map((one3) => one3.closest(".wui-field") || one3).filter((one3) => !one3.inert);
    covered.forEach((one3) => {
      one3.inert = true;
    });
    let shown = "";
    let month = parse(date2.value || iso(/* @__PURE__ */ new Date()));
    month.setDate(1);
    let days = {};
    let stop = new AbortController();
    const title = h("strong", { "aria-live": "polite" });
    const turn = (icon, text2, by) => h("button", { type: "button", class: `wui-button wui-plain wui-square wui-small wui-icon-${icon}`, "aria-label": text2, on: { click: () => {
      month = new Date(month.getFullYear(), month.getMonth() + by, 1);
      draw2();
      load2();
    } } });
    const back = turn("left", t("previous"), -1);
    const grid = h("div", { class: "wui-booking-days", role: "group" });
    const times = h("div", { class: "wui-booking-times", role: "radiogroup", "aria-label": t("times") });
    const status2 = h("p", { class: "wui-help", role: "status" });
    const picture3 = h("div", { class: "wui-booking-picture" }, h("div", { class: "wui-calendar" }, h("div", { class: "wui-calendar-head" }, back, title, turn("right", t("next"), 1)), grid), h("div", {}, times, status2));
    box.append(picture3);
    function draw2(focus) {
      const words4 = language();
      title.textContent = month.toLocaleDateString(words4, { month: "long", year: "numeric" });
      const today = /* @__PURE__ */ new Date();
      back.disabled = month <= new Date(today.getFullYear(), today.getMonth(), 1);
      const first = (new Intl.Locale(words4).getWeekInfo?.()?.firstDay ?? 1) % 7;
      const names = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + first + i));
      const offset = (month.getDay() - first + 7) % 7;
      const count3 = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
      const all2 = Array.from({ length: count3 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1));
      const chosen3 = date2.value;
      const target2 = focus || (all2.some((day) => iso(day) === chosen3) ? chosen3 : iso(all2.find((day) => days[iso(day)]) || all2[0]));
      grid.replaceChildren(
        ...names.map((day) => h("span", { "aria-hidden": "true" }, day.toLocaleDateString(words4, { weekday: "short" }))),
        ...Array.from({ length: offset }, () => h("i")),
        ...all2.map((day) => {
          const key = iso(day);
          const left = days[key] || 0;
          return h("button", {
            type: "button",
            "data-day": key,
            tabindex: key === target2 ? "0" : "-1",
            "aria-pressed": String(key === chosen3),
            "aria-disabled": left ? null : "true",
            "data-left": left > 3 ? "many" : left ? "few" : null,
            "aria-label": `${day.toLocaleDateString(words4, { dateStyle: "full" })}, ${left ? `${left} ${t("free")}` : t("full_")}`
          }, String(day.getDate()));
        })
      );
      if (focus) grid.querySelector(`[data-day="${focus}"]`)?.focus();
    }
    const failed = (error) => {
      if (error?.name === "AbortError") return;
      status2.textContent = t("notLoaded");
    };
    async function load2() {
      stop.abort();
      stop = new AbortController();
      const key = iso(month).slice(0, 7);
      grid.setAttribute("aria-busy", "true");
      try {
        const data2 = await askServer(src, { month: key }, { signal: stop.signal });
        if (iso(month).slice(0, 7) !== key) return;
        days = data2.days || {};
        draw2(grid.contains(document.activeElement) ? document.activeElement.dataset.day : void 0);
        if (date2.value) await show2(date2.value);
        else status2.textContent = t("chooseDay");
      } catch (error) {
        failed(error);
      } finally {
        grid.removeAttribute("aria-busy");
      }
    }
    async function show2(day) {
      if (day !== shown) times.replaceChildren();
      shown = day;
      times.setAttribute("aria-busy", "true");
      try {
        const { times: free = [] } = await askServer(src, { day }, { signal: stop.signal });
        if (date2.value !== day) return;
        const own5 = time.value.slice(0, 5);
        if (own5 && !free.includes(own5) && time.dataset.held === `${day} ${own5}`) free.push(own5);
        free.sort();
        times.replaceChildren(...free.map((one3) => h("button", { type: "button", role: "radio", "aria-checked": String(one3 === own5), tabindex: one3 === (free.includes(own5) ? own5 : free[0]) ? "0" : "-1", "data-time": one3, class: "wui-button wui-line wui-small" }, one3)));
        status2.textContent = free.length ? "" : t("noTimes");
        if (own5 && !free.includes(own5)) {
          put3("");
          status2.textContent = t("timeGone");
        }
      } catch (error) {
        if (date2.value === day) failed(error);
      } finally {
        if (shown === day) times.removeAttribute("aria-busy");
      }
    }
    function put3(value) {
      if (time.localName === "select" && value && ![...time.options].some((option) => option.value === value)) time.add(new Option(value, value));
      change(time, value);
    }
    async function take(button) {
      const chosen3 = button.dataset.time;
      const day = date2.value;
      times.querySelectorAll("button").forEach((one3) => one3.setAttribute("aria-checked", String(one3 === button)));
      if (hold2) {
        button.setAttribute("aria-busy", "true");
        try {
          const http = globalThis.WebLogic?.http;
          if (http) await http.request(hold2, { method: "POST", json: { day, time: chosen3 }, key: "wui-hold" });
          else await askServer(hold2, { day, time: chosen3 });
          if (date2.value !== day) return;
          time.dataset.held = `${day} ${chosen3}`;
        } catch (error) {
          if (error?.name === "AbortError" || date2.value !== day) return;
          notify(error?.problem?.detail || t("timeGone"), { tone: "warning" });
          put3("");
          return show2(day);
        } finally {
          button.removeAttribute("aria-busy");
        }
      }
      put3(chosen3);
      status2.textContent = "";
    }
    const events = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: events.signal });
    on2(grid, "click", (event) => {
      const day = event.target.closest("[data-day]");
      if (!day || day.getAttribute("aria-disabled") === "true") return;
      if (date2.value !== day.dataset.day) put3("");
      change(date2, day.dataset.day);
      draw2(day.dataset.day);
      show2(day.dataset.day);
    });
    on2(grid, "keydown", (event) => {
      const from2 = event.target.dataset?.day;
      const side2 = getComputedStyle(grid).direction === "rtl" ? -1 : 1;
      const by = { ArrowRight: side2, ArrowLeft: -side2, ArrowDown: 7, ArrowUp: -7 }[event.key];
      if (!from2 || !by) return;
      event.preventDefault();
      const to = parse(from2);
      to.setDate(to.getDate() + by);
      if (to < new Date((/* @__PURE__ */ new Date()).setHours(0, 0, 0, 0))) return;
      if (to.getMonth() !== month.getMonth()) {
        month = new Date(to.getFullYear(), to.getMonth(), 1);
        draw2(iso(to));
        load2();
      } else {
        grid.querySelector('[tabindex="0"]').tabIndex = -1;
        const next2 = grid.querySelector(`[data-day="${iso(to)}"]`);
        next2.tabIndex = 0;
        next2.focus();
      }
    });
    on2(times, "click", (event) => event.target.closest("[data-time]") && take(event.target.closest("[data-time]")));
    on2(times, "keydown", (event) => {
      const all2 = [...times.children];
      const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!by || all2.length === 0) return;
      event.preventDefault();
      all2[(all2.indexOf(document.activeElement) + by + all2.length) % all2.length].focus();
    });
    date2.form?.addEventListener("reset", () => setTimeout(() => {
      times.replaceChildren();
      shown = "";
      draw2();
      load2();
    }), { signal: events.signal });
    const wrong = new MutationObserver(() => {
      const text2 = [date2, time].filter((one3) => one3.getAttribute("aria-invalid") === "true").map((one3) => one3.closest(".wui-field")?.querySelector(".wui-error")?.textContent.trim()).filter(Boolean).join(" ");
      status2.classList.toggle("wui-error", text2 !== "");
      if (text2) status2.textContent = text2;
    });
    for (const one3 of [date2, time]) wrong.observe(one3, { attributes: true, attributeFilter: ["aria-invalid"] });
    const quiet = box.dataset.live ? on(box.dataset.live, () => load2()) : () => {
    };
    draw2();
    load2();
    return () => {
      stop.abort();
      events.abort();
      quiet();
      wrong.disconnect();
      covered.forEach((one3) => {
        one3.inert = false;
      });
      picture3.remove();
      undo();
    };
  }
  var iso, parse;
  var init_booking = __esm({
    "src/js/behaviours/booking.js"() {
      init_dom();
      init_ask();
      init_live();
      init_notify();
      init_text();
      init_wrap();
      iso = (date2) => `${String(date2.getFullYear()).padStart(4, "0")}-${String(date2.getMonth() + 1).padStart(2, "0")}-${String(date2.getDate()).padStart(2, "0")}`;
      parse = (text2) => new Date(+text2.slice(0, 4), +text2.slice(5, 7) - 1, +text2.slice(8, 10) || 1);
    }
  });

  // src/js/shared/celebrate.js
  function celebrate(target2 = document.body) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = target2.getBoundingClientRect();
    const layer = h("div", { class: "wui-burst", "aria-hidden": "true", popover: "manual" });
    document.body.append(layer);
    layer.showPopover();
    const [x, y] = [box.x + box.width / 2, Math.min(innerHeight - 20, box.y + box.height / 2)];
    const tones = ["primary", "second", "success", "warning", "info"];
    const flights = Array.from({ length: 36 }, (_, i) => {
      const bit = h("i", { class: `wui-${tones[i % tones.length]}` });
      layer.append(bit);
      const angle = i / 36 * Math.PI * 2;
      const far = 80 + Math.random() * 140;
      return bit.animate([
        { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1 },
        { transform: `translate(${x + Math.cos(angle) * far}px, ${y + Math.sin(angle) * far + 60}px) rotate(${Math.random() * 540}deg) scale(0.4)`, opacity: 0 }
      ], { duration: 700 + Math.random() * 500, easing: "cubic-bezier(0.1, 0.7, 0.4, 1)", fill: "forwards" }).finished;
    });
    Promise.allSettled(flights).then(() => layer.remove());
  }
  var init_celebrate = __esm({
    "src/js/shared/celebrate.js"() {
      init_dom();
    }
  });

  // src/js/behaviours/guide.js
  var guide_exports = {};
  __export(guide_exports, {
    start: () => start4
  });
  function start4(box) {
    const form = box.querySelector("form");
    if (!form) return;
    const isWindow = box.localName === "dialog";
    const undo = classes(box, "wui-guide", isWindow && "wui-dialog");
    const key = box.dataset.remember && `wui-guide-${box.dataset.remember}`;
    const controls = (name) => [...form.elements].filter((one3) => one3.name === name && one3.type !== "hidden");
    const REPEATER = "[data-wl-repeater]";
    const outermost = (field2) => {
      let whole2 = field2;
      for (let up = field2?.closest(REPEATER); up && form.contains(up); up = up.parentElement.closest(REPEATER)) whole2 = up;
      return whole2;
    };
    const fieldOf = (name) => outermost(controls(name)[0]?.closest("[data-wl-field], .wui-field, fieldset") || form.querySelector(`[data-wl-repeater="${CSS.escape(name)}"]`)) || null;
    const files = (name) => [...[...form.elements].filter((one3) => one3.name === `${name}__parts`), ...controls(name)[0]?.files || []];
    const summary = form.querySelector("[data-wl-form-summary]");
    const actions = form.querySelector(".wui-actions") || form.querySelector('[type="submit"]')?.parentElement;
    let gone = /* @__PURE__ */ new Set();
    function said(name) {
      const all2 = controls(name);
      const field2 = fieldOf(name);
      if (field2?.matches(REPEATER)) return [...field2.querySelectorAll("[data-wl-repeater-item]")].map((item) => [...item.querySelectorAll("input, select, textarea")].filter((one3) => one3.name && !one3.matches(SECRET) && !["checkbox", "radio"].includes(one3.type) && one3.value).map((one3) => one3.localName === "select" ? one3.selectedOptions[0]?.label : one3.value).join(" · ")).filter(Boolean).join("\n");
      if (all2.length === 0 || gone.has(name)) return "";
      if (all2[0].matches(PRIVATE)) return all2[0].value && "••••••";
      if (all2[0].type === "file") return [...field2.querySelectorAll(".wui-files li:not(.wui-danger) > span:first-child")].map((one3) => one3.textContent).join(", ") || [...all2[0].files].map((one3) => one3.name).join(", ");
      const label3 = (one3) => one3.closest("label")?.textContent.trim() || one3.labels?.[0]?.textContent.replace("*", "").trim() || one3.value;
      if (all2[0].type === "radio" || all2[0].type === "checkbox" && all2.length > 1) return all2.filter((one3) => one3.checked).map(label3).join(", ");
      if (all2[0].type === "checkbox") return t(all2[0].checked ? "yes" : "no");
      if (all2[0].localName === "select") return [...all2[0].selectedOptions].filter((one3) => one3.value).map((one3) => one3.label).join(", ");
      if (all2[0].type === "date" && all2[0].value) return (/* @__PURE__ */ new Date(`${all2[0].value}T12:00`)).toLocaleDateString(document.documentElement.lang || void 0, { dateStyle: "full" });
      return all2[0].value;
    }
    const raw = (name) => (gone.has(name) ? [] : controls(name)).filter((one3) => !["radio", "checkbox"].includes(one3.type) || one3.checked).flatMap((one3) => one3.localName === "select" ? [...one3.selectedOptions].map((option) => option.value) : one3.value);
    function fits(rule) {
      const [, name, sign, wanted2] = /^\s*([\w.[\]-]+)\s*(!=|>=|<=|=|>|<)\s*(.*?)\s*$/.exec(rule) || [];
      if (!name) return true;
      const values2 = raw(name);
      if (sign === "=" || sign === "!=") return wanted2.split("|").some((one3) => values2.includes(one3)) === (sign === "=");
      if (!values2[0]) return false;
      const [a, b] = [Number(values2[0]), Number(wanted2)];
      return sign === ">" ? a > b : sign === "<" ? a < b : sign === ">=" ? a >= b : a <= b;
    }
    const steps = [];
    const used = /* @__PURE__ */ new Set();
    const undoSteps = [];
    const stage = h("div", { class: "wui-guide-steps" });
    form.prepend(stage);
    function step({ template, names = [], node }) {
      const fields2 = names.map(fieldOf).filter((one4) => one4 && !used.has(one4));
      fields2.forEach((one4) => used.add(one4));
      const words4 = template ? template.content.cloneNode(true) : null;
      const holder = h("div", { class: "wui-guide-fields" });
      for (const field2 of fields2) {
        const mark2 = document.createComment("");
        field2.before(mark2);
        undoSteps.push(() => mark2.replaceWith(field2));
        holder.append(field2);
        if (words4?.querySelector("h1, h2, h3") && fields2.length === 1) field2.classList.add("wui-guide-asked");
      }
      const section = h("section", { class: "wui-guide-step", id: id("step"), tabindex: "-1", hidden: true }, words4 && h("div", { class: "wui-guide-words" }, words4), holder, node);
      const heading = section.querySelector("h1, h2, h3");
      if (heading) {
        heading.id ||= id("question");
        section.setAttribute("aria-labelledby", heading.id);
      }
      stage.append(section);
      const [asked] = fields2.length === 1 && !fields2[0].matches(REPEATER) ? controls(names[0]) : [];
      if (heading && asked) asked.setAttribute("aria-describedby", `${heading.id} ${asked.getAttribute("aria-describedby") || ""}`.trim());
      const one3 = { section, names, fields: fields2, holder, when: template?.dataset.when, ...template?.dataset };
      steps.push(one3);
      return one3;
    }
    const templates = [...box.querySelectorAll(":scope > template")];
    for (const template of templates) step({ template, names: (template.dataset.for || "").split(" ").filter(Boolean) });
    for (const inner of [...form.querySelectorAll("[data-wl-field], .wui-field")]) {
      const field2 = outermost(inner);
      if ([...used].some((one3) => one3 === field2 || one3.contains(field2) || field2.contains(one3)) || field2.closest("[hidden]")) continue;
      const name = field2.dataset.wlRepeater || field2.querySelector("[name]")?.name;
      if (name) step({ names: [name] });
    }
    const answers = h("dl", { class: "wui-guide-answers" });
    const last4 = step({ node: h("div", {}, h("h2", {}, box.dataset.last || t("allRight")), answers) });
    if (summary) last4.section.append(summary);
    const bar2 = h("progress", { class: "wui-progress", max: "1", value: "0", "aria-label": t("howFar") });
    const back = h("button", { type: "button", class: "wui-button wui-plain wui-neutral wui-icon-left", on: { click: () => go(-1) } }, t("goBack"));
    const next2 = h("button", { type: "button", class: "wui-button", on: { click: () => go(1) } }, t("goNext"));
    const hint = h("small", { class: "wui-muted wui-guide-hint" }, t("enterHint"));
    const again = h("button", { type: "button", class: "wui-button wui-plain wui-neutral wui-small", hidden: true, on: { click: forget } }, t("startOver"));
    const status2 = h("p", { class: "wui-sr", role: "status" });
    const foot = h("div", { class: "wui-guide-foot" }, back, next2, hint, again);
    box.prepend(bar2);
    stage.after(foot, status2);
    if (actions) actions.hidden = true;
    let at = 0;
    function open() {
      gone = /* @__PURE__ */ new Set();
      return steps.filter((one3) => {
        const asked = !one3.when || one3.when.split("&").every(fits);
        if (!asked) one3.names.forEach((name) => gone.add(name));
        return asked;
      });
    }
    function skip() {
      const asked = new Set(open());
      for (const one3 of steps) for (const field2 of one3.fields) for (const control of field2.querySelectorAll("input, select, textarea")) {
        if (!asked.has(one3) && !control.disabled) {
          control.disabled = true;
          control.dataset.skipped = "";
        } else if (asked.has(one3) && "skipped" in control.dataset) {
          control.disabled = false;
          delete control.dataset.skipped;
        }
      }
    }
    function show2(index, { way: way2 = 1, quiet = false } = {}) {
      skip();
      const all2 = open();
      at = Math.min(all2.length - 1, Math.max(0, index));
      const now = all2[at];
      for (const one3 of steps) {
        one3.section.hidden = one3 !== now;
        delete one3.section.dataset.way;
      }
      now.section.dataset.way = way2 < 0 ? "back" : "on";
      now.section.querySelectorAll("[data-answer]").forEach((one3) => {
        const several = controls(one3.dataset.answer).length > 1;
        const text2 = said(one3.dataset.answer);
        one3.textContent = (several ? text2.split(", ")[0] : text2) || one3.dataset.else || "";
      });
      const end2 = now === last4;
      if (end2) review();
      bar2.value = all2.length > 1 ? at / (all2.length - 1) : 1;
      back.hidden = at === 0;
      next2.textContent = end2 ? box.dataset.send || actions?.querySelector('[type="submit"]')?.textContent.trim() || t("sendIt") : at === 0 && now.fields.length === 0 ? box.dataset.begin || t("begin") : t("goNext");
      hint.hidden = end2 || now.fields.length === 0;
      now.arrive?.();
      if (isWindow) box.setAttribute("aria-labelledby", now.section.getAttribute("aria-labelledby") || now.section.id);
      if (quiet) return;
      const first = now.holder.querySelector('[data-day][tabindex="0"]') || [...now.holder.querySelectorAll("input, select, textarea, button")].find((one3) => !one3.disabled && one3.checkVisibility() && one3.tabIndex >= 0 && one3.type !== "hidden" && !one3.closest("[inert]") && !now.booking);
      (first && matchMedia("(pointer: fine)").matches ? first : now.section).focus({ preventScroll: true });
      if (isWindow) stage.scrollTop = 0;
      else if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: "start" });
      status2.textContent = `${at + 1} / ${all2.length}`;
      save();
    }
    function review() {
      answers.replaceChildren(...open().flatMap((one3, i) => one3.names.map((name) => {
        const text2 = said(name);
        const field2 = fieldOf(name);
        const label3 = field2?.querySelector("label, legend")?.textContent.replace("*", "").trim() || name;
        return text2 === "" && one3.names.length > 1 ? null : h("div", {}, h("dt", {}, label3), h("dd", {}, text2 || "–"), h("button", { type: "button", class: "wui-button wui-plain wui-small", "aria-label": `${t("change")}: ${label3}`, on: { click: () => {
          returning = true;
          show2(i, { way: -1 });
        } } }, t("change")));
      })).filter(Boolean));
    }
    let returning = false;
    for (const one3 of steps) {
      const [first] = one3.names;
      if (!first) continue;
      const control = controls(first)[0];
      if (!control) continue;
      if (one3.check || one3.lookup) {
        const note = h("p", { class: "wui-guide-note", role: "status" });
        const offers = h("div", { class: "wui-chips", hidden: true });
        one3.holder.append(note, offers);
        const tell = one3.tell = (state2, text2 = "", suggestions = []) => {
          one3.state = state2;
          note.dataset.state = state2;
          note.textContent = text2;
          offers.hidden = suggestions.length === 0;
          offers.replaceChildren(...suggestions.slice(0, 5).map((text_) => h("button", { type: "button", class: "wui-chip", on: { click: () => {
            control.value = String(text_);
            control.dispatchEvent(new Event("input", { bubbles: true }));
            control.focus();
          } } }, String(text_))));
        };
        const ask2 = async (signal, value) => {
          try {
            const answer = one3.check ? await askServer(one3.check, { field: first, value }, { signal, keep: 20 }) : await askServer(one3.lookup, { [first]: value }, { signal, keep: 300 });
            if (signal.aborted) return;
            if (answer.values) for (const [name, found] of Object.entries(answer.values)) {
              const target2 = controls(name)[0] || controls([...form.elements].find((one4) => one4.name?.toLowerCase() === name.toLowerCase())?.name)[0];
              if (!target2 || target2 === control || "typed" in target2.dataset && target2.value) continue;
              target2.value = String(found);
              target2.dispatchEvent(new Event("change", { bubbles: true }));
            }
            tell(answer.ok === false ? "no" : "yes", answer.message, answer.suggestions);
          } catch (error) {
            if (signal.aborted || error?.name === "AbortError") return;
            tell("unknown", "");
          } finally {
            if (!signal.aborted) one3.answered?.();
          }
        };
        const later2 = calm(ask2);
        one3.begin = () => {
          const value = control.value.trim();
          if (value === "" || !control.checkValidity()) {
            later2.cancel();
            return tell("idle");
          }
          tell("asking", t("checking"));
          later2(value);
        };
        control.addEventListener("input", one3.begin);
        control.addEventListener("change", () => one3.state === void 0 && one3.begin());
      }
      for (const name of one3.names) controls(name)[0]?.addEventListener("input", (event) => event.isTrusted && (event.target.dataset.typed = ""));
      if (one3.booking) {
        one3.holder.dataset.src = one3.booking;
        if (one3.hold) one3.holder.dataset.hold = one3.hold;
        if (one3.live) one3.holder.dataset.live = one3.live;
        one3.arrive = () => {
          one3.holder.dataset.wui = "booking";
        };
      }
    }
    function problems(one3) {
      const errors = {};
      for (const name of one3.names) {
        if (fieldOf(name)?.matches(REPEATER)) {
          for (const control of fieldOf(name).querySelectorAll("input, select, textarea")) {
            if (control.name && !control.disabled && !control.validity.valid) errors[control.name] = control.validationMessage;
          }
          continue;
        }
        const all2 = controls(name).filter((control) => !control.disabled);
        if (all2.length === 0) continue;
        const required = all2[0].required || all2[0].getAttribute("aria-required") === "true" || Boolean(fieldOf(name)?.querySelector(".wui-required"));
        const label3 = fieldOf(name)?.querySelector("label, legend")?.textContent.replace("*", "").trim() || name;
        const isFile = all2[0].type === "file";
        const nothing = isFile ? files(name).length === 0 && !fieldOf(name).querySelector(".wui-files li:not(.wui-danger)") : raw(name).every((value) => value === "");
        if (required && nothing) errors[name] = `${label3}: ${t("needed")}`;
        else if (!all2[0].validity.valid && !isFile) errors[name] = all2[0].validationMessage;
      }
      return errors;
    }
    function complain2(errors) {
      const wl = globalThis.WebLogic;
      for (const [name, text2] of Object.entries(errors)) {
        if (wl?.ui?.fieldError) wl.ui.fieldError(form, name, text2);
        else controls(name)[0].setAttribute("aria-invalid", String(Boolean(text2)));
      }
    }
    async function go(way2) {
      const all2 = open();
      const now = all2[at];
      if (way2 < 0) return show2(at - 1, { way: way2 });
      if (now === last4) return form.requestSubmit(actions?.querySelector('[type="submit"]') || void 0);
      const errors = problems(now);
      complain2(Object.fromEntries(now.names.map((name) => [name, errors[name] || null])));
      if (Object.keys(errors).length) {
        const wrong = controls(Object.keys(errors)[0])[0];
        (wrong.closest("[inert]") ? now.holder.querySelector('[data-day][tabindex="0"]') : wrong)?.focus();
        return shake(now);
      }
      if (now.state === void 0 && now.begin && controls(now.names[0])[0].value) now.begin();
      if (now.state === "asking") {
        next2.setAttribute("aria-busy", "true");
        await Promise.race([new Promise((resolve) => {
          now.answered = resolve;
        }), new Promise((resolve) => setTimeout(resolve, 4e3))]);
        next2.removeAttribute("aria-busy");
      }
      if (now.state === "no") {
        controls(now.names[0])[0].focus();
        return shake(now);
      }
      if (open()[at] !== now) return;
      if (returning) {
        returning = false;
        const rest = open();
        const missing = rest.findIndex((one3) => Object.keys(problems(one3)).length);
        return show2(missing >= 0 ? missing : rest.length - 1);
      }
      show2(at + 1);
    }
    function shake(one3) {
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) one3.holder.animate([0, -7, 6, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 260 });
    }
    const stop = new AbortController();
    const on2 = (target2, type, handler, more = {}) => target2.addEventListener(type, handler, { signal: stop.signal, ...more });
    on2(form, "keydown", (event) => {
      if (event.key !== "Enter" || event.defaultPrevented || event.isComposing || event.target.closest('button, textarea, a, [role="combobox"][aria-expanded="true"]')) return;
      event.preventDefault();
      go(1);
    });
    on2(form, "click", (event) => {
      const now = open()[at];
      if (event.detail && event.target.matches('input[type="radio"]') && now?.names.length === 1 && now.fields.length) setTimeout(() => open()[at] === now && go(1), 350);
    });
    on2(form, "change", () => {
      skip();
      save();
    });
    const refused = new MutationObserver(() => {
      const wrong = form.querySelector('[aria-invalid="true"]');
      const index = wrong && open().findIndex((one3) => one3.section.contains(wrong));
      if (index >= 0 && open()[at] === last4) {
        returning = true;
        show2(index, { way: -1 });
      }
    });
    refused.observe(form, { subtree: true, attributes: true, attributeFilter: ["aria-invalid"] });
    let sent = false;
    on2(form, "submit", (event) => !event.defaultPrevented && !globalThis.WebLogic && forgetKept());
    on2(form, "wl:form-success", () => {
      sent = true;
      forgetKept();
      celebrate(next2);
      if (isWindow) setTimeout(() => box.close("sent"), 1200);
    });
    if (isWindow) {
      const must = "must" in box.dataset;
      const once = box.dataset.once && `wui-seen-${box.dataset.once}`;
      const seen2 = () => {
        try {
          return Boolean(once && localStorage.getItem(once));
        } catch {
          return false;
        }
      };
      const leave = h("button", { type: "button", class: "wui-close wui-guide-leave", "aria-label": t("close"), hidden: must, on: { click: () => box.close() } });
      box.prepend(leave);
      undoSteps.push(() => leave.remove());
      if (must) {
        on2(box, "cancel", (event) => event.target === box && event.preventDefault());
        on2(document, "keydown", (event) => event.key === "Escape" && box.open && !box.querySelector(":popover-open") && event.preventDefault(), { capture: true });
      }
      on2(box, "close", (event) => {
        if (event.target !== box || box.open) return;
        if (must && !sent) return void box.showModal();
        try {
          if (once) localStorage.setItem(once, "1");
        } catch {
        }
      });
      on2(box, "toggle", (event) => event.target === box && event.newState === "open" && show2(at));
      if (box.open) {
        box.close();
        if (!seen2()) {
          box.showModal();
          setTimeout(() => show2(at));
        }
      }
    }
    function save() {
      if (!key) return;
      const values2 = {};
      for (const one3 of form.elements) {
        if (!one3.name || one3.matches(SECRET) || one3.name.startsWith("__")) continue;
        if (one3.type === "radio" || one3.type === "checkbox") {
          values2[one3.name] ||= [];
          if (one3.checked) values2[one3.name].push(one3.value);
        } else if (one3.localName === "select") values2[one3.name] = [...one3.selectedOptions].map((option) => option.value);
        else values2[one3.name] = [one3.value];
      }
      try {
        localStorage.setItem(key, JSON.stringify({ at, values: values2, day: Date.now() }));
      } catch {
      }
    }
    function forgetKept() {
      try {
        if (key) localStorage.removeItem(key);
      } catch {
      }
    }
    function forget() {
      forgetKept();
      form.reset();
      steps.forEach((one3) => {
        one3.tell?.("idle");
        one3.state = void 0;
      });
      again.hidden = true;
      returning = false;
      show2(0, { way: -1 });
    }
    function restore() {
      let kept2 = null;
      try {
        kept2 = key && JSON.parse(localStorage.getItem(key));
      } catch {
      }
      if (!kept2 || !kept2.values || Date.now() - kept2.day > 14 * 864e5) return 0;
      for (const [name, values2] of Object.entries(kept2.values)) for (const one3 of controls(name)) {
        if (one3.type === "radio" || one3.type === "checkbox") one3.checked = values2.includes(one3.value);
        else if (one3.localName === "select") for (const option of one3.options) option.selected = values2.includes(option.value);
        else one3.value = values2[0] ?? "";
        one3.dispatchEvent(new Event("wui:refresh", { bubbles: true }));
        if (one3.value) one3.dataset.typed = "";
      }
      return Number(kept2.at) || 0;
    }
    const from2 = restore();
    again.hidden = from2 === 0;
    show2(from2, { quiet: true });
    return () => {
      stop.abort();
      refused.disconnect();
      undoSteps.reverse().forEach((put3) => put3());
      if (summary) form.prepend(summary);
      for (const one3 of form.querySelectorAll("[data-skipped]")) {
        one3.disabled = false;
        delete one3.dataset.skipped;
      }
      [bar2, stage, foot, status2].forEach((one3) => one3.remove());
      if (actions) actions.hidden = false;
      undo();
    };
  }
  var PRIVATE, SECRET;
  var init_guide = __esm({
    "src/js/behaviours/guide.js"() {
      init_dom();
      init_ask();
      init_celebrate();
      init_text();
      init_wrap();
      PRIVATE = 'input[type="password"], [data-wui="password"] input, input[data-wui="password"], [autocomplete$="password"], [autocomplete^="cc-"], [autocomplete="one-time-code"]';
      SECRET = `${PRIVATE}, input[type="file"], input[type="hidden"]`;
    }
  });

  // src/js/behaviours/arrange.js
  var arrange_exports = {};
  __export(arrange_exports, {
    start: () => start5
  });
  function start5(box) {
    const undoLook = classes(box, "wui-arrange");
    const { save, auto, fixed } = { save: box.dataset.save, auto: "auto" in box.dataset, fixed: "fixed" in box.dataset };
    const name = box.dataset.name || box.id || "";
    const key = box.dataset.remember && `wui-arrange-${box.dataset.remember}`;
    const groups = () => [...box.children].filter((one3) => one3.matches("section[data-title]"));
    const listOf2 = (group2) => group2.querySelector(LIST);
    const itemsOf = (list3) => [...list3.children].filter((one3) => list3.dataset.wui === "board" ? one3.dataset.wui === "widget" : one3.dataset.id !== void 0 && one3.dataset.ghost === void 0);
    const idOf = (item) => item.id || item.dataset.id || (item.id = `widget-${(item.dataset.title || "").toLowerCase().replace(/\W+/g, "-")}`);
    const stop = new AbortController();
    const on2 = (target2, type, handler, more = {}) => target2.addEventListener(type, handler, { signal: stop.signal, ...more });
    const kept2 = /* @__PURE__ */ new Map();
    const read6 = () => ({ name, groups: groups().map((group2) => ({ id: group2.id, title: group2.dataset.title, items: itemsOf(listOf2(group2)).map((item) => ({ id: idOf(item), collapsed: "collapsed" in item.dataset, wide: "wide" in item.dataset, closed: item.hidden })) })) });
    const same2 = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    function apply(layout) {
      const all2 = new Map(groups().flatMap((group2) => itemsOf(listOf2(group2)).map((item) => [idOf(item), item])));
      const placed = /* @__PURE__ */ new Set();
      const used = [];
      for (const one3 of layout.groups) {
        const { id: id2, title, items: items2 } = one3 || {};
        if (typeof id2 !== "string" || used.some((group3) => group3.id === id2)) continue;
        const group2 = kept2.get(id2) || make2(id2);
        used.push(group2);
        box.append(group2);
        rename(group2, String(title ?? group2.dataset.title));
        const list3 = listOf2(group2);
        for (const { id: which, collapsed, wide, closed } of (Array.isArray(items2) ? items2 : []).filter(Boolean)) {
          const item = all2.get(which);
          if (!item || placed.has(which)) continue;
          placed.add(which);
          if (list3.moveBefore && item.isConnected && list3.isConnected) list3.moveBefore(item, null);
          else list3.append(item);
          for (const [mark2, is] of [["data-collapsed", collapsed], ["data-wide", wide]]) if (is !== void 0 && is !== item.hasAttribute(mark2)) item.toggleAttribute(mark2, is === true);
          if (closed !== void 0) item.hidden = closed === true;
        }
      }
      if (used.length === 0) return;
      for (const group2 of groups()) {
        if (used.includes(group2)) continue;
        const rest = itemsOf(listOf2(group2)).filter((item) => !placed.has(idOf(item)));
        if (rest.length && !layout.removed?.includes(group2.id)) {
          box.append(group2);
          continue;
        }
        listOf2(used[0]).append(...rest);
        group2.remove();
      }
    }
    let editing = false;
    function make2(id2) {
      const like = listOf2(groups()[0] || kept2.values().next().value);
      const list3 = h(like.localName, { "data-wui": like.dataset.wui, class: [...like.classList].filter((one3) => one3 !== "wui-board" && one3 !== "wui-drag").join(" ") || null, "data-group": like.dataset.group, "data-list": id2, "data-handle": like.dataset.handle });
      const group2 = h("section", { id: id2, "data-title": t("layoutGroup") }, list3);
      dress(group2);
      return group2;
    }
    const heads = /* @__PURE__ */ new Map();
    function dress(group2) {
      if (heads.has(group2)) return;
      group2.id ||= `group-${kept2.size + 1}`;
      kept2.set(group2.id, group2);
      const list3 = listOf2(group2);
      if (list3.dataset.wui === "drag") {
        list3.dataset.group ||= box.id || name || "arrange";
        list3.dataset.list ||= group2.id;
      }
      const heading = h("h2", { id: `${group2.id}-name` }, group2.dataset.title);
      const field2 = h("input", { class: "wui-input", value: group2.dataset.title, maxlength: "60", "aria-label": t("layoutName") });
      const tool = (icon, word3, run) => h("button", { type: "button", class: `wui-tool wui-icon-${icon}`, "data-word": word3, on: { click: run } });
      const step = (by) => () => {
        const all2 = groups();
        const other2 = all2[all2.indexOf(group2) + by];
        if (!other2) return;
        if (by < 0) other2.before(group2);
        else other2.after(group2);
        note();
        const arrow = group2.querySelector(`.wui-arrange-edit [data-word="${by < 0 ? "layoutUp" : "layoutDown"}"]`);
        (arrow.disabled ? group2.querySelector(`.wui-arrange-edit [data-word="${by < 0 ? "layoutDown" : "layoutUp"}"]`) : arrow).focus();
      };
      const edit2 = h("div", { class: "wui-arrange-edit" }, field2, tool("up", "layoutUp", step(-1)), tool("down", "layoutDown", step(1)), tool("trash", "layoutRemove", () => remove(group2)));
      field2.addEventListener("input", () => rename(group2, field2.value, true));
      field2.addEventListener("change", () => note());
      const head = h("header", { class: "wui-arrange-head" }, heading, edit2);
      group2.prepend(head);
      group2.setAttribute("aria-labelledby", heading.id);
      heads.set(group2, { head, heading, field: field2, edit: edit2 });
    }
    function rename(group2, title, typed = false) {
      const { heading, field: field2, edit: edit2 } = heads.get(group2);
      group2.dataset.title = title.trim() || t("layoutGroup");
      heading.textContent = group2.dataset.title;
      if (!typed) field2.value = group2.dataset.title;
      edit2.querySelectorAll("[data-word]").forEach((one3) => one3.setAttribute("aria-label", `${t(one3.dataset.word)}: ${group2.dataset.title}`));
    }
    function add() {
      let n = kept2.size + 1;
      while (kept2.has(`group-${n}`) || document.getElementById(`group-${n}`)) n++;
      const group2 = make2(`group-${n}`);
      box.append(group2);
      draw2();
      note();
      heads.get(group2).field.select();
    }
    function remove(group2) {
      const all2 = groups();
      const at = all2.indexOf(group2);
      const next2 = all2[at - 1] || all2[at + 1];
      if (!next2) return;
      listOf2(next2).append(...itemsOf(listOf2(group2)));
      group2.remove();
      draw2();
      note();
      heads.get(next2).field.focus();
    }
    let steps = [];
    let saved = null;
    let busy = false;
    let timer2 = 0;
    function note() {
      if (!editing && !auto) {
        if (key) try {
          localStorage.setItem(key, JSON.stringify(read6()));
        } catch {
        }
        saved = read6();
        return;
      }
      const now = read6();
      if (same2(now, steps.at(-1))) return draw2();
      steps.push(now);
      if (steps.length > 100) steps.splice(1, 1);
      draw2();
      if (!auto) return;
      clearTimeout(timer2);
      timer2 = setTimeout(keep2, 400);
    }
    function undo() {
      if (steps.length < 2) return;
      steps.pop();
      apply(steps.at(-1));
      draw2();
    }
    async function keep2() {
      const layout = read6();
      if (busy) {
        clearTimeout(timer2);
        if (auto) timer2 = setTimeout(keep2, 300);
        return;
      }
      busy = true;
      draw2();
      try {
        if (save) await post3(layout);
        if (key) localStorage.setItem(key, JSON.stringify(layout));
        saved = layout;
        box.dispatchEvent(new CustomEvent("wui:arranged", { bubbles: true, detail: layout }));
        if (!auto) {
          notify(t("layoutSaved"), { tone: "success" });
          edit(false);
        }
      } catch (error) {
        notify(error?.problem?.detail || error?.problem?.title || error?.message || t("notDone"), { tone: "danger" });
      } finally {
        busy = false;
        draw2();
      }
    }
    async function post3(layout) {
      const http = globalThis.WebLogic?.http;
      if (http) return http.request(save, { method: "POST", json: layout, key: `arrange:${save}` });
      const answer = await fetch(save, { method: "POST", body: JSON.stringify(layout), headers: { "Content-Type": "application/json", Accept: "application/json" } });
      if (!answer.ok) throw new Error((await answer.json().catch(() => null))?.detail || "");
      return answer;
    }
    function edit(on3) {
      editing = on3;
      if (on3) steps = [read6()];
      draw2();
      (on3 ? buttons.keep : buttons.edit).focus({ preventScroll: true });
    }
    const button = (look2, icon, text2, run) => h("button", { type: "button", class: `wui-button wui-small ${look2} wui-icon-${icon}`, on: { click: run } }, text2);
    const buttons = {
      edit: button("wui-line", "grid", t("layoutEdit"), () => edit(true)),
      keep: button("", "save", t("layoutSave"), keep2),
      undo: button("wui-line", "undo", t("undo"), undo),
      add: button("wui-line", "plus", t("layoutAdd"), add),
      first: button("wui-line", "history", t("layoutDefault"), () => {
        apply(standard);
        draw2();
        note();
      }),
      leave: button("wui-plain wui-neutral", "close", t("layoutCancel"), () => {
        apply(steps[0]);
        edit(false);
      })
    };
    const shelf = h("div", { class: "wui-arrange-shelf" });
    const bar2 = h("div", { class: "wui-arrange-bar", role: "group", "aria-label": t("layoutEdit") }, h("div", { class: "wui-row" }, Object.values(buttons)), shelf);
    const place2 = box.id && document.querySelector(`[data-wui-arrange-tools="${CSS.escape(box.id)}"]`);
    if (place2) place2.append(bar2);
    else box.prepend(bar2);
    function draw2() {
      const open = editing || auto;
      box.toggleAttribute("data-editing", editing);
      bar2.hidden = auto;
      for (const [which, one3] of Object.entries(buttons)) one3.hidden = which === "edit" ? editing : !editing || which === "add" && fixed;
      buttons.undo.disabled = steps.length < 2 || busy;
      buttons.keep.setAttribute("aria-busy", String(busy));
      const all2 = groups();
      all2.forEach((group2, i) => {
        const { heading, edit: tools } = heads.get(group2);
        const list3 = listOf2(group2);
        list3.toggleAttribute("data-locked", !open);
        list3.dataset.empty = t("layoutEmpty");
        heading.classList.toggle("wui-sr", editing && !fixed);
        tools.hidden = !editing || fixed;
        const [, up, down2, away] = tools.children;
        up.disabled = i === 0;
        down2.disabled = i === all2.length - 1;
        away.disabled = all2.length === 1;
        if (list3.dataset.wui === "board") for (const item of itemsOf(list3)) item.querySelector(":scope > .wui-card-body")?.toggleAttribute("inert", editing);
      });
      const closed = editing ? all2.flatMap((group2) => itemsOf(listOf2(group2))).filter((item) => item.hidden) : [];
      shelf.replaceChildren(...closed.map((item) => h("button", { type: "button", class: "wui-chip wui-icon-plus", on: { click: () => item.dispatchEvent(new Event("wui:open")) } }, item.dataset.title || idOf(item))));
      built.takeRecords();
    }
    const built = new MutationObserver(() => editing && draw2());
    groups().forEach(dress);
    const standard = parse2(box.dataset.default) || read6();
    let from2 = parse2(box.dataset.layout);
    try {
      from2 ||= key ? parse2(localStorage.getItem(key)) : null;
    } catch {
    }
    if (from2) apply(from2);
    saved = read6();
    steps = [saved];
    draw2();
    for (const type of ["wui:board", "wui:drop"]) on2(box, type, () => setTimeout(note));
    on2(box, "keydown", (event) => {
      if (!editing || event.key.toLowerCase() !== "z" || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.target.matches("input, textarea")) return;
      event.preventDefault();
      undo();
    });
    on2(window, "beforeunload", (event) => editing && steps.length > 1 && event.preventDefault());
    built.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    return () => {
      stop.abort();
      built.disconnect();
      clearTimeout(timer2);
      for (const [group2, { head }] of heads) {
        head.remove();
        const list3 = listOf2(group2);
        list3?.removeAttribute("data-locked");
        group2.querySelectorAll("[inert]").forEach((one3) => one3.removeAttribute("inert"));
      }
      bar2.remove();
      delete box.dataset.editing;
      undoLook();
    };
  }
  var LIST, parse2;
  var init_arrange = __esm({
    "src/js/behaviours/arrange.js"() {
      init_dom();
      init_notify();
      init_text();
      init_wrap();
      LIST = '[data-wui="board"], [data-wui="drag"]';
      parse2 = (text2) => {
        try {
          const layout = JSON.parse(text2);
          return Array.isArray(layout?.groups) ? layout : null;
        } catch {
          return null;
        }
      };
    }
  });

  // src/js/shared/ago.js
  function words2(at) {
    const seconds = (at - Date.now()) / 1e3;
    const [, unit2, size2 = 1] = STEPS2.find(([limit]) => Math.abs(seconds) < limit);
    const format2 = new Intl.RelativeTimeFormat(language(), { numeric: "auto" });
    return unit2 === "second" ? format2.format(Math.abs(seconds) < 10 ? 0 : Math.round(seconds / 10) * 10, "second") : format2.format(Math.round(seconds / size2), unit2);
  }
  function tick() {
    all.forEach((at, node) => {
      const text2 = words2(at);
      if (node.textContent !== text2) node.textContent = text2;
    });
  }
  function ago(node) {
    return {
      set(text2) {
        const at = text2 ? new Date(text2).getTime() : NaN;
        if (Number.isNaN(at)) {
          all.delete(node);
          node.textContent = "";
          return;
        }
        node.dateTime = new Date(at).toISOString();
        node.title = new Date(at).toLocaleString(language());
        all.set(node, at);
        node.textContent = words2(at);
        timer ||= setInterval(tick, 5e3);
      },
      stop() {
        all.delete(node);
        if (all.size === 0) {
          clearInterval(timer);
          timer = 0;
        }
      }
    };
  }
  var all, timer, STEPS2;
  var init_ago = __esm({
    "src/js/shared/ago.js"() {
      init_text();
      all = /* @__PURE__ */ new Map();
      timer = 0;
      STEPS2 = [[60, "second"], [3600, "minute", 60], [86400, "hour", 3600], [604800, "day", 86400], [2629800, "week", 604800], [31557600, "month", 2629800], [Infinity, "year", 31557600]];
    }
  });

  // src/js/behaviours/bell.js
  var bell_exports = {};
  __export(bell_exports, {
    start: () => start6
  });
  function start6(element) {
    const { src, read: read6, all: all2, icon = "bell" } = element.dataset;
    const name = element.getAttribute("aria-label") || element.textContent.trim() || t("notes");
    const before2 = [...element.childNodes];
    const given = element.getAttribute("aria-label");
    const undo = classes(element, "wui-bell", ...element.classList.contains("wui-button") ? [] : ["wui-button", "wui-plain", "wui-neutral"], "wui-square");
    const sign = h("i", { class: `wui-icon-${/^[a-z]+$/.test(icon) ? icon : "bell"}`, "aria-hidden": "true" });
    const badge2 = h("span", { class: "wui-bell-count", "aria-hidden": "true" });
    const said = h("span", { class: "wui-sr", role: "status" });
    element.replaceChildren(sign, badge2);
    element.after(said);
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    let count3 = Math.max(0, Number(element.dataset.count) || 0);
    let items2 = [];
    let fresh = [];
    let loaded = false;
    const clocks = [];
    let panel = null;
    let list3 = null;
    let status2 = null;
    let markAll = null;
    function draw2() {
      badge2.hidden = count3 === 0;
      badge2.textContent = count3 > 99 ? "99+" : String(count3);
      element.setAttribute("aria-label", count3 ? `${name}, ${count3} ${t("noteNew")}` : name);
      if (markAll) markAll.hidden = !items2.some((one3) => !one3.read);
    }
    function set2(next2, ring2 = true) {
      const more = next2 > count3;
      count3 = Math.max(0, next2);
      draw2();
      if (!more || !ring2) return;
      said.textContent = `${name}: ${count3} ${t("noteNew")}`;
      sign.classList.remove("wui-anim-ring", "wui-anim-once");
      badge2.classList.remove("wui-bell-pop");
      void sign.offsetWidth;
      sign.classList.add("wui-anim-ring", "wui-anim-once");
      badge2.classList.add("wui-bell-pop");
    }
    function row(one3) {
      const time = one3.at ? h("time", {}) : null;
      if (time) {
        const clock = ago(time);
        clock.set(one3.at);
        clocks.push(clock);
      }
      const inside = [h("i", { class: `wui-icon-${/^[a-z]+$/.test(one3.icon || "") ? one3.icon : "info"}`, "aria-hidden": "true" }), h("span", {}, h("strong", {}, String(one3.title ?? "")), one3.text && h("small", {}, String(one3.text)), time)];
      const attributes2 = { class: `wui-note${TONES3.includes(one3.tone) ? ` wui-${one3.tone}` : ""}`, "data-unread": !one3.read };
      const open = () => tellRead([one3]);
      const node = one3.href && safe(one3.href) ? h("a", { ...attributes2, href: one3.href, on: { click: open } }, inside) : h("button", { ...attributes2, type: "button", on: { click: open } }, inside);
      one3.node = node;
      return h("li", {}, node);
    }
    function render() {
      clocks.splice(0).forEach((clock) => clock.stop());
      list3.replaceChildren(...items2.map(row));
      status2.textContent = items2.length ? "" : t("noteNone");
      draw2();
    }
    async function load2() {
      if (!src) return;
      status2.textContent = items2.length ? "" : t("loading");
      try {
        const data2 = await askServer(src, {});
        const came = Array.isArray(data2) ? data2 : data2?.items;
        if (!Array.isArray(came)) throw new Error("wui: notifications are a list.");
        const listed = came.filter((one3) => one3 && typeof one3 === "object");
        fresh = fresh.filter((one3) => !listed.some((other2) => one3.id !== void 0 && other2.id === one3.id));
        items2 = [...fresh, ...listed].slice(0, 100);
        loaded = true;
        set2(Number.isFinite(data2.count) ? data2.count + fresh.filter((one3) => !one3.read).length : items2.filter((one3) => !one3.read).length, false);
        render();
      } catch {
        status2.textContent = t("notLoaded");
      }
    }
    async function tellRead(which, everything = false) {
      const unread = which.filter((one3) => !one3.read);
      if (!unread.length) return;
      unread.forEach((one3) => {
        one3.read = true;
        one3.node?.removeAttribute("data-unread");
      });
      set2(everything ? 0 : count3 - unread.length);
      const detail = everything ? { all: true } : { ids: unread.map((one3) => one3.id) };
      element.dispatchEvent(new CustomEvent("wui:read", { bubbles: true, detail }));
      if (!read6) return;
      try {
        const http = globalThis.WebLogic?.http;
        if (http) await http.request(read6, { method: "POST", json: detail, keepalive: true });
        else await fetch(read6, { method: "POST", body: JSON.stringify(detail), headers: { "Content-Type": "application/json" }, keepalive: true });
      } catch {
        unread.forEach((one3) => {
          one3.read = false;
          one3.node?.setAttribute("data-unread", "");
        });
        set2(count3 + unread.length, false);
      }
    }
    function arrive(one3) {
      if (!one3 || typeof one3 !== "object") return;
      if (panel) {
        const came = { ...one3, read: false };
        fresh = [came, ...fresh.filter((old) => old.id === void 0 || old.id !== one3.id)].slice(0, 100);
        items2 = [came, ...items2.filter((old) => old.id === void 0 || old.id !== one3.id)].slice(0, 100);
        render();
      }
      set2(count3 + 1);
      if ("toast" in element.dataset && !panel?.matches(":popover-open")) notify(String(one3.title ?? ""), { tone: TONES3.includes(one3.tone) ? one3.tone : "info" });
    }
    if (element.localName === "button" && src) {
      list3 = h("ul", {});
      status2 = h("p", { class: "wui-muted", role: "status" });
      markAll = h("button", { type: "button", class: "wui-button wui-plain wui-small", on: { click: () => tellRead(items2, true) } }, t("noteAll"));
      panel = h(
        "div",
        { class: "wui-menu wui-bell-panel", id: id("notes"), popover: "auto", role: "dialog", "aria-label": name },
        h("div", { class: "wui-bell-head" }, h("strong", {}, name), markAll),
        status2,
        list3,
        all2 && safe(all2) && h("a", { class: "wui-bell-all", href: all2 }, t("noteEvery"))
      );
      element.after(panel);
      element.setAttribute("popovertarget", panel.id);
      element.setAttribute("aria-haspopup", "dialog");
      element.setAttribute("aria-expanded", "false");
      anchor(element, panel);
      on2(panel, "toggle", (event) => {
        const open = event.newState === "open";
        element.setAttribute("aria-expanded", String(open));
        if (open) load2();
      });
    }
    on2(element, "wui:bell", ({ detail }) => typeof detail === "number" ? set2(detail) : arrive(detail));
    const quiet = element.dataset.live ? each(element.dataset.live, (value) => {
      if (typeof value === "number") return set2(value);
      let data2 = null;
      try {
        data2 = JSON.parse(value);
      } catch {
      }
      if (data2 && typeof data2 === "object") arrive(data2);
      else if (panel) load2();
    }) : () => {
    };
    draw2();
    if (src && element.dataset.count === void 0) {
      if (panel) load2();
      else askServer(src, {}).then((data2) => set2(Number(data2?.count) || 0, false), () => {
      });
    }
    return () => {
      stop.abort();
      quiet();
      clocks.forEach((clock) => clock.stop());
      panel?.remove();
      said.remove();
      for (const name_ of ["popovertarget", "aria-haspopup", "aria-expanded"]) element.removeAttribute(name_);
      if (given === null) element.removeAttribute("aria-label");
      element.replaceChildren(...before2);
      undo();
    };
  }
  var safe, TONES3;
  var init_bell = __esm({
    "src/js/behaviours/bell.js"() {
      init_ago();
      init_ask();
      init_dom();
      init_live();
      init_notify();
      init_text();
      init_wrap();
      safe = (href) => {
        try {
          return ["http:", "https:", "mailto:", "tel:"].includes(new URL(href, document.baseURI).protocol);
        } catch {
          return false;
        }
      };
      TONES3 = ["success", "info", "warning", "danger"];
    }
  });

  // src/js/behaviours/board.js
  var board_exports = {};
  __export(board_exports, {
    start: () => start7
  });
  async function post(address, layout) {
    const http = globalThis.WebLogic?.http;
    if (http) return http.request(address, { method: "POST", json: layout, key: `board:${address}` });
    const reply = await fetch(address, { method: "POST", body: JSON.stringify(layout), headers: { "Content-Type": "application/json" } });
    if (!reply.ok) throw new Error("");
    return reply;
  }
  function start7(board) {
    const undo = classes(board, "wui-board");
    const calm3 = matchMedia("(prefers-reduced-motion: reduce)");
    const key = board.dataset.remember && `wui-board-${board.dataset.remember}`;
    const status2 = h("p", { class: "wui-sr", role: "status" });
    board.after(status2);
    const widgetsOf = (one3) => [...one3.children].filter((child3) => child3.dataset.wui === "widget");
    const widgets = () => widgetsOf(board);
    const boards = () => {
      const around2 = board.closest('[data-wui="arrange"]');
      return around2 ? [...around2.querySelectorAll('[data-wui="board"]')] : [board];
    };
    const title = (widget) => widget.dataset.title || "";
    const layout = () => widgets().map((widget) => ({ id: widget.id, collapsed: "collapsed" in widget.dataset, wide: "wide" in widget.dataset, closed: widget.hidden }));
    if (key) restore();
    function restore() {
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(key));
      } catch {
      }
      if (!Array.isArray(saved)) return;
      for (const { id: id2, collapsed, wide, closed } of saved) {
        const widget = widgets().find((one3) => one3.id === id2);
        if (!widget) continue;
        widget.toggleAttribute("data-collapsed", collapsed === true);
        if (wide !== "wide" in widget.dataset) widget.toggleAttribute("data-wide", wide === true);
        widget.hidden = closed === true;
        board.append(widget);
      }
    }
    function changed3() {
      shelf();
      if (key) try {
        localStorage.setItem(key, JSON.stringify(layout()));
      } catch {
      }
      board.dispatchEvent(new CustomEvent("wui:board", { bubbles: true, detail: { layout: layout() } }));
      if (board.dataset.save) post(board.dataset.save, layout()).catch((error) => error?.name !== "AbortError" && notify(error?.problem?.detail || t("notDone"), { tone: "warning" }));
    }
    function shelf() {
      for (const place2 of document.querySelectorAll(`[data-wui-shelf="${CSS.escape(board.id)}"]`)) {
        place2.replaceChildren(...widgets().filter((widget) => widget.hidden).map((widget) => h("button", { type: "button", class: "wui-button wui-line wui-small wui-icon-plus", on: { click: () => widget.dispatchEvent(new Event("wui:open")) } }, title(widget))));
      }
    }
    function move(change2) {
      const before2 = new Map(boards().flatMap(widgetsOf).map((widget) => [widget, widget.getBoundingClientRect()]));
      change2();
      if (calm3.matches) return;
      for (const [widget, old] of before2) {
        const now = widget.getBoundingClientRect();
        if (now.x !== old.x || now.y !== old.y) widget.animate([{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px)` }, { transform: "none" }], { duration: 180, easing: "ease-out" });
      }
    }
    const put3 = (widget, before2, to = widget.parentElement) => to.moveBefore && widget.isConnected ? to.moveBefore(widget, before2) : to.insertBefore(widget, before2);
    const handles = /* @__PURE__ */ new Map();
    function dress() {
      for (const widget of widgets()) {
        const tools = widget.querySelector(".wui-tools");
        if (!tools || tools.contains(handles.get(widget))) continue;
        const handle = h("button", { type: "button", class: "wui-tool wui-icon-grip", "data-tool": "move", "aria-label": `${t("move")}: ${title(widget)}` });
        tools.prepend(handle);
        handles.set(widget, handle);
        handle.addEventListener("pointerdown", (event) => event.button === 0 && !("locked" in board.dataset) && drag(event, widget));
        handle.addEventListener("keydown", (event) => {
          const side2 = getComputedStyle(board).direction === "rtl" ? -1 : 1;
          const by = { ArrowLeft: -side2, ArrowUp: -1, ArrowRight: side2, ArrowDown: 1 }[event.key];
          if (!by || "locked" in board.dataset) return;
          event.preventDefault();
          const list3 = widgets().filter((one3) => !one3.hidden);
          const to = list3.indexOf(widget) + by;
          if (to < 0 || to >= list3.length) {
            const all2 = boards();
            const next2 = all2[all2.indexOf(board) + Math.sign(by)];
            if (!next2) return;
            move(() => put3(widget, by < 0 ? null : next2.firstChild, next2));
            changed3();
            next2.dispatchEvent(new Event("wui:layout"));
            setTimeout(() => widget.querySelector('[data-tool="move"]')?.focus(), 30);
            return;
          }
          move(() => put3(widget, by < 0 ? list3[to] : list3[to].nextSibling));
          handle.focus();
          status2.textContent = `${title(widget)}: ${to + 1} / ${list3.length}`;
          changed3();
        });
      }
    }
    function drag(event, widget) {
      event.preventDefault();
      const drop = new AbortController();
      const where = () => boards().map((one3) => widgetsOf(one3).map(({ id: id2 }) => id2).join()).join("|");
      const first = where();
      const home = widget.parentElement;
      widget.dataset.moving = "";
      let done = null;
      let at = [event.clientX, event.clientY];
      let hand = event.clientY;
      const EDGE = 70;
      const scroll = () => {
        if (drop.signal.aborted) return;
        const by = hand < EDGE ? hand - EDGE : hand > innerHeight - EDGE ? hand - innerHeight + EDGE : 0;
        if (by) scrollBy({ top: by / 5, behavior: "instant" });
        requestAnimationFrame(scroll);
      };
      requestAnimationFrame(scroll);
      const all2 = boards();
      addEventListener("pointermove", ({ clientX, clientY }) => {
        hand = clientY;
        const over = document.elementsFromPoint(clientX, clientY).find((one3) => one3.dataset?.wui === "widget" && one3.parentElement?.dataset.wui === "board" && all2.includes(one3.parentElement));
        if (!over) {
          const free = document.elementsFromPoint(clientX, clientY).find((one3) => all2.includes(one3));
          if (free && free !== widget.parentElement) move(() => put3(widget, null, free));
        }
        if (!over || over === widget) {
          done = null;
          return;
        }
        if (over === done || Math.hypot(clientX - at[0], clientY - at[1]) < 24) return;
        const there = over.getBoundingClientRect();
        const deep = (value, from2, size2) => value > from2 + size2 * 0.15 && value < from2 + size2 * 0.85;
        if (!deep(clientX, there.x, there.width) || !deep(clientY, there.y, there.height)) return;
        const list3 = widgetsOf(over.parentElement);
        const later2 = over.parentElement === widget.parentElement && list3.indexOf(over) > list3.indexOf(widget);
        done = over;
        at = [clientX, clientY];
        move(() => put3(widget, later2 ? over.nextSibling : over, over.parentElement));
      }, { signal: drop.signal });
      for (const type of ["pointerup", "pointercancel", "blur"]) addEventListener(type, () => {
        drop.abort();
        delete widget.dataset.moving;
        if (where() === first) return;
        changed3();
        const now = widget.parentElement;
        if (now !== home) now.dispatchEvent(new Event("wui:layout"));
      }, { signal: drop.signal });
    }
    const tall = /* @__PURE__ */ new Map();
    const pack = (widget, height) => {
      const gap = parseFloat(getComputedStyle(board).columnGap) || 0;
      const rows = height ? Math.ceil((height + gap) / 4) : 0;
      if (tall.get(widget) === rows) return;
      tall.set(widget, rows);
      if (rows) widget.style.setProperty("grid-row-end", `span ${rows}`);
      else widget.style.removeProperty("grid-row-end");
    };
    const sizes = new ResizeObserver((changes) => {
      changes.forEach(({ target: target2, borderBoxSize }) => target2.popover !== "manual" && pack(target2, borderBoxSize[0].blockSize));
      board.toggleAttribute("data-packed", [...tall.values()].some(Boolean));
    });
    function measure() {
      for (const widget of widgets()) if (!tall.has(widget)) {
        tall.set(widget, null);
        sizes.observe(widget);
      }
      for (const widget of [...tall.keys()]) if (widget.parentElement !== board) {
        sizes.unobserve(widget);
        handles.get(widget)?.remove();
        handles.delete(widget);
        widget.style.removeProperty("grid-row-end");
        tall.delete(widget);
      }
    }
    const observer2 = new MutationObserver(() => {
      dress();
      measure();
    });
    observer2.observe(board, { childList: true, subtree: true });
    board.addEventListener("wui:layout", changed3);
    dress();
    measure();
    shelf();
    return () => {
      sizes.disconnect();
      delete board.dataset.packed;
      tall.forEach((_, widget) => widget.style.removeProperty("grid-row-end"));
      observer2.disconnect();
      board.removeEventListener("wui:layout", changed3);
      handles.forEach((handle) => handle.remove());
      status2.remove();
      undo();
    };
  }
  var init_board = __esm({
    "src/js/behaviours/board.js"() {
      init_dom();
      init_notify();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/calendar.js
  var calendar_exports = {};
  __export(calendar_exports, {
    start: () => start8
  });
  function start8(element) {
    const made2 = wrap(element, 'input[type="date"]', "wui-date");
    if (!made2) return;
    const holder = made2.box;
    const input = made2.control;
    if (!ownCalendar()) return;
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    const name = input.labels?.[0]?.firstChild?.textContent?.trim() || input.getAttribute("aria-label") || "";
    const called = name ? `${t("open")}: ${name}` : t("open");
    const title = h("span", { "aria-live": "polite" });
    const body = h("tbody", {});
    const move = (icon, label3, months) => h("button", { type: "button", class: `wui-button wui-plain wui-square wui-small wui-icon-${icon}`, "aria-label": label3, on: { click: () => show2(within2(new Date(month.getFullYear(), month.getMonth() + months, 1))) } });
    const first = new Intl.Locale(language());
    const firstDay = ((first.getWeekInfo?.() ?? first.weekInfo)?.firstDay ?? 1) % 7;
    const days = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + firstDay + i));
    const table = h("table", {}, h("thead", {}, h("tr", {}, days.map((day) => h("th", { scope: "col", abbr: day.toLocaleDateString(language(), { weekday: "long" }) }, day.toLocaleDateString(language(), { weekday: "short" }))))), body);
    const panel = h(
      "div",
      { popover: "auto", id: id("calendar"), class: "wui-calendar", role: "dialog", "aria-label": called },
      h("div", { class: "wui-calendar-head" }, move("left", t("previous"), -1), title, move("right", t("next"), 1)),
      table
    );
    const button = h("button", { type: "button", class: "wui-date-button", popovertarget: panel.id, "aria-label": called });
    holder.append(button, panel);
    anchor(button, panel);
    function within2(date2) {
      const day = iso2(date2);
      if (input.min !== "" && day < input.min) return parse3(input.min) || date2;
      if (input.max !== "" && day > input.max) return parse3(input.max) || date2;
      return date2;
    }
    let month = /* @__PURE__ */ new Date();
    function show2(date2, focus = false) {
      month = new Date(date2.getFullYear(), date2.getMonth(), 1);
      title.textContent = month.toLocaleDateString(language(), { month: "long", year: "numeric" });
      const [chosen3, today] = [input.value, iso2(/* @__PURE__ */ new Date())];
      const offset = (month.getDay() - firstDay + 7) % 7;
      const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
      const cells = [...Array(offset).fill(null), ...Array.from({ length }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
      const target2 = iso2(date2);
      const rows = [];
      for (let i = 0; i < cells.length; i += 7) {
        rows.push(h("tr", {}, cells.slice(i, i + 7).map((day) => h("td", {}, day && h("button", {
          type: "button",
          "data-day": iso2(day),
          tabindex: iso2(day) === target2 ? "0" : "-1",
          "aria-label": day.toLocaleDateString(language(), { dateStyle: "full" }),
          "aria-current": iso2(day) === today ? "date" : null,
          "aria-pressed": String(iso2(day) === chosen3),
          disabled: input.min !== "" && iso2(day) < input.min || input.max !== "" && iso2(day) > input.max
        }, String(day.getDate()))))));
      }
      body.replaceChildren(...rows);
      if (focus) body.querySelector(`[data-day="${target2}"]`)?.focus();
    }
    on2(panel, "beforetoggle", (event) => event.newState === "open" && show2(within2(parse3(input.value) || /* @__PURE__ */ new Date())));
    on2(panel, "toggle", (event) => event.newState === "open" ? body.querySelector('[tabindex="0"]')?.focus() : document.activeElement === document.body && button.focus());
    on2(body, "click", (event) => {
      const day = event.target.closest("[data-day]");
      if (!day) return;
      change(input, day.dataset.day);
      panel.hidePopover();
      button.focus();
    });
    on2(body, "keydown", (event) => {
      const from2 = parse3(event.target.dataset?.day);
      if (!from2) return;
      const side2 = getComputedStyle(panel).direction === "rtl" ? -1 : 1;
      const step = { ArrowRight: side2, ArrowLeft: -side2, ArrowDown: 7, ArrowUp: -7, Home: -((from2.getDay() - firstDay + 7) % 7), End: 6 - (from2.getDay() - firstDay + 7) % 7 }[event.key];
      const months = { PageDown: event.shiftKey ? 12 : 1, PageUp: event.shiftKey ? -12 : -1 }[event.key];
      if (step === void 0 && months === void 0) return;
      event.preventDefault();
      if (step !== void 0) from2.setDate(from2.getDate() + step);
      else {
        const day = from2.getDate();
        from2.setDate(1);
        from2.setMonth(from2.getMonth() + months);
        from2.setDate(Math.min(day, new Date(from2.getFullYear(), from2.getMonth() + 1, 0).getDate()));
      }
      show2(within2(from2), true);
    });
    on2(input, "keydown", (event) => {
      if (event.key !== "F4" && !(event.key === "ArrowDown" && event.altKey) && event.key !== " ") return;
      event.preventDefault();
      if (!locked(input)) panel.showPopover();
    });
    const state2 = () => {
      button.disabled = locked(input);
    };
    watchState(input, state2, stop.signal);
    const fieldset = input.closest("fieldset");
    if (fieldset) watchState(fieldset, state2, stop.signal);
    state2();
    closeOnLeave(panel, button, stop.signal);
    return () => {
      stop.abort();
      button.remove();
      panel.remove();
      made2.unwrap();
    };
  }
  var iso2, parse3, ownCalendar;
  var init_calendar = __esm({
    "src/js/behaviours/calendar.js"() {
      init_dom();
      init_text();
      init_wrap();
      iso2 = (date2) => `${String(date2.getFullYear()).padStart(4, "0")}-${String(date2.getMonth() + 1).padStart(2, "0")}-${String(date2.getDate()).padStart(2, "0")}`;
      parse3 = (text2) => {
        const match = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text2 || "");
        return match ? new Date(+match[1], +match[2] - 1, +match[3]) : null;
      };
      ownCalendar = () => CSS.supports("selector(::-webkit-calendar-picker-indicator)") && !matchMedia("(pointer: coarse)").matches;
    }
  });

  // src/js/behaviours/carousel.js
  var carousel_exports = {};
  __export(carousel_exports, {
    start: () => start9
  });
  function start9(holder) {
    const strip = holder.querySelector(".wui-slides");
    const slides = strip ? [...strip.children] : [];
    if (slides.length < 2) return;
    const go = (index) => {
      const slide = slides[Math.max(0, Math.min(slides.length - 1, index))];
      strip.scrollBy({ left: slide.getBoundingClientRect().left - strip.getBoundingClientRect().left });
    };
    const step = (icon, label3, by) => h("button", { type: "button", class: `wui-button wui-plain wui-neutral wui-square wui-small wui-icon-${icon}`, "aria-label": label3, on: { click: () => go(at + by) } });
    const dots = slides.map((_, i) => h("button", { type: "button", class: "wui-slide-dot", "aria-label": `${i + 1} / ${slides.length}`, on: { click: () => go(i) } }));
    const bar2 = h("div", { class: "wui-slide-bar" }, step("left", t("back"), -1), dots, step("right", t("forward"), 1));
    let at = 0;
    const visible = /* @__PURE__ */ new Set();
    const seen2 = new IntersectionObserver((entries) => {
      for (const entry2 of entries) entry2.isIntersecting ? visible.add(entry2.target) : visible.delete(entry2.target);
      at = Math.max(0, slides.findIndex((slide) => visible.has(slide)));
      dots.forEach((dot, i) => i === at ? dot.setAttribute("aria-current", "true") : dot.removeAttribute("aria-current"));
    }, { root: strip, threshold: 0.6 });
    slides.forEach((slide) => seen2.observe(slide));
    strip.tabIndex = 0;
    holder.append(bar2);
    return () => {
      seen2.disconnect();
      bar2.remove();
    };
  }
  var init_carousel = __esm({
    "src/js/behaviours/carousel.js"() {
      init_dom();
      init_text();
    }
  });

  // src/js/behaviours/command.js
  var command_exports = {};
  __export(command_exports, {
    start: () => start10
  });
  function start10(dialog) {
    const search = dialog.querySelector("input");
    const list3 = dialog.querySelector("ul");
    if (!search || !list3) return;
    const items2 = [...list3.querySelectorAll("a, button")];
    items2.forEach((item) => {
      item.id ||= id("command");
      item.tabIndex = -1;
      item.setAttribute("role", "option");
      item.parentElement.setAttribute("role", "presentation");
    });
    list3.id ||= id("commands");
    list3.setAttribute("role", "listbox");
    for (const [name, value] of Object.entries({ role: "combobox", "aria-controls": list3.id, "aria-expanded": "true", "aria-autocomplete": "list", autocomplete: "off" })) search.setAttribute(name, value);
    const status2 = h("p", { class: "wui-command-status", role: "status" });
    list3.after(status2);
    let active = null;
    const shown = () => items2.filter((item) => !item.parentElement.hidden);
    const mark2 = (item) => {
      active = item || null;
      items2.forEach((other2) => {
        other2.setAttribute("aria-selected", String(other2 === active));
        other2.classList.toggle("wui-active", other2 === active);
      });
      if (active) search.setAttribute("aria-activedescendant", active.id);
      else search.removeAttribute("aria-activedescendant");
      active?.scrollIntoView({ block: "nearest" });
    };
    const filter = () => {
      const words4 = search.value.toLocaleLowerCase().split(/\s+/).filter(Boolean);
      items2.forEach((item) => {
        item.parentElement.hidden = !words4.every((word3) => item.textContent.toLocaleLowerCase().includes(word3));
      });
      const left = shown();
      status2.textContent = words4.length === 0 ? "" : left.length ? `${left.length} ${t("found")}` : t("nothing");
      mark2(left[0]);
    };
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    on2(search, "input", filter);
    on2(search, "keydown", (event) => {
      const list4 = shown();
      const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (by && list4.length) mark2(list4[(list4.indexOf(active) + by + list4.length) % list4.length]);
      else if (event.key === "Enter") active?.click();
      else return;
      event.preventDefault();
    });
    on2(list3, "click", (event) => event.target.closest('[role="option"]') && dialog.close());
    on2(document, "keydown", (event) => {
      if (event.key?.toLowerCase() !== (dialog.dataset.wuiKey || "k") || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (dialog.open) dialog.close();
      else dialog.showModal();
    });
    on2(dialog, "close", () => {
      search.value = "";
      filter();
    });
    filter();
    return () => {
      stop.abort();
      status2.remove();
    };
  }
  var init_command = __esm({
    "src/js/behaviours/command.js"() {
      init_dom();
      init_text();
    }
  });

  // src/js/behaviours/compare.js
  var compare_exports = {};
  __export(compare_exports, {
    start: () => start11
  });
  function start11(holder) {
    const input = holder.querySelector('input[type="range"]');
    if (!input) return;
    const draw2 = () => holder.style.setProperty("--at", `${input.value}%`);
    const stop = new AbortController();
    input.addEventListener("input", draw2, { signal: stop.signal });
    keepDrawn(holder, input, draw2, stop.signal);
    return () => stop.abort();
  }
  var init_compare = __esm({
    "src/js/behaviours/compare.js"() {
      init_dom();
    }
  });

  // src/js/behaviours/context.js
  var context_exports = {};
  __export(context_exports, {
    start: () => start12
  });
  function start12(element) {
    const menu = document.getElementById(element.dataset.menu);
    if (!menu) return;
    menu.popover = "auto";
    const shared = users.get(menu) || { count: 0, undo: classes(menu, "wui-menu", "wui-context") };
    shared.count++;
    users.set(menu, shared);
    menu.setAttribute("role", "menu");
    const items2 = () => [...menu.querySelectorAll("button:not(:disabled), a[href]")];
    items2().forEach((item) => item.setAttribute("role", "menuitem"));
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    let before2 = null;
    on2(element, "contextmenu", (event) => {
      event.preventDefault();
      before2 = document.activeElement;
      const box = element.getBoundingClientRect();
      const [x, y] = event.clientX || event.clientY ? [event.clientX, event.clientY] : [box.x + 12, box.y + 12];
      if (!menu.matches(":popover-open")) menu.showPopover();
      menu.style.setProperty("left", `${Math.min(x, innerWidth - menu.offsetWidth - 8)}px`);
      menu.style.setProperty("top", `${Math.min(y, innerHeight - menu.offsetHeight - 8)}px`);
      items2()[0]?.focus();
    });
    on2(menu, "keydown", (event) => rove(event, items2()));
    on2(menu, "click", (event) => event.target.closest('[role="menuitem"]') && menu.hidePopover());
    on2(menu, "toggle", (event) => event.newState === "closed" && (menu.contains(document.activeElement) || document.activeElement === document.body) && before2?.focus());
    return () => {
      stop.abort();
      if (--shared.count > 0) return;
      users.delete(menu);
      shared.undo();
    };
  }
  var users;
  var init_context = __esm({
    "src/js/behaviours/context.js"() {
      init_dom();
      init_wrap();
      users = /* @__PURE__ */ new WeakMap();
    }
  });

  // src/js/behaviours/copy.js
  var copy_exports = {};
  __export(copy_exports, {
    start: () => start13
  });
  function start13(element) {
    const click = async (event) => {
      const button = element.localName === "button" ? element : event.target.closest("[data-text]");
      if (!button) return;
      const source = button.dataset.from && document.getElementById(button.dataset.from);
      try {
        await navigator.clipboard.writeText(button.dataset.text ?? (source?.matches("input, textarea, select, output") ? source.value : source?.textContent) ?? "");
        notify(element === button ? t("copied") : `${t("copied")}: ${button.dataset.text}`, { tone: "success", duration: 2500 });
      } catch {
        notify(t("notCopied"), { tone: "warning" });
      }
    };
    element.addEventListener("click", click);
    return () => element.removeEventListener("click", click);
  }
  var init_copy = __esm({
    "src/js/behaviours/copy.js"() {
      init_text();
      init_notify();
    }
  });

  // src/js/behaviours/counter.js
  var counter_exports = {};
  __export(counter_exports, {
    start: () => start14
  });
  function start14(element) {
    const made2 = wrap(element, 'input[type="number"]', "wui-group wui-counter");
    if (!made2) return;
    const holder = made2.box;
    const input = made2.control;
    const next2 = (by) => {
      const old = input.value;
      if (input.step === "any") {
        const value2 = (Number(old) || 0) + by;
        return String(Math.min(input.max === "" ? Infinity : +input.max, Math.max(input.min === "" ? -Infinity : +input.min, value2)));
      }
      input.stepUp(by);
      const value = input.value;
      input.value = old;
      return value;
    };
    const button = (icon, label3, by) => h("button", {
      type: "button",
      class: `wui-button wui-line wui-neutral wui-square wui-icon-${icon}`,
      "aria-label": label3,
      tabindex: "-1",
      // the arrow keys do the same
      on: { click: () => change(input, next2(by)) }
    });
    const [less, more] = [button("minus", t("less"), -1), button("plus", t("plus"), 1)];
    input.before(less);
    input.after(more);
    const limits = () => {
      less.disabled = locked(input) || input.min !== "" && input.value !== "" && +input.value <= +input.min;
      more.disabled = locked(input) || input.max !== "" && +input.value >= +input.max;
    };
    const stop = new AbortController();
    input.addEventListener("input", limits, { signal: stop.signal });
    watchState(input, limits, stop.signal);
    keepDrawn(element, input, limits, stop.signal);
    return () => {
      stop.abort();
      less.remove();
      more.remove();
      made2.unwrap();
    };
  }
  var init_counter = __esm({
    "src/js/behaviours/counter.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/drag.js
  var drag_exports = {};
  __export(drag_exports, {
    start: () => start15
  });
  function takes(list3, item, from2) {
    if (list3 === from2) return true;
    if ((list3.dataset.group || "") !== (from2.dataset.group || "")) return false;
    const kinds = list3.dataset.accepts?.split(" ");
    if (kinds && !kinds.includes(item.dataset.kind || "")) return false;
    return !list3.dataset.max || items(list3).filter((one3) => one3 !== item).length < Number(list3.dataset.max);
  }
  function glide(affected, change2) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return change2();
    const all2 = [...new Set(affected)].flatMap((list3) => [...list3.children]);
    const before2 = new Map(all2.map((one3) => [one3, one3.getBoundingClientRect()]));
    change2();
    for (const [one3, old] of before2) {
      const now = one3.getBoundingClientRect();
      if (now.width && old.width && (Math.abs(now.x - old.x) > 1 || Math.abs(now.y - old.y) > 1)) one3.animate([{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px)` }, { transform: "none" }], { duration: 160, easing: "ease-out" });
    }
  }
  async function post2(address, detail, key) {
    const http = globalThis.WebLogic?.http;
    if (http) return (await http.request(address, { method: "POST", json: detail, key })).data;
    const reply = await fetch(address, { method: "POST", body: JSON.stringify(detail), headers: { "Content-Type": "application/json", Accept: "application/json" } });
    const data2 = await reply.json().catch(() => null);
    if (!reply.ok) throw Object.assign(new Error(data2?.detail || ""), { data: data2 });
    return data2;
  }
  function placeIn(list3, x, y, moving) {
    const others = items(list3).filter((one3) => one3 !== moving);
    const boxes = others.map((one3) => one3.getBoundingClientRect());
    const rows = boxes.some((box, i) => i && Math.abs(box.y - boxes[i - 1].y) < 4);
    const rtl = getComputedStyle(list3).direction === "rtl";
    return others.find((_, i) => {
      const box = boxes[i];
      if (!rows) return y < box.y + box.height / 2;
      return y < box.y || y < box.bottom && (rtl ? x > box.x + box.width / 2 : x < box.x + box.width / 2);
    }) ?? null;
  }
  function byPointer(list3, item, event) {
    const stop = new AbortController();
    const on2 = (target2, type, handler, more = {}) => target2.addEventListener(type, handler, { signal: stop.signal, ...more });
    const finger = event.pointerType !== "mouse";
    const start76 = [event.clientX, event.clientY];
    let [x, y] = start76;
    let pull = null;
    let ghost = null;
    let frame3 = 0;
    let timer2 = finger ? setTimeout(begin2, HOLD) : 0;
    function begin2() {
      if (!item.isConnected || !item.dispatchEvent(new CustomEvent("wui:drag", { bubbles: true, cancelable: true, detail: { id: item.dataset.id, from: listName(list3) } }))) return stop.abort();
      const box = item.getBoundingClientRect();
      ghost = item.cloneNode(true);
      ghost.removeAttribute("id");
      ghost.querySelectorAll("[id], [name]").forEach((one3) => {
        one3.removeAttribute("id");
        one3.removeAttribute("name");
      });
      ghost.querySelectorAll("[data-wui]").forEach((one3) => delete one3.dataset.wui);
      const shell = h(list3.localName, { class: list3.className, "data-ghost": true, popover: "manual", "aria-hidden": "true" }, ghost);
      list3.after(shell);
      shell.showPopover();
      shell.style.setProperty("width", `${box.width}px`);
      ghost = shell;
      ghost.offset = [start76[0] - box.x, start76[1] - box.y];
      pull = new Pull(item, list3);
      navigator.vibrate?.(12);
      follow3();
    }
    function settle() {
      ghost.style.setProperty("transform", `translate(${x - ghost.offset[0]}px, ${y - ghost.offset[1]}px) rotate(1.5deg)`);
      const over = document.elementsFromPoint(x, y).map((one3) => one3.closest?.('[data-wui="drag"]')).find((one3) => one3 && lists.has(one3) && !ghost.contains(one3));
      lists.forEach((one3) => {
        if (one3 !== over) delete one3.dataset.over;
      });
      if (over && takes(over, item, list3)) {
        over.dataset.over = "";
        const parent = item.parentElement;
        pull.put(over, placeIn(over, x, y, item));
        if (parent !== item.parentElement) say2(over.getAttribute("aria-label") || listName(over));
      } else if (pull.over.dataset.zone !== void 0) pull.over = item.parentElement;
    }
    function follow3() {
      if (!pull) return;
      settle();
      const edge = 56;
      const by = y < edge ? y - edge : y > innerHeight - edge ? y - innerHeight + edge : 0;
      if (by) scrollBy(0, by / 4);
      frame3 = requestAnimationFrame(follow3);
    }
    const end2 = (keep2) => {
      clearTimeout(timer2);
      cancelAnimationFrame(frame3);
      stop.abort();
      if (!pull) return;
      if (keep2) settle();
      ghost.remove();
      if (keep2) pull.drop();
      else {
        pull.back();
        pull.finish();
      }
      addEventListener("click", (click) => {
        click.preventDefault();
        click.stopPropagation();
      }, { capture: true, once: true, signal: AbortSignal.timeout(50) });
    };
    on2(window, "pointermove", (move) => {
      if (move.pointerId !== event.pointerId) return;
      [x, y] = [move.clientX, move.clientY];
      if (pull) return;
      const far = Math.hypot(x - start76[0], y - start76[1]);
      if (finger && far > 10) end2(false);
      else if (!finger && far > 5) begin2();
    });
    on2(window, "touchmove", (move) => pull && move.cancelable && move.preventDefault(), { passive: false });
    on2(window, "pointerup", (up) => {
      if (up.pointerId !== event.pointerId) return;
      [x, y] = [up.clientX, up.clientY];
      end2(true);
    });
    on2(window, "pointercancel", () => end2(false));
    on2(window, "keydown", (key) => key.key === "Escape" && end2(false));
    on2(window, "contextmenu", (menu) => finger && menu.preventDefault());
  }
  function byKeys(event, item, list3) {
    if (!keys) {
      if (event.key !== " ") return;
      event.preventDefault();
      if (!item.dispatchEvent(new CustomEvent("wui:drag", { bubbles: true, cancelable: true, detail: { id: item.dataset.id, from: listName(list3) } }))) return;
      keys = new Pull(item, list3);
      say2(`${nameOf2(item)}: ${t("pickedUp")}`);
      return;
    }
    const list_ = item.parentElement;
    const all2 = items(list_);
    const at = all2.indexOf(item);
    const keep2 = keys;
    if (event.key === " " || event.key === "Enter") {
      keys = null;
      keep2.drop();
    } else if (event.key === "Escape") {
      keys = null;
      keep2.back();
      keep2.finish();
      say2(t("putBack"));
    } else if (event.key === "ArrowUp" && at > 0) keep2.put(list_, all2[at - 1]);
    else if (event.key === "ArrowDown" && at < all2.length - 1) keep2.put(list_, all2[at + 1].nextElementSibling);
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const others = [...lists].filter((one3) => one3.dataset.zone === void 0 && takes(one3, item, keep2.from)).sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
      const by = event.key === "ArrowRight" === (getComputedStyle(list_).direction !== "rtl") ? 1 : -1;
      const next2 = others[others.indexOf(list_) + by];
      if (next2) keep2.put(next2, items(next2)[Math.min(at, items(next2).length)] ?? null);
    } else return;
    event.preventDefault();
    item.focus();
    if (keys) say2(`${item.parentElement.getAttribute("aria-label") || listName(item.parentElement)}, ${items(item.parentElement).indexOf(item) + 1} / ${items(item.parentElement).length}`);
  }
  function start15(list3) {
    const undo = classes(list3, "wui-drag");
    lists.add(list3);
    const dress = () => items(list3).forEach((item) => {
      if (list3.dataset.locked !== void 0) {
        if (item.getAttribute("aria-description") === t("dragHelp")) {
          item.removeAttribute("tabindex");
          item.removeAttribute("aria-description");
        }
        return;
      }
      if (!item.hasAttribute("tabindex")) item.tabIndex = 0;
      item.setAttribute("aria-description", t("dragHelp"));
    });
    const stop = new AbortController();
    const on2 = (type, handler) => list3.addEventListener(type, handler, { signal: stop.signal });
    const itemOf = (target2) => items(list3).find((item) => item.contains(target2));
    on2("pointerdown", (event) => {
      const item = itemOf(event.target);
      if (!item || event.button !== 0 || keys || item.dataset.saving !== void 0 || list3.dataset.locked !== void 0) return;
      const { handle } = list3.dataset;
      if (handle ? !event.target.closest(handle) : event.target.closest("button, input, select, textarea, [contenteditable]")) return;
      if (event.pointerType === "mouse" && !handle && event.target.closest("a")) event.preventDefault();
      byPointer(list3, item, event);
    });
    on2("dragstart", (event) => event.preventDefault());
    on2("keydown", (event) => {
      const item = itemOf(event.target);
      if (!item || event.target !== item || list3.dataset.locked !== void 0) return;
      if (item.dataset.saving === void 0) byKeys(event, item, keys?.from || list3);
      else if (event.key === " ") event.preventDefault();
    });
    on2("focusout", (event) => {
      if (!keys || event.target !== keys.item) return;
      setTimeout(() => {
        if (!keys || document.activeElement === keys.item) return;
        const left = keys;
        keys = null;
        left.back();
        left.finish();
      });
    });
    const observer2 = new MutationObserver(dress);
    observer2.observe(list3, { childList: true, attributes: true, attributeFilter: ["data-locked"] });
    dress();
    return () => {
      stop.abort();
      observer2.disconnect();
      lists.delete(list3);
      undo();
    };
  }
  var HOLD, lists, status, items, listName, say2, nameOf2, data, Pull, keys;
  var init_drag = __esm({
    "src/js/behaviours/drag.js"() {
      init_dom();
      init_text();
      init_wrap();
      init_notify();
      HOLD = 250;
      lists = /* @__PURE__ */ new Set();
      status = null;
      items = (list3) => [...list3.children].filter((child3) => child3.dataset.id !== void 0 && child3.dataset.ghost === void 0);
      listName = (list3) => list3.dataset.list ?? list3.id;
      say2 = (text2) => {
        if (!status?.isConnected) document.body.append(status = h("p", { class: "wui-sr", role: "status" }));
        status.textContent = text2;
      };
      nameOf2 = (item) => item.getAttribute("aria-label") || item.textContent.trim().replace(/\s+/g, " ").slice(0, 60);
      data = (item) => {
        try {
          return item.dataset.data ? JSON.parse(item.dataset.data) : null;
        } catch {
          return item.dataset.data;
        }
      };
      Pull = class {
        constructor(item, from2) {
          this.item = item;
          this.from = from2;
          this.next = item.nextSibling;
          this.at = items(from2).indexOf(item);
          this.over = from2;
          this.stay = null;
          item.dataset.moving = "";
          hold(from2, true);
          lists.forEach((list3) => {
            if (list3 !== from2 && takes(list3, item, from2)) list3.dataset.open = "";
          });
        }
        /** Puts the item into list before `before` (null: last). A zone only lights up. */
        put(list3, before2) {
          const { item } = this;
          if (list3.dataset.zone !== void 0 || list3 === this.over && before2 === item || list3 === this.over && before2 === item.nextElementSibling && item.parentElement === list3) {
            this.over = list3;
            return;
          }
          glide([list3, item.parentElement], () => {
            if (this.from.dataset.copy !== void 0 && list3 !== this.from && !this.stay) {
              this.stay = item.cloneNode(true);
              delete this.stay.dataset.moving;
              this.from.insertBefore(this.stay, this.next);
            } else if (list3 === this.from && this.stay) {
              this.stay.remove();
              this.stay = null;
            }
            if (list3.moveBefore && item.isConnected) list3.moveBefore(item, before2);
            else list3.insertBefore(item, before2);
          });
          this.over = list3;
        }
        back() {
          this.stay?.remove();
          this.stay = null;
          glide([this.from, this.item.parentElement].filter(Boolean), () => this.from.insertBefore(this.item, this.next?.parentElement === this.from ? this.next : null));
        }
        finish() {
          delete this.item.dataset.moving;
          lists.forEach((list3) => {
            delete list3.dataset.open;
            delete list3.dataset.over;
          });
          hold(this.from, false);
        }
        async drop() {
          const { item, from: from2, over: to } = this;
          this.finish();
          const zone = to.dataset.zone !== void 0;
          const index = zone ? -1 : items(to).indexOf(item);
          if (to === from2 && index === this.at) return;
          const detail = {
            id: item.dataset.id,
            kind: item.dataset.kind || null,
            data: data(item),
            from: listName(from2),
            to: listName(to),
            index,
            before: zone ? null : items(to)[index + 1]?.dataset.id ?? null,
            order: zone ? [] : items(to).map((one3) => one3.dataset.id),
            copy: from2.dataset.copy !== void 0 && to !== from2
          };
          if (zone) this.back();
          if (!to.dispatchEvent(new CustomEvent("wui:drop", { bubbles: true, cancelable: true, detail: { ...detail, item } }))) return this.back();
          say2(`${nameOf2(item)}: ${to.getAttribute("aria-label") || detail.to}${zone ? "" : `, ${index + 1} / ${detail.order.length}`}`);
          const address = to.dataset.save || from2.dataset.save;
          if (!address) return;
          item.dataset.saving = "";
          try {
            const answer = await post2(address, detail, `drag:${address}`);
            if (answer?.ok === false) throw Object.assign(new Error(answer.message), { data: answer });
            if (answer?.message) notify(answer.message, { tone: "success" });
            if (zone && answer?.remove) item.remove();
          } catch (error) {
            if (error?.name === "AbortError") return;
            this.back();
            notify(error?.problem?.detail || error?.problem?.title || error?.data?.message || t("notMoved"), { tone: "danger" });
          } finally {
            delete item.dataset.saving;
          }
        }
      };
      keys = null;
    }
  });

  // src/js/shared/colors.js
  function stops(text2, min2 = 0, max2 = 100) {
    const words4 = ((Object.hasOwn(NAMED, text2) ? NAMED[text2] : text2) || "").split(/\s+/).filter(Boolean);
    const list3 = words4.map((word3) => {
      const [a, b] = word3.split(":");
      return b === void 0 ? [null, a] : [(Number(a) - min2) / (max2 - min2 || 1), b];
    }).filter(([, colour]) => COLOUR.test(colour));
    return list3.map(([share, colour], i) => [share ?? (list3.length > 1 ? i / (list3.length - 1) : 0), paintColour(colour)]);
  }
  function colourAt(list3, share) {
    if (list3.length === 0) return null;
    const after = list3.findIndex(([at]) => at >= share);
    if (after === 0) return list3[0][1];
    if (after < 0) return list3.at(-1)[1];
    const [[a, from2], [b, to]] = [list3[after - 1], list3[after]];
    return `color-mix(in oklab, ${from2}, ${to} ${Math.round((share - a) / (b - a || 1) * 100)}%)`;
  }
  function read2(element) {
    const control = element.matches("input, select, meter, progress") ? element : element.querySelector(':scope input[type="range"], :scope input[type="number"], :scope > meter, :scope > progress');
    const value = control ? control.value : element.dataset.wuiValue ?? element.dataset.value ?? element.textContent;
    const bound = (name, fallback) => number(element.dataset[name] ?? control?.getAttribute(name) ?? void 0) ?? fallback;
    return { control, value: number(value), min: bound("min", 0), max: bound("max", control?.matches("progress") ? 1 : 100) };
  }
  function paint(element) {
    if (element.dataset.wui === "chart") return;
    const spec = element.dataset.wuiColors;
    if (element.dataset.items) {
      for (const item of element.querySelectorAll(element.dataset.items)) {
        const value2 = number(item.dataset.value ?? item.textContent);
        const [min3, max3] = [number(element.dataset.min) ?? 0, number(element.dataset.max) ?? 100];
        wear(item, spec, value2, min3, max3, false);
      }
      return;
    }
    const { control, value, min: min2, max: max2 } = read2(element);
    wear(control?.closest(BOXES) || element, spec, value, min2, max2, true);
  }
  function wear(target2, spec, value, min2, max2, whole2) {
    const list3 = stops(spec, min2, max2);
    const colour = value === null ? null : colourAt(list3, Math.min(1, Math.max(0, (value - min2) / (max2 - min2 || 1))));
    if (colour === null || list3.length === 0) {
      target2.classList.remove("wui-colored");
      target2.style.removeProperty("--wui-tone");
      return;
    }
    if (!target2.classList.contains("wui-colored")) target2.classList.add("wui-colored");
    if (target2.style.getPropertyValue("--wui-tone") !== colour) target2.style.setProperty("--wui-tone", colour);
    if (!whole2) return;
    const all2 = list3.map(([share, one3]) => `${one3} ${Math.round(share * 100)}%`).join(", ");
    if (target2.style.getPropertyValue("--wui-scale-colors") !== all2) target2.style.setProperty("--wui-scale-colors", all2);
    target2.querySelectorAll(".wui-bars-row > i").forEach((bar2, i, bars) => bar2.style.setProperty("--wui-tone", colourAt(list3, (i + 1) / bars.length)));
  }
  function later(element) {
    if (!element) return;
    waiting2.add(element);
    frame2 ||= (document.hidden ? setTimeout : requestAnimationFrame)(() => {
      frame2 = 0;
      const now = [...waiting2];
      waiting2.clear();
      now.forEach((one3) => one3.isConnected && paint(one3));
    });
  }
  function start16() {
    for (const type of ["input", "change", "wui:refresh"]) {
      document.addEventListener(type, ({ target: target2 }) => {
        later(around(target2));
        within(target2);
      }, true);
    }
    new MutationObserver((changes) => {
      for (const change2 of changes) {
        later(around(change2.target));
        if (change2.type === "childList") change2.addedNodes.forEach((node) => node.nodeType === 1 && (later(around(node)), within(node)));
      }
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["data-wui-colors", "data-value", "data-wui-value", "value", "min", "max", "data-min", "data-max", "data-wui-ready"] });
    within(document);
  }
  var NAMED, COLOUR, BOXES, paintColour, number, frame2, waiting2, around, within;
  var init_colors = __esm({
    "src/js/shared/colors.js"() {
      NAMED = {
        heat: "cold mild warm hot",
        cool: "hot warm mild cold",
        good: "danger warning success",
        load: "success warning danger",
        water: "mist cold deep",
        spectrum: "hot warm sun success cold violet"
      };
      COLOUR = /^(cold|mild|warm|hot|sun|violet|mist|deep|success|warning|danger|info|accent|second|neutral)$/;
      BOXES = ".wui-dial, .wui-fader, .wui-gauge, .wui-level, .wui-knob, .wui-bars, .wui-zones, .wui-mover, .wui-tile, .wui-counter";
      paintColour = (word3) => word3 === "neutral" ? "var(--wui-muted)" : `var(--wui-${word3})`;
      number = (text2) => {
        if (text2 === void 0 || text2 === null || text2 === "") return null;
        const value = typeof text2 === "number" ? text2 : Number(String(text2).replace(/[^\d.,-]/g, "").replace(/,(?=\d{3}\b)/g, "").replace(",", "."));
        return Number.isFinite(value) && /\d/.test(String(text2)) ? value : null;
      };
      frame2 = 0;
      waiting2 = /* @__PURE__ */ new Set();
      around = (node) => (node?.nodeType === 1 ? node : node?.parentElement)?.closest("[data-wui-colors]");
      within = (node) => node.querySelectorAll?.("[data-wui-colors]").forEach(later);
    }
  });

  // src/js/chart/scale.js
  function numbers(low, high, count3) {
    if (!(high - low > Math.max(Math.abs(low), Math.abs(high)) * 1e-9)) [low, high] = low === 0 ? [0, 1] : [Math.min(0, low), Math.max(0, high)];
    const rough = (high - low) / Math.max(1, count3);
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 2.5, 5, 10].find((one3) => one3 * power >= rough * 0.999) * power;
    const from2 = Math.floor(low / step + 1e-9) * step;
    const to = Math.ceil(high / step - 1e-9) * step;
    const marks = [];
    for (let i = 0; from2 + i * step <= to + step / 2; i++) marks.push(Number((from2 + i * step).toPrecision(12)));
    return { marks, low: marks[0], high: marks.at(-1), step };
  }
  function dates(values2, count3) {
    const [low, high] = [values2[0], values2.at(-1)];
    const steps = hasClock(values2) ? STEPS3 : STEPS3.filter((one3) => sizeOf(one3) >= DAY);
    const step = steps.find((one3) => (high - low) / sizeOf(one3) <= count3) || STEPS3.at(-1);
    const [unit2, n] = step;
    const at = new Date(low);
    const marks = [];
    if (unit2 === "year") at.setFullYear(Math.ceil((at.getFullYear() + (at.getMonth() || at.getDate() > 1 ? 1 : 0)) / n) * n, 0, 1);
    else if (unit2 === "month") at.setMonth(Math.ceil((at.getMonth() + (at.getDate() > 1 || at.getHours() ? 1 : 0)) / n) * n, 1);
    else if (unit2 === DAY) {
      if (at.getHours() || at.getMinutes() || at.getSeconds()) at.setDate(at.getDate() + 1);
      if (n >= 7) at.setDate(at.getDate() + (8 - at.getDay()) % 7);
    }
    if (typeof unit2 !== "number" || unit2 === DAY) at.setHours(0, 0, 0, 0);
    else {
      const midnight = new Date(low).setHours(0, 0, 0, 0);
      at.setTime(midnight + Math.ceil((low - midnight) / (unit2 * n)) * unit2 * n);
    }
    for (let guard2 = 0; at <= high && guard2 < 200; guard2++) {
      if (at >= low) marks.push(at.getTime());
      if (unit2 === "year") at.setFullYear(at.getFullYear() + n);
      else if (unit2 === "month") at.setMonth(at.getMonth() + n);
      else if (unit2 === DAY) at.setDate(at.getDate() + n);
      else at.setTime(at.getTime() + unit2 * n);
    }
    const format2 = unit2 === "year" ? { year: "numeric" } : unit2 === "month" ? { month: "short", ...high - low > 330 * DAY && { year: "2-digit" } } : unit2 === DAY ? { day: "numeric", month: "short" } : unit2 === SECOND ? { hour: "2-digit", minute: "2-digit", second: "2-digit" } : high - low >= DAY ? { weekday: "short", hour: "2-digit", minute: "2-digit" } : { hour: "2-digit", minute: "2-digit" };
    const words4 = new Intl.DateTimeFormat(language(), format2);
    return { marks, text: (value) => words4.format(value) };
  }
  function slotDates(values2) {
    const all2 = values2.map((value) => new Date(value));
    const same2 = (part) => all2.every((one3) => one3[part]() === all2[0][part]());
    const year = !same2("getFullYear") && { year: "2-digit" };
    const oneDay = !year && same2("getMonth") && same2("getDate");
    let format2;
    if (hasClock(values2)) {
      const close = values2.length > 1 && (values2.at(-1) - values2[0]) / (values2.length - 1) < MINUTE;
      format2 = { ...!oneDay && { day: "numeric", month: "short", ...year }, hour: "2-digit", minute: "2-digit", ...close && { second: "2-digit" } };
    } else if (all2.some((one3) => one3.getDate() !== 1)) format2 = { day: "numeric", month: "short", ...year };
    else format2 = year && all2.every((one3) => one3.getMonth() === 0) ? { year: "numeric" } : { month: "short", ...year };
    const words4 = new Intl.DateTimeFormat(language(), format2);
    return (value) => words4.format(value);
  }
  function wholeDate(values2) {
    const timed = hasClock(values2);
    const quick = timed && values2.length > 1 && values2.at(-1) - values2[0] < 6 * HOUR;
    const words4 = new Intl.DateTimeFormat(language(), quick ? { hour: "2-digit", minute: "2-digit", second: "2-digit" } : timed ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
    return (value) => words4.format(value);
  }
  function decimals(value) {
    if (Number.isInteger(value)) return 0;
    const [body, power = 0] = String(Number(value.toPrecision(12))).split("e");
    return Math.max(0, (body.split(".")[1] || "").length - power);
  }
  function numberText({ marks, step, tens }, unit2 = "", { years = false } = {}) {
    const largest = largestOf(marks);
    const [short2, exact] = [2, 12].map((digits2) => style({ notation: "compact", maximumFractionDigits: digits2 }));
    let say3;
    if (largest >= 1e4 && marks.every((mark2) => short2(mark2) === exact(mark2))) say3 = short2;
    else if (largest < 1e-4 && largest > 0) say3 = tiny();
    else {
      const digits2 = Math.min(12, decimals(step));
      say3 = style({ minimumFractionDigits: tens ? 0 : digits2, maximumFractionDigits: digits2, useGrouping: !years });
    }
    return (value) => say3(value) + unit2;
  }
  function valueText(values2, unit2 = "", { years = false } = {}) {
    const real = values2.filter(Number.isFinite);
    const largest = largestOf(real);
    const power = (value) => Math.floor(Math.log10(value));
    const spread = real.reduce((a, b) => Math.max(a, b), -Infinity) - real.reduce((a, b) => Math.min(a, b), Infinity);
    const most = spread > largest * 1e-9 ? Math.min(12, Math.max(3, 2 - power(spread))) : 3;
    let digits2 = 0;
    for (const value of real) if ((digits2 = Math.max(digits2, decimals(value))) >= most) break;
    digits2 = Math.min(digits2, most);
    const say3 = style({ maximumFractionDigits: digits2, minimumFractionDigits: digits2, useGrouping: !years });
    const small = tiny();
    const finer = /* @__PURE__ */ new Map();
    return (value) => {
      if (value === null || value === void 0) return "–";
      const size2 = Math.abs(value);
      if (size2 < largest * 1e-12) return say3(0) + unit2;
      const own5 = size2 && size2 < 1 ? Math.min(decimals(value), 2 - power(size2)) : 0;
      if (own5 > 6) return small(value) + unit2;
      if (own5 <= digits2) return say3(value) + unit2;
      if (!finer.has(own5)) finer.set(own5, style({ maximumFractionDigits: own5 }));
      return finer.get(own5)(value) + unit2;
    };
  }
  function logs(values2, { feet = false } = {}) {
    const [least, most] = values2.length ? [values2.reduce((a, b) => Math.min(a, b)), values2.reduce((a, b) => Math.max(a, b))] : [1, 1];
    const power = Math.log10(least);
    let from2 = Math.floor(power + 1e-9);
    if (feet && Math.abs(power - from2) < 1e-9) from2--;
    const to = Math.max(from2 + 1, Math.ceil(Math.log10(most) - 1e-9));
    const marks = Array.from({ length: to - from2 + 1 }, (_, i) => Number((10 ** (from2 + i)).toPrecision(12)));
    return { marks, low: marks[0], high: marks.at(-1), step: marks[0], tens: true };
  }
  var SECOND, MINUTE, HOUR, DAY, STEPS3, sizeOf, hasClock, largestOf, style, tiny, likeYears, xWords;
  var init_scale = __esm({
    "src/js/chart/scale.js"() {
      init_text();
      SECOND = 1e3;
      MINUTE = 60 * SECOND;
      HOUR = 60 * MINUTE;
      DAY = 24 * HOUR;
      STEPS3 = [[SECOND, 1], [SECOND, 5], [SECOND, 15], [SECOND, 30], [MINUTE, 1], [MINUTE, 5], [MINUTE, 15], [MINUTE, 30], [HOUR, 1], [HOUR, 3], [HOUR, 6], [HOUR, 12], [DAY, 1], [DAY, 2], [DAY, 7], [DAY, 14], ["month", 1], ["month", 3], ["month", 6], ["year", 1], ["year", 2], ["year", 5], ["year", 10], ["year", 25], ["year", 100]];
      sizeOf = ([unit2, n]) => (unit2 === "month" ? 30.4 * DAY : unit2 === "year" ? 365.25 * DAY : unit2) * n;
      hasClock = (values2) => values2.some((value) => {
        const d = new Date(value);
        return d.getHours() || d.getMinutes() || d.getSeconds();
      });
      largestOf = (values2) => values2.reduce((most, value) => Math.max(most, Math.abs(value || 0)), 0);
      style = (options) => {
        const words4 = new Intl.NumberFormat(language(), options);
        return (value) => words4.format(value);
      };
      tiny = () => {
        const [say3, zero] = [style({ notation: "scientific", maximumFractionDigits: 4 }), style({})];
        return (value) => value === 0 ? zero(0) : say3(value);
      };
      likeYears = (values2) => values2.length > 0 && values2.every((value) => Number.isInteger(value) && value >= 1e3 && value < 3e3);
      xWords = ({ kind, values: values2 }) => kind === "date" ? wholeDate(values2) : kind === "number" ? valueText(values2, "", { years: likeYears(values2) }) : String;
    }
  });

  // src/js/chart/data.js
  function number2(value, mark2 = ".") {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    let text2 = tight(String(value ?? ""));
    if (text2 === "") return null;
    if (mark2 === "." && /^[+-]?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(text2)) text2 = text2.replaceAll(",", "");
    else if (mark2 === "," && /^[+-]?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(text2)) text2 = text2.replaceAll(".", "").replace(",", ".");
    else if (mark2 !== ".") text2 = text2.replace(",", ".");
    const n = Number(text2);
    return Number.isFinite(n) ? n : null;
  }
  function reader({ rows, mark: mark2 = ".", isCsv, plain: plain2 }) {
    const marks = /* @__PURE__ */ new Map();
    const proof = (keys2) => {
      let [comma, point2] = [false, false];
      for (const row of rows) for (const key of keys2) {
        if (typeof row[key] !== "string") continue;
        const text2 = tight(row[key]);
        comma ||= COMMA.test(text2);
        point2 ||= POINT.test(text2);
      }
      return comma === point2 ? null : comma ? "," : ".";
    };
    const markOf = (key) => {
      if (!marks.has(key)) marks.set(key, proof([key]) || isCsv && proof(Object.keys(rows[0])) || (plain2?.has(key) ? "." : mark2));
      return marks.get(key);
    };
    return (row, key) => typeof row[key] === "string" ? number2(row[key], markOf(key)) : number2(row[key]);
  }
  function complain(rows, key, read6) {
    const texts = rows.map((row2) => row2[key]).filter((one3) => typeof one3 === "string" && one3.trim() !== "");
    if (warned.has(key) || texts.length === 0 || !texts.every((one3) => /^\s*[+\-\u2212]?\d[\d.,\s]*\D{0,4}$/.test(one3))) return;
    const row = rows.find((one3) => typeof one3[key] === "string" && one3[key].trim() !== "" && read6(one3, key) === null);
    if (!row) return;
    warned.add(key);
    console.warn(`wui: the column '${key}' of a chart looks like numbers, but '${row[key]}' cannot be read as one. Send plain numbers, and the unit in data-unit.`);
  }
  function csv(text2) {
    const separator = separatorOf(text2);
    const rows = [[]];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < text2.length; i++) {
      const c = text2[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text2[i + 1] === '"') cell += text2[++i];
        else quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === separator || c === "\n") {
        rows.at(-1).push(cell.trim());
        cell = "";
        if (c === "\n") rows.push([]);
      } else cell += c;
    }
    rows.at(-1).push(cell.trim());
    const [head, ...body] = rows.filter((row) => row.some(Boolean));
    return body.map((row) => Object.fromEntries(head.map((name, i) => [name, row[i] ?? ""])));
  }
  function fromTable(table) {
    const [head, ...body] = [...table.rows];
    const names = head ? [...head.cells].map((cell) => cell.textContent.trim()) : [];
    const plain2 = /* @__PURE__ */ new Set();
    const rows = body.filter((row) => row.closest("tfoot") === null).map((row) => Object.fromEntries([...row.cells].map((cell, i) => {
      if (cell.dataset.value !== void 0) plain2.add(names[i]);
      return [names[i], cell.dataset.value ?? cell.textContent.trim()];
    })));
    return { rows, plain: plain2, mark: commaIn(table.closest("[lang]")?.lang || language()) ? "," : "." };
  }
  function tidyRow(row, place2, type) {
    if (Array.isArray(row)) return inPoints(type) ? { x: row[0], y: row[1], ...row.length > 2 && { size: row[2] } } : Object.fromEntries(row.map((value, i) => [i === 0 ? "x" : `y${i}`, value]));
    return typeof row === "object" && row !== null ? row : { "#": place2, value: row };
  }
  function tidy(raw, type) {
    if (raw instanceof Element) return fromTable(raw);
    if (typeof raw === "string") {
      const separator = separatorOf(raw);
      const comma = commaIn(language());
      return { rows: csv(raw), isCsv: true, mark: separator === ";" ? comma ? "," : ";" : separator === "	" && comma ? "," : "." };
    }
    if (raw && !Array.isArray(raw) && typeof raw === "object") {
      if (Array.isArray(raw.data) || Array.isArray(raw.rows)) raw = Array.isArray(raw.data) ? raw.data : raw.rows;
      else {
        const keys2 = Object.keys(raw).filter((key) => Array.isArray(raw[key]));
        raw = (raw[keys2[0]] || []).map((_, i) => Object.fromEntries(keys2.map((key) => [key, raw[key][i]])));
      }
    }
    if (!Array.isArray(raw)) throw new Error("wui: a chart needs rows, columns, numbers, CSV or a table.");
    return { rows: raw.map((row, i) => tidyRow(row, i + 1, type)) };
  }
  function shape(source, { x, y, names = {}, type } = {}) {
    const { rows } = source;
    const read6 = reader(source);
    const keys2 = keysOf(rows);
    const isNumbers = new Set(numeric(rows, keys2, read6));
    const xKey = x && (keys2.includes(x) || !keys2.length) ? x : keys2.find((key) => !isNumbers.has(key) && rows.some((row) => !isEmpty(row[key]))) ?? keys2[0];
    const yKeys = y?.length ? y : keys2.filter((key) => key !== xKey && rows.some((row) => read6(row, key) !== null));
    for (const key of y?.length ? y : keys2) if (key !== xKey) complain(rows, key, read6);
    const texts = rows.map((row) => row[xKey]);
    const filled = texts.filter((one3) => !isEmpty(one3));
    const kind = filled.length && filled.every(isDate) ? "date" : filled.length && filled.every((one3) => typeof one3 === "number") ? "number" : "name";
    let values2 = texts.map((one3) => kind === "date" ? typeof one3 === "number" ? one3 : one3 instanceof Date ? one3.getTime() : date(one3) : kind === "number" ? one3 : String(one3 ?? ""));
    let series = yKeys.map((key) => ({ key, name: own2(names, key), values: rows.map((row) => read6(row, key)) }));
    if (kind !== "name") {
      const order = values2.map((_, i) => i).filter((i) => Number.isFinite(values2[i])).sort((a, b) => values2[a] - values2[b]);
      values2 = order.map((i) => values2[i]);
      series = series.map((one3) => ({ ...one3, values: order.map((i) => one3.values[i]) }));
    }
    const others = PARTS.has(type) && kind === "name" && values2.length > MOST;
    if (others) {
      const [one3] = series;
      const order = values2.map((_, i) => i).sort((a, b) => (one3.values[b] || 0) - (one3.values[a] || 0));
      const [keep2, rest] = [order.slice(0, MOST - 1), order.slice(MOST - 1)];
      values2 = [...keep2.map((i) => values2[i]), `${t("others")} (${rest.length})`];
      series = series.map((each2) => ({ ...each2, values: [...keep2.map((i) => each2.values[i]), rest.reduce((sum2, i) => sum2 + (each2.values[i] || 0), 0)] }));
    }
    if (series.length > MOST && type !== "heat") {
      const size2 = (one3) => one3.values.reduce((sum2, value) => sum2 + Math.abs(value || 0), 0);
      const large = new Set([...series].sort((a, b) => size2(b) - size2(a)).slice(0, MOST - 1));
      const rest = series.filter((one3) => !large.has(one3));
      series = [...series.filter((one3) => large.has(one3)), { key: "…", name: `${t("others")} (${rest.length})`, rest: true, values: values2.map((_, i) => rest.reduce((sum2, one3) => one3.values[i] === null ? sum2 : (sum2 || 0) + one3.values[i], null)) }];
    }
    return { others: others ? MOST - 1 : void 0, x: { key: xKey, name: own2(names, xKey), kind, values: values2 }, series };
  }
  function special(source, options) {
    const { type } = options;
    const { rows } = source;
    const empty = { data: { x: { name: "", kind: "name", values: [] }, series: [] } };
    if (inPoints(type)) {
      const read6 = reader(source);
      const keys2 = keysOf(rows);
      const numbers_ = numeric(rows, keys2, read6);
      const x = options.x && keys2.includes(options.x) ? options.x : numbers_[0];
      const y = options.y?.[0] || numbers_.find((key) => key !== x);
      const size2 = options.size || (type === "bubble" ? numbers_.find((key) => key !== x && key !== y) : void 0);
      const words4 = keys2.filter((key) => !numbers_.includes(key) && rows.some((row) => !isEmpty(row[key])));
      const group2 = options.group || words4[0];
      const label3 = options.label || words4.find((key) => key !== group2);
      const groups = [...new Set(rows.map((row) => String(row[group2] ?? "")))];
      const names = options.names || {};
      const points = rows.map((row) => {
        const name = group2 ? String(row[group2] ?? "") : y;
        const slot = groups.indexOf(String(row[group2] ?? "")) + 1;
        return { x: read6(row, x), y: read6(row, y), size: size2 ? Math.max(0, read6(row, size2) ?? 0) : void 0, name: own2(names, name), key: name, slot: slot > MOST ? 0 : Math.max(1, slot), label: label3 && String(row[label3] ?? "") };
      }).filter((point2) => point2.x !== null && point2.y !== null);
      const columns = { x: own2(names, x), y: own2(names, y), size: size2 && own2(names, size2), group: group2 && own2(names, group2) };
      return { points, columns, data: { x: { name: columns.x, kind: "number", values: points.map((point2) => point2.x) }, series: [{ key: y, name: columns.y, values: points.map((point2) => point2.y) }] } };
    }
    if (type === "candle") {
      const keys2 = keysOf(rows);
      const [open, high, low, close] = ["open", "high", "low", "close"].map((name) => keys2.find((key) => key.toLowerCase() === name));
      if (!open || !close) return empty;
      const data2 = shape(source, { ...options, y: [open, close, low, high].filter(Boolean) });
      const of = (key) => data2.series.find((one3) => key && one3.key === key)?.values || data2.x.values.map(() => null);
      const [o, c, lo, hi] = [open, close, low, high].map(of);
      data2.series = [{
        key: "close",
        name: options.names?.close || close,
        values: c.map((value, i) => o[i] === null ? null : value),
        from: o,
        high: hi,
        low: lo,
        text: (i, say3) => `${say3(o[i])} → ${say3(c[i])}${lo[i] === null || hi[i] === null ? "" : `  (${say3(lo[i])} – ${say3(hi[i])})`}`
      }];
      return { data: data2 };
    }
    if (type === "histogram") {
      const read6 = reader(source);
      const keys2 = keysOf(rows);
      const key = keys2.includes(options.x) ? options.x : keys2.find((one3) => one3 !== "#" && rows.some((row) => read6(row, one3) !== null));
      const values2 = rows.map((row) => read6(row, key)).filter((value) => value !== null).sort((a, b) => a - b);
      if (values2.length === 0) return empty;
      const [low, high] = [values2[0], values2.at(-1)];
      const spread = values2[Math.floor(values2.length * 0.75)] - values2[Math.floor(values2.length * 0.25)];
      const want = options.bins || Math.min(40, Math.max(5, Math.round((high - low) / (2 * spread / Math.cbrt(values2.length) || 1)) || 1));
      const { marks, step } = numbers(low, high, want);
      const bins = marks.slice(0, -1).map((from2, i) => ({ from: from2, count: values2.filter((value) => value >= from2 && (value < marks[i + 1] || i === marks.length - 2 && value <= marks[i + 1])).length }));
      const say3 = (value) => String(Number(value.toPrecision(8)));
      return { data: { x: { name: options.names?.[key] || key || "", kind: "name", values: bins.map((bin) => `${say3(bin.from)}–${say3(bin.from + step)}`) }, series: [{ key: "count", name: t("count"), values: bins.map((bin) => bin.count) }] } };
    }
    if (type === "waterfall") {
      const data2 = shape(source, options);
      const [one3] = data2.series;
      if (!one3) return { data: data2 };
      const plus = (a, b) => Number((a + b).toPrecision(12));
      let sum2 = 0;
      const from2 = [];
      const values2 = one3.values.map((value) => {
        from2.push(sum2);
        sum2 = plus(sum2, value || 0);
        return value === null ? null : sum2;
      });
      data2.x = { ...data2.x, kind: "name", values: [...data2.x.values.map(xWords(data2.x)), t("total")] };
      const steps = [...one3.values, sum2];
      data2.series = [{
        ...one3,
        from: [...from2, 0],
        values: [...values2, sum2],
        steps,
        slots: [...one3.values.map((value) => value < 0 ? 2 : 1), 0],
        text: (i, say3) => (i < steps.length - 1 && steps[i] > 0 ? "+" : "") + say3(steps[i])
      }];
      return { data: data2 };
    }
    if (type === "range") {
      const pairs2 = rows.map((row) => Object.values(row).some(Array.isArray) ? Object.fromEntries(Object.entries(row).flatMap(([key, value]) => Array.isArray(value) ? [[`${key} `, value[0]], [key, value[1]]] : [[key, value]])) : row);
      const data2 = shape({ ...source, rows: pairs2 }, options);
      const [low, high, ...rest] = data2.series;
      if (!high) return { data: data2 };
      data2.series = [{ ...high, name: options.names?.[high.key] || high.name, from: low.values, values: high.values.map((value, i) => low.values[i] === null ? null : value) }, ...rest];
      return { data: data2 };
    }
    return null;
  }
  var MOST, PARTS, DATE, isDate, COMMA, POINT, tight, commaIn, warned, date, separatorOf, inPoints, isEmpty, keysOf, numeric, own2;
  var init_data = __esm({
    "src/js/chart/data.js"() {
      init_text();
      init_scale();
      MOST = 8;
      PARTS = /* @__PURE__ */ new Set(["pie", "doughnut", "polar", "treemap"]);
      DATE = /^\d{4}-\d\d(-\d\d)?([T ]\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)?)?$/;
      isDate = (one3) => one3 instanceof Date || (typeof one3 === "number" ? one3 > 1e11 : DATE.test(String(one3)));
      COMMA = /^[+-]?(\d{1,3}(\.\d{3})+,\d+|\d{1,3}(\.\d{3}){2,}|0*,\d+|\d{4,},\d+|\d{1,3},(\d{1,2}|\d{4,}))$/;
      POINT = /^[+-]?(\d{1,3}(,\d{3})+\.\d+|\d{1,3}(,\d{3}){2,}|0*\.\d+|\d{4,}\.\d+|\d{1,3}\.(\d{1,2}|\d{4,}))$/;
      tight = (text2) => text2.trim().replace("−", "-").replace(/[\s'\u2019](?=\d{3}\b)/g, "");
      commaIn = (tag) => new Intl.NumberFormat(tag).format(1.5).includes(",");
      warned = /* @__PURE__ */ new Set();
      date = (value) => {
        const text2 = String(value);
        if (/^\d{4}-\d\d$/.test(text2)) return new Date(+text2.slice(0, 4), +text2.slice(5) - 1, 1).getTime();
        if (/^\d{4}-\d\d-\d\d$/.test(text2)) return new Date(+text2.slice(0, 4), +text2.slice(5, 7) - 1, +text2.slice(8)).getTime();
        return new Date(text2.replace(" ", "T")).getTime();
      };
      separatorOf = (text2) => [";", "	", ","].map((one3) => [one3, text2.split("\n", 1)[0].split(one3).length]).sort((a, b) => b[1] - a[1])[0][0];
      inPoints = (type) => type === "scatter" || type === "bubble";
      isEmpty = (value) => value === null || value === void 0 || value === "";
      keysOf = (rows) => {
        const keys2 = /* @__PURE__ */ new Set();
        for (const row of rows) for (const key in row) keys2.add(key);
        return [...keys2];
      };
      numeric = (rows, keys2, read6) => keys2.filter((key) => rows.some((row) => read6(row, key) !== null) && rows.every((row) => isEmpty(row[key]) || read6(row, key) !== null));
      own2 = (names, key) => Object.hasOwn(names, key) && names[key] || key;
    }
  });

  // src/js/chart/shapes.js
  function path(points, curve2) {
    if (curve2 === "steps") return points.reduce((d, [x, y], i) => d + (i ? `H${px((points[i - 1][0] + x) / 2)}V${y}H${x}` : `M${x},${y}`), "");
    if (curve2 !== "round" || points.length < 3) return `M${points.map((point2) => point2.join(",")).join("L")}`;
    const slope = points.map((point2, i) => {
      if (!i || i === points.length - 1) return 0;
      const [a, b] = [points[i - 1], points[i + 1]];
      const [before2, after] = [(point2[1] - a[1]) / (point2[0] - a[0] || 1), (b[1] - point2[1]) / (b[0] - point2[0] || 1)];
      return before2 * after <= 0 ? 0 : 2 * before2 * after / (before2 + after);
    });
    return points.slice(1).reduce((d, [x, y], i) => {
      const [fromX, fromY] = points[i];
      const third = (x - fromX) / 3;
      return `${d}C${px(fromX + third)},${px(fromY + slope[i] * third)} ${px(x - third)},${px(y - slope[i + 1] * third)} ${x},${y}`;
    }, `M${points[0].join(",")}`);
  }
  function bar(across, thick, a, b, round, lying) {
    const r = Math.min(round, thick / 2, Math.abs(b - a));
    const way2 = Math.sign(b - a) || 1;
    const [x1, x2] = [px(across), px(across + thick)];
    if (lying) return `M${a},${x1}H${px(b - way2 * r)}Q${b},${x1} ${b},${px(x1 + r)}V${px(x2 - r)}Q${b},${x2} ${px(b - way2 * r)},${x2}H${a}Z`;
    return `M${x1},${a}V${px(b - way2 * r)}Q${x1},${b} ${px(x1 + r)},${b}H${px(x2 - r)}Q${x2},${b} ${x2},${px(b - way2 * r)}V${a}Z`;
  }
  function slice(cx, cy, inner, outer, a, b) {
    const at = (turn, r) => `${px(cx + r * Math.sin(turn * 2 * Math.PI))},${px(cy - r * Math.cos(turn * 2 * Math.PI))}`;
    if (b - a >= 0.9999) {
      const ring2 = (r, way2) => `M${at(0, r)}A${r},${r} 0 1 ${way2} ${at(0.5, r)}A${r},${r} 0 1 ${way2} ${at(1, r)}`;
      return ring2(outer, 1) + (inner > 0 ? ring2(inner, 0) : "");
    }
    const large = b - a > 0.5 ? 1 : 0;
    return `M${at(a, outer)}A${px(outer)},${px(outer)} 0 ${large} 1 ${at(b, outer)}` + (inner > 0 ? `L${at(b, inner)}A${px(inner)},${px(inner)} 0 ${large} 0 ${at(a, inner)}Z` : `L${px(cx)},${px(cy)}Z`);
  }
  function symbol(kind, x, y, r) {
    const name = typeof kind === "number" ? SHAPES[kind % SHAPES.length] : kind;
    const p = (list3) => svg("path", { d: `M${list3.map(([a, b]) => `${px(x + a * r)},${px(y + b * r)}`).join("L")}Z`, class: "dot" });
    if (name === "square") return p([[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]);
    if (name === "triangle") return p([[0, -1.2], [1.1, 0.8], [-1.1, 0.8]]);
    if (name === "diamond") return p([[0, -1.3], [1.3, 0], [0, 1.3], [-1.3, 0]]);
    if (name === "star") return p(Array.from({ length: 10 }, (_, i) => [Math.sin(i * Math.PI / 5) * (i % 2 ? 0.55 : 1.35), -Math.cos(i * Math.PI / 5) * (i % 2 ? 0.55 : 1.35)]));
    const strokes = { cross: "M-1,-1L1,1M1,-1L-1,1", plus: "M0,-1.2L0,1.2M-1.2,0L1.2,0", line: "M-1.2,0L1.2,0" }[name];
    if (strokes) return svg("path", { d: strokes.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${px(x + a * r)},${px(y + b * r)}`), class: "dot open" });
    return svg("circle", { cx: x, cy: y, r, class: "dot" });
  }
  var px, reduce, SHAPES;
  var init_shapes = __esm({
    "src/js/chart/shapes.js"() {
      init_wrap();
      px = (n) => Number(n.toFixed(1));
      reduce = (values2, pick) => values2.length ? [values2.reduce((a, b) => pick(a, b))] : [0];
      SHAPES = ["circle", "square", "triangle", "diamond", "cross", "star", "plus", "line"];
    }
  });

  // src/js/chart/cartesian.js
  function cartesian(chart, layers) {
    const { width, height, look: look2, options } = chart;
    const { x } = chart.data;
    const shown = chart.shown;
    const live2 = chart.moving(shown);
    const { type, stack, unit: unit2 = "", goals = [], bands = [] } = options;
    const touching = options.touching || type === "histogram";
    const kindOf = (one3) => options.kinds?.[one3.key] || { waterfall: "bar", histogram: "bar", range: "line" }[type] || type;
    const lying = options.lying && shown.every((one3) => isBar(kindOf(one3)));
    const log = options.scale === "log";
    const barred = shown.some((one3) => isBar(kindOf(one3)));
    const candles = shown.some((one3) => kindOf(one3) === "candle");
    const missing = (s, i) => {
      const value2 = shown[s].values[i];
      return value2 === null || log && value2 <= 0;
    };
    const pile = (list3) => {
      const n2 = x.values.length;
      const [up, down2] = [new Array(n2).fill(0), new Array(n2).fill(0)];
      return list3.map((one3, s) => one3.values.map((value2, i) => {
        if (missing(s, i)) return null;
        if (one3.from) return [one3.from[i], value2];
        if (!stack || stack === "bars" && !isBar(kindOf(one3))) return [0, value2];
        const heap = value2 < 0 ? down2 : up;
        const from2 = heap[i];
        heap[i] += value2;
        return [from2, heap[i]];
      }));
    };
    const goalPairs = pile(shown);
    const pairs2 = live2 === shown ? goalPairs : pile(live2);
    const tops = [];
    const feet = type === "area" || barred || stack;
    shown.forEach((one3, s) => goalPairs[s].forEach((pair) => pair && (one3.from || feet ? tops.push(pair[0], pair[1]) : tops.push(pair[1]))));
    for (const one3 of shown) for (const ends2 of [one3.high, one3.low]) ends2?.forEach((value2) => value2 !== null && tops.push(value2));
    for (const goal of goals) tops.push(goal.value);
    let [low, high] = [reduce(tops, Math.min)[0], reduce(tops, Math.max)[0]];
    if (!feet && low >= 0 && low < high * 0.6 && !log && !shown.some((one3) => one3.from)) low = 0;
    if (options.min !== void 0 && !feet) low = Math.min(options.min, reduce(tops, Math.min)[0]);
    if (options.max !== void 0) tops.push(high = Math.max(high, options.max));
    const along = lying ? width : height;
    const scale = log ? logs(tops.filter((v) => v > 0), { feet }) : numbers(low, high, Math.max(2, Math.floor(along / (lying ? 90 : 52))));
    const number5 = numberText(scale, unit2);
    const words4 = chart.xText;
    const wide = (texts) => Math.max(0, ...texts.map((text2) => chart.measure(text2)));
    const left = Math.ceil(lying ? Math.min(width * 0.35, wide(x.values.map(words4))) : wide(scale.marks.map(number5))) + 10;
    const free = lying ? Math.ceil(chart.measure(number5(scale.marks.at(-1))) / 2) + 4 : 14;
    const box = { left: look2.rtl ? free : left, right: width - (look2.rtl ? left : free), top: 12, bottom: height - 26 };
    const sizeX = box.right - box.left;
    const share = log ? (v) => v <= scale.low ? 0 : (Math.log10(v) - Math.log10(scale.low)) / (Math.log10(scale.high) - Math.log10(scale.low)) : (v) => (v - scale.low) / (scale.high - scale.low);
    const value = lying ? (v) => px(look2.rtl ? box.right - share(v) * sizeX : box.left + share(v) * sizeX) : (v) => px(box.bottom - share(v) * (box.bottom - box.top));
    const n = x.values.length;
    const slot = (lying ? box.bottom - box.top : sizeX) / n;
    const [first, last4] = [x.values[0], x.values[n - 1]];
    const inSlots = barred || candles || x.kind === "name" || first === last4;
    const place2 = (i) => {
      const part = inSlots ? (i + 0.5) / n : (x.values[i] - first) / (last4 - first);
      return px(lying ? box.top + part * (box.bottom - box.top) : look2.rtl ? box.right - part * sizeX : box.left + part * sizeX);
    };
    for (const mark2 of scale.marks) {
      const at = value(mark2);
      layers.grid.append(lying ? svg("line", { x1: at, x2: at, y1: box.top, y2: box.bottom, class: mark2 === 0 ? "zero" : "mark" }) : svg("line", { x1: box.left, x2: box.right, y1: at, y2: at, class: mark2 === 0 ? "zero" : "mark" }));
      layers.axis.append(lying ? svg("text", { x: at, y: height - 8, "text-anchor": "middle" }, number5(mark2)) : svg("text", { x: look2.rtl ? box.right + 8 : box.left - 8, y: at, dy: "0.34em", "text-anchor": "end" }, number5(mark2)));
    }
    if (lying) x.values.forEach((one3, i) => layers.axis.append(svg("text", { x: look2.rtl ? box.right + 8 : box.left - 8, y: place2(i), dy: "0.34em", "text-anchor": "end" }, chart.fit(words4(one3), left - 10))));
    else if (x.kind !== "name" && !inSlots) {
      const marks = x.kind === "date" ? dates(x.values, Math.max(2, Math.floor(sizeX / 80))) : numbersAlong(x.values, Math.floor(sizeX / 80));
      for (const mark2 of marks.marks) {
        const part = (mark2 - first) / (last4 - first);
        underneath(chart, layers.axis, look2.rtl ? box.right - part * sizeX : box.left + part * sizeX, marks.text(mark2));
      }
    } else {
      const short2 = x.kind === "date" ? slotDates(x.values) : words4;
      const texts = x.values.map((one3) => chart.fit(short2(one3), Math.max(slot * 0.96, 64)));
      const every2 = Math.max(1, Math.ceil((wide(texts) + 12) / slot));
      texts.forEach((text2, i) => i % every2 === 0 && underneath(chart, layers.axis, place2(i), text2));
    }
    for (const band of bands) {
      const [from2, to] = [band.from ?? scale.low, band.to ?? scale.high].map((v) => Math.min(scale.high, Math.max(scale.low, v)));
      if (from2 >= to) continue;
      const [a, b] = [value(from2), value(to)];
      layers.bands.append(lying ? svg("rect", { x: Math.min(a, b), width: Math.abs(b - a), y: box.top, height: box.bottom - box.top, class: `wui-${band.tone || "success"}` }) : svg("rect", { x: box.left, width: sizeX, y: Math.min(a, b), height: Math.abs(b - a), class: `wui-${band.tone || "success"}` }));
    }
    for (const goal of goals) {
      if (log && goal.value <= 0) continue;
      const at = value(goal.value);
      const text2 = `${goal.name ? `${goal.name} ` : ""}${valueText([goal.value], unit2)(goal.value)}`;
      layers.goals.append(
        lying ? svg("line", { x1: at, x2: at, y1: box.top, y2: box.bottom }) : svg("line", { x1: box.left, x2: box.right, y1: at, y2: at }),
        lying ? svg("text", { x: at + (look2.rtl ? -4 : 4), y: box.top + 9 }, text2) : svg("text", { x: look2.rtl ? box.left : box.right, y: at - 5, "text-anchor": "end" }, text2)
      );
    }
    const order = shown.map((one3, s) => s).sort((a, b) => isBar(kindOf(shown[b])) - isBar(kindOf(shown[a])));
    const lanes = order.filter((s) => isBar(kindOf(shown[s])));
    if (lanes.length) drawBars(layers.marks, lanes.map((s) => shown[s]), lanes.map((s) => pairs2[s]), { place: place2, value, slot, look: look2, lying, stack, touching, chart });
    for (const s of order) {
      const kind = kindOf(shown[s]);
      if (kind === "candle") drawRanges(layers.marks, shown[s], pairs2[s], { place: place2, value, slot, kind });
      else if (!isBar(kind)) drawLine(layers.marks, shown[s], pairs2[s], { place: place2, value, chart, area: kind === "area", stack, box });
    }
    const ends = shown.map((one3, s) => {
      const i = goalPairs[s].findLastIndex(Boolean);
      return i < 0 ? null : { one: one3, x: place2(i), y: value(goalPairs[s][i][1]) };
    }).filter(Boolean);
    if (!barred && !stack) nameEnds(chart, layers.labels, ends, box);
    if (options.animate === "pulse") for (const { one: one3, x: cx, y: cy } of ends) layers.marks.append(svg("circle", { cx, cy, r: 5, class: `pulse wui-c${one3.slot}` }));
    const say3 = chart.words(shown);
    return {
      n,
      box,
      nearest: (px_, py) => {
        const point2 = lying ? py : px_;
        let [a, b] = [0, n - 1];
        const way2 = Math.sign(place2(b) - place2(a)) || 1;
        while (b - a > 1) {
          const middle = a + b >> 1;
          if ((place2(middle) - point2) * way2 < 0) a = middle;
          else b = middle;
        }
        return Math.abs(place2(a) - point2) <= Math.abs(place2(b) - point2) ? a : b;
      },
      anchor: (i) => lying ? { x: box.left + 26, y: place2(i) } : { x: place2(i), y: box.top - 14 },
      hover: (i) => {
        const dots = shown.map((one3, s) => !isBar(kindOf(one3)) && kindOf(one3) !== "candle" && goalPairs[s][i] && svg("circle", { cx: place2(i), cy: value(goalPairs[s][i][1]), r: 5, class: `wui-c${one3.slot}` })).filter(Boolean);
        return [barred ? null : svg("line", { x1: place2(i), x2: place2(i), y1: box.top, y2: box.bottom }), ...dots].filter(Boolean);
      },
      head: (i) => words4(x.values[i]),
      rows: (i) => {
        const rows = shown.map((one3) => ({ slot: one3.slot, name: one3.name, value: one3.values[i], text: chart.said(one3, i, say3) }));
        if (!barred || stack) rows.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
        if (stack && shown.length > 1) rows.push({ total: true, name: t("total"), text: say3(shown.reduce((sum2, one3) => sum2 + (one3.values[i] || 0), 0)) });
        return rows;
      }
    };
  }
  function numbersAlong(values2, count3) {
    const [first, last4] = [values2[0], values2.at(-1)];
    const whole2 = values2.every(Number.isInteger);
    const scale = numbers(first, last4, whole2 ? Math.min(count3, last4 - first) : count3);
    const marks = scale.marks.filter((v) => v >= first && v <= last4 && (!whole2 || Number.isInteger(v)));
    return { marks, text: numberText({ marks, step: whole2 ? 1 : scale.step }, "", { years: likeYears(values2) }) };
  }
  function underneath(chart, layer, x, text2) {
    const { width, height } = chart;
    const half = chart.measure(text2) / 2;
    const near = layer.lastUnder;
    const at = Math.min(width - half - 2, Math.max(half + 2, x));
    if (near !== void 0 && Math.abs(at - near.at) < half + near.half + 8) return;
    layer.lastUnder = { at, half };
    layer.append(svg("text", { x: px(at), y: height - 8, "text-anchor": "middle" }, text2));
  }
  function drawLine(layer, one3, pairs2, { place: place2, value, chart, area, stack, box }) {
    const { options, look: look2 } = chart;
    const curve2 = options.curve || look2.curve;
    const runs = [];
    pairs2.forEach((pair, i) => {
      if (!pair) return;
      if (i && pairs2[i - 1] && runs.length) runs.at(-1).push(i);
      else runs.push([i]);
    });
    const group2 = svg("g", { class: `wui-c${one3.slot}` });
    if (options.gaps === "bridge") runs.slice(1).forEach((run, r) => {
      const [a, b] = [runs[r].at(-1), run[0]];
      group2.append(svg("path", { d: `M${place2(a)},${value(pairs2[a][1])}L${place2(b)},${value(pairs2[b][1])}`, class: "line bridge" }));
    });
    for (const run of runs) {
      const points = run.map((i) => [place2(i), value(pairs2[i][1])]);
      if (points.length > 1) {
        const line2 = path(points, curve2);
        if (area || one3.from) {
          const floor = run.map((i) => [place2(i), value(pairs2[i][0])]).reverse();
          group2.append(svg("path", { d: `${line2}L${floor[0]}${path(floor, curve2).replace(/^M[^A-Z]*/, "")}Z`, class: stack ? "fill solid" : one3.from ? "fill between" : "fill" }));
        }
        group2.append(svg("path", { d: line2, class: options.dashed?.includes(one3.key) ? "line dashed" : "line" }));
      }
      if (points.length === 1 || options.points) for (const [x, y] of points) group2.append(symbol(options.points === true || !options.points ? "circle" : options.points === "each" ? one3.slot - 1 : options.points, x, y, 4.5));
    }
    if (chart.tween && options.animate === "draw") {
      const id2 = `${chart.id}-${one3.slot}`;
      const wide = (box.right - box.left + 8) * chart.progress(0);
      group2.append(svg("clipPath", { id: id2 }, svg("rect", { x: look2.rtl ? box.right + 4 - wide : box.left - 4, y: 0, width: Math.max(0, wide), height: chart.height })));
      group2.setAttribute("clip-path", `url(#${id2})`);
    }
    layer.append(group2);
  }
  function drawRanges(layer, one3, pairs2, { place: place2, value, slot, kind }) {
    const thick = Math.max(3, Math.min(18, slot * 0.6));
    pairs2.forEach((pair, i) => {
      if (!pair) return;
      const x = place2(i);
      const [open, close] = [value(pair[0]), value(pair[1])];
      const rose = pair[1] >= pair[0];
      const group2 = svg("g", { class: `candle wui-c${rose ? 1 : 2}${rose ? "" : " fell"}`, "data-i": i });
      if (kind === "candle" && one3.high && one3.high[i] !== null && one3.low[i] !== null) group2.append(svg("line", { x1: x, x2: x, y1: value(one3.high[i]), y2: value(one3.low[i]) }));
      group2.append(svg("rect", { x: px(x - thick / 2), width: px(thick), y: Math.min(open, close), height: Math.max(1.5, Math.abs(close - open)) }));
      layer.append(group2);
    });
  }
  function drawBars(layer, shown, pairs2, { place: place2, value, slot, look: look2, lying, stack, touching, chart }) {
    const lanes = stack ? 1 : shown.length;
    const thick = touching ? Math.max(1, slot - 1) : Math.max(1, Math.min(lanes === 1 ? 32 : 24, slot * 0.76 / lanes - (lanes > 1 ? 2 : 0)));
    const base = value(chart.options.scale === "log" ? 1e-9 : 0);
    const whole2 = lanes * thick + (lanes - 1) * 2;
    shown.forEach((one3, s) => {
      const group2 = svg("g", { class: `wui-c${one3.slot}` });
      pairs2[s].forEach((pair, i) => {
        if (!pair || pair[0] === pair[1]) return;
        const lane = look2.rtl && !lying ? lanes - 1 - s : s;
        const across = place2(i) - whole2 / 2 + (stack ? 0 : lane * (thick + 2));
        const later2 = stack && shown.some((_, k) => k > s && pairs2[k][i] && Math.sign(pairs2[k][i][1]) === Math.sign(pair[1]));
        const [a, b] = [pair[0] === 0 ? base : value(pair[0]), value(pair[1])];
        const gap = later2 && Math.abs(b - a) > 3 ? 2 : 0;
        const own5 = chart.valueColour(one3.values[i] ?? pair[1], Math.min(0, ...one3.values.filter((v) => v !== null)), Math.max(...one3.values.filter((v) => v !== null)));
        group2.append(svg("path", { d: bar(across, thick, a, b - Math.sign(b - a) * gap, later2 ? 0 : one3.from ? 0 : look2.round, lying), "data-i": i, class: one3.slots ? `wui-c${one3.slots[i]}` : "" }));
        if (own5) group2.lastChild.style.setProperty("fill", own5);
      });
      layer.append(group2);
    });
  }
  function nameEnds(chart, layer, all2, box) {
    const { width, look: look2 } = chart;
    if (all2.length < 2 || chart.shown.length > 4 || width < 520) return;
    const ends = [...all2].sort((a, b) => a.y - b.y);
    if (ends.some((end2, i) => i && end2.y - ends[i - 1].y < 18)) return;
    for (const { one: one3, x, y } of ends) layer.append(svg("text", { x: look2.rtl ? Math.max(x, box.left) + 4 : Math.min(x, box.right) - 4, y: Math.max(y - 9, 11), "text-anchor": "end" }, one3.name));
  }
  var isBar;
  var init_cartesian = __esm({
    "src/js/chart/cartesian.js"() {
      init_text();
      init_wrap();
      init_scale();
      init_shapes();
      isBar = (kind) => kind === "bar";
    }
  });

  // src/js/chart/round.js
  function pie(chart, layers) {
    const { width, height, options, look: look2 } = chart;
    const parts2 = chart.parts;
    const series = chart.data.series;
    const live2 = chart.moving(series);
    const half = options.half;
    const [cx, cy] = [width / 2, half ? height - 14 : height / 2];
    const outer = Math.min(width / 2, half ? height - 24 : height / 2) - 10;
    const hole = options.type === "doughnut" ? 0.58 : 0;
    const ring2 = outer * (1 - hole) / series.length;
    const say3 = valueText(series.flatMap((one3) => one3.values), options.unit);
    const places = [];
    const totals = series.map((one3) => parts2.reduce((sum2, part) => sum2 + Math.max(0, one3.values[part.i] || 0), 0));
    live2.forEach((one3, s) => {
      const sum2 = parts2.reduce((all2, part) => all2 + Math.max(0, one3.values[part.i] || 0), 0);
      const filled = chart.tween?.first ? chart.progress(0) : 1;
      let from2 = half ? -0.25 : 0;
      const [r2, r1] = [outer - s * ring2, outer - (s + 1) * ring2 + (s < series.length - 1 ? 3 : 0)];
      parts2.forEach((part, k) => {
        const value = Math.max(0, one3.values[part.i] || 0);
        const to = from2 + (sum2 ? value / sum2 * (half ? 0.5 : 1) * filled : 0);
        const middle = (from2 + to) / 2;
        if (value > 0 && to > from2) {
          layers.marks.append(svg("path", { d: slice(cx, cy, r1, r2, from2, to), class: `slice wui-c${part.slot}`, "data-i": s * parts2.length + k }));
          const room = (to - from2) * 2 * Math.PI * ((r1 + r2) / 2);
          const text2 = `${Math.round(value / sum2 * 100)}%`;
          if (room > chart.measure(text2) + 14 && r2 - r1 > 22) layers.labels.append(chart.inside(svg("text", { x: px(cx + (r1 + r2) / 2 * (hole || s ? 1 : 1.18) * Math.sin(middle * 2 * Math.PI)), y: px(cy - (r1 + r2) / 2 * (hole || s ? 1 : 1.18) * Math.cos(middle * 2 * Math.PI)), dy: "0.35em", "text-anchor": "middle" }, text2), part.slot));
        }
        places.push({ s, part, value: one3.values[part.i], x: cx + (r1 + r2) / 2 * Math.sin(middle * 2 * Math.PI), y: cy - (r1 + r2) / 2 * Math.cos(middle * 2 * Math.PI), from: from2, to, r1, r2 });
        from2 = to;
      });
    });
    if (hole && series.length === 1) layers.labels.append(svg("text", { x: cx, y: half ? cy - 8 : cy - 2, "text-anchor": "middle", class: "big" }, say3(totals[0])), svg("text", { x: cx, y: half ? cy + 8 : cy + 18, "text-anchor": "middle", class: "small" }, options.middle || t("total")));
    return {
      n: places.length,
      nearest: (x, y) => {
        const [dx, dy] = [x - cx, y - cy];
        const r = Math.hypot(dx, dy);
        let turn = Math.atan2(dx, -dy) / (2 * Math.PI);
        if (!half && turn < 0) turn += 1;
        const hit = places.findIndex((one3) => turn >= one3.from && turn <= one3.to && r >= one3.r1 && r <= one3.r2 + 6);
        return hit < 0 ? null : hit;
      },
      anchor: (i) => places[i],
      hover: () => [],
      head: (i) => series.length > 1 ? series[places[i].s].name : "",
      rows: (i) => [{ slot: places[i].part.slot, name: places[i].part.name, text: `${say3(places[i].value)}  (${totals[places[i].s] ? (Math.max(0, places[i].value) / totals[places[i].s] * 100).toFixed(1) : 0}%)` }]
    };
  }
  function polar(chart, layers) {
    const { width, height, options } = chart;
    const parts2 = chart.parts;
    const [one3] = chart.data.series;
    const [live2] = chart.moving([one3]);
    const [cx, cy, outer] = [width / 2, height / 2, Math.min(width, height) / 2 - 12];
    const scale = numbers(0, reduce(parts2.map((part) => one3.values[part.i] || 0), Math.max)[0], 4);
    const say3 = valueText(one3.values, options.unit);
    const number5 = numberText(scale);
    const places = parts2.map((part, k) => {
      const r = Math.max(0, live2.values[part.i] || 0) / scale.high * outer;
      const [a, b] = [k / parts2.length, (k + 1) / parts2.length];
      if (r > 0) layers.marks.append(svg("path", { d: slice(cx, cy, 0, r, a, b), class: `slice soft wui-c${part.slot}`, "data-i": k }));
      const middle = (a + b) / 2;
      return { part, a, b, x: cx + r * 0.6 * Math.sin(middle * 2 * Math.PI), y: cy - r * 0.6 * Math.cos(middle * 2 * Math.PI) };
    });
    for (const mark2 of scale.marks.slice(1)) {
      layers.grid.append(svg("circle", { cx, cy, r: px(mark2 / scale.high * outer), class: "mark" }));
      layers.labels.append(svg("text", { x: cx, y: px(cy - mark2 / scale.high * outer), dy: "0.34em", "text-anchor": "middle", class: "small" }, number5(mark2)));
    }
    return {
      n: places.length,
      nearest: (x, y) => {
        if (Math.hypot(x - cx, y - cy) > outer + 8) return null;
        const turn = (Math.atan2(x - cx, cy - y) / (2 * Math.PI) + 1) % 1;
        return Math.min(places.length - 1, Math.floor(turn * places.length));
      },
      anchor: (i) => places[i],
      hover: () => [],
      head: () => "",
      rows: (i) => [{ slot: places[i].part.slot, name: places[i].part.name, text: say3(one3.values[places[i].part.i]) }]
    };
  }
  function radar(chart, layers) {
    const { width, height, options, look: look2 } = chart;
    const shown = chart.shown;
    const live2 = chart.moving(shown);
    const names = chart.data.x.values.map(chart.xText);
    const n = names.length;
    const [cx, cy, outer] = [width / 2, height / 2 + 4, Math.min(width / 2 - 70, height / 2 - 26)];
    const scale = numbers(0, reduce(shown.flatMap((one3) => one3.values.map((v) => v || 0)), Math.max)[0], 4);
    const at = (i, value) => {
      const r = value / scale.high * outer;
      return [px(cx + r * Math.sin(i / n * 2 * Math.PI)), px(cy - r * Math.cos(i / n * 2 * Math.PI))];
    };
    const web = (value) => `M${names.map((_, i) => at(i, value).join(",")).join("L")}Z`;
    for (const mark2 of scale.marks.slice(1)) layers.grid.append(svg("path", { d: web(mark2), class: "mark" }));
    const number5 = numberText(scale);
    names.forEach((name, i) => {
      const [x, y] = at(i, scale.high);
      layers.grid.append(svg("line", { x1: cx, y1: cy, x2: x, y2: y, class: "mark" }));
      const side2 = Math.sin(i / n * 2 * Math.PI);
      layers.axis.append(svg("text", { x: px(x + side2 * 8), y: px(y - Math.cos(i / n * 2 * Math.PI) * 10), dy: "0.35em", "text-anchor": Math.abs(side2) < 0.2 ? "middle" : side2 > 0 === !look2.rtl ? "start" : "end" }, chart.fit(name, 96)));
    });
    const every2 = Math.ceil(13 / Math.max(1, outer / (scale.marks.length - 1)));
    scale.marks.forEach((mark2, i) => {
      if (i && i % every2 === 0 && i < scale.marks.length - 1) layers.labels.append(svg("text", { x: cx + (look2.rtl ? -4 : 4), y: at(0, mark2)[1], dy: "0.34em", class: "small" }, number5(mark2)));
    });
    live2.forEach((one3) => {
      const real = one3.values.map((value, i) => [i, value]).filter(([, value]) => value !== null);
      layers.marks.append(svg("g", { class: `wui-c${one3.slot}` }, svg("path", { d: `M${real.map(([i, value]) => at(i, Math.max(0, value)).join(",")).join("L")}Z`, class: options.empty ? "line" : "line web" }), ...real.map(([i, value]) => {
        const [x, y] = at(i, Math.max(0, value));
        return svg("circle", { cx: x, cy: y, r: 3, class: "dot" });
      })));
    });
    const say3 = valueText(shown.flatMap((one3) => one3.values), options.unit);
    return {
      n,
      nearest: (x, y) => Math.hypot(x - cx, y - cy) > outer + 30 ? null : Math.round((Math.atan2(x - cx, cy - y) / (2 * Math.PI) + 1) % 1 * n) % n,
      anchor: (i) => {
        const [x, y] = at(i, scale.high * 0.7);
        return { x, y };
      },
      hover: (i) => {
        const [x, y] = at(i, scale.high);
        return [svg("line", { x1: cx, y1: cy, x2: x, y2: y }), ...shown.filter((one3) => one3.values[i] !== null).map((one3) => {
          const [a, b] = at(i, Math.max(0, one3.values[i]));
          return svg("circle", { cx: a, cy: b, r: 5, class: `wui-c${one3.slot}` });
        })];
      },
      head: (i) => names[i],
      rows: (i) => shown.map((one3) => ({ slot: one3.slot, name: one3.name, text: say3(one3.values[i]) }))
    };
  }
  var init_round = __esm({
    "src/js/chart/round.js"() {
      init_text();
      init_wrap();
      init_scale();
      init_shapes();
    }
  });

  // src/js/chart/special.js
  function scatter(chart, layers) {
    const { width, height, options, look: look2 } = chart;
    const all2 = chart.points.filter((point2) => !chart.off.has(point2.key));
    const xs = numbers(...edges(all2.map((point2) => point2.x)), Math.floor(width / 90));
    const ys = numbers(...edges(all2.map((point2) => point2.y)), Math.floor(height / 52));
    const [sayX, sayY] = [numberText(xs, options.unitX), numberText(ys, options.unit)];
    const left = Math.ceil(Math.max(...ys.marks.map((mark2) => chart.measure(sayY(mark2))))) + 10;
    const box = { left: look2.rtl ? 18 : left, right: width - (look2.rtl ? left : 18), top: 14, bottom: height - 26 };
    const X = (v) => px(look2.rtl ? box.right - (v - xs.low) / (xs.high - xs.low) * (box.right - box.left) : box.left + (v - xs.low) / (xs.high - xs.low) * (box.right - box.left));
    const Y = (v) => px(box.bottom - (v - ys.low) / (ys.high - ys.low) * (box.bottom - box.top));
    for (const mark2 of ys.marks) {
      layers.grid.append(svg("line", { x1: box.left, x2: box.right, y1: Y(mark2), y2: Y(mark2), class: mark2 === 0 ? "zero" : "mark" }));
      layers.axis.append(svg("text", { x: look2.rtl ? box.right + 8 : box.left - 8, y: Y(mark2), dy: "0.34em", "text-anchor": "end" }, sayY(mark2)));
    }
    for (const mark2 of xs.marks) {
      layers.grid.append(svg("line", { x1: X(mark2), x2: X(mark2), y1: box.top, y2: box.bottom, class: mark2 === 0 ? "zero" : "mark" }));
      layers.axis.append(svg("text", { x: X(mark2), y: height - 8, "text-anchor": "middle" }, sayX(mark2)));
    }
    const bubbles = options.type === "bubble";
    const largest = reduce(all2.map((point2) => point2.size || 0), Math.max)[0] || 1;
    const radius = (point2) => bubbles ? Math.max(3, Math.sqrt((point2.size || 0) / largest) * Math.min(34, width / 16)) : 5;
    const order = [...all2].sort((a, b) => (b.size || 0) - (a.size || 0));
    order.forEach((point2, i) => {
      const grown = chart.progress(i / Math.max(1, order.length));
      const group2 = svg("g", { class: `wui-c${point2.slot}${bubbles ? " bubble" : ""}`, "data-i": i });
      group2.append(bubbles ? svg("circle", { cx: X(point2.x), cy: Y(point2.y), r: px(radius(point2) * grown), class: "dot" }) : symbol(options.points === "each" ? point2.slot - 1 : options.points || "circle", X(point2.x), Y(point2.y), radius(point2) * grown));
      layers.marks.append(group2);
    });
    const [wordX, wordY, wordS] = [valueText(all2.map((p) => p.x), options.unitX), valueText(all2.map((p) => p.y), options.unit), valueText(all2.map((p) => p.size))];
    const { x, y, size: size2 } = chart.columns;
    return {
      n: order.length,
      box,
      nearest: (px_, py) => {
        let [best, least] = [null, 34];
        order.forEach((point2, i) => {
          const far = Math.hypot(X(point2.x) - px_, Y(point2.y) - py) - (bubbles ? radius(point2) : 0);
          if (far < least) [best, least] = [i, far];
        });
        return best;
      },
      anchor: (i) => ({ x: X(order[i].x) + radius(order[i]), y: Y(order[i].y) }),
      hover: (i) => [svg("circle", { cx: X(order[i].x), cy: Y(order[i].y), r: radius(order[i]) + 3, class: "ring" })],
      head: (i) => order[i].label || order[i].name || "",
      rows: (i) => [{ slot: order[i].slot, name: x, text: wordX(order[i].x) }, { name: y, text: wordY(order[i].y) }, ...size2 ? [{ name: size2, text: wordS(order[i].size) }] : []]
    };
  }
  function edges(values2) {
    const [low, high] = [reduce(values2, Math.min)[0], reduce(values2, Math.max)[0]];
    const air = (high - low) * 0.04 || 1;
    return [low >= 0 && low < (high - low) * 0.5 ? 0 : low - air, high + air];
  }
  function heat(chart, layers) {
    const { width, height, options, look: look2 } = chart;
    const { x, series } = chart.data;
    const flat = series.flatMap((one3) => one3.values).filter((v) => v !== null);
    const [low, high] = [Math.min(0, reduce(flat, Math.min)[0]), reduce(flat, Math.max)[0]];
    const left = Math.min(width * 0.3, Math.max(...series.map((one3) => chart.measure(one3.name)))) + 10;
    const box = { left: look2.rtl ? 4 : left, right: width - (look2.rtl ? left : 4), top: 4, bottom: height - 26 };
    const [w, tall] = [(box.right - box.left) / x.values.length, (box.bottom - box.top) / series.length];
    const at = (i) => look2.rtl ? box.right - (i + 1) * w : box.left + i * w;
    const say3 = valueText(flat, options.unit);
    const cells = [];
    series.forEach((one3, s) => {
      layers.axis.append(svg("text", { x: look2.rtl ? box.right + 6 : box.left - 6, y: px(box.top + (s + 0.5) * tall), dy: "0.35em", "text-anchor": "end" }, chart.fit(one3.name, left - 10)));
      one3.values.forEach((value, i) => {
        const share = value === null ? null : Math.round(8 + (value - low) / (high - low || 1) * 92);
        const cell = svg("rect", { x: px(at(i) + 1), y: px(box.top + s * tall + 1), width: px(Math.max(1, w - 2)), height: px(Math.max(1, tall - 2)), class: share === null ? "cell none" : "cell", "data-i": cells.length });
        const own5 = chart.valueColour(value, low, high);
        if (own5) cell.style.setProperty("fill", own5);
        else if (share !== null) cell.style.setProperty("--share", `${Math.round(share * chart.progress(i / x.values.length))}%`);
        layers.marks.append(cell);
        if (value !== null && w > chart.measure(say3(value)) + 8 && tall > 20) layers.labels.append(chart.inside(svg("text", { x: px(at(i) + w / 2), y: px(box.top + (s + 0.5) * tall), dy: "0.35em", "text-anchor": "middle" }, say3(value)), 1, share, own5));
        cells.push({ i, one: one3, value, x: at(i) + w / 2, y: box.top + (s + 0.5) * tall });
      });
    });
    const every2 = Math.max(1, Math.ceil((Math.max(...x.values.map((v) => chart.measure(chart.xText(v)))) + 8) / w));
    x.values.forEach((value, i) => i % every2 === 0 && layers.axis.append(svg("text", { x: px(at(i) + w / 2), y: height - 8, "text-anchor": "middle" }, chart.xText(value))));
    return {
      n: cells.length,
      across: x.values.length,
      nearest: (px_, py) => {
        const [i, s] = [Math.floor((look2.rtl ? box.right - px_ : px_ - box.left) / w), Math.floor((py - box.top) / tall)];
        return i < 0 || s < 0 || i >= x.values.length || s >= series.length ? null : s * x.values.length + i;
      },
      anchor: (i) => cells[i],
      hover: (i) => [svg("rect", { x: px(cells[i].x - w / 2), y: px(cells[i].y - tall / 2), width: px(w), height: px(tall), class: "ring" })],
      head: (i) => chart.xText(x.values[cells[i].i]),
      rows: (i) => [{ slot: 1, name: cells[i].one.name, text: say3(cells[i].value) }]
    };
  }
  function treemap(chart, layers) {
    const { width, height, options, look: look2 } = chart;
    const [one3] = chart.data.series;
    const parts2 = chart.parts.map((part) => ({ ...part, value: Math.max(0, one3.values[part.i] || 0) })).filter((part) => part.value > 0).sort((a, b) => b.value - a.value);
    const total = parts2.reduce((sum2, part) => sum2 + part.value, 0);
    const say3 = valueText(one3.values, options.unit);
    let [x, y, w, tall] = [0, 0, width, height];
    let rest = [...parts2];
    let left = total;
    const worst = (row, side2) => {
      const area = row.reduce((sum2, part) => sum2 + part.value, 0) / left * w * tall;
      const deep = area / side2;
      return Math.max(...row.map((part) => {
        const long2 = part.value / left * w * tall / deep;
        return Math.max(long2 / deep, deep / long2);
      }));
    };
    while (rest.length) {
      const side2 = Math.min(w, tall);
      let count3 = 1;
      while (count3 < rest.length && worst(rest.slice(0, count3 + 1), side2) <= worst(rest.slice(0, count3), side2)) count3++;
      const row = rest.splice(0, count3);
      const sum2 = row.reduce((all2, part) => all2 + part.value, 0);
      const deep = sum2 / left * w * tall / side2;
      let along = 0;
      for (const part of row) {
        const long2 = part.value / sum2 * side2;
        Object.assign(part, w >= tall ? { x, y: y + along, w: deep, h: long2 } : { x: x + along, y, w: long2, h: deep });
        along += long2;
      }
      if (w >= tall) [x, w] = [x + deep, w - deep];
      else [y, tall] = [y + deep, tall - deep];
      left -= sum2;
    }
    parts2.forEach((part, k) => {
      const p = chart.progress(k / parts2.length);
      layers.marks.append(svg("rect", { x: px(part.x + 1 + (1 - p) * part.w / 2), y: px(part.y + 1 + (1 - p) * part.h / 2), width: px(Math.max(0, (part.w - 2) * p)), height: px(Math.max(0, (part.h - 2) * p)), class: `slice wui-c${part.slot}`, "data-i": k }));
      if (part.w <= 48 || part.h <= 24) return;
      const x2 = px(look2.rtl ? part.x + part.w - 9 : part.x + 9);
      const text2 = say3(part.value);
      layers.labels.append(chart.inside(svg("text", { x: x2, y: px(part.y + 19) }, chart.fit(part.name, part.w - 18)), part.slot));
      if (part.h > 44 && chart.measure(text2) <= part.w - 18) layers.labels.append(chart.inside(svg("text", { x: x2, y: px(part.y + 36), class: "thin" }, text2), part.slot));
    });
    return {
      n: parts2.length,
      nearest: (px_, py) => {
        const hit = parts2.findIndex((part) => px_ >= part.x && px_ < part.x + part.w && py >= part.y && py < part.y + part.h);
        return hit < 0 ? null : hit;
      },
      anchor: (i) => ({ x: parts2[i].x + parts2[i].w / 2, y: parts2[i].y + parts2[i].h / 2 }),
      hover: () => [],
      head: () => "",
      rows: (i) => [{ slot: parts2[i].slot, name: parts2[i].name, text: `${say3(parts2[i].value)}  (${(parts2[i].value / total * 100).toFixed(1)}%)` }]
    };
  }
  function funnel(chart, layers) {
    const { width, height, options, look: look2 } = chart;
    const [one3] = chart.data.series;
    const [live2] = chart.moving([one3]);
    const parts2 = chart.data.x.values.map((name, i) => ({ name: chart.xText(name), i }));
    const most = reduce(one3.values.map((v) => v || 0), Math.max)[0] || 1;
    const say3 = valueText(one3.values, options.unit);
    const side2 = Math.min(width * 0.35, Math.max(...parts2.map((part) => chart.measure(part.name)))) + 14;
    const room = width - side2 - 70;
    const tall = (height - 8) / parts2.length;
    const centre = look2.rtl ? width - side2 - room / 2 : side2 + room / 2;
    const wide = (i) => Math.max(0, live2.values[i] || 0) / most * room;
    parts2.forEach(({ name, i }) => {
      const [a, b] = [wide(i), i + 1 < parts2.length ? wide(i + 1) : wide(i) * 0.82];
      const [top, foot] = [4 + i * tall, 4 + (i + 1) * tall - 3];
      const shape2 = svg("path", { d: `M${px(centre - a / 2)},${px(top)}H${px(centre + a / 2)}L${px(centre + (a + (b - a) * 0.86) / 2)},${px(foot)}H${px(centre - (a + (b - a) * 0.86) / 2)}Z`, class: "cell", "data-i": i });
      const share = Math.round(100 - i / Math.max(1, parts2.length - 1) * 45);
      shape2.style.setProperty("--share", `${share}%`);
      layers.marks.append(shape2);
      layers.axis.append(svg("text", { x: look2.rtl ? width - side2 + 10 : side2 - 10, y: px((top + foot) / 2), dy: "0.35em", "text-anchor": "end" }, chart.fit(name, side2 - 14)));
      const text2 = say3(one3.values[i]);
      if (a > chart.measure(text2) + 16) layers.labels.append(chart.inside(svg("text", { x: centre, y: px((top + foot) / 2), dy: "0.35em", "text-anchor": "middle" }, text2), 1, share));
      if (i && one3.values[i - 1]) layers.labels.append(svg("text", { x: look2.rtl ? 0 : width, y: px(top), dy: "0.35em", "text-anchor": "end", class: "small" }, `${Math.round(one3.values[i] / one3.values[i - 1] * 100)}%`));
    });
    return {
      n: parts2.length,
      down: true,
      nearest: (_, y) => Math.min(parts2.length - 1, Math.max(0, Math.floor((y - 4) / tall))),
      anchor: (i) => ({ x: centre, y: 4 + (i + 0.5) * tall }),
      hover: () => [],
      head: (i) => parts2[i].name,
      rows: (i) => [{ slot: 1, name: one3.name, text: say3(one3.values[i]) }]
    };
  }
  var init_special = __esm({
    "src/js/chart/special.js"() {
      init_wrap();
      init_scale();
      init_shapes();
    }
  });

  // src/js/chart/chart.js
  function watchThemes(chart) {
    themes ||= new MutationObserver((changes) => {
      for (const one3 of everyone) {
        const other2 = one3.deref();
        if (!other2) everyone.delete(one3);
        else if (changes.some(({ target: target2 }) => target2.contains(other2.figure))) other2.later();
      }
    });
    for (const one3 of everyone) if (!one3.deref()) everyone.delete(one3);
    const me = new WeakRef(chart);
    everyone.add(me);
    for (const one3 of [document.documentElement, chart.figure.closest("[data-wui-theme]"), chart.figure.closest("[data-wui-size]")]) if (one3) themes.observe(one3, { attributes: true, attributeFilter: ["data-wui-theme", "data-wui-scheme", "data-wui-size", "dir"] });
    return () => everyone.delete(me);
  }
  var PAINTERS, IN_PARTS, last2, everyone, themes, Chart;
  var init_chart = __esm({
    "src/js/chart/chart.js"() {
      init_colors();
      init_dom();
      init_text();
      init_wrap();
      init_data();
      init_cartesian();
      init_round();
      init_scale();
      init_shapes();
      init_special();
      PAINTERS = { pie, doughnut: pie, polar, radar, scatter, bubble: scatter, heat, treemap, funnel };
      IN_PARTS = /* @__PURE__ */ new Set(["pie", "doughnut", "polar", "treemap"]);
      last2 = 0;
      everyone = /* @__PURE__ */ new Set();
      themes = null;
      Chart = class {
        constructor(figure2, options) {
          this.figure = figure2;
          this.options = { type: "line", height: 280, ...options };
          this.id = `wui-chart-${++last2}`;
          this.off = /* @__PURE__ */ new Set();
          this.at = null;
          figure2.classList.add("wui-chart");
          this.own = figure2.querySelector("figcaption");
          this.ownFirst = this.own === figure2.firstElementChild;
          this.caption = this.own || h("figcaption", {});
          this.legend = h("div", { class: "wui-chart-legend", role: "group", "aria-label": t("series") });
          this.tableButton = h("button", { type: "button", class: "wui-tool wui-icon-menu", "aria-pressed": "false", "aria-label": t("asTable"), on: { click: () => this.showTable(this.table.hidden) } });
          this.head = h("div", { class: "wui-chart-head" }, this.caption, h("div", { class: "wui-tools" }, this.tableButton));
          this.svg = svg("svg", { "aria-hidden": "true" });
          this.tip = h("div", { class: "wui-chart-tip", hidden: true });
          this.plot = h("div", { class: "wui-chart-plot", tabindex: "0", role: "group", "aria-roledescription": t("chart") }, this.svg, this.tip);
          this.status = h("p", { class: "wui-sr", role: "status" });
          this.table = h("div", { class: "wui-table-wrap wui-chart-table", hidden: true, tabindex: "0", role: "region" });
          figure2.append(this.head, this.legend, this.plot, this.table, this.status);
          this.stop = new AbortController();
          this.listen();
          this.sizes = new ResizeObserver(() => this.later());
          this.sizes.observe(this.plot);
          this.forget = watchThemes(this);
        }
        later() {
          this.frame ||= requestAnimationFrame(() => {
            this.frame = 0;
            if (this.figure.isConnected && !this.tween) this.draw();
          });
        }
        update(raw) {
          const first = !this.data;
          this.before = first ? null : new Map(this.moving(this.data.series).map((one3) => [one3.key, one3.values]));
          this.leave();
          this.source = tidy(raw, this.options.type);
          this.build();
          if (first && !this.seen()) this.whenSeen(() => this.animate(true));
          else this.animate(first);
        }
        /** From the rows to what is drawn; the same way for new data and for one more row. */
        build() {
          const { data: data2, points = null, columns } = special(this.source, this.options) || { data: shape(this.source, this.options) };
          Object.assign(this, { data: data2, points, columns });
          data2.series.forEach((one3, i) => {
            one3.slot ??= one3.rest ? 0 : i + 1;
          });
          this.allParts = data2.x.values.map((name, i) => ({ i, key: `part:${name}`, name: this.xText(name), slot: data2.others === i ? 0 : i % 8 + 1 }));
          const keys2 = new Set(this.groups.map((one3) => one3.key));
          if ([...keys2].every((key) => this.off.has(key))) keys2.forEach((key) => this.off.delete(key));
          if (this.tableButton.hidden) this.status.textContent = "";
          this.tableButton.hidden = false;
          this.names();
          if (!this.table.hidden) this.fillTable();
        }
        /** One more point at the end, and the oldest one out: for values that keep coming. */
        push(row, { keep: keep2 } = {}) {
          this.source ||= tidy([]);
          const { rows } = this.source;
          const place2 = (rows.at(-1)?.["#"] ?? rows.length) + 1;
          this.source = { ...this.source, rows: [...rows, tidyRow(row, place2, this.options.type)].slice(-(keep2 || Math.max(60, rows.length))) };
          this.build();
          this.later();
        }
        // Nobody sees a movement below the edge of the window: it waits until the chart comes into sight.
        seen() {
          const box = this.plot.getBoundingClientRect();
          return box.top < innerHeight && box.bottom > 0;
        }
        whenSeen(run) {
          this.watching?.disconnect();
          this.watching = new IntersectionObserver(([entry2]) => {
            if (!entry2.isIntersecting) return;
            this.watching.disconnect();
            run();
          }, { threshold: 0.15 });
          this.watching.observe(this.plot);
          const { animate } = this.options;
          if (animate === "none" || matchMedia("(prefers-reduced-motion: reduce)").matches) this.draw();
        }
        get shown() {
          return this.data.series.filter((one3) => !this.off.has(one3.key));
        }
        /** What has a name and a colour of its own: groups of points, parts, or series. */
        get groups() {
          return this.points ? [...new Map(this.points.map((point2) => [point2.key, point2])).values()] : IN_PARTS.has(this.options.type) ? this.allParts : this.data.series;
        }
        /** The names of the series, or of the parts, which also switch them off and on. */
        names() {
          const { type, legend } = this.options;
          const { groups } = this;
          this.legend.hidden = groups.length < 2 || legend === "none" || type === "heat" || type === "funnel" || type === "candle";
          this.figure.dataset.legend = legend || "top";
          const line2 = ["line", "radar"].includes(type);
          const now = JSON.stringify([type, this.options.kinds, groups.map((one3) => [one3.key, one3.name, one3.slot, this.off.has(one3.key)])]);
          if (now === this.named) return;
          this.named = now;
          this.legend.replaceChildren(...groups.map((one3) => h("button", {
            type: "button",
            class: `wui-c${one3.slot}`,
            "aria-pressed": String(!this.off.has(one3.key)),
            on: { click: ({ currentTarget }) => {
              if (this.off.has(one3.key)) this.off.delete(one3.key);
              else if (groups.filter((other2) => !this.off.has(other2.key)).length > 1) this.off.add(one3.key);
              this.named = null;
              currentTarget.setAttribute("aria-pressed", String(!this.off.has(one3.key)));
              this.leave();
              this.draw();
            } }
          }, h("i", { "data-kind": line2 || this.options.kinds?.[one3.key] === "line" ? "line" : "box", "aria-hidden": "true" }), one3.name)));
        }
        /** What the theme says, in numbers. */
        style() {
          const css = getComputedStyle(this.plot);
          const of = (name, other2) => css.getPropertyValue(`--wui-chart-${name}`).trim() || other2;
          return { font: `${css.fontWeight} 12px ${css.fontFamily}`, line: parseFloat(of("line", "2")), round: parseFloat(of("round", "4")), curve: of("curve", "straight"), rtl: css.direction === "rtl", colours: [css.colorScheme, css.color, ...["surface", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"].map((name) => css.getPropertyValue(`--wui-${name}`))].join() };
        }
        measure(text2) {
          this.pen ||= document.createElement("canvas").getContext("2d");
          this.pen.font = this.look.font;
          return this.pen.measureText(text2).width;
        }
        // ── Moving ──
        /** Starts a movement from what is on the screen (or from nothing) to the new values. */
        animate(first) {
          const { animate = "grow", duration: duration2 } = this.options;
          cancelAnimationFrame(this.tweening);
          this.tween = null;
          const many = this.data.series.length * this.data.x.values.length;
          if (animate === "none" || many > 1500 || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return this.draw();
          if (!first && !this.before) return this.draw();
          const time = duration2 || (animate === "draw" ? 1400 : animate === "drop" ? 900 : 650);
          const begin2 = performance.now();
          const next2 = (now) => {
            const at = Math.min(1, Math.max(0, (now - begin2) / (time * (animate === "wave" ? 1.8 : 1))));
            this.tween = at < 1 ? { at, first, kind: animate } : null;
            this.draw();
            if (at < 1) this.tweening = requestAnimationFrame(next2);
            else this.before = null;
          };
          next2(begin2);
        }
        /** How far something is, 0 to 1; `share` says how late it starts, for movements that run through the chart. */
        progress(share = 0) {
          if (!this.tween) return 1;
          let { at, kind } = this.tween;
          if (kind === "wave") at = Math.min(1, Math.max(0, at * 1.8 - share * 0.8));
          if (kind === "drop") {
            const n = 7.5625;
            return at < 1 / 2.75 ? n * at * at : at < 2 / 2.75 ? n * (at -= 1.5 / 2.75) * at + 0.75 : at < 2.5 / 2.75 ? n * (at -= 2.25 / 2.75) * at + 0.9375 : n * (at -= 2.625 / 2.75) * at + 0.984375;
          }
          return 1 - (1 - at) ** 3;
        }
        /** The series with their values on the way from the old ones to the new. */
        moving(series) {
          if (!this.tween || this.tween.first && ["draw", "fade"].includes(this.tween.kind)) return series;
          const n = this.data.x.values.length;
          const top = this.tween.kind === "drop" ? Math.max(0, ...series.flatMap((one3) => one3.values.map((v) => v || 0))) * 1.05 : 0;
          return series.map((one3) => {
            const old = this.before?.get(one3.key);
            const way2 = (value, i, from2) => value === null ? null : from2 + (value - from2) * this.progress(i / n);
            return { ...one3, values: one3.values.map((value, i) => way2(value, i, old?.[i] ?? top)), ...one3.from && { from: one3.from.map((value, i) => way2(value, i, value)) } };
          });
        }
        draw() {
          if (!this.data) return;
          const width = this.plot.clientWidth;
          if (!width) return;
          this.width = width;
          this.height = Number(this.options.height);
          this.look = this.style();
          this.svg.setAttribute("viewBox", `0 0 ${width} ${this.height}`);
          this.svg.setAttribute("width", width);
          this.svg.setAttribute("height", this.height);
          if (!this.tween) this.plot.setAttribute("aria-label", this.summary());
          const layers = Object.fromEntries(["bands", "grid", "axis", "marks", "goals", "hover", "labels"].map((name) => [name, svg("g", { class: `wui-chart-${name}` })]));
          const nothing = this.points ? this.points.length === 0 : this.data.x.values.length === 0 || this.shown.every((one3) => one3.values.every((value) => value === null));
          if (nothing) {
            this.svg.replaceChildren(svg("text", { x: width / 2, y: this.height / 2, "text-anchor": "middle", class: "wui-chart-none" }, t("noData")));
            this.geometry = null;
            this.plot.setAttribute("aria-label", `${this.caption.textContent.trim()}. ${t("noData")}`);
            return;
          }
          const paint2 = PAINTERS[this.options.type] || cartesian;
          this.geometry = { ...paint2(this, layers), layer: layers.hover };
          if (this.tween?.kind === "fade") layers.marks.setAttribute("opacity", this.progress());
          this.svg.replaceChildren(...Object.values(layers));
          if (this.at !== null && !this.tween) this.point(Math.min(this.at, this.geometry.n - 1), { quiet: true });
        }
        /** The parts of a round chart that are switched on. */
        get parts() {
          return this.allParts.filter((part) => !this.off.has(part.key));
        }
        get xText() {
          const { x } = this.data;
          if (this.reads?.x !== x) this.reads = { x, say: xWords(x) };
          return this.reads.say;
        }
        /**
         * Dark or light letters on a colour, whichever is read better: a series' own, or `share` per cent of it on the ground, as
         * the cells of a heat map have. Right between the two neither reaches 4.5 to 1; only full black does.
         */
        inside(text2, slot, share = 100, colour = null) {
          this.inks ||= /* @__PURE__ */ new Map();
          const key = `${slot}/${share}/${colour}/${this.look.colours}`;
          if (!this.inks.has(key)) {
            const probe = h("i", { class: `wui-c${slot}` });
            probe.style.setProperty("color", colour || (share < 100 ? `color-mix(in oklab, var(--c) ${share}%, var(--wui-surface))` : "var(--c)"));
            this.plot.append(probe);
            const pen = new OffscreenCanvas(1, 1).getContext("2d");
            pen.fillStyle = getComputedStyle(probe).color;
            pen.fillRect(0, 0, 1, 1);
            probe.remove();
            const [r, g2, b] = [...pen.getImageData(0, 0, 1, 1).data].map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
            const ground = 0.2126 * r + 0.7152 * g2 + 0.0722 * b + 0.05;
            const [light, dark] = [1.05 / ground, ground / 0.0588];
            this.inks.set(key, { name: light > dark ? "light" : "dark", black: Math.max(light, dark) < 4.6 });
          }
          const { name, black } = this.inks.get(key);
          text2.classList.add("inside", black ? "dark" : name);
          if (black) text2.style.setProperty("fill", "#000");
          return text2;
        }
        /** data-wui-colors: the colour of a value between the lowest and highest shown, or null. */
        valueColour(value, low, high) {
          if (!this.options.colors || value === null) return null;
          const [min2, max2] = [this.options.min ?? low, this.options.max ?? high];
          return colourAt(stops(this.options.colors, min2, max2), Math.min(1, Math.max(0, (value - min2) / (max2 - min2 || 1))));
        }
        /** Shortens a name that is too long; the whole one is in the tooltip and the table. */
        fit(text2, room) {
          if (this.measure(text2) <= room) return text2;
          let short2 = text2;
          while (short2.length > 1 && this.measure(`${short2}…`) > room) short2 = short2.slice(0, -1);
          return `${short2.trimEnd()}…`;
        }
        // ── Reading ──
        summary() {
          const { x, series } = this.data;
          const say3 = this.words(series);
          const parts2 = series.slice(0, 4).map((one3) => {
            const real = [...one3.values, ...one3.low || [], ...one3.high || []].filter((value) => value !== null);
            return real.length ? `${one3.name}: ${say3(reduce(real, Math.min)[0])} – ${say3(reduce(real, Math.max)[0])}` : one3.name;
          });
          return `${this.caption.textContent.trim()}. ${x.values.length && !this.points ? `${this.xText(x.values[0])} – ${this.xText(x.values.at(-1))}. ` : ""}${parts2.join(". ")}. ${t("chartHelp")}`;
        }
        /** The words for all numbers of these series, with the decimals they need together. */
        words(series) {
          return valueText(series.flatMap((one3) => [one3.values, one3.from, one3.low, one3.high, one3.steps].filter(Boolean).flat()), this.options.unit);
        }
        /** What is said of one value, the same in the tooltip and in the table. */
        said(one3, i, say3) {
          if (one3.values[i] === null) return say3(null);
          return one3.text ? one3.text(i, say3) : one3.from ? `${say3(one3.from[i])} – ${say3(one3.values[i])}` : say3(one3.values[i]);
        }
        /** Shows what is at place i, for the pointer and for the keys. */
        point(i, { quiet = false } = {}) {
          const g2 = this.geometry;
          if (!g2 || i === null) return;
          this.at = i;
          g2.layer.replaceChildren(...g2.hover(i));
          this.svg.querySelectorAll("[data-i]").forEach((one3) => one3.classList.toggle("there", Number(one3.dataset.i) === i));
          const head = g2.head(i);
          const rows = g2.rows(i);
          this.tip.replaceChildren(...[head && h("p", {}, head), h("ul", {}, rows.map((row) => h("li", { class: row.total ? "total" : null }, h("i", { class: row.slot === void 0 ? null : `wui-c${row.slot}` }), h("strong", {}, row.text), h("span", {}, row.name))))].filter(Boolean));
          this.tip.hidden = false;
          const { x, y } = g2.anchor(i);
          const [w, tall, room] = [this.tip.offsetWidth, this.tip.offsetHeight, this.plot.clientWidth];
          this.tip.style.setProperty("left", `${Math.max(0, Math.min(room - w, x + 14 + w > room ? x - w - 14 : x + 14))}px`);
          this.tip.style.setProperty("top", `${Math.min(Math.max(0, y + 14), Math.max(0, this.height - tall))}px`);
          if (!quiet) this.figure.dispatchEvent(new CustomEvent("wui:point", { bubbles: true, detail: { index: i, name: head, rows: rows.map(({ name, text: text2, value }) => ({ name, text: text2, value })) } }));
        }
        leave() {
          this.at = null;
          this.tip.hidden = true;
          this.geometry?.layer.replaceChildren();
          this.svg.querySelectorAll(".there").forEach((one3) => one3.classList.remove("there"));
        }
        listen() {
          const on2 = (type, handler) => this.plot.addEventListener(type, handler, { signal: this.stop.signal });
          const nearest = (event) => {
            if (!this.geometry || this.tween) return null;
            const frame3 = this.svg.getBoundingClientRect();
            return this.geometry.nearest(event.clientX - frame3.x, event.clientY - frame3.y);
          };
          on2("pointermove", (event) => {
            const i = nearest(event);
            if (i === null) this.at !== null && document.activeElement !== this.plot && this.leave();
            else if (i !== this.at) this.point(i);
          });
          on2("pointerdown", (event) => {
            const i = nearest(event);
            if (i !== null) this.point(i);
          });
          on2("pointerleave", (event) => event.pointerType === "mouse" && document.activeElement !== this.plot && this.leave());
          on2("blur", () => this.leave());
          on2("keydown", (event) => {
            const g2 = this.geometry;
            if (!g2) return;
            const rtl = this.look.rtl ? -1 : 1;
            const row = g2.across || 1;
            const page = Math.max(1, Math.round(g2.n / 10));
            const by = { ArrowRight: rtl, ArrowLeft: -rtl, ArrowDown: row, ArrowUp: -row, PageDown: page, PageUp: -page }[event.key];
            if (event.key === "Escape" && this.at !== null) return this.leave();
            const to = event.key === "Home" ? 0 : event.key === "End" ? g2.n - 1 : by ? (this.at ?? (by > 0 ? -1 : g2.n)) + by : null;
            if (to === null) return;
            event.preventDefault();
            this.point(Math.min(g2.n - 1, Math.max(0, to)));
            this.status.textContent = [g2.head(this.at), ...g2.rows(this.at).map((one3) => `${one3.name} ${one3.text}`)].filter(Boolean).join(", ");
          });
        }
        // ── The same as a table ──
        showTable(on2) {
          if (on2 && !this.data) return;
          this.table.hidden = !on2;
          this.plot.hidden = on2;
          this.tableButton.setAttribute("aria-pressed", String(on2));
          this.tableButton.setAttribute("aria-label", t(on2 ? "asChart" : "asTable"));
          this.tableButton.classList.toggle("wui-icon-menu", !on2);
          this.tableButton.classList.toggle("wui-icon-chart", on2);
          if (on2) this.fillTable();
          else this.later();
        }
        fillTable() {
          if (!this.data) return;
          const { x, series } = this.data;
          const say3 = this.words(series);
          const cell = (text2, number5 = true) => h("td", { class: number5 ? "wui-end wui-number" : null }, text2);
          const [head, rows] = this.points ? [[this.columns.group, this.columns.x, this.columns.y, this.columns.size].filter(Boolean), this.points.map((point2) => [this.columns.group && cell(point2.name, false), cell(String(point2.x)), cell(String(point2.y)), this.columns.size && cell(String(point2.size))].filter(Boolean))] : [[x.name, ...series.map((one3) => one3.name)], x.values.map((value, i) => [h("th", { scope: "row" }, this.xText(value)), ...series.map((one3) => cell(this.said(one3, i, say3)))])];
          this.table.setAttribute("aria-label", this.caption.textContent.trim());
          this.table.replaceChildren(h("table", { class: "wui-table" }, h("thead", {}, h("tr", {}, head.map((text2, i) => h("th", { scope: "col", class: i ? "wui-end" : null }, text2)))), h("tbody", {}, rows.map((row) => h("tr", {}, row)))));
        }
        busy(on2) {
          this.figure.toggleAttribute("data-wui-busy", on2);
          this.plot.setAttribute("aria-busy", String(on2));
        }
        problem(text2) {
          cancelAnimationFrame(this.tweening);
          this.watching?.disconnect();
          this.leave();
          this.showTable(false);
          Object.assign(this, { data: null, source: null, geometry: null, tween: null, before: null });
          this.legend.hidden = true;
          this.tableButton.hidden = true;
          const { width, rtl } = { width: this.plot.clientWidth, rtl: getComputedStyle(this.plot).direction === "rtl" };
          this.svg.replaceChildren(svg("text", { x: rtl ? width - 12 : 12, y: 24, class: "wui-chart-none" }, text2));
          this.plot.setAttribute("aria-label", `${this.caption.textContent.trim()}. ${text2}`);
          this.status.textContent = text2;
        }
        destroy() {
          this.stop.abort();
          this.sizes.disconnect();
          this.watching?.disconnect();
          this.forget();
          cancelAnimationFrame(this.tweening);
          cancelAnimationFrame(this.frame);
          if (this.own) this.figure[this.ownFirst ? "prepend" : "append"](this.own);
          for (const one3 of [this.head, this.legend, this.plot, this.table, this.status]) one3.remove();
          this.figure.classList.remove("wui-chart");
        }
      };
    }
  });

  // src/js/behaviours/chart.js
  var chart_exports = {};
  __export(chart_exports, {
    make: () => make,
    start: () => start17
  });
  function read3({ dataset: d }) {
    const options = { type: d.type || "line", stack: "stack" in d, lying: "lying" in d };
    if (d.stack === "bars") options.stack = "bars";
    if (d.kinds) options.kinds = Object.fromEntries(list(d.kinds).map(split));
    for (const name of ["curve", "gaps", "scale", "animate", "legend", "group", "size", "label", "middle"]) if (d[name]) options[name] = d[name];
    for (const name of ["min", "max", "bins", "duration"]) if (d[name]) options[name] = Number(d[name]);
    if (d.wuiColors) options.colors = d.wuiColors;
    if ("points" in d) options.points = d.points || true;
    if (d.dashed) options.dashed = list(d.dashed);
    if ("half" in d) options.half = true;
    if ("empty" in d) options.empty = true;
    if (d.unitX) options.unitX = d.unitX;
    if (d.x) options.x = d.x;
    else if (d.live) options.x = options.type === "histogram" ? list(d.live)[0] : "time";
    if (d.y) options.y = list(d.y);
    if (d.names) options.names = Object.fromEntries(list(d.names).map(split));
    if (d.unit) options.unit = d.unit;
    if (d.height) options.height = Number(d.height);
    if (d.goal) options.goals = d.goal.split(";").map(split).map(([value, name]) => ({ value: Number(value), name }));
    if (d.bands) options.bands = list(d.bands).map((one3) => /^(-?[\d.]*)-(-?[\d.]*):?(.*)$/.exec(one3)).filter(Boolean).map(([, from2, to, tone2]) => ({ from: from2 === "" ? void 0 : Number(from2), to: to === "" ? void 0 : Number(to), tone: tone2 }));
    return options;
  }
  function nextPlace(chart, name = "time") {
    const key = chart.data?.x.key;
    const before2 = chart.source?.rows.at(-1)?.[key];
    if (before2 === void 0 || before2 === null || key === void 0) return { [name]: Date.now() };
    return { [key]: isDate(before2) ? Date.now() : typeof before2 === "number" ? before2 + 1 : (/* @__PURE__ */ new Date()).toLocaleTimeString(language()) };
  }
  async function fetchData(address, signal) {
    const url = new URL(address, document.baseURI);
    const answer = await fetch(url, { signal, headers: { Accept: "application/json, text/csv" } });
    if (!answer.ok) throw new Error(String(answer.status));
    return (answer.headers.get("Content-Type") || "").includes("json") ? answer.json() : answer.text();
  }
  function start17(element) {
    const before2 = frames.get(element);
    const back = before2?.contains(element);
    const own5 = back ? before2 : element.localName === "table" ? h("figure", {}, element.caption && h("figcaption", {}, element.caption.textContent)) : null;
    const figure2 = own5 || element;
    const table = own5 ? element : element.querySelector("table");
    const inside = element.querySelector('script[type="application/json"]');
    if (own5 && !back) element.replaceWith(own5);
    if (own5) frames.set(element, own5);
    const chart = new Chart(figure2, read3(element));
    charts.set(element, chart);
    if (table) table.hidden = true;
    if (own5) own5.append(element);
    const stop = new AbortController();
    let latest = null;
    const load2 = async () => {
      latest?.abort();
      const mine = latest = new AbortController();
      try {
        if (table) chart.update(table);
        else if (inside) chart.update(JSON.parse(inside.textContent));
        else if (element.dataset.src) {
          chart.busy(true);
          const data2 = await fetchData(element.dataset.src, mine.signal);
          if (!mine.signal.aborted) chart.update(data2);
        }
      } catch (error) {
        if (mine.signal.aborted) return;
        console.warn("wui: the chart has no data.", error);
        chart.problem(t("noChart"));
      } finally {
        if (mine === latest) chart.busy(false);
      }
    };
    stop.signal.addEventListener("abort", () => latest?.abort());
    load2();
    element.addEventListener("wui:refresh", load2, { signal: stop.signal });
    const changed3 = new MutationObserver(() => {
      Object.assign(chart.options, read3(element));
      load2();
    });
    if (element.dataset.live) {
      const names = list(element.dataset.live);
      const offs = names.map((name) => on(name, () => {
        chart.waits ||= setTimeout(() => {
          chart.waits = 0;
          if (stop.signal.aborted) return;
          chart.push({ ...nextPlace(chart, element.dataset.x), ...Object.fromEntries(names.map((one3) => [one3, get(one3) ?? null])) }, { keep: Number(element.dataset.keep) || void 0 });
        });
      }));
      stop.signal.addEventListener("abort", () => offs.forEach((off2) => off2()));
    }
    changed3.observe(element, { attributes: true, attributeFilter: ["data-src", "data-type", "data-stack", "data-lying", "data-x", "data-y", "data-goal", "data-bands", "data-unit", "data-wui-colors"] });
    return () => {
      stop.abort();
      changed3.disconnect();
      chart.destroy();
      charts.delete(element);
      if (table) table.hidden = false;
      if (own5?.parentNode) own5.replaceWith(element);
    };
  }
  function make(element, { data: data2, ...options } = {}) {
    let chart = charts.get(element);
    if (!chart || chart.stop.signal.aborted) charts.set(element, chart = new Chart(element, options));
    else Object.assign(chart.options, options);
    if (data2 !== void 0) chart.update(data2);
    return chart;
  }
  var charts, frames, list, split;
  var init_chart2 = __esm({
    "src/js/behaviours/chart.js"() {
      init_dom();
      init_live();
      init_text();
      init_chart();
      init_data();
      charts = /* @__PURE__ */ new WeakMap();
      frames = /* @__PURE__ */ new WeakMap();
      list = (text2) => (text2 || "").split(text2?.includes(";") ? ";" : " ").map((one3) => one3.trim()).filter(Boolean);
      split = (one3) => /^([^:]*):?(.*)$/s.exec(one3).slice(1).map((part) => part.trim());
    }
  });

  // src/js/behaviours/dial.js
  var dial_exports = {};
  __export(dial_exports, {
    start: () => start18
  });
  function start18(element) {
    const made2 = wrap(element, 'input[type="range"]', "wui-dial");
    if (!made2) return;
    const { box, control: input } = made2;
    const hue = element.dataset.wui === "hue";
    const sweep = hue ? 360 : 270;
    box.classList.toggle("wui-dial-hue", hue);
    const low = () => Number(input.min || 0);
    const high = () => Number(input.max || 100);
    const share = (value) => Math.min(1, Math.max(0, (value - low()) / (high() - low() || 1)));
    const degrees = (value) => hue ? share(value) * 360 : share(value) * sweep - sweep / 2;
    const track = hue ? svg("circle", { cx: 50, cy: 50, r: 42, class: "wui-dial-track" }) : arc(sweep, 42, "wui-dial-track");
    const fill3 = arc(hue ? 1 : sweep, 42, "wui-dial-fill");
    const now = svg("circle", { r: 2, class: "wui-dial-now" });
    const knob = svg("circle", { r: 6.5, class: "wui-dial-knob" });
    const ring2 = svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }, track, fill3, now, knob);
    const number5 = h("strong", {});
    const button = (icon, label3, by) => h("button", { type: "button", tabindex: "-1", class: `wui-button wui-plain wui-neutral wui-square wui-small wui-icon-${icon}`, "aria-label": `${label3}: ${nameOf(input)}`, on: { click: () => move(by) } });
    const buttons = hue ? [] : [h("span", { class: "wui-dial-steps" }, button("minus", t("less"), -1), button("plus", t("plus"), 1))];
    const middle = h("div", { class: "wui-dial-middle" }, h("small", { "aria-hidden": "true" }, nameOf(input)), h("span", { "aria-hidden": "true" }, number5), buttons);
    box.append(ring2, middle);
    const tell = (type) => input.dispatchEvent(new Event(type, { bubbles: true }));
    function move(by) {
      const old = input.value;
      input.stepUp(by);
      if (input.value === old) return;
      tell("input");
      tell("change");
    }
    function draw2() {
      const value = Number(input.value);
      const [x, y] = point(degrees(value), 42);
      knob.setAttribute("cx", x);
      knob.setAttribute("cy", y);
      if (hue) box.style.setProperty("--hue", String(value));
      else fillArc(fill3, share(value));
      const measured2 = input.dataset.now;
      now.toggleAttribute("hidden", measured2 === void 0 || measured2 === "");
      if (measured2) {
        const [a, b] = point(degrees(Number(measured2)), 33);
        now.setAttribute("cx", a);
        now.setAttribute("cy", b);
      }
      const digits2 = (input.step.split(".")[1] || "").length;
      number5.textContent = hue ? "" : value.toLocaleString(language(), { minimumFractionDigits: digits2 }) + (input.dataset.unit || "");
      input.setAttribute("aria-valuetext", hue ? `${Math.round(value)}°` : number5.textContent);
      box.toggleAttribute("data-off", locked(input));
      buttons[0]?.querySelectorAll("button").forEach((one3) => {
        one3.disabled = locked(input);
      });
    }
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    let before2 = "";
    function turn(event) {
      const at = ring2.getBoundingClientRect();
      const angle = Math.atan2(event.clientX - at.x - at.width / 2, -(event.clientY - at.y - at.height / 2)) * 180 / Math.PI;
      let next2 = hue ? (angle + 360) % 360 / 360 : Math.min(1, Math.max(0, (angle + sweep / 2) / sweep));
      if (!hue && box.dataset.wuiBusy !== void 0 && Math.abs(next2 - share(input.value)) > 0.5) next2 = Math.round(share(input.value));
      const old = input.value;
      input.value = String(low() + next2 * (high() - low()));
      if (input.value !== old) tell("input");
    }
    on2(ring2, "pointerdown", (event) => {
      if (event.button !== 0 || locked(input)) return;
      const at = ring2.getBoundingClientRect();
      if (Math.hypot(event.clientX - at.x - at.width / 2, event.clientY - at.y - at.height / 2) < at.width * 0.3) return;
      event.preventDefault();
      input.focus({ preventScroll: true });
      before2 = input.value;
      ring2.setPointerCapture(event.pointerId);
      turn(event);
      hold(box, true);
    });
    on2(ring2, "pointermove", (event) => ring2.hasPointerCapture(event.pointerId) && turn(event));
    on2(ring2, "lostpointercapture", () => {
      if (input.value !== before2) tell("change");
      hold(box, false);
    });
    on2(input, "input", draw2);
    watchState(input, draw2, stop.signal);
    const measured = new MutationObserver(draw2);
    measured.observe(input, { attributes: true, attributeFilter: ["data-now", "data-unit"] });
    keepDrawn(element, input, draw2, stop.signal);
    return () => {
      stop.abort();
      measured.disconnect();
      ring2.remove();
      middle.remove();
      made2.unwrap();
    };
  }
  var init_dial = __esm({
    "src/js/behaviours/dial.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/shared/menudata.js
  function entry({ text: text2 = "", href, icon, current, badge: badge2, src, items: items2, value, divider, heading }) {
    if (divider) return h("li", {}, h("hr"));
    if (heading) return h("li", {}, h("strong", {}, String(heading)), Array.isArray(items2) && h("ul", {}, build(items2)));
    const attributes2 = { class: icon && /^[a-z]+$/.test(icon) ? `wui-icon-${icon}` : null, "aria-current": current ? "page" : null, "data-src": src, "data-value": value };
    const inside = [String(text2), badge2 !== void 0 && h("span", { class: "wui-badge" }, String(badge2))];
    const own5 = href && safe2(href) ? h("a", { ...attributes2, href }, inside) : items2 || src ? h("span", attributes2, inside) : h("button", { type: "button", ...attributes2 }, inside);
    return h("li", {}, own5, Array.isArray(items2) && h("ul", {}, build(items2)));
  }
  function prepare(list3) {
    for (const item of list3.children) {
      const custom = item.querySelector(":scope > [data-panel]");
      if (custom && !item.querySelector(":scope > div")) item.append(h("div", { "data-src": custom.dataset.panel }));
      const own5 = item.querySelector(":scope > [data-src]:not(div)");
      if (own5 && !item.querySelector(":scope > ul")) item.append(h("ul", { "data-src": own5.dataset.src }));
    }
  }
  async function fill(list3, then, retry = () => fill(list3, then)) {
    if (!list3.dataset.src || list3.getAttribute("aria-busy") === "true") return false;
    const address = list3.dataset.src;
    const keep2 = [...list3.querySelectorAll(":scope > .wui-menu-back")];
    list3.setAttribute("aria-busy", "true");
    list3.replaceChildren(...keep2, h("li", { class: "wui-menu-wait" }, h("span", { class: "wui-spinner", role: "status", "aria-label": t("loading") })));
    try {
      const data2 = await askServer(address, {});
      const items2 = Array.isArray(data2) ? data2 : data2?.items;
      if (!Array.isArray(items2)) throw new Error("wui: a menu level is a list of entries.");
      const made2 = build(items2);
      delete list3.dataset.src;
      list3.replaceChildren(...keep2, ...made2.length ? made2 : [h("li", { class: "wui-menu-wait" }, t("nothing"))]);
      then(list3);
      return true;
    } catch {
      list3.replaceChildren(...keep2, h("li", { class: "wui-menu-wait" }, h("button", { type: "button", on: { click: (event) => {
        event.stopPropagation();
        retry();
      } } }, `${t("notLoaded")} ${t("again")}`)));
      return false;
    } finally {
      list3.removeAttribute("aria-busy");
    }
  }
  function card({ title = "", text: text2, image, href, badge: badge2, date: date2 }) {
    const inside = [image && picture(image), h("span", {}, badge2 !== void 0 && h("span", { class: "wui-badge" }, String(badge2)), h("strong", {}, String(title)), text2 && h("small", {}, String(text2)), date2 && h("time", {}, String(date2)))];
    return href && safe2(href) ? h("a", { class: "wui-menu-card", href }, inside) : h("div", { class: "wui-menu-card" }, inside);
  }
  function content({ title, cards = [], links: links2 = [], more }) {
    if (!Array.isArray(cards) || !Array.isArray(links2)) throw new Error("wui: a menu panel has cards and links as lists.");
    return [
      title && h("p", { class: "wui-menu-title" }, String(title)),
      h("div", { class: "wui-menu-inside" }, cards.length > 0 && h("div", { class: "wui-menu-cards" }, cards.filter(Boolean).map(card)), links2.length > 0 && h("ul", { class: "wui-menu-links" }, build(links2))),
      more?.href && safe2(more.href) && h("a", { class: "wui-menu-all", href: more.href }, String(more.text || more.href))
    ].filter(Boolean);
  }
  async function fillPanel(panel, retry) {
    if (!panel.dataset.src || panel.getAttribute("aria-busy") === "true") return false;
    const keep2 = [...panel.querySelectorAll(":scope > .wui-menu-back")];
    panel.setAttribute("aria-busy", "true");
    panel.replaceChildren(...keep2, h("div", { class: "wui-menu-cards wui-menu-ghost", role: "status", "aria-label": t("loading") }, h("i"), h("i"), h("i")));
    try {
      const data2 = await askServer(panel.dataset.src, {}, { html: true });
      const place2 = h("div", { class: "wui-menu-content" });
      if (data2.html === void 0) place2.append(...content(data2));
      else if (globalThis.WebLogic?.dom) WebLogic.dom.swap(place2, data2.html);
      else if (place2.setHTML) place2.setHTML(data2.html);
      else throw new Error("wui: HTML in a menu needs WebLogic, or a browser with setHTML.");
      delete panel.dataset.src;
      panel.replaceChildren(...keep2, place2);
      globalThis.WebLogic?.enhance?.(place2);
      return true;
    } catch (error) {
      if (!error?.status) console.warn("wui: a menu panel could not be filled.", error);
      panel.replaceChildren(...keep2, h("p", { class: "wui-menu-wait" }, h("button", { type: "button", class: "wui-button wui-line wui-small", on: { click: (event) => {
        event.stopPropagation();
        retry();
      } } }, `${t("notLoaded")} ${t("again")}`)));
      return false;
    } finally {
      panel.removeAttribute("aria-busy");
    }
  }
  var safe2, build, picture;
  var init_menudata = __esm({
    "src/js/shared/menudata.js"() {
      init_dom();
      init_ask();
      init_text();
      safe2 = (href) => {
        try {
          return ["http:", "https:", "mailto:", "tel:", "file:"].includes(new URL(href, document.baseURI).protocol);
        } catch {
          return false;
        }
      };
      build = (items2) => items2.filter((one3) => one3 && typeof one3 === "object").map(entry);
      picture = (src) => /^data:image\//.test(src) || safe2(src) ? h("img", { src, alt: "", loading: "lazy", decoding: "async" }) : null;
    }
  });

  // src/js/behaviours/dropdown.js
  var dropdown_exports = {};
  __export(dropdown_exports, {
    start: () => start19
  });
  function start19(button) {
    const root = button.nextElementSibling;
    if (root?.localName !== "ul") return;
    if (button.dataset.src && root.children.length === 0) root.dataset.src = button.dataset.src;
    const undo = [];
    const levels = [];
    function build3(list3, opener, level) {
      prepare(list3);
      list3.id ||= id("menu");
      list3.classList.add("wui-menu", "wui-dropdown");
      list3.popover = level === 1 ? "auto" : "manual";
      list3.setAttribute("role", "menu");
      list3.setAttribute("aria-label", opener.textContent.trim());
      list3.dataset.level = level;
      if (!levels.includes(list3)) levels.push(list3);
      opener.setAttribute("aria-haspopup", "menu");
      opener.setAttribute("aria-expanded", "false");
      opener.setAttribute("aria-controls", list3.id);
      for (const item of list3.children) {
        item.setAttribute("role", "none");
        let entry2 = [...item.children].find((one3) => one3.matches("a, button, span"));
        const inner = child(item);
        if (!entry2) continue;
        if (entry2.localName === "span") {
          const made2 = h("button", { type: "button" }, ...entry2.childNodes);
          for (const { name, value } of entry2.attributes) made2.setAttribute(name, value);
          entry2.replaceWith(made2);
          const old = entry2;
          undo.push(() => {
            old.append(...made2.childNodes);
            made2.replaceWith(old);
          });
          entry2 = made2;
        }
        if (!entry2.hasAttribute("role")) entry2.setAttribute("role", entry2.hasAttribute("aria-checked") ? "menuitemcheckbox" : "menuitem");
        entry2.tabIndex = -1;
        if (entry2.dataset.icon) entry2.classList.add(`wui-icon-${entry2.dataset.icon}`);
        if (entry2.dataset.keys) {
          const keys2 = h("kbd", { "aria-hidden": "true" }, entry2.dataset.keys);
          entry2.append(keys2);
          entry2.setAttribute("aria-keyshortcuts", entry2.dataset.keys.replaceAll(" ", "+").replace("Ctrl", "Control"));
          undo.push(() => keys2.remove());
        }
        if (inner && level < DEEPEST) build3(inner, entry2, level + 1);
        else if (inner) {
          console.warn(`wui: a menu has at most ${DEEPEST} levels.`, inner);
          inner.hidden = true;
        }
      }
    }
    build3(root, button, 1);
    const isOpen = (list3) => list3.matches(":popover-open");
    const openerOf = (list3) => list3 === root ? button : list3.parentElement.querySelector(":scope > [aria-controls]");
    const items2 = (list3) => [...list3.querySelectorAll(":scope > li > :is(a, button)")].filter((one3) => !one3.disabled);
    function open(list3, focus = 0) {
      if (!isOpen(list3)) {
        if (list3 !== root) {
          for (const other2 of list3.parentElement.parentElement.querySelectorAll("ul")) if (other2 !== list3 && !list3.contains(other2) && isOpen(other2)) other2.hidePopover();
        }
        anchor(openerOf(list3), list3);
        list3.showPopover();
        if (list3 !== root) noteSide(list3, list3.parentElement.closest("ul"));
      }
      openerOf(list3).setAttribute("aria-expanded", "true");
      if (list3.dataset.src) {
        fill(list3, () => build3(list3, openerOf(list3), Number(list3.dataset.level)), () => open(list3)).then((came) => {
          if (!came) return;
          openerOf(list3).setAttribute("aria-expanded", String(isOpen(list3)));
          const here = document.activeElement;
          if (focus !== null && isOpen(list3) && (list3.contains(here) || here === openerOf(list3) || here === document.body)) items2(list3).at(focus)?.focus();
        });
      } else if (focus !== null) items2(list3).at(focus)?.focus();
    }
    function close(list3) {
      list3.querySelectorAll("ul").forEach((inner) => isOpen(inner) && inner.hidePopover());
      if (isOpen(list3)) list3.hidePopover();
      openerOf(list3).setAttribute("aria-expanded", "false");
    }
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    on2(button, "click", () => isOpen(root) ? close(root) : open(root));
    on2(button, "pointerdown", () => {
      if (isOpen(root)) addEventListener("click", (event) => button.contains(event.target) && (event.stopImmediatePropagation(), close(root)), { capture: true, once: true });
    });
    on2(button, "keydown", (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      open(root, event.key === "ArrowDown" ? 0 : -1);
    });
    on2(root, "toggle", (event) => {
      if (event.target !== root || event.newState !== "closed") return;
      levels.slice(1).forEach((list3) => isOpen(list3) && list3.hidePopover());
      [button, ...levels.slice(1).map(openerOf)].forEach((one3) => one3.setAttribute("aria-expanded", "false"));
      if (root.contains(document.activeElement) || document.activeElement === document.body) button.focus();
    });
    on2(root, "click", (event) => {
      const entry2 = event.target.closest("a, button");
      if (!entry2 || !root.contains(entry2)) return;
      const inner = child(entry2.parentElement);
      if (inner) return open(inner, event.detail === 0 ? 0 : null);
      if (entry2.getAttribute("role") === "menuitemcheckbox") entry2.setAttribute("aria-checked", String(entry2.getAttribute("aria-checked") !== "true"));
      else if (entry2.getAttribute("role") === "menuitemradio") items2(entry2.closest("ul")).filter((one3) => one3.getAttribute("role") === "menuitemradio").forEach((one3) => one3.setAttribute("aria-checked", String(one3 === entry2)));
      else {
        close(root);
        button.focus();
      }
      entry2.dispatchEvent(new CustomEvent("wui:choose", { bubbles: true, detail: { value: entry2.value || entry2.dataset.value || entry2.firstChild.textContent.trim(), checked: entry2.getAttribute("aria-checked") } }));
    });
    let timer2 = 0;
    on2(root, "pointerover", (event) => {
      if (event.pointerType !== "mouse") return;
      const entry2 = event.target.closest("a, button");
      if (!entry2) return;
      entry2.focus({ preventScroll: true });
      clearTimeout(timer2);
      timer2 = setTimeout(() => {
        const inner = child(entry2.parentElement);
        if (inner) open(inner, null);
        else entry2.closest("ul").querySelectorAll(":scope > li > ul").forEach((other2) => isOpen(other2) && close(other2));
      }, 160);
    });
    on2(root, "keydown", (event) => {
      const here = event.target.closest("a, button");
      const list3 = here?.closest("ul");
      if (!list3) return;
      const all2 = items2(list3);
      const at = all2.indexOf(here);
      const rtl = getComputedStyle(list3).direction === "rtl";
      const inner = child(here.parentElement);
      const { key } = event;
      if (key === "ArrowDown") all2[(at + 1) % all2.length].focus();
      else if (key === "ArrowUp") all2[(at - 1 + all2.length) % all2.length].focus();
      else if (key === "Home") all2[0].focus();
      else if (key === "End") all2.at(-1).focus();
      else if (key === (rtl ? "ArrowLeft" : "ArrowRight") && inner) open(inner);
      else if ((key === (rtl ? "ArrowRight" : "ArrowLeft") || key === "Escape") && list3 !== root) {
        close(list3);
        openerOf(list3).focus();
        event.stopPropagation();
      } else if (key === "Tab") return close(root);
      else if (key.length === 1 && key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey) {
        [...all2.slice(at + 1), ...all2].find((one3) => one3.textContent.trim().toLowerCase().startsWith(key.toLowerCase()))?.focus();
        return;
      } else return;
      event.preventDefault();
    });
    return () => {
      stop.abort();
      clearTimeout(timer2);
      undo.reverse().forEach((take) => take());
      levels.forEach((list3) => {
        list3.removeAttribute("popover");
        list3.removeAttribute("role");
        list3.classList.remove("wui-menu", "wui-dropdown");
      });
      for (const name of ["aria-haspopup", "aria-expanded", "aria-controls"]) button.removeAttribute(name);
    };
  }
  var DEEPEST, child;
  var init_dropdown = __esm({
    "src/js/behaviours/dropdown.js"() {
      init_dom();
      init_menudata();
      init_text();
      DEEPEST = 5;
      child = (item) => [...item.children].find((one3) => one3.localName === "ul");
    }
  });

  // src/js/behaviours/nav.js
  var nav_exports = {};
  __export(nav_exports, {
    start: () => start20
  });
  function start20(list3) {
    const undo = classes(list3, "wui-menubar");
    const wide = list3.dataset.look || "bar";
    const narrow = list3.dataset.narrow || (wide === "side" ? "side" : "drill");
    const query = matchMedia(NARROW);
    const name = list3.getAttribute("aria-label") || t("menu");
    const made2 = [];
    let look2 = "";
    let stop = new AbortController();
    let current = list3;
    const own5 = Boolean(list3.id);
    function build3(level, parent) {
      parent.dataset.level = level;
      dressItems(level, parent);
    }
    function dressItems(level, parent) {
      prepare(parent);
      for (const item of parent.children) {
        if (groupOf(item)) {
          dressGroup(item);
          dressItems(level, groupOf(item));
          continue;
        }
        const inner = child2(item);
        const own6 = label(item);
        if (!own6) continue;
        own6.classList.add("wui-menu-entry");
        if (!inner) continue;
        if (level >= DEEPEST2) {
          console.warn(`wui: a menu has at most ${DEEPEST2} levels.`, inner);
          inner.hidden = true;
          continue;
        }
        inner.id ||= id("submenu");
        const text2 = own6.textContent.trim();
        let button = own6;
        if (own6.matches("a[href]")) {
          button = h("button", { type: "button", class: "wui-menu-more", "aria-label": `${t("more")}: ${text2}` });
          own6.after(button);
          item.classList.add("wui-menu-split");
          made2.push(() => {
            button.remove();
            item.classList.remove("wui-menu-split");
          });
        } else if (own6.localName === "span") {
          button = h("button", { type: "button", class: own6.className }, ...own6.childNodes);
          own6.replaceWith(button);
          made2.push(() => {
            own6.append(...button.childNodes);
            button.replaceWith(own6);
          });
        }
        button.classList.add("wui-menu-opens");
        button.setAttribute("aria-controls", inner.id);
        const back = h(isPanel(inner) ? "div" : "li", { class: "wui-menu-back" }, h("button", { type: "button", class: "wui-menu-entry wui-icon-left", on: { click: () => out(inner) } }, text2));
        inner.prepend(back);
        made2.push(() => back.remove());
        if (isPanel(inner)) {
          inner.classList.add("wui-menu-panel");
          inner.dataset.level = level + 1;
        } else build3(level + 1, inner);
      }
    }
    function dressGroup(item) {
      const inner = groupOf(item);
      const heading = item.firstElementChild;
      if (inner.classList.contains("wui-menu-group")) return;
      inner.classList.add("wui-menu-group");
      inner.id ||= id("group");
      heading.id ||= id("name");
      inner.setAttribute("aria-labelledby", heading.id);
      heading.classList.add("wui-menu-group-name");
      made2.push(() => {
        inner.classList.remove("wui-menu-group");
        heading.classList.remove("wui-menu-group-name");
        inner.hidden = false;
      });
      if (heading.dataset.fold === void 0) return;
      const key = own5 && `wui-menu-${list3.id}-${heading.textContent.trim()}`;
      let shut = heading.dataset.fold === "closed";
      try {
        if (key && localStorage.getItem(key)) shut = localStorage.getItem(key) === "closed";
      } catch {
      }
      if (inner.querySelector('[aria-current="page"]')) shut = false;
      const button = h("button", { type: "button", class: "wui-menu-entry", id: heading.id, "aria-controls": inner.id }, ...heading.childNodes);
      const line2 = h("div", { class: "wui-menu-group-name" }, button);
      heading.replaceWith(line2);
      const draw2 = () => {
        inner.hidden = shut;
        button.setAttribute("aria-expanded", String(!shut));
        if (look2 === "drill" && current !== list3) list3.style.setProperty("--wui-tall", `${current.scrollHeight}px`);
      };
      button.addEventListener("click", () => {
        shut = !shut;
        draw2();
        try {
          if (key) localStorage.setItem(key, shut ? "closed" : "open");
        } catch {
        }
      });
      draw2();
      made2.push(() => {
        heading.append(...button.childNodes);
        line2.replaceWith(heading);
      });
    }
    async function fetchLevel(inner, focus) {
      if (!inner.dataset.src) return;
      const came = isPanel(inner) ? await fillPanel(inner, () => fetchLevel(inner, true)) : await fill(inner, () => {
        build3(Number(inner.dataset.level), inner);
        inner.querySelectorAll(LEVEL).forEach(dressLevel);
      }, () => fetchLevel(inner, true));
      const here = document.activeElement;
      if (came && focus && (inner.contains(here) || here === opener(inner) || here === document.body)) entries(inner).find((one3) => !one3.closest(".wui-menu-back"))?.focus({ preventScroll: true });
      if (look2 === "drill" && current === inner) list3.style.setProperty("--wui-tall", `${inner.scrollHeight}px`);
    }
    const opener = (inner) => list3.querySelector(`[aria-controls="${inner.id}"]`);
    const isOpen = (inner) => inner.popover ? inner.matches(":popover-open") : inner.dataset.open !== void 0;
    const flies = () => look2 === "bar" || look2 === "mega" || look2 === "fly" || look2 === "rail";
    const always = (inner) => look2 === "mega" && Number(inner.dataset.level) === 3;
    function show2(inner, on2, { focus = false } = {}) {
      if (always(inner)) return;
      const button = opener(inner);
      if (flies()) {
        if (on2 && !isOpen(inner)) {
          for (const other2 of inner.parentElement.closest(LEVEL).querySelectorAll(LEVEL)) if (other2 !== inner && isOpen(other2) && !inner.contains(other2) && !other2.contains(inner)) show2(other2, false);
          anchor(isPanel(inner) && (look2 === "bar" || look2 === "mega") && inner.dataset.level === "2" && inner.dataset.size !== "small" ? list3 : button, inner);
          inner.showPopover();
          if (look2 === "fly" || look2 === "rail" || inner.dataset.level > 2) noteSide(inner, inner.parentElement.closest(LEVEL));
        } else if (!on2 && isOpen(inner)) {
          inner.querySelectorAll(LEVEL).forEach((deeper) => isOpen(deeper) && show2(deeper, false));
          inner.hidePopover();
        }
      } else if (on2) inner.dataset.open = "";
      else delete inner.dataset.open;
      button.setAttribute("aria-expanded", String(on2));
      if (on2 && look2 === "mega") inner.querySelectorAll('[data-level="3"][data-src]').forEach((deeper) => fetchLevel(deeper, false));
      if (on2 && inner.dataset.src) fetchLevel(inner, focus);
      else if (on2 && focus) entries(inner)[0]?.focus();
    }
    const entries = (level) => isPanel(level) ? [...level.querySelectorAll(FOCUS)].filter((one3) => look2 === "drill" || !one3.closest(".wui-menu-back")) : [...level.children].flatMap((item) => {
      if (groupOf(item)) return [item.querySelector(":scope > .wui-menu-group-name > button"), ...groupOf(item).hidden ? [] : entries(groupOf(item))].filter(Boolean);
      const inner = child2(item);
      if (item.classList.contains("wui-menu-back")) return look2 === "drill" ? [item.firstChild] : [];
      return [label(item), item.querySelector(":scope > .wui-menu-more"), ...inner && always(inner) ? entries(inner) : []].filter(Boolean);
    });
    const closeAll = () => list3.querySelectorAll(LEVEL).forEach((inner) => isOpen(inner) && show2(inner, false));
    function home() {
      current = list3;
      delete list3.dataset.deep;
      list3.style.removeProperty("--wui-tall");
    }
    function into(inner) {
      show2(inner, true, { focus: true });
      current = inner;
      list3.dataset.deep = Number(inner.dataset.level) - 1;
      list3.style.setProperty("--wui-tall", `${inner.scrollHeight}px`);
      entries(inner)[0]?.focus({ preventScroll: true });
    }
    function out(inner) {
      const parent = inner.parentElement.closest(LEVEL);
      show2(inner, false);
      current = parent;
      list3.dataset.deep = Number(parent.dataset.level) - 1;
      if (parent === list3) list3.style.removeProperty("--wui-tall");
      else list3.style.setProperty("--wui-tall", `${parent.scrollHeight}px`);
      opener(inner).focus({ preventScroll: true });
    }
    const toggle = h("button", { type: "button", class: "wui-button wui-line wui-icon-menu wui-menu-toggle", "aria-expanded": "false", on: { click: () => fold(list3.dataset.folded === void 0) } }, name);
    list3.before(toggle);
    list3.id ||= id("nav");
    toggle.setAttribute("aria-controls", list3.id);
    function fold(on2) {
      if (on2) list3.dataset.folded = "";
      else delete list3.dataset.folded;
      toggle.setAttribute("aria-expanded", String(!on2));
    }
    function dressLevel(inner) {
      if (flies() && !always(inner)) inner.popover = "manual";
      else inner.removeAttribute("popover");
      const button = opener(inner);
      button?.setAttribute("aria-expanded", String(always(inner)));
      if (button) button.disabled = always(inner);
      delete inner.dataset.open;
    }
    function dress() {
      closeAll();
      stop.abort();
      stop = new AbortController();
      const small = query.matches && narrow !== "off";
      look2 = small ? narrow : wide;
      list3.dataset.shown = look2;
      home();
      toggle.hidden = !small || wide === "side" && narrow === "side";
      fold(!toggle.hidden);
      list3.querySelectorAll(LEVEL).forEach(dressLevel);
      if (look2 === "rail") {
        for (const item of list3.querySelectorAll(":scope > li, :scope > li > .wui-menu-group > li")) if (!groupOf(item)) label(item)?.setAttribute("title", label(item).textContent.trim());
      }
      listen();
      if (look2 === "side") {
        for (let up = list3.querySelector('[aria-current="page"]')?.closest(LEVEL); up && up !== list3; up = up.parentElement.closest(LEVEL)) show2(up, true);
      }
    }
    function listen() {
      const on2 = (target2, type, handler, more = {}) => target2.addEventListener(type, handler, { signal: stop.signal, ...more });
      const innerOf = (target2) => {
        const button = target2.closest?.(".wui-menu-opens");
        return button && list3.contains(button) ? document.getElementById(button.getAttribute("aria-controls")) : null;
      };
      let pointed = null;
      on2(list3, "click", (event) => {
        const inner = innerOf(event.target);
        if (!inner) {
          if (event.target.closest("a[href]") && look2 !== "side") {
            closeAll();
            if (look2 === "drill") home();
            if (!toggle.hidden) fold(true);
          }
          return;
        }
        if (look2 === "drill") into(inner);
        else if (event.detail && pointed === inner && isOpen(inner)) pointed = null;
        else show2(inner, !isOpen(inner), { focus: event.detail === 0 });
      });
      if (flies()) {
        let timer2 = 0;
        on2(list3, "pointerover", (event) => {
          if (event.pointerType !== "mouse") return;
          clearTimeout(timer2);
          if (isPanel(event.target.closest(LEVEL))) return;
          const item = event.target.closest("li");
          const inner = item && child2(item);
          timer2 = setTimeout(() => {
            if (inner) {
              if (!isOpen(inner)) pointed = inner;
              return show2(inner, true);
            }
            const level = event.target.closest(LEVEL);
            if (level) {
              for (const other2 of level.querySelectorAll(LEVEL)) if (isOpen(other2) && other2.parentElement.closest(LEVEL) === level) show2(other2, false);
            }
          }, list3.querySelector(":popover-open") ? 180 : 90);
        });
        on2(list3, "pointerleave", (event) => {
          if (event.pointerType !== "mouse") return;
          clearTimeout(timer2);
          timer2 = setTimeout(closeAll, 350);
        });
        on2(document, "pointerdown", (event) => !list3.contains(event.target) && closeAll());
        on2(list3, "focusout", ({ relatedTarget }) => relatedTarget && !list3.contains(relatedTarget) && closeAll());
      }
      on2(list3, "keydown", (event) => {
        const here = document.activeElement;
        const level = here.closest(LEVEL);
        if (!list3.contains(here) || !level) return;
        const rtl = getComputedStyle(list3).direction === "rtl";
        const [deeper, back] = rtl ? ["ArrowLeft", "ArrowRight"] : ["ArrowRight", "ArrowLeft"];
        const lying = level === list3 && (look2 === "bar" || look2 === "mega");
        const panel = isPanel(level);
        if (panel && event.key !== "Escape" && (here.matches("input, select, textarea") || here.closest("[data-wui-ready]") !== list3)) return;
        const root = look2 === "mega" && level.dataset.level === "3" && !panel ? level.parentElement.closest(LEVEL) : level;
        const all2 = entries(root).filter((one3) => !one3.disabled);
        const step = (by) => all2[(all2.indexOf(here) + by + all2.length) % all2.length]?.focus();
        const inner = panel ? null : innerOf(here) || here.closest("li") && child2(here.closest("li"));
        const opens = inner && !always(inner);
        const { key } = event;
        if (key === "Escape") {
          if (look2 === "drill") {
            if (current === list3) return;
            out(current);
          } else {
            const open = here.closest('[data-level]:not([data-level="1"])');
            const closing = open && look2 === "mega" && open.dataset.level === "3" ? open.parentElement.closest(LEVEL) : open;
            if (!closing || !isOpen(closing)) return;
            show2(closing, false);
            opener(closing).focus();
          }
          event.stopPropagation();
        } else if (key === (lying ? deeper : "ArrowDown") || panel && key === deeper) step(1);
        else if (key === (lying ? back : "ArrowUp") || panel && key === back) step(-1);
        else if (key === "Home") all2[0]?.focus();
        else if (key === "End") all2.at(-1)?.focus();
        else if (opens && key === (lying ? "ArrowDown" : deeper)) look2 === "drill" ? into(inner) : show2(inner, true, { focus: true });
        else if (!lying && key === back && root !== list3) {
          if (look2 === "drill") out(root);
          else {
            show2(root, false);
            opener(root).focus();
          }
        } else if (!panel && key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && key !== " ") {
          const rest = [...all2.slice(all2.indexOf(here) + 1), ...all2];
          rest.find((one3) => one3.textContent.trim().toLowerCase().startsWith(key.toLowerCase()))?.focus();
          return;
        } else return;
        event.preventDefault();
      });
    }
    build3(1, list3);
    dress();
    query.addEventListener("change", dress);
    const moved = new MutationObserver(() => look2 === "side" && dress());
    moved.observe(list3, { attributes: true, subtree: true, attributeFilter: ["aria-current"] });
    return () => {
      query.removeEventListener("change", dress);
      moved.disconnect();
      closeAll();
      stop.abort();
      list3.querySelectorAll(LEVEL).forEach((inner) => {
        inner.removeAttribute("popover");
        inner.classList.remove("wui-menu-panel");
        delete inner.dataset.level;
      });
      delete list3.dataset.level;
      toggle.remove();
      made2.reverse().forEach((take) => take());
      undo();
    };
  }
  var DEEPEST2, NARROW, LEVEL, FOCUS, isPanel, groupOf, child2, label;
  var init_nav = __esm({
    "src/js/behaviours/nav.js"() {
      init_dom();
      init_menudata();
      init_text();
      init_wrap();
      DEEPEST2 = 5;
      NARROW = "(width < 48rem)";
      LEVEL = "[data-level]";
      FOCUS = 'a[href], button:not(:disabled), input:not(:disabled, [type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';
      isPanel = (level) => level.localName === "div";
      groupOf = (item) => {
        const inner = item.querySelector(":scope > ul");
        return inner?.previousElementSibling?.matches("strong, .wui-menu-group-name") ? inner : null;
      };
      child2 = (item) => groupOf(item) ? null : [...item.children].find((one3) => one3.localName === "ul" || one3.localName === "div");
      label = (item) => [...item.children].find((one3) => one3.matches("a, button, span"));
    }
  });

  // src/js/behaviours/fader.js
  var fader_exports = {};
  __export(fader_exports, {
    start: () => start21
  });
  function start21(element) {
    const made2 = wrap(element, 'input[type="range"]', "wui-fader");
    if (!made2) return;
    const { box, control: input } = made2;
    const { icon, look: look2, unit: unit2 = "" } = input.dataset;
    box.classList.toggle("wui-fader-tall", "tall" in input.dataset);
    box.classList.toggle("wui-fader-warm", look2 === "warm");
    const text2 = h("span", { class: icon ? `wui-icon-${icon}` : null, "aria-hidden": "true" });
    box.append(text2);
    const draw2 = () => {
      const [min2, max2] = [Number(input.min || 0), Number(input.max || 100)];
      box.style.setProperty("--wui-fill", String((input.value - min2) / (max2 - min2 || 1)));
      text2.textContent = look2 === "warm" ? "" : `${input.value}${unit2}`;
      input.setAttribute("aria-valuetext", `${input.value}${unit2}`);
    };
    const stop = new AbortController();
    const on2 = (type, handler) => input.addEventListener(type, handler, { signal: stop.signal });
    on2("input", draw2);
    on2("pointerdown", () => hold(box, true));
    for (const type of ["pointerup", "pointercancel", "blur"]) on2(type, () => hold(box, false));
    keepDrawn(element, input, draw2, stop.signal);
    return () => {
      stop.abort();
      text2.remove();
      made2.unwrap();
    };
  }
  var init_fader = __esm({
    "src/js/behaviours/fader.js"() {
      init_dom();
      init_wrap();
    }
  });

  // src/js/behaviours/files.js
  var files_exports = {};
  __export(files_exports, {
    start: () => start22
  });
  async function problemWith(file, input, picture3) {
    const ending = file.name.split(".").pop().toLowerCase();
    const accept = input.accept.toLowerCase().split(",").map((one3) => one3.trim()).filter(Boolean);
    if (accept.length && !accept.some((one3) => one3.startsWith(".") ? file.name.toLowerCase().endsWith(one3) : one3.endsWith("/*") ? file.type.startsWith(one3.slice(0, -1)) : file.type === one3)) return t("fileType");
    const most = Number(input.dataset.wlMaxBytes);
    if (most && file.size > most) return `${t("fileSize")} ${size(most)}`;
    if (file.size === 0) return t("fileEmpty");
    const first = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const real = SIGNS.find(([sign]) => sign.every((byte, i) => first[i] === byte))?.[1].split(" ");
    if (real ? !real.includes(ending) : KNOWN.has(ending)) return t("fileContent");
    const [width, height] = [Number(input.dataset.wlMaxWidth) || Infinity, Number(input.dataset.wlMaxHeight) || Infinity];
    if (picture3 && (picture3.width > width || picture3.height > height)) return `${t("pictureSize")} ${width} × ${height}`;
    return null;
  }
  async function preview(file) {
    if (!/^image\/(png|jpeg|gif|webp|bmp)$/.test(file.type) || file.size > 4e7) return null;
    try {
      const picture3 = await createImageBitmap(file);
      const canvas = h("canvas", { width: 80, height: 80, "aria-hidden": "true" });
      const side2 = Math.min(picture3.width, picture3.height);
      canvas.getContext("2d").drawImage(picture3, (picture3.width - side2) / 2, (picture3.height - side2) / 2, side2, side2, 0, 0, 80, 80);
      const found = { canvas, width: picture3.width, height: picture3.height };
      picture3.close();
      return found;
    } catch {
      return null;
    }
  }
  function start22(element) {
    const made2 = wrap(element, 'input[type="file"]', "wui-files-field");
    if (!made2) return;
    const { box, control: input } = made2;
    const list3 = h("ul", { class: "wui-files", "aria-label": input.labels?.[0]?.textContent.trim() });
    const status2 = h("p", { class: "wui-sr", role: "status" });
    input.after(list3, status2);
    const parts2 = Boolean(input.dataset.wlUpload) && Boolean(globalThis.WebLogic || globalThis.WebLogicPending);
    const uploads = /* @__PURE__ */ new Set();
    let sendWhenReady = null;
    function showChosen() {
      list3.replaceChildren(...[...input.files].map((file) => {
        const row = h(
          "li",
          { class: "wui-icon-file" },
          h("span", {}, file.name),
          h("small", { class: "wui-muted" }, size(file.size)),
          h("button", { type: "button", class: "wui-close", "aria-label": `${t("remove")}: ${file.name}`, on: { click: () => takeOut(file) } })
        );
        preview(file).then((picture3) => picture3 && row.isConnected && row.prepend(picture3.canvas));
        return row;
      }));
    }
    function takeOut(gone) {
      const rest = new DataTransfer();
      [...input.files].filter((file) => file !== gone).forEach((file) => rest.items.add(file));
      input.files = rest.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.focus();
    }
    class Upload {
      constructor(file) {
        this.file = file;
        this.sent = /* @__PURE__ */ new Map();
        this.state = "checking";
        this.bar = h("progress", { class: "wui-progress", max: "100", value: "0", "aria-label": file.name });
        this.note = h("small", { class: "wui-muted" }, size(file.size));
        this.lanes = LANES;
        this.pauseButton = h("button", { type: "button", class: "wui-tool wui-icon-pause", on: { click: () => this.state === "sending" ? this.pause() : this.go() } });
        this.row = h(
          "li",
          { class: "wui-icon-file" },
          h("span", {}, file.name),
          this.note,
          this.pauseButton,
          h("button", { type: "button", class: "wui-close", "aria-label": `${t("remove")}: ${file.name}`, on: { click: () => this.cancel() } }),
          this.bar
        );
        this.draw();
      }
      draw() {
        const { state: state2 } = this;
        const bytes = [...this.sent.values()].reduce((sum2, one3) => sum2 + one3, 0);
        this.bar.value = bytes / this.file.size * 100;
        this.bar.hidden = state2 === "refused";
        this.row.dataset.state = state2;
        this.row.classList.toggle("wui-danger", state2 === "refused");
        this.row.classList.toggle("wui-success", state2 === "done");
        this.row.classList.toggle("wui-warning", state2 === "waiting" || state2 === "paused");
        this.pauseButton.hidden = !["sending", "paused", "waiting"].includes(state2);
        this.pauseButton.classList.toggle("wui-icon-play", state2 !== "sending");
        this.pauseButton.classList.toggle("wui-icon-pause", state2 === "sending");
        this.pauseButton.setAttribute("aria-label", `${t(state2 === "sending" ? "pause" : "goOn")}: ${this.file.name}`);
        this.note.textContent = { sending: `${Math.floor(this.bar.value)}% · ${size(this.file.size)}`, paused: t("paused"), waiting: this.problem || t("offline"), done: `${size(this.file.size)} · ${t("ready")}` }[state2] || this.problem || size(this.file.size);
      }
      set(state2, problem) {
        this.state = state2;
        this.problem = problem;
        this.draw();
        if (state2 === "done" || state2 === "refused") status2.textContent = `${this.file.name}: ${problem || t("ready")}`;
        ready();
      }
      async begin() {
        const picture3 = await preview(this.file);
        if (picture3) this.row.prepend(picture3.canvas);
        const problem = await problemWith(this.file, input, picture3);
        if (this.state !== "checking") return;
        if (problem) return this.set("refused", problem);
        this.go();
      }
      pause() {
        this.stop?.abort();
        this.set("paused");
      }
      /** Asks for room. Not stopped half way: the server may have made it already, and its answer is needed to go on or to cancel. */
      room() {
        this.asking ??= globalThis.WebLogic.http.request(input.dataset.wlUpload, { method: "POST", json: { name: this.file.name, size: this.file.size }, headers: { Accept: "application/json" } }).then(({ data: data2 }) => {
          Object.assign(this, { ticket: data2.ticket, partBytes: data2.partBytes, count: data2.parts });
        }).finally(() => {
          this.asking = null;
        });
        return this.asking;
      }
      /** Sends what the server does not have yet. again: the server had forgotten the upload, so this is a new one. */
      async go({ again = false } = {}) {
        const { http } = globalThis.WebLogic;
        this.stop?.abort();
        this.hidden?.remove();
        this.set("sending");
        const stop2 = this.stop = new AbortController();
        const signal = stop2.signal;
        const ask2 = (url, options = {}) => http.request(url, { signal, ...options, headers: { Accept: "application/json", ...this.ticket && { "X-WebLogic-Upload": this.ticket } } });
        try {
          if (!this.ticket) {
            await this.patiently(() => this.room(), signal);
          } else {
            const { data: data2 } = await this.patiently(() => ask2("/_weblogic/forms/upload-parts"), signal);
            this.sent = new Map(data2.received.map((i) => [i, this.lengthOf(i)]));
          }
          if (signal.aborted) return;
          const left = Array.from({ length: this.count }, (_, i) => i).filter((i) => !this.sent.has(i));
          const send2 = async (i, lane = 0) => {
            const form = new FormData();
            form.append("part", this.file.slice(i * this.partBytes, (i + 1) * this.partBytes), "part");
            const timeout = 3e4 + this.lengthOf(i) / SLOWEST;
            const slow = () => {
              this.lanes = 1;
              return lane > 0;
            };
            if (await this.patiently(() => ask2(`/_weblogic/forms/upload-parts/${i}`, { method: "POST", form, timeout }), signal, slow) === null) return void left.unshift(i);
            this.sent.set(i, this.lengthOf(i));
            this.draw();
          };
          if (left[0] === 0) await send2(left.shift());
          while (left.length && !signal.aborted) {
            await Promise.all(Array.from({ length: this.lanes }, async (_, lane) => {
              while (left.length && lane < this.lanes && !signal.aborted) await send2(left.shift(), lane);
            }));
          }
          if (signal.aborted) return;
          this.hidden = h("input", { type: "hidden", name: `${input.dataset.name}__parts`, value: this.ticket });
          this.row.append(this.hidden);
          this.set("done");
        } catch (error) {
          if (signal.aborted) return;
          stop2.abort();
          if (error?.status === 410) {
            this.ticket = null;
            this.sent.clear();
            if (!again) return this.go({ again: true });
          }
          this.set("refused", error?.problem?.detail || error?.problem?.title || t("notSent"));
        }
      }
      lengthOf(i) {
        return Math.min(this.partBytes, this.file.size - i * this.partBytes);
      }
      /**
       * Tries again for as long as the connection or the server is the problem: what has arrived stays there, and the visitor
       * can take the file out. Only a refusal is final. Null when a try took too long and leave() says to leave it.
       */
      async patiently(run, signal, leave = () => false) {
        for (let attempt = 1; ; attempt++) {
          try {
            return await run();
          } catch (error) {
            const passing = !error?.status || error.status === 408 || error.status === 429 || error.status >= 500;
            if (signal.aborted || !passing) throw error;
            if (error.name === "TimeoutError" && leave()) return null;
            this.state = "waiting";
            this.problem = error.status === 429 || error.status === 503 ? error.problem?.detail || error.problem?.title : null;
            this.draw();
            if (navigator.onLine) await wait(Math.min(15e3, 600 * 2 ** Math.min(attempt, 5)) * (0.7 + Math.random() * 0.6));
            else await Promise.race([new Promise((resolve) => addEventListener("online", resolve, { once: true, signal })), new Promise((resolve) => signal.addEventListener("abort", resolve, { once: true }))]);
            if (signal.aborted) throw error;
            this.state = "sending";
            this.problem = null;
            this.draw();
          }
        }
      }
      cancel({ quiet = false } = {}) {
        this.stop?.abort();
        this.state = "gone";
        const forget = () => this.ticket && globalThis.WebLogic.http.request("/_weblogic/forms/upload-parts/cancel", { method: "POST", headers: { "X-WebLogic-Upload": this.ticket } }).catch(() => {
        });
        if (this.asking) this.asking.then(forget, () => {
        });
        else forget();
        uploads.delete(this);
        this.row.remove();
        if (quiet) return;
        ready();
        input.focus();
      }
    }
    function add(files) {
      const most = Number(input.dataset.wlMaxFiles) || Infinity;
      const total = Number(input.dataset.wlMaxTotal) || Infinity;
      if (most === 1) [...uploads].forEach((one3) => one3.cancel({ quiet: true }));
      for (const file of files) {
        const upload = new Upload(file);
        const good = [...uploads].filter((one3) => one3.state !== "refused");
        uploads.add(upload);
        list3.append(upload.row);
        if (good.length >= most) upload.set("refused", `${t("fileCount")} ${most}`);
        else if (good.reduce((sum2, one3) => sum2 + one3.file.size, file.size) > total) upload.set("refused", `${t("fileTotal")} ${size(total)}`);
        else upload.begin();
      }
      input.value = "";
    }
    function ready() {
      if (!sendWhenReady || [...uploads].some((one3) => ["checking", "sending", "waiting"].includes(one3.state))) return;
      const send2 = sendWhenReady;
      sendWhenReady = null;
      if ([...uploads].every((one3) => one3.state === "done")) send2();
    }
    const stop = new AbortController();
    const on2 = (target2, type, handler, capture = false) => target2.addEventListener(type, handler, { signal: stop.signal, capture });
    on2(input, "change", () => {
      if (!parts2) showChosen();
      else if (input.files.length) add([...input.files]);
    });
    on2(input, "dragenter", () => input.classList.add("wui-dropping"));
    for (const type of ["dragleave", "drop"]) on2(input, type, () => input.classList.remove("wui-dropping"));
    if (parts2) {
      input.dataset.name = input.name;
      const { form } = input;
      if (form) {
        let button = null;
        on2(form, "submit", (event) => {
          button = event.submitter;
        }, true);
        on2(form, "wl:form-submit", (event) => {
          const pressed = button;
          button = null;
          if (![...uploads].some((one3) => ["checking", "sending", "waiting", "paused"].includes(one3.state))) return;
          event.preventDefault();
          [...uploads].filter((one3) => one3.state === "paused").forEach((one3) => one3.go());
          sendWhenReady = () => form.requestSubmit(pressed?.isConnected && pressed.form === form ? pressed : null);
          status2.textContent = t("formWaits");
        });
        on2(form, "wl:form-success", () => {
          uploads.forEach((one3) => one3.row.remove());
          uploads.clear();
        });
      }
      on2(window, "beforeunload", (event) => [...uploads].some((one3) => ["sending", "waiting"].includes(one3.state)) && event.preventDefault());
    } else showChosen();
    if (input.form) on2(input.form, "reset", () => setTimeout(() => parts2 ? [...uploads].forEach((one3) => one3.cancel({ quiet: true })) : showChosen()));
    return () => {
      stop.abort();
      uploads.forEach((one3) => one3.stop?.abort());
      list3.remove();
      status2.remove();
      made2.unwrap();
    };
  }
  var LANES, SLOWEST, size, wait, SIGNS, KNOWN;
  var init_files = __esm({
    "src/js/behaviours/files.js"() {
      init_dom();
      init_text();
      init_wrap();
      LANES = 3;
      SLOWEST = 8;
      size = (bytes) => {
        const [value, unit2] = bytes < 1e6 ? [bytes / 1e3, "kilobyte"] : bytes < 1e9 ? [bytes / 1e6, "megabyte"] : [bytes / 1e9, "gigabyte"];
        return new Intl.NumberFormat(language(), { style: "unit", unit: unit2, maximumFractionDigits: 1 }).format(value);
      };
      wait = (ms2) => new Promise((resolve) => setTimeout(resolve, ms2));
      SIGNS = [[[137, 80, 78, 71], "png"], [[255, 216, 255], "jpg jpeg"], [[71, 73, 70, 56], "gif"], [[37, 80, 68, 70, 45], "pdf"], [[80, 75, 3, 4], "zip docx xlsx pptx odt"], [[77, 90], "exe"], [[127, 69, 76, 70], "elf"]];
      KNOWN = new Set(SIGNS.flatMap(([, names]) => names.split(" ")));
    }
  });

  // src/js/behaviours/fit.js
  var fit_exports = {};
  __export(fit_exports, {
    start: () => start23
  });
  function start23(list3) {
    const items2 = [...list3.children];
    const menu = h("div", { popover: "auto", id: id("more"), class: "wui-menu" });
    const more = h("li", {}, h("button", { type: "button", class: "wui-button wui-plain wui-neutral", popovertarget: menu.id }, t("more")));
    anchor(more.firstChild, menu);
    list3.classList.add("wui-nav-fit");
    list3.after(menu);
    let last4 = -1;
    const fit = () => {
      const focused = document.activeElement;
      const had = list3.contains(focused) || menu.contains(focused);
      list3.append(...items2);
      more.remove();
      if (list3.scrollWidth > list3.clientWidth) {
        list3.append(more);
        for (let i = items2.length - 1; i > 0 && list3.scrollWidth > list3.clientWidth; i--) menu.prepend(items2[i]);
      }
      if (had && document.activeElement !== focused) (menu.contains(focused) || !focused.isConnected ? more.firstChild : focused).focus();
    };
    const observer2 = new ResizeObserver(() => {
      if (list3.clientWidth === last4) return;
      last4 = list3.clientWidth;
      fit();
    });
    observer2.observe(list3);
    return () => {
      observer2.disconnect();
      list3.append(...items2);
      more.remove();
      menu.remove();
    };
  }
  var init_fit = __esm({
    "src/js/behaviours/fit.js"() {
      init_dom();
      init_text();
    }
  });

  // src/js/behaviours/gauge.js
  var gauge_exports = {};
  __export(gauge_exports, {
    start: () => start24
  });
  function start24(element) {
    const made2 = wrap(element, "meter", element.dataset.wui === "level" ? "wui-level" : "wui-gauge");
    if (!made2) return;
    const { box, control: meter } = made2;
    const round = element.dataset.wui !== "level";
    const fill3 = arc(240, 42, "wui-dial-fill");
    const ring2 = round ? svg("svg", { viewBox: "0 0 100 84", "aria-hidden": "true" }, arc(240, 42, "wui-dial-track"), fill3) : h("i", { "aria-hidden": "true" });
    const number5 = h("strong", {});
    const text2 = h("div", { class: "wui-gauge-text", "aria-hidden": "true" }, number5, h("small", {}, nameOf(meter)));
    box.append(ring2, text2);
    const draw2 = () => {
      const share = (meter.value - meter.min) / (meter.max - meter.min || 1);
      if (round) fillArc(fill3, share);
      else box.style.setProperty("--wui-fill", String(share));
      const digits2 = Number(meter.dataset.decimals ?? 0);
      number5.textContent = meter.value.toLocaleString(language(), { minimumFractionDigits: digits2, maximumFractionDigits: digits2 }) + (meter.dataset.unit || "");
      meter.textContent = number5.textContent;
      box.dataset.wuiTones = meter.dataset.wuiTones || [meter.hasAttribute("low") && `${meter.min}:${meter.optimum > meter.high ? "danger" : "info"} ${meter.low}:success`, meter.hasAttribute("high") && `${meter.high}:${meter.optimum > meter.high ? "success" : "danger"}`].filter(Boolean).join(" ");
      tone(box, meter.value);
    };
    const stop = new AbortController();
    keepDrawn(element, null, draw2, stop.signal);
    const observer2 = new MutationObserver(draw2);
    observer2.observe(meter, { attributes: true, attributeFilter: ["value", "min", "max"] });
    return () => {
      stop.abort();
      observer2.disconnect();
      ring2.remove();
      text2.remove();
      made2.unwrap();
    };
  }
  var init_gauge = __esm({
    "src/js/behaviours/gauge.js"() {
      init_dom();
      init_text();
      init_live();
      init_wrap();
    }
  });

  // src/js/behaviours/menu.js
  var menu_exports = {};
  __export(menu_exports, {
    start: () => start25
  });
  function start25(button) {
    const menu = document.getElementById(button.getAttribute("popovertarget"));
    if (!menu) return;
    const items2 = () => [...menu.querySelectorAll("button, a[href]")].filter((item) => !item.disabled);
    menu.setAttribute("role", "menu");
    menu.querySelectorAll("button, a[href]").forEach((item) => {
      item.setAttribute("role", "menuitem");
      item.tabIndex = -1;
    });
    button.setAttribute("aria-haspopup", "menu");
    const place2 = anchor(button, menu);
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    on2(menu, "toggle", (event) => event.newState === "open" && !menu.contains(document.activeElement) && items2()[0]?.focus());
    on2(menu, "keydown", (event) => {
      if (rove(event, items2())) return;
      if (event.key === "Tab") menu.hidePopover();
      else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
        const list3 = items2();
        const from2 = list3.indexOf(document.activeElement) + 1;
        const letter = event.key.toLowerCase();
        [...list3.slice(from2), ...list3.slice(0, from2)].find((item) => item.textContent.trim().toLowerCase().startsWith(letter))?.focus();
      }
    });
    on2(menu, "click", (event) => event.target.closest('[role="menuitem"]') && menu.hidePopover());
    on2(button, "keydown", (event) => {
      if (event.key !== "ArrowDown") return;
      event.preventDefault();
      place2();
      menu.showPopover();
    });
    on2(button, "click", place2);
    return () => stop.abort();
  }
  var init_menu = __esm({
    "src/js/behaviours/menu.js"() {
      init_dom();
    }
  });

  // src/js/behaviours/paint.js
  var paint_exports = {};
  __export(paint_exports, {
    start: () => start26
  });
  function start26(holder) {
    const stop = new AbortController();
    const on2 = (target2, type, handler, more = {}) => target2.addEventListener(type, handler, { signal: stop.signal, ...more });
    let value = null;
    let used = false;
    const changed3 = /* @__PURE__ */ new Set();
    const boxAt = (x, y) => document.elementFromPoint(x, y)?.closest("label")?.querySelector('input[type="checkbox"]');
    const mark2 = (box) => {
      if (!box || !holder.contains(box) || box.matches(":disabled") || box.checked === value) return;
      box.checked = value;
      if (!changed3.delete(box)) changed3.add(box);
      box.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const way2 = follow((x, y) => mark2(boxAt(x, y)));
    on2(holder, "pointerdown", (event) => {
      const box = boxAt(event.clientX, event.clientY);
      if (event.button !== 0 || !box || !holder.contains(box) || box.matches(":disabled")) return;
      event.preventDefault();
      value = !box.checked;
      used = true;
      box.focus({ preventScroll: true });
      mark2(box);
      way2.begin(event);
      holder.setPointerCapture(event.pointerId);
    });
    for (const type of ["pointermove", "pointerup"]) on2(holder, type, (event) => value !== null && way2.move(event));
    on2(holder, "lostpointercapture", () => {
      value = null;
      const all2 = [...changed3];
      changed3.clear();
      all2.forEach((box) => box.dispatchEvent(new Event("change", { bubbles: true })));
    });
    on2(holder, "click", (event) => {
      if (used && event.detail) event.preventDefault();
      used = false;
    }, { capture: true });
    return () => stop.abort();
  }
  var init_paint = __esm({
    "src/js/behaviours/paint.js"() {
      init_dom();
    }
  });

  // src/js/behaviours/password.js
  var password_exports = {};
  __export(password_exports, {
    score: () => score,
    start: () => start27
  });
  function score(text2) {
    if (!text2) return 0;
    const useful = new Set(text2).size + Math.max(0, text2.length - new Set(text2).size) * 0.25;
    const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((kind) => kind.test(text2)).length;
    const points = useful + (kinds - 1) * 1.5 - (/(?:0123|1234|2345|abcd|qwer|password|kode)/i.test(text2) ? 6 : 0);
    return points < 7 ? 1 : points < 10.5 ? 2 : points < 14.5 ? 3 : 4;
  }
  function start27(element) {
    const made2 = wrap(element, "input", "wui-adorn");
    if (!made2) return;
    const holder = made2.box;
    const input = made2.control;
    const stop = new AbortController();
    const show2 = h("button", {
      type: "button",
      class: "wui-button wui-plain wui-neutral wui-square wui-icon-eye",
      "aria-label": t("show"),
      "aria-pressed": "false",
      on: { click: () => {
        const visible = input.type === "password";
        input.type = visible ? "text" : "password";
        show2.setAttribute("aria-pressed", String(visible));
      } }
    });
    input.after(show2);
    let meter = null;
    const draw2 = () => {
      const value = score(input.value);
      meter.dataset.score = value;
      meter.className = `wui-strength wui-${["neutral", "danger", "warning", "info", "success"][value]}`;
      meter.lastChild.textContent = value ? t(["", "weak", "fair", "good", "strong"][value]) : "";
    };
    if ("strength" in element.dataset) {
      meter = h("div", { class: "wui-strength" }, h("i"), h("i"), h("i"), h("i"), h("span", { role: "status" }));
      holder.after(meter);
      input.addEventListener("input", draw2, { signal: stop.signal });
      keepDrawn(element, input, draw2, stop.signal);
    }
    const hide = () => {
      input.type = "password";
    };
    input.form?.addEventListener("submit", hide, { signal: stop.signal });
    return () => {
      stop.abort();
      show2.remove();
      meter?.remove();
      made2.unwrap();
    };
  }
  var init_password = __esm({
    "src/js/behaviours/password.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/pick.js
  var pick_exports = {};
  __export(pick_exports, {
    start: () => start28
  });
  function start28(element) {
    const made2 = wrap(element, "select", "wui-pick");
    if (!made2) return;
    const holder = made2.box;
    const select = made2.control;
    const listId = id("list");
    const name = select.labels?.[0]?.firstChild?.textContent?.trim() || select.getAttribute("aria-label") || "";
    const text2 = h("span", {});
    const status2 = h("div", { class: "wui-sr", role: "status" });
    const list3 = h("ul", { id: listId, class: "wui-list", role: "listbox", tabindex: "-1", "aria-label": name, "aria-multiselectable": select.multiple ? "true" : null });
    const search = h("input", { type: "text", class: "wui-input", role: "combobox", "aria-label": `${t("search")}: ${name}`, "aria-controls": listId, "aria-expanded": "true", "aria-autocomplete": "list", autocomplete: "off", placeholder: t("search") });
    const panel = h("div", { popover: "auto", id: id("pick") }, h("div", { class: "wui-pick-search" }, search), list3, status2);
    const button = h("button", { type: "button", class: "wui-input", popovertarget: panel.id, "aria-haspopup": "listbox" }, text2);
    holder.append(button, panel);
    anchor(button, panel);
    const tab = select.tabIndex;
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");
    let shown = [];
    let active = -1;
    const offered = (option) => !option.hidden && (option.value !== "" || !select.multiple && !select.required && !off(option));
    function label3() {
      const chosen3 = [...select.selectedOptions].filter((option) => option.value !== "").map((option) => option.label);
      text2.textContent = chosen3.length === 0 ? select.options[0]?.value === "" ? select.options[0].label : t("choose") : chosen3.length > 2 ? `${chosen3.length} ${t("selected")}` : chosen3.join(", ");
      button.setAttribute("aria-label", `${name}: ${text2.textContent}`);
      button.disabled = select.matches(":disabled");
      for (const attribute of ["aria-invalid", "aria-describedby"]) {
        const value = select.getAttribute(attribute);
        if (value === null) button.removeAttribute(attribute);
        else button.setAttribute(attribute, value);
      }
      shown.forEach(([option, item]) => item.setAttribute("aria-selected", String(option.selected)));
    }
    function draw2() {
      const term = search.value.trim().toLocaleLowerCase();
      let group2 = null;
      const rows = [];
      shown = [];
      for (const option of select.options) {
        if (!offered(option) || !option.label.toLocaleLowerCase().includes(term)) continue;
        const parent = option.parentElement;
        if (parent.localName === "optgroup" && parent !== group2) rows.push(h("li", { class: "wui-option-group", role: "presentation" }, parent.label));
        group2 = parent;
        const item = h("li", { id: `${listId}-${option.index}`, class: "wui-option", role: "option", "data-value": option.value, "aria-selected": String(option.selected), "aria-disabled": off(option) ? "true" : null }, option.label || t("choose"));
        rows.push(item);
        shown.push([option, item]);
      }
      if (rows.length === 0) rows.push(h("li", { class: "wui-option wui-muted", role: "option", "aria-disabled": "true" }, t("nothing")));
      list3.replaceChildren(...rows);
      if (term) status2.textContent = shown.length ? `${shown.length} ${t("found")}` : t("nothing");
      highlight(term ? 0 : Math.max(0, shown.findIndex(([option]) => option.selected)));
    }
    function highlight(index) {
      active = shown.length ? (index + shown.length) % shown.length : -1;
      shown.forEach(([, item], i) => item.classList.toggle("wui-active", i === active));
      if (active < 0) return search.removeAttribute("aria-activedescendant");
      search.setAttribute("aria-activedescendant", shown[active][1].id);
      shown[active][1].scrollIntoView({ block: "nearest" });
    }
    function choose(index) {
      const option = shown[index]?.[0];
      if (!option || off(option)) return;
      highlight(index);
      option.selected = select.multiple ? !option.selected : true;
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
      label3();
      if (!select.multiple) panel.hidePopover();
    }
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    on2(panel, "beforetoggle", (event) => {
      if (event.newState !== "open") return;
      panel.style.setProperty("min-width", `${button.offsetWidth}px`);
      search.value = "";
      status2.textContent = "";
      draw2();
    });
    on2(panel, "toggle", (event) => event.newState === "open" ? search.focus() : button.isConnected && document.activeElement === document.body && button.focus());
    on2(search, "input", draw2);
    on2(search, "keydown", (event) => {
      if (event.key === "ArrowDown") highlight(active + 1);
      else if (event.key === "ArrowUp") highlight(active - 1);
      else if (event.key === "Enter") choose(active);
      else return;
      event.preventDefault();
    });
    on2(list3, "pointerdown", (event) => event.pointerType === "mouse" && event.target !== list3 && event.preventDefault());
    on2(list3, "click", (event) => choose(shown.findIndex(([, item]) => item === event.target.closest("[data-value]"))));
    on2(button, "keydown", (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      panel.showPopover();
    });
    on2(select, "change", label3);
    on2(select, "focus", () => button.focus());
    closeOnLeave(panel, button, stop.signal);
    watchState(select, label3, stop.signal);
    const options = new MutationObserver(() => (panel.matches(":popover-open") ? draw2() : void 0, label3()));
    options.observe(select, { childList: true, subtree: true });
    const fieldset = select.closest("fieldset");
    if (fieldset) watchState(fieldset, label3, stop.signal);
    keepDrawn(element, select, label3, stop.signal);
    return () => {
      stop.abort();
      options.disconnect();
      button.remove();
      panel.remove();
      select.tabIndex = tab;
      select.removeAttribute("aria-hidden");
      made2.unwrap();
    };
  }
  var off;
  var init_pick = __esm({
    "src/js/behaviours/pick.js"() {
      init_dom();
      init_text();
      init_wrap();
      off = (option) => option.disabled || option.parentElement.localName === "optgroup" && option.parentElement.disabled;
    }
  });

  // src/js/behaviours/portrait.js
  var portrait_exports = {};
  __export(portrait_exports, {
    start: () => start29
  });
  function fill2(avatar, url, name) {
    const picture3 = url ? h("img", { src: url, alt: "" }) : null;
    avatar.replaceChildren(picture3 || initials(name));
  }
  async function square(file, size2) {
    const picture3 = await createImageBitmap(file);
    const side2 = Math.min(picture3.width, picture3.height);
    const canvas = h("canvas", { width: Math.min(size2, side2), height: Math.min(size2, side2) });
    canvas.getContext("2d").drawImage(picture3, (picture3.width - side2) / 2, (picture3.height - side2) / 2, side2, side2, 0, 0, canvas.width, canvas.height);
    picture3.close();
    return { url: canvas.toDataURL("image/jpeg", 0.88), blob: await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.88)) };
  }
  function start29(input) {
    if (input.type !== "file") return;
    const { save, remove, name = "" } = input.dataset;
    const size2 = Math.min(1024, Math.max(64, Number(input.dataset.size) || 320));
    const stop = new AbortController();
    const first = input.dataset.src || "";
    let url = first;
    input.id ||= id("portrait");
    const box = h("div", { class: "wui-portrait" });
    input.before(box);
    const face = h("span", { class: "wui-avatar", "aria-hidden": "true" });
    const circle = h("label", { class: "wui-portrait-circle", for: input.id }, face, h("i", { class: "wui-icon-camera", "aria-hidden": "true" }), h("span", { class: "wui-sr" }, t("pictureChange")));
    const away = h("button", { type: "button", class: "wui-button wui-plain wui-neutral wui-small" }, t("remove"));
    box.append(circle, input, ...remove || !save ? [away] : []);
    function show2() {
      fill2(face, url, name);
      away.hidden = !url || !save && url === first;
      if (!input.dataset.show) return;
      for (const other2 of document.querySelectorAll(`[data-wui-portrait="${CSS.escape(input.dataset.show)}"]`)) fill2(other2, url, name);
    }
    const tell = () => input.dispatchEvent(new CustomEvent("wui:portrait", { bubbles: true, detail: { url } }));
    async function send2(address, body) {
      const http = globalThis.WebLogic?.http;
      if (http) return http.request(address, { method: "POST", ...body ? { form: body } : {}, timeout: 12e4 });
      const reply = await fetch(address, { method: "POST", body });
      if (!reply.ok) throw new Error("");
      return reply;
    }
    async function choose() {
      const [file] = input.files;
      if (!file) return;
      const before2 = url;
      box.setAttribute("aria-busy", "true");
      try {
        if (!file.type.startsWith("image/")) throw new Error(t("fileType"));
        const small = await square(file, size2).catch(() => {
          throw new Error(t("fileType"));
        });
        url = small.url;
        show2();
        const chosen3 = new File([small.blob], "picture.jpg", { type: "image/jpeg" });
        if (!save) {
          const holder = new DataTransfer();
          holder.items.add(chosen3);
          input.files = holder.files;
        } else {
          const body = new FormData();
          body.set(input.name || "picture", chosen3);
          await send2(save, body);
          input.value = "";
          notify(t("pictureSaved"), { tone: "success" });
        }
        tell();
      } catch (error) {
        url = before2;
        input.value = "";
        show2();
        notify(error?.problem?.detail || error?.message || t("notDone"), { tone: "danger" });
      } finally {
        box.removeAttribute("aria-busy");
      }
    }
    input.addEventListener("change", choose, { signal: stop.signal });
    input.form?.addEventListener("reset", () => {
      if (save) return;
      url = first;
      setTimeout(show2);
    }, { signal: stop.signal });
    away.addEventListener("click", async () => {
      const before2 = url;
      url = save ? "" : first;
      input.value = "";
      show2();
      try {
        if (remove) await send2(remove);
        tell();
      } catch {
        url = before2;
        show2();
        notify(t("notDone"), { tone: "danger" });
      }
    }, { signal: stop.signal });
    const undo = classes(input, "wui-portrait-field");
    show2();
    return () => {
      stop.abort();
      undo();
      if (box.contains(input)) box.replaceWith(input);
      else box.remove();
    };
  }
  var initials;
  var init_portrait = __esm({
    "src/js/behaviours/portrait.js"() {
      init_dom();
      init_notify();
      init_text();
      init_wrap();
      initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word3) => [...word3][0]).join("").toUpperCase();
    }
  });

  // src/js/behaviours/range.js
  var range_exports = {};
  __export(range_exports, {
    start: () => start30
  });
  function start30(holder) {
    const input = holder.matches("input") ? holder : holder.querySelector('input[type="range"]');
    if (!input) return;
    input.classList.add("wui-range");
    const output = holder.querySelector("output");
    const draw2 = () => {
      const [min2, max2] = [Number(input.min || 0), Number(input.max || 100)];
      input.style.setProperty("--wui-fill", String(max2 > min2 ? (input.value - min2) / (max2 - min2) : 0));
      if (output) output.textContent = input.value;
    };
    const stop = new AbortController();
    input.addEventListener("input", draw2, { signal: stop.signal });
    keepDrawn(holder, input, draw2, stop.signal);
    return () => {
      stop.abort();
      input.style.removeProperty("--wui-fill");
    };
  }
  var init_range = __esm({
    "src/js/behaviours/range.js"() {
      init_dom();
    }
  });

  // src/js/shared/look.js
  function chosen(attribute, value) {
    own3.add(attribute);
    document.documentElement.setAttribute(attribute, value);
  }
  function follow2(next2) {
    for (const attribute of ["data-wui-theme", "data-wui-scheme", "data-wui-size"]) {
      const value = next2?.documentElement.getAttribute(attribute);
      if (value && !own3.has(attribute)) document.documentElement.setAttribute(attribute, value);
    }
  }
  var own3;
  var init_look = __esm({
    "src/js/shared/look.js"() {
      own3 = /* @__PURE__ */ new Set();
    }
  });

  // src/js/behaviours/settings.js
  var settings_exports = {};
  __export(settings_exports, {
    start: () => start31
  });
  function valuesOf(list3) {
    const boxes = {};
    for (const one3 of list3) if (one3.type === "checkbox") boxes[one3.name] = (boxes[one3.name] || 0) + 1;
    const values2 = {};
    for (const one3 of list3) {
      if (one3.type === "checkbox" && boxes[one3.name] > 1) {
        values2[one3.name] ||= [];
        if (one3.checked) values2[one3.name].push(one3.value);
      } else if (one3.type === "checkbox") values2[one3.name] = one3.checked;
      else if (one3.type === "radio") {
        if (one3.checked) values2[one3.name] = one3.value;
      } else values2[one3.name] = one3.multiple ? [...one3.selectedOptions].map((o) => o.value).join(",") : one3.value;
    }
    return values2;
  }
  function keep(sent) {
    for (const { one: one3, checked, value, selected } of sent) {
      if (secret(one3)) {
        if (one3.value === value) one3.value = "";
        one3.defaultValue = "";
      } else if (one3.type === "checkbox" || one3.type === "radio") one3.defaultChecked = checked;
      else if (selected) [...one3.options].forEach((option, i) => {
        option.defaultSelected = selected[i];
      });
      else one3.defaultValue = value;
    }
  }
  function start31(dialog) {
    const sections = [...dialog.querySelectorAll(":scope > section[data-title]")];
    if (!sections.length) return;
    const undo = classes(dialog, "wui-dialog", "wui-settings");
    const name = dialog.getAttribute("aria-label") || t("settingsName");
    if (!dialog.hasAttribute("aria-label")) dialog.setAttribute("aria-label", name);
    const forms = () => [...dialog.querySelectorAll("form[data-save]")];
    const dirty = () => forms().filter((form) => fields(form).some(changed2));
    const stop = new AbortController();
    const on2 = (target2, type, handler, more = {}) => target2.addEventListener(type, handler, { signal: stop.signal, ...more });
    let current = sections[0];
    let asked = false;
    let busy = false;
    const hide = () => dialog.querySelectorAll('[data-wui="password"] button[aria-pressed="true"]').forEach((one3) => one3.click());
    const tabs = sections.map((section) => {
      section.id ||= id("settings");
      const tab = h("button", { type: "button", role: "tab", id: `${section.id}-tab`, "aria-controls": section.id, class: `wui-tab${section.dataset.icon ? ` wui-icon-${section.dataset.icon}` : ""}` }, section.dataset.title);
      tab.addEventListener("click", () => select(section));
      section.setAttribute("role", "tabpanel");
      section.setAttribute("aria-labelledby", tab.id);
      return tab;
    });
    const list3 = h("div", { class: "wui-tabs wui-tabs-standing", role: "tablist", "aria-label": name }, tabs);
    const title = h("h2", {});
    const head = h("header", { class: "wui-settings-head" }, title, h("button", { type: "button", class: "wui-close", "aria-label": t("close"), on: { click: () => close() } }));
    const status2 = h("span", { class: "wui-muted", role: "status" });
    const save = h("button", { type: "button", class: "wui-button", on: { click: () => store() } }, t("layoutSave"));
    const revert = h("button", { type: "button", class: "wui-button wui-line", on: { click: () => {
      forms().forEach((form) => form.reset());
      asked = false;
      draw2();
    } } }, t("undo"));
    const foot = h("footer", { class: "wui-settings-foot", hidden: true }, status2, revert, save);
    const body = h("div", { class: "wui-settings-body" }, sections);
    dialog.append(head, list3, body, foot);
    function select(section, focus = false) {
      current = section;
      sections.forEach((one3, i) => {
        one3.hidden = one3 !== current;
        tabs[i].setAttribute("aria-selected", String(one3 === current));
        tabs[i].tabIndex = one3 === current ? 0 : -1;
      });
      title.textContent = sections.length === 1 || dialog.matches(".wui-settings-top, .wui-settings-small, .wui-settings-side") ? name : current.dataset.title;
      body.scrollTop = 0;
      const tab = tabs[sections.indexOf(current)];
      if (focus) tab.focus();
      tab.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
    function draw2() {
      const is = dirty().length > 0;
      foot.hidden = !is;
      if (!is) asked = false;
      status2.textContent = is ? t(asked ? "settingsAsk" : "settingsUnsaved") : "";
      revert.textContent = t(asked ? "settingsDiscard" : "undo");
    }
    function close() {
      if (busy) return;
      if (dirty().length && !asked) {
        asked = true;
        draw2();
        save.focus();
        return;
      }
      forms().forEach((form) => form.reset());
      hide();
      draw2();
      dialog.close();
    }
    async function store() {
      if (busy) return;
      const waiting3 = dirty();
      const wrong = waiting3.find((form) => !form.checkValidity());
      if (wrong) {
        select(wrong.closest("section[data-title]"));
        wrong.reportValidity();
        return;
      }
      busy = true;
      revert.disabled = true;
      save.setAttribute("aria-busy", "true");
      try {
        for (const form of waiting3) {
          const sent = picture2(fields(form));
          const values2 = valuesOf(fields(form));
          const address = form.dataset.save;
          const http = globalThis.WebLogic?.http;
          if (http) await http.request(address, { method: "POST", json: values2, key: `settings:${address}` });
          else if (!(await fetch(address, { method: "POST", body: JSON.stringify(values2), headers: { "Content-Type": "application/json" } })).ok) throw new Error("");
          keep(sent);
          hide();
          form.dispatchEvent(new CustomEvent("wui:settings", { bubbles: true, detail: { name: form.closest("section").id, values: values2 } }));
        }
        notify(t("settingsSaved"), { tone: "success" });
      } catch (error) {
        notify(error?.problem?.detail || error?.problem?.title || t("notDone"), { tone: "danger" });
      } finally {
        busy = false;
        revert.disabled = false;
        save.removeAttribute("aria-busy");
        draw2();
      }
    }
    for (const type of ["input", "change"]) on2(dialog, type, ({ target: target2 }) => {
      if (target2.dataset.look) chosen(`data-wui-${target2.dataset.look}`, target2.value);
      asked = false;
      draw2();
    });
    on2(dialog, "reset", () => setTimeout(draw2));
    on2(dialog, "submit", (event) => {
      if (!event.target.matches("form[data-save]")) return;
      event.preventDefault();
      if (dirty().length) store();
    });
    on2(list3, "keydown", (event) => rove(event, tabs, { horizontal: getComputedStyle(list3).display === "flex" }) && select(sections[tabs.indexOf(document.activeElement)]));
    on2(dialog, "cancel", (event) => {
      if (event.target !== dialog) return;
      event.preventDefault();
      close();
    });
    on2(dialog, "keydown", (event) => {
      if (event.key !== "Escape" || !dirty().length || dialog.querySelector(":popover-open")) return;
      event.preventDefault();
      close();
    });
    on2(document, "click", (event) => {
      const opener = event.target.closest?.(`[commandfor="${CSS.escape(dialog.id)}"]`);
      if (!opener) return;
      const section = sections.find((one3) => one3.id === opener.dataset.tab);
      select(section || current);
      for (const one3 of dialog.querySelectorAll("[data-look]")) {
        const now = document.documentElement.getAttribute(`data-wui-${one3.dataset.look}`);
        if (one3.type === "radio") one3.checked = one3.value === now;
        else if (now) one3.value = now;
      }
      if (!dialog.open && !("commandForElement" in HTMLButtonElement.prototype)) dialog.showModal();
    }, { capture: true });
    select(current);
    draw2();
    return () => {
      stop.abort();
      body.replaceWith(...sections);
      for (const one3 of sections) {
        one3.hidden = false;
        one3.removeAttribute("role");
        one3.removeAttribute("aria-labelledby");
      }
      head.remove();
      list3.remove();
      foot.remove();
      undo();
    };
  }
  var fields, changed2, secret, picture2;
  var init_settings = __esm({
    "src/js/behaviours/settings.js"() {
      init_dom();
      init_look();
      init_notify();
      init_text();
      init_wrap();
      fields = (form) => [...form.elements].filter((one3) => one3.name && !one3.name.startsWith("__") && one3.type !== "file" && !one3.matches('[data-look], [data-unwatched], [data-wl-save], [data-wui-send], button, [type="submit"]'));
      changed2 = (one3) => one3.type === "checkbox" || one3.type === "radio" ? one3.checked !== one3.defaultChecked : one3.localName === "select" ? [...one3.options].some((o) => o.selected !== o.defaultSelected) && !(![...one3.options].some((o) => o.defaultSelected) && one3.selectedIndex === 0) : one3.value !== one3.defaultValue;
      secret = (one3) => one3.type === "password" || one3.closest('[data-wui="password"]') !== null || /password$/.test(one3.autocomplete || "");
      picture2 = (list3) => list3.map((one3) => ({ one: one3, checked: one3.checked, value: one3.value, selected: one3.localName === "select" ? [...one3.options].map((o) => o.selected) : null }));
    }
  });

  // src/js/behaviours/sheet.js
  var sheet_exports = {};
  __export(sheet_exports, {
    start: () => start32
  });
  function start32(dialog) {
    let pulled = false;
    const undo = classes(dialog, "wui-dialog", "wui-sheet");
    const grip = h("button", { type: "button", class: "wui-sheet-grip", "aria-label": t("close"), on: { click: (event) => pulled && event.detail ? pulled = false : dialog.close() } });
    dialog.prepend(grip);
    let from2 = null;
    grip.addEventListener("pointerdown", (event) => {
      from2 = event.clientY;
      pulled = false;
      grip.setPointerCapture(event.pointerId);
    });
    grip.addEventListener("pointermove", (event) => {
      if (from2 === null) return;
      pulled ||= Math.abs(event.clientY - from2) > 6;
      dialog.style.setProperty("translate", `0 ${Math.max(0, event.clientY - from2)}px`);
    });
    for (const type of ["pointerup", "pointercancel"]) grip.addEventListener(type, (event) => {
      if (from2 === null) return;
      const far = event.clientY - from2;
      from2 = null;
      dialog.style.removeProperty("translate");
      if (far > dialog.offsetHeight * 0.3) dialog.close();
    });
    return () => {
      undo();
      grip.remove();
    };
  }
  var init_sheet = __esm({
    "src/js/behaviours/sheet.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/slide.js
  var slide_exports = {};
  __export(slide_exports, {
    start: () => start33
  });
  function start33(element) {
    const made2 = wrap(element, "select", "wui-slide-choice");
    if (!made2) return;
    const { box, control: select } = made2;
    let options = [];
    let buttons = [];
    const marker = h("i", { "aria-hidden": "true" });
    const group2 = h("div", { role: "radiogroup", "aria-label": nameOf(select) }, marker);
    box.append(group2);
    function build3() {
      options = [...select.options];
      if (options.length > 5) console.warn('wui: a sliding choice is for up to five options; use data-wui="pick" for more.', select);
      buttons = options.map((option) => h("button", { type: "button", role: "radio", class: option.dataset.icon ? `wui-icon-${option.dataset.icon}` : null }, h("span", {}, option.label)));
      group2.replaceChildren(marker, ...buttons);
      box.style.setProperty("--count", String(options.length));
    }
    build3();
    const tab = select.tabIndex;
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");
    function choose(index) {
      if (index === select.selectedIndex || options[index]?.disabled || locked(select)) return draw2();
      select.selectedIndex = index;
      draw2();
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    function draw2() {
      const at = Math.max(0, select.selectedIndex);
      for (const name of ["aria-invalid", "aria-describedby"]) select.hasAttribute(name) ? group2.setAttribute(name, select.getAttribute(name)) : group2.removeAttribute(name);
      if (select.required) group2.setAttribute("aria-required", "true");
      else group2.removeAttribute("aria-required");
      box.style.setProperty("--at", String(at));
      marker.className = options[at]?.dataset.tone ? `wui-${options[at].dataset.tone}` : "";
      buttons.forEach((button, i) => {
        button.setAttribute("aria-checked", String(i === select.selectedIndex));
        button.tabIndex = i === at ? 0 : -1;
        button.disabled = locked(select) || options[i].disabled;
      });
    }
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    const place2 = (event) => {
      const at = group2.getBoundingClientRect();
      const share = (event.clientX - at.x) / at.width;
      return (getComputedStyle(group2).direction === "rtl" ? 1 - share : share) * options.length - 0.5;
    };
    let from2 = null;
    let dragged = false;
    on2(group2, "pointerdown", (event) => {
      if (event.button !== 0 || locked(select)) return;
      from2 = event.clientX;
      dragged = false;
    });
    on2(group2, "pointermove", (event) => {
      if (from2 === null) return;
      if (event.buttons === 0) {
        from2 = null;
        return;
      }
      if (!dragged && Math.abs(event.clientX - from2) < 6) return;
      if (!dragged) {
        dragged = true;
        group2.setPointerCapture(event.pointerId);
        hold(box, true);
      }
      box.style.setProperty("--at", String(Math.min(options.length - 1, Math.max(0, place2(event)))));
    });
    const end2 = (event) => {
      if (from2 === null) return;
      from2 = null;
      if (!dragged) return;
      hold(box, false);
      if (event.type === "pointerup") choose(Math.min(options.length - 1, Math.max(0, Math.round(place2(event)))));
      else draw2();
    };
    on2(group2, "pointerup", end2);
    on2(group2, "pointercancel", end2);
    on2(group2, "click", (event) => {
      if (dragged) dragged = false;
      else if (event.target.closest("button")) choose(buttons.indexOf(event.target.closest("button")));
    });
    on2(group2, "keydown", (event) => {
      const open = buttons.filter((one3) => !one3.disabled);
      if (rove(event, open, { horizontal: true }) || rove(event, open)) choose(buttons.indexOf(document.activeElement));
    });
    on2(select, "focus", () => buttons[Math.max(0, select.selectedIndex)]?.focus());
    on2(select, "change", draw2);
    watchState(select, draw2, stop.signal);
    const other2 = new MutationObserver(() => {
      build3();
      draw2();
    });
    other2.observe(select, { childList: true, subtree: true });
    keepDrawn(element, select, draw2, stop.signal);
    return () => {
      stop.abort();
      other2.disconnect();
      group2.remove();
      select.tabIndex = tab;
      select.removeAttribute("aria-hidden");
      made2.unwrap();
    };
  }
  var init_slide = __esm({
    "src/js/behaviours/slide.js"() {
      init_dom();
      init_wrap();
    }
  });

  // src/js/behaviours/spark.js
  var spark_exports = {};
  __export(spark_exports, {
    start: () => start34
  });
  function start34(svg2) {
    const shape2 = (name, list3) => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", name);
      node.setAttribute("points", list3);
      return node;
    };
    const draw2 = () => {
      const values2 = (svg2.dataset.values || "").split(",").filter(Boolean).map(Number).filter(Number.isFinite);
      if (values2.length === 0) return svg2.replaceChildren();
      if (values2.length === 1) values2.push(values2[0]);
      const [low, high] = [Math.min(...values2), Math.max(...values2)];
      const points = values2.map((value, i) => `${(i / (values2.length - 1) * 100).toFixed(2)},${high === low ? 20 : (38 - (value - low) / (high - low) * 36).toFixed(2)}`).join(" ");
      svg2.replaceChildren(shape2("polygon", `0,40 ${points} 100,40`), shape2("polyline", points));
    };
    svg2.classList.add("wui-spark");
    svg2.setAttribute("viewBox", "0 0 100 40");
    svg2.setAttribute("preserveAspectRatio", "none");
    svg2.addEventListener("wui:refresh", draw2);
    draw2();
    return () => {
      svg2.removeEventListener("wui:refresh", draw2);
      svg2.replaceChildren();
    };
  }
  var init_spark = __esm({
    "src/js/behaviours/spark.js"() {
    }
  });

  // src/js/behaviours/spy.js
  var spy_exports = {};
  __export(spy_exports, {
    start: () => start35
  });
  function start35(nav) {
    const links2 = new Map([...nav.querySelectorAll('a[href^="#"]')].map((link2) => [target(link2), link2]));
    links2.delete(null);
    const visible = /* @__PURE__ */ new Set();
    const observer2 = new IntersectionObserver((entries) => {
      entries.forEach((entry2) => entry2.isIntersecting ? visible.add(entry2.target) : visible.delete(entry2.target));
      const current = [...links2.keys()].find((section) => visible.has(section));
      if (current) links2.forEach((link2, section) => section === current ? link2.setAttribute("aria-current", "location") : link2.removeAttribute("aria-current"));
    }, { rootMargin: "-10% 0px -60%" });
    links2.forEach((_, section) => observer2.observe(section));
    return () => observer2.disconnect();
  }
  var init_spy = __esm({
    "src/js/behaviours/spy.js"() {
      init_dom();
    }
  });

  // src/js/behaviours/sure.js
  var sure_exports = {};
  __export(sure_exports, {
    start: () => start36
  });
  function start36(button) {
    let timer2 = 0;
    let asked = 0;
    let before2 = [];
    let name = null;
    const back = () => {
      if (!timer2) return;
      clearTimeout(timer2);
      timer2 = 0;
      delete button.dataset.wuiSure;
      button.replaceChildren(...before2);
      if (name !== null) button.setAttribute("aria-label", name);
    };
    const refuse = (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const click = (event) => {
      if (timer2) {
        if (performance.now() - asked < TOO_SOON) refuse(event);
        else back();
        return;
      }
      refuse(event);
      before2 = [...button.childNodes];
      name = button.getAttribute("aria-label");
      const question = button.dataset.sure || t("sure");
      button.dataset.wuiSure = "";
      button.replaceChildren(question);
      if (name !== null) button.setAttribute("aria-label", `${name}: ${question}`);
      asked = performance.now();
      timer2 = setTimeout(back, 4e3);
    };
    const held = (event) => event.repeat && (event.key === "Enter" || event.key === " ") && refuse(event);
    button.setAttribute("aria-live", "polite");
    button.addEventListener("click", click, true);
    button.addEventListener("keydown", held, true);
    return () => {
      back();
      button.removeEventListener("click", click, true);
      button.removeEventListener("keydown", held, true);
    };
  }
  var TOO_SOON;
  var init_sure = __esm({
    "src/js/behaviours/sure.js"() {
      init_text();
      TOO_SOON = 500;
    }
  });

  // src/js/behaviours/table.js
  var table_exports = {};
  __export(table_exports, {
    start: () => start37
  });
  function start37(table) {
    const all2 = table.querySelector('thead input[type="checkbox"]');
    const rows = () => [...table.querySelectorAll('tbody > tr:not([hidden]) > :first-child input[type="checkbox"]')].filter((box) => !box.matches(":disabled"));
    const count3 = document.querySelector(`[data-wui-count="${CSS.escape(table.id)}"]`);
    let last4 = null;
    let shift = false;
    const show2 = () => {
      const boxes = rows();
      const on3 = boxes.filter((box) => box.checked).length;
      if (all2) {
        all2.checked = on3 > 0 && on3 === boxes.length;
        all2.indeterminate = on3 > 0 && on3 < boxes.length;
      }
      if (count3) count3.textContent = String(on3);
      table.dispatchEvent(new CustomEvent("wui:selection", { bubbles: true, detail: { count: on3 } }));
    };
    const stop = new AbortController();
    const on2 = (type, handler) => table.addEventListener(type, handler, { signal: stop.signal });
    on2("click", (event) => {
      shift = event.shiftKey;
    });
    on2("change", ({ target: target2 }) => {
      const boxes = rows();
      if (target2 === all2) boxes.forEach((box) => {
        box.checked = all2.checked;
      });
      else if (!boxes.includes(target2)) return;
      else {
        if (shift && boxes.includes(last4)) {
          const [from2, to] = [boxes.indexOf(last4), boxes.indexOf(target2)].sort((a, b) => a - b);
          boxes.slice(from2, to + 1).forEach((box) => {
            box.checked = target2.checked;
          });
        }
        last4 = target2;
      }
      shift = false;
      show2();
    });
    const observer2 = new MutationObserver(show2);
    observer2.observe(table, { childList: true, subtree: true });
    keepDrawn(table, all2 || rows()[0], show2, stop.signal);
    return () => {
      stop.abort();
      observer2.disconnect();
    };
  }
  var init_table = __esm({
    "src/js/behaviours/table.js"() {
      init_dom();
    }
  });

  // src/js/behaviours/tabs.js
  var tabs_exports = {};
  __export(tabs_exports, {
    start: () => start38
  });
  function start38(list3) {
    const tabs = [...list3.querySelectorAll('a[href^="#"]')].filter(target);
    if (tabs.length === 0) return;
    const holding = (hash) => {
      const place2 = hash.length > 1 && target({ hash });
      return place2 && tabs.find((tab) => target(tab)?.contains(place2));
    };
    let current = holding(location.hash) || tabs[0];
    const draw2 = () => tabs.forEach((tab) => {
      const on2 = tab === current;
      tab.setAttribute("aria-selected", String(on2));
      tab.tabIndex = on2 ? 0 : -1;
      const panel = target(tab);
      if (!panel) return;
      tab.id ||= `${panel.id}-tab`;
      tab.setAttribute("aria-controls", panel.id);
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      if (panel.hidden === on2) panel.hidden = !on2;
    });
    const select = (tab) => {
      current = tab;
      draw2();
    };
    list3.setAttribute("role", "tablist");
    tabs.forEach((tab) => tab.setAttribute("role", "tab"));
    draw2();
    const replaced = new MutationObserver(draw2);
    new Set(tabs.map((tab) => target(tab).parentElement)).forEach((parent) => replaced.observe(parent, { childList: true }));
    const stop = new AbortController();
    function follow3(hash) {
      const tab = holding(hash);
      if (!tab) return;
      select(tab);
      target({ hash }).scrollIntoView({ block: "nearest" });
    }
    addEventListener("hashchange", () => follow3(location.hash), { signal: stop.signal });
    document.addEventListener("click", (event) => {
      const link2 = event.target.closest?.('a[href^="#"]');
      if (link2 && !list3.contains(link2) && !event.defaultPrevented) follow3(link2.hash);
    }, { signal: stop.signal });
    list3.addEventListener("click", (event) => {
      const tab = event.target.closest('[role="tab"]');
      if (!tab) return;
      event.preventDefault();
      select(tab);
    }, { signal: stop.signal });
    list3.addEventListener("keydown", (event) => rove(event, tabs, { horizontal: !list3.classList.contains("wui-tabs-standing") }) && select(document.activeElement), { signal: stop.signal });
    return () => {
      stop.abort();
      replaced.disconnect();
    };
  }
  var init_tabs = __esm({
    "src/js/behaviours/tabs.js"() {
      init_dom();
    }
  });

  // src/js/behaviours/tally.js
  var tally_exports = {};
  __export(tally_exports, {
    start: () => start39
  });
  function start39(element) {
    const calm3 = matchMedia("(prefers-reduced-motion: reduce)");
    const unit2 = element.dataset.unit || "";
    const parse4 = () => Number(element.dataset.wuiValue ?? element.textContent.replace(unit2, "").replace(/[^\d.-]/g, ""));
    let shown = 0;
    let frame3 = 0;
    const write2 = (value, digits2) => {
      element.textContent = value.toLocaleString(language(), { minimumFractionDigits: digits2, maximumFractionDigits: digits2 }) + unit2;
    };
    const roll = () => {
      const goal = parse4();
      if (!Number.isFinite(goal) || goal === shown) return;
      cancelAnimationFrame(frame3);
      const digits2 = Number(element.dataset.decimals ?? (String(goal).split(".")[1] || "").length);
      const [from2, begin2] = [shown, performance.now()];
      shown = goal;
      if (calm3.matches || document.hidden) return write2(goal, digits2);
      const next2 = (now) => {
        const part = Math.min(1, (now - begin2) / 700);
        write2(from2 + (goal - from2) * (1 - (1 - part) ** 3), digits2);
        if (part < 1) frame3 = requestAnimationFrame(next2);
      };
      frame3 = requestAnimationFrame(next2);
    };
    const observer2 = new MutationObserver(roll);
    observer2.observe(element, { attributes: true, attributeFilter: ["data-wui-value"] });
    roll();
    return () => {
      cancelAnimationFrame(frame3);
      observer2.disconnect();
      write2(shown, Number(element.dataset.decimals ?? 0));
    };
  }
  var init_tally = __esm({
    "src/js/behaviours/tally.js"() {
      init_text();
    }
  });

  // src/js/behaviours/tile.js
  var tile_exports = {};
  __export(tile_exports, {
    start: () => start40
  });
  function start40(label3) {
    const input = label3.querySelector("input");
    if (!input) return;
    const [on2, off2] = (label3.dataset.words || "On/Off").split("/");
    const undo = classes(label3, "wui-tile");
    const icon = h("span", { class: `wui-tile-icon wui-icon-${label3.dataset.icon || "power"}`, "aria-hidden": "true" });
    const state2 = h("small", { "data-on": on2, "data-off": off2, "aria-hidden": "true" });
    input.setAttribute("role", "switch");
    label3.prepend(icon);
    const name = h("span", {}, ...[...label3.childNodes].filter((node) => node.nodeType === 3));
    input.after(name, state2);
    let frame3 = null;
    const window_ = label3.dataset.settings;
    if (window_) {
      frame3 = h("div", { class: "wui-tile-box" });
      label3.before(frame3);
      frame3.append(label3, h("button", { type: "button", class: "wui-tool wui-icon-settings", commandfor: window_, command: "show-modal", "aria-label": `${t("settingsName")}: ${name.textContent.trim()}` }));
    }
    return () => {
      if (frame3?.contains(label3)) frame3.replaceWith(label3);
      else frame3?.remove();
      undo();
      icon.remove();
      state2.remove();
      name.replaceWith(...name.childNodes);
    };
  }
  var init_tile = __esm({
    "src/js/behaviours/tile.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/tip.js
  var tip_exports = {};
  __export(tip_exports, {
    start: () => start41
  });
  function start41(element) {
    const text2 = element.getAttribute("title");
    if (!text2) return;
    const tip = h("div", { popover: "manual", id: id("tip"), class: "wui-tip", role: "tooltip" }, text2);
    element.removeAttribute("title");
    const described = element.getAttribute("aria-describedby");
    element.setAttribute("aria-describedby", `${described || ""} ${tip.id}`.trim());
    element.after(tip);
    anchor(element, tip);
    let timer2 = 0;
    const show2 = (wait2) => {
      clearTimeout(timer2);
      timer2 = setTimeout(() => tip.isConnected && !tip.matches(":popover-open") && tip.showPopover(), wait2);
    };
    const hide = () => {
      clearTimeout(timer2);
      if (tip.matches(":popover-open")) tip.hidePopover();
    };
    const leave = () => {
      clearTimeout(timer2);
      timer2 = setTimeout(hide, 200);
    };
    const stop = new AbortController();
    const on2 = (target2, type, handler, capture = false) => target2.addEventListener(type, handler, { signal: stop.signal, capture });
    on2(element, "pointerenter", () => show2(300));
    on2(element, "focus", () => element.matches(":focus-visible") && show2(0));
    on2(element, "pointerleave", leave);
    on2(tip, "pointerenter", () => clearTimeout(timer2));
    on2(tip, "pointerleave", leave);
    for (const type of ["blur", "click"]) on2(element, type, hide);
    on2(document, "keydown", (event) => {
      if (event.key !== "Escape" || !tip.matches(":popover-open")) return;
      event.preventDefault();
      hide();
    }, true);
    return () => {
      stop.abort();
      clearTimeout(timer2);
      tip.remove();
      element.setAttribute("title", text2);
      if (described) element.setAttribute("aria-describedby", described);
      else element.removeAttribute("aria-describedby");
    };
  }
  var init_tip = __esm({
    "src/js/behaviours/tip.js"() {
      init_dom();
    }
  });

  // src/js/behaviours/unlock.js
  var unlock_exports = {};
  __export(unlock_exports, {
    start: () => start42
  });
  function start42(button) {
    const undo = classes(button, "wui-unlock");
    const handle = h("i", { class: `wui-icon-${button.dataset.icon || "right"}`, "aria-hidden": "true" });
    const text2 = h("span", {}, ...button.childNodes);
    const question = h("span", { class: "wui-sr", role: "status" });
    button.append(handle, text2, question);
    let pushed = false;
    let from2 = null;
    let asked = 0;
    const stop = new AbortController();
    const on2 = (type, handler, capture = false) => button.addEventListener(type, handler, { signal: stop.signal, capture });
    const back = () => {
      from2 = null;
      button.style.setProperty("--at", "0");
      delete button.dataset.moving;
      hold(button, false);
    };
    const share = (event) => {
      const way2 = button.clientWidth - handle.offsetWidth;
      const side2 = getComputedStyle(button).direction === "rtl" ? -1 : 1;
      return Math.min(1, Math.max(0, (event.clientX - from2) * side2 / (way2 || 1)));
    };
    on2("pointerdown", (event) => {
      if (event.button !== 0 || button.disabled || !handle.contains(event.target)) return;
      from2 = event.clientX;
      button.dataset.moving = "";
      button.setPointerCapture(event.pointerId);
      hold(button, true);
    });
    on2("pointermove", (event) => from2 !== null && button.style.setProperty("--at", String(share(event))));
    on2("pointerup", (event) => {
      if (from2 === null) return;
      const done = share(event) > 0.92;
      back();
      if (!done) return;
      pushed = true;
      button.click();
      pushed = false;
    });
    on2("pointercancel", back);
    on2("click", (event) => {
      if (pushed) return;
      const now = performance.now();
      if (event.detail === 0 && asked && now - asked > 500 && now - asked < 5e3) {
        asked = 0;
        question.textContent = "";
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.detail === 0 && !(asked && now - asked < 500)) {
        asked = now;
        question.textContent = t("sure");
        question.classList.remove("wui-sr");
        setTimeout(() => {
          question.textContent = "";
          question.classList.add("wui-sr");
        }, 5e3);
      }
    }, true);
    return () => {
      stop.abort();
      undo();
      button.replaceChildren(...text2.childNodes);
    };
  }
  var init_unlock = __esm({
    "src/js/behaviours/unlock.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/widget.js
  var widget_exports = {};
  __export(widget_exports, {
    start: () => start43
  });
  function start43(widget) {
    const undo = classes(widget, "wui-card", "wui-widget");
    const tools = (widget.dataset.tools ?? "fold wide full close").split(" ");
    const title = widget.dataset.title || "";
    widget.id ||= `widget-${title.toLowerCase().replace(/\W+/g, "-")}`;
    const body = h("div", { class: "wui-card-body", id: `${widget.id}-body` }, ...widget.childNodes);
    const tool = (name, icon, run) => h("button", { type: "button", class: `wui-tool wui-icon-${icon}`, "data-tool": name, on: { click: run } });
    const buttons = {
      fold: tool("fold", "chevron", () => state2("collapsed", !("collapsed" in widget.dataset))),
      wide: tool("wide", "wide", () => state2("wide", !("wide" in widget.dataset))),
      full: tool("full", "expand", () => full(widget.popover !== "manual")),
      close: tool("close", "close", () => close())
    };
    const heading = h(widget.dataset.level ? `h${widget.dataset.level}` : "h2", { class: widget.dataset.icon ? `wui-icon-${widget.dataset.icon}` : null, id: `${widget.id}-title` }, title);
    const head = h("div", { class: "wui-card-head" }, heading, h("div", { class: "wui-tools" }, Object.entries(buttons).filter(([name]) => tools.includes(name)).map(([, button]) => button)));
    widget.append(head, body);
    widget.setAttribute("aria-labelledby", heading.id);
    const say3 = () => widget.dispatchEvent(new CustomEvent("wui:layout", { bubbles: true, detail: { id: widget.id } }));
    const widest = widget.dataset.wide || "";
    function state2(name, on2) {
      if (on2) widget.dataset[name] = name === "wide" ? widest : "";
      else delete widget.dataset[name];
      say3();
    }
    function draw2() {
      const folded = "collapsed" in widget.dataset && widget.popover !== "manual";
      body.hidden = folded;
      const names = { fold: t(folded ? "unfold" : "fold"), wide: t("wide" in widget.dataset ? "narrow" : "wide"), full: t(widget.popover === "manual" ? "leaveFull" : "full"), close: t("close") };
      for (const [name, button] of Object.entries(buttons)) button.setAttribute("aria-label", `${names[name]}: ${title}`);
      buttons.fold.setAttribute("aria-expanded", String(!folded));
      buttons.fold.setAttribute("aria-controls", body.id);
      buttons.wide.setAttribute("aria-pressed", String("wide" in widget.dataset));
      buttons.full.classList.toggle("wui-icon-shrink", widget.popover === "manual");
      buttons.full.classList.toggle("wui-icon-expand", widget.popover !== "manual");
    }
    function full(on2) {
      if (on2) {
        widget.popover = "manual";
        widget.showPopover();
      } else {
        widget.hidePopover();
        widget.removeAttribute("popover");
      }
      draw2();
      buttons.full.focus();
    }
    function close() {
      if (widget.popover === "manual") full(false);
      const next2 = widget.nextElementSibling?.querySelector("button, input, select") || widget.closest('[data-wui="board"]');
      widget.hidden = true;
      say3();
      next2?.focus?.();
      notify(`${title}: ${t("closed")}`, { tone: "neutral", action: { text: t("undo"), run: () => open() } });
    }
    function open() {
      widget.hidden = false;
      say3();
      buttons.close.focus();
    }
    const stop = new AbortController();
    widget.addEventListener("wui:open", open, { signal: stop.signal });
    widget.addEventListener("keydown", (event) => event.key === "Escape" && widget.popover === "manual" && full(false), { signal: stop.signal });
    document.addEventListener("focusin", ({ target: target2 }) => widget.popover === "manual" && !widget.contains(target2) && !target2.closest("dialog, [popover]") && full(false), { signal: stop.signal });
    const observer2 = new MutationObserver(draw2);
    observer2.observe(widget, { attributes: true, attributeFilter: ["data-collapsed", "data-wide"] });
    draw2();
    return () => {
      stop.abort();
      observer2.disconnect();
      undo();
      widget.append(...body.childNodes);
      head.remove();
      body.remove();
    };
  }
  var init_widget = __esm({
    "src/js/behaviours/widget.js"() {
      init_dom();
      init_text();
      init_wrap();
      init_notify();
    }
  });

  // src/js/behaviours/ago.js
  var ago_exports = {};
  __export(ago_exports, {
    start: () => start44
  });
  function start44(time) {
    const text2 = time.textContent;
    const clock = ago(time);
    const read6 = () => clock.set(time.dataset.wuiValue || time.getAttribute("datetime"));
    time.dataset.wuiDraws = "";
    read6();
    const observer2 = new MutationObserver(read6);
    observer2.observe(time, { attributes: true, attributeFilter: ["data-wui-value"] });
    return () => {
      observer2.disconnect();
      clock.stop();
      time.textContent = text2;
    };
  }
  var init_ago2 = __esm({
    "src/js/behaviours/ago.js"() {
      init_ago();
    }
  });

  // src/js/behaviours/bars.js
  var bars_exports = {};
  __export(bars_exports, {
    start: () => start45
  });
  function start45(element) {
    const made2 = wrap(element, 'input[type="range"]', "wui-bars");
    if (!made2) return;
    const { box, control: input } = made2;
    const [min2, max2, step] = [Number(input.min || 0), Number(input.max || 100), Number(input.step) || 1];
    const count3 = Math.min(10, Math.round((max2 - min2) / step));
    const words4 = (input.dataset.words || "").split(",").map((one3) => one3.trim());
    const bars = h("div", { class: "wui-bars-row", "aria-hidden": "true" }, Array.from({ length: count3 }, (_, i) => {
      const bar2 = h("i");
      bar2.style.setProperty("--tall", String((i + 1) / count3));
      return bar2;
    }));
    const text2 = h("span", { class: "wui-bars-text", "aria-hidden": "true" }, h("span", {}, nameOf(input)), h("strong", {}));
    box.append(text2, bars);
    const at = () => Math.round((input.value - min2) / step);
    const draw2 = () => {
      [...bars.children].forEach((bar2, i) => bar2.toggleAttribute("data-on", i < at()));
      const word3 = words4[at()] || (at() === 0 && min2 === 0 ? t("sOff") : `${input.value}${input.dataset.unit || ""}`);
      text2.lastChild.textContent = word3;
      input.setAttribute("aria-valuetext", word3);
      box.toggleAttribute("data-off", locked(input));
    };
    const put3 = (index) => {
      const old = input.value;
      input.value = String(min2 + Math.min(count3, Math.max(0, index)) * step);
      if (input.value !== old) input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const place2 = (event) => {
      const row = bars.getBoundingClientRect();
      const share = (event.clientX - row.x) / row.width;
      return Math.ceil((getComputedStyle(bars).direction === "rtl" ? 1 - share : share) * count3);
    };
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    let before2 = null;
    on2(bars, "pointerdown", (event) => {
      if (event.button !== 0 || locked(input)) return;
      event.preventDefault();
      input.focus({ preventScroll: true });
      before2 = input.value;
      bars.setPointerCapture(event.pointerId);
      hold(box, true);
      const to = place2(event);
      put3(to === 1 && at() === 1 ? 0 : to);
    });
    on2(bars, "pointermove", (event) => before2 !== null && event.buttons && Math.abs(event.movementX) > 0 && put3(place2(event)));
    on2(bars, "lostpointercapture", () => {
      if (before2 !== null && input.value !== before2) input.dispatchEvent(new Event("change", { bubbles: true }));
      before2 = null;
      hold(box, false);
    });
    on2(input, "input", draw2);
    watchState(input, draw2, stop.signal);
    keepDrawn(element, input, draw2, stop.signal);
    return () => {
      stop.abort();
      bars.remove();
      text2.remove();
      made2.unwrap();
    };
  }
  var init_bars = __esm({
    "src/js/behaviours/bars.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/small.js
  var small_exports = {};
  __export(small_exports, {
    start: () => start46
  });
  function start46(element) {
    const battery = element.dataset.wui === "battery";
    const made2 = wrap(element, "meter", battery ? "wui-battery" : "wui-signal");
    if (!made2) return;
    const { box, control: meter } = made2;
    const picture3 = battery ? h("i", { "aria-hidden": "true" }, h("b")) : h("i", { "aria-hidden": "true" }, h("b"), h("b"), h("b"), h("b"));
    const text2 = h("span", { "aria-hidden": "true" });
    box.append(picture3, text2);
    const draw2 = () => {
      const share = Math.min(1, Math.max(0, (meter.value - meter.min) / (meter.max - meter.min || 1)));
      const weak = meter.hasAttribute("low") ? meter.value <= meter.low : share < 0.2;
      const charging = meter.dataset.charging !== void 0 && meter.dataset.charging !== "false";
      const number5 = battery && meter.dataset.unit === void 0 ? `${Math.round(share * 100)}%` : `${Math.round(meter.value)}${meter.dataset.unit ?? ""}`;
      box.classList.toggle("wui-danger", weak && !charging);
      box.classList.toggle("wui-success", battery && (!weak || charging));
      box.toggleAttribute("data-charging", charging);
      if (battery) picture3.firstChild.style.setProperty("width", `${share * 100}%`);
      else [...picture3.children].forEach((bar2, i) => bar2.toggleAttribute("data-on", share > i / 4 + (i ? 1e-3 : -1) && meter.value > meter.min));
      text2.textContent = "plain" in meter.dataset ? "" : number5;
      const words4 = `${nameOf(meter)} ${number5}${charging ? `, ${t("charging")}` : weak ? `, ${t(battery ? "batteryLow" : "signalWeak")}` : ""}`.trim();
      box.title = words4;
      meter.textContent = number5;
      meter.setAttribute("aria-valuetext", words4);
    };
    const stop = new AbortController();
    keepDrawn(element, null, draw2, stop.signal);
    const observer2 = new MutationObserver(draw2);
    observer2.observe(meter, { attributes: true, attributeFilter: ["value", "data-charging", "low"] });
    return () => {
      stop.abort();
      observer2.disconnect();
      picture3.remove();
      text2.remove();
      box.removeAttribute("title");
      made2.unwrap();
    };
  }
  var init_small = __esm({
    "src/js/behaviours/small.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/shared/shown.js
  function shows(element, className, draw2) {
    const name = element.dataset.name ?? element.textContent.trim();
    const before2 = [...element.childNodes];
    const added = className.split(" ").filter((one3) => !element.classList.contains(one3));
    element.classList.add(...added);
    element.dataset.wuiDraws = "";
    const read6 = () => element.dataset.wuiValue ?? element.dataset.value ?? "";
    const parts2 = { name, box: h("span", { class: "wui-shown" }) };
    const quiet = !element.hasAttribute("role");
    if (quiet) element.setAttribute("role", "group");
    element.replaceChildren(parts2.box);
    let last4;
    const run = (force) => {
      const value = read6();
      if (force !== true && value === last4) return;
      draw2(value, last4, parts2);
      last4 = value;
    };
    run(true);
    const observer2 = new MutationObserver(() => run());
    observer2.observe(element, { attributes: true, attributeFilter: ["data-value", "data-wui-value"] });
    const again = () => run(true);
    element.addEventListener("wui:refresh", again);
    return () => {
      observer2.disconnect();
      element.removeEventListener("wui:refresh", again);
      delete element.dataset.wuiDraws;
      if (quiet) element.removeAttribute("role");
      element.classList.remove(...added);
      element.replaceChildren(...before2);
    };
  }
  var numberOf, zones, zoneOf;
  var init_shown = __esm({
    "src/js/shared/shown.js"() {
      init_dom();
      numberOf = (text2) => text2 === "" || text2 === null || text2 === void 0 || !Number.isFinite(Number(text2)) ? null : Number(text2);
      zones = (text2) => (text2 || "").split(";").map((one3) => one3.split(":").map((part) => part.trim())).filter(([from2]) => from2 !== "").map(([from2, name = "", tone2 = "neutral"]) => ({ from: Number(from2), name, tone: tone2 })).sort((a, b) => a.from - b.from);
      zoneOf = (list3, value) => list3.filter((zone) => zone.from <= value).at(-1) || list3[0];
    }
  });

  // src/js/behaviours/compass.js
  var compass_exports = {};
  __export(compass_exports, {
    start: () => start47
  });
  function start47(element) {
    const names = t("compass").split(" ");
    let turned = null;
    const needle = svg("path", { d: "M50,16L58,44L50,38L42,44Z", class: "needle" });
    const marks = Array.from({ length: 24 }, (_, i) => {
      const [a, b] = [point(i * 15, 46), point(i * 15, i % 6 ? 43 : 40)];
      return svg("path", { d: `M${a}L${b}`, class: i % 6 ? "mark" : "mark main" });
    });
    const words4 = [0, 2, 4, 6].map((i) => {
      const [x, y] = point(i * 45, 32);
      return svg("text", { x, y, dy: "0.35em", "text-anchor": "middle" }, names[i]);
    });
    const rose = svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }, svg("circle", { cx: 50, cy: 50, r: 47, class: "ring" }), ...marks, ...words4, svg("g", { class: "turns" }, needle));
    const speed = h("strong", {});
    const from2 = h("small", {});
    const undo = shows(element, "wui-compass", (text2, before2, { name, box }) => {
      const given = numberOf(text2);
      const value = ((given ?? 0) % 360 + 360) % 360;
      needle.toggleAttribute("hidden", given === null);
      turned = turned === null ? value : turned + ((value - turned) % 360 + 540) % 360 - 180;
      rose.lastChild.style.setProperty("transform", `rotate(${turned}deg)`);
      from2.textContent = given === null ? t("unknown") : `${names[Math.round(value / 45) % 8]} · ${Math.round(value)}°`;
      if (!rose.isConnected || !box.contains(rose)) box.replaceChildren(rose, h("span", { class: "wui-compass-text" }, h("span", {}, name), speed, from2));
      const now = numberOf(element.dataset.speed);
      speed.textContent = element.dataset.speed === void 0 ? "" : now === null ? "–" : now.toLocaleString(language(), { maximumFractionDigits: 1 }) + (element.dataset.unit || "");
    });
    const stop = element.dataset.speedLive ? on(element.dataset.speedLive, (value) => {
      element.dataset.speed = String(value);
      element.dispatchEvent(new Event("wui:refresh"));
    }) : () => {
    };
    return () => {
      stop();
      undo();
    };
  }
  var init_compass = __esm({
    "src/js/behaviours/compass.js"() {
      init_dom();
      init_live();
      init_shown();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/countdown.js
  var countdown_exports = {};
  __export(countdown_exports, {
    start: () => start48
  });
  function start48(element) {
    const { dataset } = element;
    const name = element.textContent.trim();
    const control = "control" in dataset;
    const before2 = [...element.childNodes];
    let whole2 = dataset.until ? Math.max(1, (new Date(dataset.until) - new Date(dataset.from || Date.now())) / 1e3) : Number(dataset.seconds || 60);
    if (!(whole2 > 0)) return console.warn("wui: a countdown needs data-seconds, or a date and time in data-until.", element);
    element.classList.add("wui-countdown");
    element.setAttribute("role", "timer");
    dataset.wuiDraws = "";
    let end2 = dataset.until ? new Date(dataset.until).getTime() : Date.now() + whole2 * 1e3;
    let left = control ? whole2 : null;
    let ended = false;
    let timer2 = 0;
    const fill3 = svg("circle", { cx: 50, cy: 50, r: 42, pathLength: 100, class: "wui-dial-fill" });
    const ring2 = svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }, svg("circle", { cx: 50, cy: 50, r: 42, class: "wui-dial-track" }), fill3);
    const time = h("strong", {});
    const toggle = h("button", { type: "button", class: "wui-tool", on: { click: () => left === null ? pause() : go(true) } });
    const again = h("button", { type: "button", class: "wui-tool wui-icon-previous", "aria-label": `${t("startOver")}: ${name}`, on: { click: () => {
      pause();
      left = whole2;
      ended = false;
      draw2();
    } } });
    element.replaceChildren(ring2, h("span", { class: "wui-dial-middle" }, name && h("small", {}, name), time, control && h("span", {}, toggle, again)));
    const rest = () => left ?? (end2 - Date.now()) / 1e3;
    function draw2() {
      const now = Math.max(0, rest());
      time.textContent = text(now);
      fillArc(fill3, now / whole2);
      element.classList.toggle("wui-danger", now <= Math.min(10, whole2 * 0.2) && !ended && left === null);
      toggle.className = `wui-tool wui-icon-${left === null ? "pause" : "play"}`;
      toggle.setAttribute("aria-label", `${t(left === null ? "pause" : "begin")}: ${name}`);
      if (now > 0 || ended || left !== null) return;
      ended = true;
      clearInterval(timer2);
      left = 0;
      element.dispatchEvent(new CustomEvent("wui:ended", { bubbles: true, detail: { name: dataset.name || element.id } }));
    }
    function run() {
      clearInterval(timer2);
      timer2 = setInterval(draw2, 250);
      draw2();
    }
    function go(again2 = false) {
      if (again2 && left <= 0) left = whole2;
      end2 = Date.now() + left * 1e3;
      left = null;
      ended = false;
      run();
    }
    function pause() {
      if (left !== null) return;
      left = Math.max(0, rest());
      clearInterval(timer2);
      draw2();
    }
    const news = new MutationObserver(() => {
      const seconds = numberOf(dataset.wuiValue);
      if (seconds === null) return;
      whole2 = Math.max(whole2, seconds);
      left = seconds;
      go();
    });
    news.observe(element, { attributes: true, attributeFilter: ["data-wui-value"] });
    if (control) draw2();
    else run();
    return () => {
      clearInterval(timer2);
      news.disconnect();
      delete dataset.wuiDraws;
      element.classList.remove("wui-countdown", "wui-danger");
      element.removeAttribute("role");
      element.replaceChildren(...before2);
    };
  }
  var text;
  var init_countdown = __esm({
    "src/js/behaviours/countdown.js"() {
      init_dom();
      init_shown();
      init_text();
      init_wrap();
      text = (seconds) => {
        const s = Math.max(0, Math.ceil(seconds));
        const [hours, minutes] = [Math.floor(s / 3600), Math.floor(s % 3600 / 60)];
        return `${hours ? `${hours}:${String(minutes).padStart(2, "0")}` : minutes}:${String(s % 60).padStart(2, "0")}`;
      };
    }
  });

  // src/js/behaviours/feed.js
  var feed_exports = {};
  __export(feed_exports, {
    start: () => start49
  });
  function start49(list3) {
    const undo = classes(list3, "wui-timeline", "wui-feed");
    const keep2 = Number(list3.dataset.keep || 20);
    const clocks = /* @__PURE__ */ new Map();
    list3.dataset.empty ??= t("nothingYet");
    if (!list3.hasAttribute("role")) list3.setAttribute("role", "log");
    const add = ({ text: text2, tone: tone2, icon, at = Date.now() }) => {
      const [, first, rest] = /^(\w+):\s*(.+)$/s.exec(String(text2)) || [];
      const known2 = !tone2 && TONES4.includes(first);
      const time = h("time", { "aria-live": "off" });
      const row = h("li", { class: `wui-${known2 ? first : TONES4.includes(tone2) ? tone2 : "neutral"}` }, h("span", { class: icon && /^[a-z]+$/.test(icon) ? `wui-icon-${icon}` : null }, known2 ? rest : String(text2)), time);
      list3.prepend(row);
      const clock = ago(time);
      clock.set(new Date(at).toISOString());
      clocks.set(row, clock);
      while (list3.children.length > keep2) {
        clocks.get(list3.lastElementChild)?.stop();
        clocks.delete(list3.lastElementChild);
        list3.lastElementChild.remove();
      }
    };
    const stop = new AbortController();
    list3.addEventListener("wui:feed", ({ detail }) => add(detail), { signal: stop.signal });
    for (const type of (list3.dataset.from || "").split(" ").filter(Boolean)) document.addEventListener(`wui:${type}`, ({ detail }) => add({ text: `${detail.name ?? ""} ${detail.what ?? detail.value ?? ""}`.trim(), tone: "info" }), { signal: stop.signal });
    const off2 = list3.dataset.live ? on(list3.dataset.live, (value) => add({ text: value })) : () => {
    };
    return () => {
      stop.abort();
      off2();
      clocks.forEach((clock) => clock.stop());
      undo();
    };
  }
  var TONES4;
  var init_feed = __esm({
    "src/js/behaviours/feed.js"() {
      init_dom();
      init_ago();
      init_live();
      init_text();
      init_wrap();
      TONES4 = ["success", "info", "warning", "danger", "neutral", "primary"];
    }
  });

  // src/js/behaviours/keypad.js
  var keypad_exports = {};
  __export(keypad_exports, {
    start: () => start50
  });
  function start50(element) {
    const made2 = wrap(element, "input", "wui-keypad");
    if (!made2) return;
    const { box, control: input } = made2;
    const whole2 = Number(input.dataset.length || input.maxLength > 0 && input.maxLength || 0);
    const dots = h("div", { class: "wui-keypad-dots", "aria-hidden": "true" });
    const keys2 = h("div", { class: "wui-keypad-keys", role: "group", "aria-label": nameOf(input) });
    box.append(dots, keys2);
    input.inputMode ||= "numeric";
    input.autocomplete ||= "off";
    let sent = "";
    const tell = (type) => input.dispatchEvent(new Event(type, { bubbles: true }));
    const put3 = (value) => {
      input.value = value;
      tell("input");
    };
    function press(what) {
      if (input.disabled || input.getAttribute("aria-busy") === "true") return;
      if (what === "back") put3(input.value.slice(0, -1));
      else if (what === "ok") finish();
      else if (!whole2 || input.value.length < whole2) put3(input.value + what);
    }
    function finish() {
      if (input.value === "" || input.value === sent) return;
      sent = input.value;
      tell("change");
      box.dispatchEvent(new CustomEvent("wui:code", { bubbles: true, detail: { name: input.name, value: input.value } }));
    }
    function build3() {
      const digits2 = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
      if ("mix" in input.dataset) {
        const chance = crypto.getRandomValues(new Uint32Array(10));
        digits2.sort((a, b) => chance[a] - chance[b]);
      }
      const key = (value) => h("button", { type: "button", on: { click: () => press(value) } }, value);
      keys2.replaceChildren(
        ...digits2.slice(0, 9).map(key),
        h("button", { type: "button", class: "wui-icon-left", "aria-label": t("deleteLast"), on: { click: () => press("back") } }),
        key(digits2[9]),
        whole2 ? h("span") : h("button", { type: "button", class: "wui-icon-check wui-keypad-ok", "aria-label": t("ok"), on: { click: () => press("ok") } })
      );
    }
    function draw2() {
      const count3 = input.value.length;
      dots.replaceChildren(...Array.from({ length: Math.max(whole2 || 4, count3) }, (_, i) => h("i", { "data-on": i < count3 })));
      if (count3 === 0) sent = "";
      if (whole2 && count3 === whole2) finish();
    }
    const empty = () => {
      input.value = "";
      sent = "";
      if ("mix" in input.dataset) build3();
      draw2();
    };
    const stop = new AbortController();
    const on2 = (type, handler) => input.addEventListener(type, handler, { signal: stop.signal });
    on2("input", draw2);
    on2("wui:done", () => setTimeout(empty, 600));
    on2("wui:failed", () => {
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) dots.animate([0, -8, 8, -5, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 300 });
      empty();
    });
    input.form?.addEventListener("reset", () => setTimeout(empty), { signal: stop.signal });
    build3();
    draw2();
    return () => {
      stop.abort();
      dots.remove();
      keys2.remove();
      made2.unwrap();
    };
  }
  var init_keypad = __esm({
    "src/js/behaviours/keypad.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/shared/send.js
  function mark(name, state2, element) {
    clearing.get(name)?.();
    clearing.delete(name);
    const all2 = new Set([...document.querySelectorAll("[data-wui-live]")].filter((one3) => one3.dataset.wuiLive === name));
    if (element) all2.add(element);
    for (const one3 of all2) {
      const worn = wearer(one3);
      if (state2) worn.dataset.wuiState = state2;
      else delete worn.dataset.wuiState;
      if (state2 === "pending") one3.setAttribute("aria-busy", "true");
      else one3.removeAttribute("aria-busy");
    }
  }
  async function send(name, value, { to, wait: wait2 = "answer", timeout = 10, element = null, before: before2 = truth(name) } = {}) {
    const earlier = going.get(name);
    earlier?.stop.abort(new DOMException("Replaced", "AbortError"));
    const stop = new AbortController();
    const own5 = { value, before: earlier ? earlier.before : before2, asked: earlier ? [...earlier.asked, earlier.value] : [], stop };
    going.set(name, own5);
    mark(name, "pending", element);
    const tell = (type, detail) => (element || document).dispatchEvent(new CustomEvent(type, { bubbles: true, detail: { name, value, ...detail } }));
    tell("wui:pending");
    let latest;
    let confirm;
    const confirmed = new Promise((resolve) => {
      confirm = resolve;
    });
    guard(name, (incoming) => {
      if (!same(incoming, value) && (same(incoming, own5.before) || own5.asked.some((one3) => same(incoming, one3)))) {
        latest = incoming;
        return false;
      }
      own5.before = incoming;
      latest = void 0;
      if (wait2 === "live") confirm(incoming);
      return true;
    });
    const timer2 = setTimeout(() => stop.abort(new DOMException(t("noAnswer"), "TimeoutError")), timeout * 1e3);
    const ended = new Promise((_, reject) => stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true }));
    try {
      const [, kind = "http", address = to] = /^(?!https?:|wss?:)([a-z]+):(.*)$/.exec(to) || [];
      if (!ways2.has(kind)) throw new Error(`wui: there is no way called '${kind}'.`);
      const answer = await Promise.race([ways2.get(kind)({ [name]: value }, { signal: stop.signal, address }), ended]) || {};
      if (answer.ok === false) throw Object.assign(new Error(answer.message || ""), { answer });
      const now = answer.value !== void 0 ? answer.value : answer.values?.[name] !== void 0 ? answer.values[name] : wait2 === "live" ? await Promise.race([confirmed, ended]) : value;
      guard(name, null);
      going.delete(name);
      set({ ...answer.values || {}, [name]: now });
      put(element, name, now);
      finish("done");
      tell("wui:done", { value: now, message: answer.message });
      return { value: now, message: answer.message };
    } catch (error) {
      if (going.get(name) !== own5) throw error;
      guard(name, null);
      going.delete(name);
      const message = error?.problem?.detail || error?.problem?.title || error?.message || t("notDone");
      const keep2 = element?.dataset.wuiFailed === "keep";
      const back = latest !== void 0 ? latest : own5.before;
      if (!keep2) {
        set(name, back);
        put(element, name, back);
      }
      finish("failed", keep2);
      tell("wui:failed", { message, keep: keep2 });
      throw Object.assign(error instanceof Error ? error : new Error(message), { reason: message });
    } finally {
      clearTimeout(timer2);
    }
    function finish(how, stays = false) {
      mark(name, how, element);
      if (stays) return void clearing.set(name, on(name, (now) => !same(now, value) && mark(name, null, element)));
      const timer3 = setTimeout(() => mark(name, null, element), how === "done" ? 1200 : 4e3);
      clearing.set(name, () => clearTimeout(timer3));
    }
  }
  function wanted(element) {
    if (element.localName !== "button") return read(element);
    if (element.hasAttribute("aria-pressed")) return element.getAttribute("aria-pressed") !== "true";
    const text2 = element.dataset.wuiAsk ?? "true";
    return text2 === "true" ? true : text2 === "false" ? false : text2 !== "" && Number.isFinite(Number(text2)) ? Number(text2) : text2;
  }
  function rendered(element) {
    if (element.type === "checkbox") return element.defaultChecked;
    if (element.type === "radio") return group(element).find((one3) => one3.defaultChecked)?.value ?? "";
    if (element.localName === "select") {
      const all2 = [...element.options];
      const own5 = all2.filter((option) => option.defaultSelected).map((option) => option.value);
      return element.multiple ? own5.join(",") : own5.at(-1) ?? all2[0]?.value;
    }
    if (element.localName === "button") return element.hasAttribute("aria-pressed") ? element.getAttribute("aria-pressed") === "true" : void 0;
    return ["range", "number"].includes(element.type) && element.defaultValue !== "" ? Number(element.defaultValue) : element.defaultValue;
  }
  function put(element, name, value) {
    if (!element || value === void 0 || element.localName === "button" && !element.hasAttribute("aria-pressed")) return;
    for (const one3 of group(element)) if (one3.dataset.wuiLive !== name) show(one3, value);
  }
  async function ask(element, again) {
    const { wuiSend: to, wuiWait: wait2, wuiTimeout, wuiDone } = element.dataset;
    const name = element.dataset.wuiName || element.dataset.wuiLive || element.name || element.id;
    if (!name) return console.warn("wui: data-wui-send needs a name.", element);
    const known2 = truth(name);
    const before2 = known2 === void 0 ? rendered(element) : known2;
    const value = again ? again.value : wanted(element);
    const label3 = () => element.getAttribute("aria-label") || element.labels?.[0]?.querySelector("span:not([aria-hidden])")?.textContent.trim() || element.labels?.[0]?.textContent.trim() || element.textContent.trim() || name;
    if (again || element.hasAttribute("aria-pressed")) {
      if (element.localName !== "button" || element.hasAttribute("aria-pressed")) set(name, value, { local: true });
      put(element, name, value);
    }
    try {
      const { value: now, message } = await send(name, value, { to, wait: wait2, timeout: Number(wuiTimeout) || void 0, element, before: before2 });
      if (message || wuiDone) notify(message || wuiDone.replace("{value}", String(now)), { tone: "success" });
    } catch (error) {
      if (error?.name === "AbortError") return;
      notify(`${label3()}: ${error.reason || t("notDone")}`, { tone: "danger", action: { text: t("again"), run: () => ask(element, { value }) } });
    }
  }
  function start51() {
    document.addEventListener("change", ({ target: target2 }) => target2.dataset?.wuiSend !== void 0 && target2.localName !== "button" && ask(target2));
    document.addEventListener("click", (event) => {
      const button = event.target.closest?.("button[data-wui-send]");
      if (!button || event.defaultPrevented) return;
      event.preventDefault();
      if (button.getAttribute("aria-busy") !== "true") ask(button);
    });
    document.addEventListener("click", (event) => {
      if (event.target.matches?.('input[type="checkbox"][data-wui-send][aria-busy="true"]')) event.preventDefault();
    }, true);
  }
  var ways2, going, clearing, way, same, wearer, state, group;
  var init_send = __esm({
    "src/js/shared/send.js"() {
      init_link();
      init_live();
      init_notify();
      init_text();
      ways2 = /* @__PURE__ */ new Map();
      going = /* @__PURE__ */ new Map();
      clearing = /* @__PURE__ */ new Map();
      way = (name, carry) => void ways2.set(name, carry);
      way("link", (changes, { signal, address }) => {
        const line2 = link(address);
        line2.listen(set);
        return line2.ask(changes, { signal });
      });
      way("http", async (changes, { signal, address }) => {
        const http = globalThis.WebLogic?.http;
        if (http) {
          const { data: data3 } = await http.request(address, { method: "POST", json: changes, signal, headers: { Accept: "application/json" } });
          return data3;
        }
        const answer = await fetch(address, { method: "POST", body: JSON.stringify(changes), signal, headers: { "Content-Type": "application/json", Accept: "application/json" } });
        const data2 = await answer.json().catch(() => null);
        if (!answer.ok) throw Object.assign(new Error(data2?.detail || data2?.title || ""), { status: answer.status });
        return data2;
      });
      same = (a, b) => String(a) === String(b);
      wearer = (element) => element.closest(".wui-tile, .wui-dial, .wui-fader, .wui-slide-choice, .wui-pick, .wui-counter, .wui-check, .wui-date") || element;
      state = (name) => going.has(name) ? "pending" : "idle";
      group = (element) => element.type === "radio" ? [...(element.form || document).querySelectorAll('input[type="radio"]')].filter((one3) => one3.name === element.name) : [element];
    }
  });

  // src/js/shared/report.js
  function report(element, type, what, detail = {}) {
    const name = element.dataset.name || element.getAttribute("name") || element.id || type;
    const event = new CustomEvent(`wui:${type}`, { bubbles: true, cancelable: true, detail: { name, what, ...detail } });
    if (!element.dispatchEvent(event) || !element.dataset.to) return;
    send(name, what, { to: element.dataset.to }).catch((error) => error?.name !== "AbortError" && notify(error?.reason || t("notDone"), { tone: "danger" }));
  }
  var init_report = __esm({
    "src/js/shared/report.js"() {
      init_send();
      init_notify();
      init_text();
    }
  });

  // src/js/behaviours/knob.js
  var knob_exports = {};
  __export(knob_exports, {
    start: () => start52
  });
  function start52(element) {
    const made2 = wrap(element, 'input[type="number"]', "wui-knob");
    if (!made2) return;
    const { box, control: input } = made2;
    const wheel = svg("g", { class: "wheel" }, svg("circle", { cx: 50, cy: 50, r: 34, class: "body" }), ...Array.from({ length: 24 }, (_, i) => {
      const [a, b] = [point(i * 15, 33), point(i * 15, 29)];
      return svg("path", { d: `M${a}L${b}`, class: "rib" });
    }), svg("circle", { cx: 50, cy: 24, r: 3, class: "dot" }));
    const view = svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }, svg("circle", { cx: 50, cy: 50, r: 44, class: "ring" }), wheel);
    const text2 = h("div", { class: "wui-knob-text", "aria-hidden": "true" }, h("strong", {}), h("small", {}, nameOf(input)));
    box.append(view, text2);
    let turned = 0;
    let from2 = null;
    let rest = 0;
    let before2 = "";
    const show2 = () => wheel.style.setProperty("transform", `rotate(${turned}deg)`);
    function step(by) {
      const old = input.value;
      if (input.step === "any") input.value = String((Number(old) || 0) + by);
      else input.stepUp(by);
      if (input.value === old) return false;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      report(input, "turn", by > 0 ? "right" : "left", { value: Number(input.value) });
      return true;
    }
    const angle = (event) => {
      const at = view.getBoundingClientRect();
      return Math.atan2(event.clientX - at.x - at.width / 2, -(event.clientY - at.y - at.height / 2)) * 180 / Math.PI;
    };
    const draw2 = () => {
      text2.firstChild.textContent = input.value === "" ? "–" : Number(input.value).toLocaleString(language()) + (input.dataset.unit || "");
      box.toggleAttribute("data-off", locked(input));
    };
    const stop = new AbortController();
    const on2 = (target2, type, handler, more = {}) => target2.addEventListener(type, handler, { signal: stop.signal, ...more });
    const change2 = () => input.dispatchEvent(new Event("change", { bubbles: true }));
    on2(view, "pointerdown", (event) => {
      if (event.button !== 0 || locked(input)) return;
      event.preventDefault();
      input.focus({ preventScroll: true });
      from2 = angle(event);
      rest = 0;
      before2 = input.value;
      view.setPointerCapture(event.pointerId);
      hold(box, true);
    });
    on2(view, "pointermove", (event) => {
      if (from2 === null) return;
      const now = angle(event);
      rest += (now - from2 + 540) % 360 - 180;
      from2 = now;
      while (Math.abs(rest) >= NOTCH - 0.01) {
        const by = Math.sign(rest);
        rest -= by * NOTCH;
        if (step(by)) turned += by * NOTCH;
        show2();
      }
    });
    on2(view, "lostpointercapture", () => {
      from2 = null;
      if (input.value !== before2) change2();
      hold(box, false);
    });
    let calm3 = 0;
    on2(view, "wheel", (event) => {
      if (document.activeElement !== input || locked(input)) return;
      event.preventDefault();
      const by = event.deltaY < 0 ? 1 : -1;
      if (step(by)) turned += by * NOTCH;
      show2();
      clearTimeout(calm3);
      calm3 = setTimeout(change2, 300);
    }, { passive: false });
    on2(input, "input", draw2);
    watchState(input, draw2, stop.signal);
    keepDrawn(element, input, draw2, stop.signal);
    return () => {
      stop.abort();
      clearTimeout(calm3);
      view.remove();
      text2.remove();
      made2.unwrap();
    };
  }
  var NOTCH;
  var init_knob = __esm({
    "src/js/behaviours/knob.js"() {
      init_dom();
      init_report();
      init_text();
      init_wrap();
      NOTCH = 15;
    }
  });

  // src/js/behaviours/limits.js
  var limits_exports = {};
  __export(limits_exports, {
    start: () => start53
  });
  function start53(box) {
    const [low, high] = box.querySelectorAll('input[type="range"]');
    if (!high) return;
    box.classList.add("wui-dial", "wui-limits");
    const [min2, max2] = [Number(low.min || 0), Number(low.max || 100)];
    const gap = Number(box.dataset.gap || low.step || 1);
    const share = (value) => (value - min2) / (max2 - min2 || 1);
    const track = arc(270, 42, "wui-dial-track");
    const span = arc(270, 42, "wui-dial-fill");
    const now = svg("circle", { r: 2, class: "wui-dial-now" });
    const knobs = [low, high].map((_, i) => svg("circle", { r: 6.5, class: `wui-dial-knob ${i ? "high" : "low"}` }));
    const ring2 = svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }, track, span, now, ...knobs);
    const words4 = [low, high].map((input) => h("div", { class: "wui-limit" }, h("small", {}, nameOf(input)), h("strong", {})));
    const middle = h("div", { class: "wui-dial-middle", "aria-hidden": "true" }, words4);
    box.append(ring2, middle);
    const place2 = (knob, value, radius = 42) => {
      const [x, y] = point(share(value) * 270 - 135, radius);
      knob.setAttribute("cx", x);
      knob.setAttribute("cy", y);
    };
    const say3 = (input) => Number(input.value).toLocaleString(language(), { minimumFractionDigits: (input.step.split(".")[1] || "").length }) + (box.dataset.unit || input.dataset.unit || "");
    function keepApart(moved) {
      if (high.value - low.value >= gap) return;
      if (moved === high) {
        low.value = String(high.value - gap);
        if (high.value - low.value < gap) high.value = String(Number(low.value) + gap);
      } else {
        high.value = String(Number(low.value) + gap);
        if (high.value - low.value < gap) low.value = String(high.value - gap);
      }
    }
    function draw2() {
      const [a, b] = [share(low.value) * 100, share(high.value) * 100];
      span.setAttribute("stroke-dasharray", `0 ${a.toFixed(2)} ${(b - a).toFixed(2)} 200`);
      place2(knobs[0], low.value);
      place2(knobs[1], high.value);
      [low, high].forEach((input, i) => {
        words4[i].lastChild.textContent = say3(input);
        input.setAttribute("aria-valuetext", say3(input));
      });
      const measured2 = low.dataset.now;
      now.toggleAttribute("hidden", !measured2);
      if (measured2) place2(now, Number(measured2), 33);
      box.toggleAttribute("data-off", locked(low));
    }
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    for (const input of [low, high]) on2(input, "input", () => {
      keepApart(input);
      draw2();
    });
    let held = null;
    let before2 = "";
    const turn = (event) => {
      const at = ring2.getBoundingClientRect();
      const angle = Math.atan2(event.clientX - at.x - at.width / 2, -(event.clientY - at.y - at.height / 2)) * 180 / Math.PI;
      return Math.min(1, Math.max(0, (angle + 135) / 270));
    };
    const both = () => `${low.value}|${high.value}`;
    const move = (event) => {
      const next2 = turn(event);
      if (Math.abs(next2 - share(held.value)) > 0.5) return;
      const old = held.value;
      held.value = String(min2 + next2 * (max2 - min2));
      if (held.value !== old) held.dispatchEvent(new Event("input", { bubbles: true }));
    };
    on2(ring2, "pointerdown", (event) => {
      const at = ring2.getBoundingClientRect();
      if (event.button !== 0 || locked(low) || Math.hypot(event.clientX - at.x - at.width / 2, event.clientY - at.y - at.height / 2) < at.width * 0.3) return;
      event.preventDefault();
      const where = turn(event);
      held = Math.abs(where - share(low.value)) <= Math.abs(where - share(high.value)) ? low : high;
      before2 = both();
      held.focus({ preventScroll: true });
      ring2.setPointerCapture(event.pointerId);
      hold(box, true);
      move(event);
    });
    on2(ring2, "pointermove", (event) => held && ring2.hasPointerCapture(event.pointerId) && move(event));
    on2(ring2, "lostpointercapture", () => {
      const [a, b] = before2.split("|");
      if (low.value !== a) low.dispatchEvent(new Event("change", { bubbles: true }));
      if (high.value !== b) high.dispatchEvent(new Event("change", { bubbles: true }));
      held = null;
      hold(box, false);
    });
    watchState(low, draw2, stop.signal);
    const measured = new MutationObserver(draw2);
    measured.observe(low, { attributes: true, attributeFilter: ["data-now"] });
    keepDrawn(low, low, draw2, stop.signal);
    keepDrawn(high, high, draw2, stop.signal);
    keepDrawn(box, null, draw2, stop.signal);
    return () => {
      stop.abort();
      measured.disconnect();
      ring2.remove();
      middle.remove();
      box.classList.remove("wui-dial", "wui-limits");
    };
  }
  var init_limits = __esm({
    "src/js/behaviours/limits.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/main.js
  var main_exports = {};
  __export(main_exports, {
    start: () => start54
  });
  function start54(input) {
    const group2 = document.getElementById(input.dataset.of);
    if (!group2) return;
    const all2 = () => [...group2.querySelectorAll('input[type="checkbox"]')].filter((one3) => one3 !== input && !one3.matches(":disabled"));
    const draw2 = () => {
      const on2 = all2().filter((one3) => one3.checked).length;
      input.checked = on2 > 0;
      input.indeterminate = on2 > 0 && on2 < all2().length;
      input.dispatchEvent(new CustomEvent("wui:count", { bubbles: true, detail: { on: on2, of: all2().length } }));
    };
    const stop = new AbortController();
    input.addEventListener("change", () => {
      const { checked } = input;
      for (const one3 of all2()) {
        if (one3.checked === checked) continue;
        one3.checked = checked;
        one3.dispatchEvent(new Event("input", { bubbles: true }));
        one3.dispatchEvent(new Event("change", { bubbles: true }));
      }
      draw2();
    }, { signal: stop.signal });
    for (const type of ["change", "wui:refresh"]) group2.addEventListener(type, () => setTimeout(draw2), { signal: stop.signal, capture: true });
    const observer2 = new MutationObserver(draw2);
    observer2.observe(group2, { childList: true, subtree: true });
    draw2();
    return () => {
      stop.abort();
      observer2.disconnect();
    };
  }
  var init_main = __esm({
    "src/js/behaviours/main.js"() {
    }
  });

  // src/js/behaviours/mixer.js
  var mixer_exports = {};
  __export(mixer_exports, {
    start: () => start55
  });
  function start55(box) {
    const undo = classes(box, "wui-mixer");
    const sliders = [...box.querySelectorAll('input[type="range"][data-channel]')];
    if (sliders.length === 0) return;
    const picker = box.querySelector('input[type="color"]');
    const seen2 = h("div", { class: "wui-mixer-seen", role: "img" }, h("code", {}));
    const of = (channel) => sliders.find((one3) => one3.dataset.channel === channel);
    const share = (one3) => one3 ? (one3.value - (one3.min || 0)) / ((one3.max || 100) - (one3.min || 0) || 1) : 0;
    const rows = sliders.map((one3) => {
      const row = h("div", { class: "wui-mixer-row" }, h("span", {}, nameOf(one3)), h("output", {}));
      one3.before(row);
      one3.classList.add("wui-mixer-slider");
      row.insertBefore(one3, row.lastChild);
      return row;
    });
    box.prepend(seen2);
    const hex = (values2) => `#${values2.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("")}`;
    const together = (values2) => {
      const [white, warm, cold] = ["white", "warm", "cold"].map((one3) => share(of(one3)));
      return values2.map((v, i) => v + white * 0.9 + warm * [1, 0.72, 0.42][i] + cold * [0.75, 0.87, 1][i]);
    };
    const draw2 = () => {
      const base = RGB.map((one3) => share(of(one3)));
      const colour = hex(together(base));
      seen2.style.setProperty("background", colour);
      seen2.firstChild.textContent = colour;
      seen2.setAttribute("aria-label", colour);
      const bright = together(base).reduce((sum2, v, i) => sum2 + Math.min(1, v) * [0.3, 0.59, 0.11][i], 0);
      seen2.dataset.ink = bright > 0.55 ? "dark" : "light";
      sliders.forEach((one3, i) => {
        const channel = RGB.indexOf(one3.dataset.channel);
        const ends = channel >= 0 ? [0, 1].map((v) => hex(base.map((old, k) => k === channel ? v : old))) : ["#101418", { white: "#ffffff", warm: "#ffb86b", cold: "#cfe3ff" }[one3.dataset.channel]];
        one3.style.setProperty("--from", ends[0]);
        one3.style.setProperty("--to", ends[1]);
        rows[i].lastChild.textContent = one3.value + (one3.dataset.unit || "");
      });
      if (picker && document.activeElement !== picker) picker.value = hex(base);
    };
    const stop = new AbortController();
    box.addEventListener("input", (event) => {
      if (event.target === picker) RGB.forEach((channel, i) => {
        const one3 = of(channel);
        if (one3) one3.value = String(Number(one3.min || 0) + parseInt(picker.value.slice(1 + i * 2, 3 + i * 2), 16) / 255 * ((one3.max || 100) - (one3.min || 0)));
      });
      draw2();
    }, { signal: stop.signal });
    picker?.addEventListener("change", () => RGB.forEach((channel) => of(channel)?.dispatchEvent(new Event("change", { bubbles: true }))), { signal: stop.signal });
    sliders.forEach((one3) => keepDrawn(one3, one3, draw2, stop.signal));
    keepDrawn(box, null, draw2, stop.signal);
    return () => {
      stop.abort();
      rows.forEach((row, i) => row.replaceWith(sliders[i]));
      sliders.forEach((one3) => one3.classList.remove("wui-mixer-slider"));
      seen2.remove();
      undo();
    };
  }
  var RGB;
  var init_mixer = __esm({
    "src/js/behaviours/mixer.js"() {
      init_dom();
      init_wrap();
      RGB = ["red", "green", "blue"];
    }
  });

  // src/js/behaviours/mover.js
  var mover_exports = {};
  __export(mover_exports, {
    start: () => start56
  });
  function start56(element) {
    const made2 = wrap(element, 'input[type="range"]', "wui-mover");
    if (!made2) return;
    const { box, control: input } = made2;
    const shape2 = PICTURES[input.dataset.shape] ? input.dataset.shape : "shutter";
    const picture3 = PICTURES[shape2]();
    const id2 = `wui-mover-${++last3}`;
    const moves = picture3.parts.find((part) => part.classList.contains("moves"));
    const parts2 = picture3.clip ? picture3.parts.map((part) => part === moves ? svg("g", { "clip-path": `url(#${id2})` }, part) : part) : picture3.parts;
    const view = svg("svg", { viewBox: "0 0 120 90", class: `wui-mover-picture is-${shape2}`, "aria-hidden": "true" }, ...picture3.clip ? [svg("clipPath", { id: id2 }, rect(...picture3.clip))] : [], ...parts2);
    const name = nameOf(input);
    const text2 = h("span", { class: "wui-mover-text", role: "status" });
    const act = (icon, words4, run) => h("button", { type: "button", class: `wui-button wui-line wui-neutral wui-square wui-icon-${icon}`, "aria-label": `${words4}: ${name}`, on: { click: run } });
    const go = (value) => change(input, String(value));
    const sideways = ["curtain", "gate", "door", "window", "valve"].includes(shape2);
    const [open, stopIt, close] = [act(sideways ? "expand" : "up", t("openIt"), () => go(input.max || 100)), act("stop", t("stopIt"), halt), act(sideways ? "shrink" : "down", t("closeIt"), () => go(input.min || 0))];
    const keys2 = h("div", { class: "wui-mover-keys", role: "group", "aria-label": name }, open, stopIt, close);
    input.classList.add("wui-range");
    box.prepend(h("div", { class: "wui-mover-top" }, view, h("div", {}, h("strong", {}, name), text2), keys2));
    const slats = input.dataset.slats && (input.form || document).querySelector(`[name="${CSS.escape(input.dataset.slats)}"]`);
    const share = (value) => Math.min(1, Math.max(0, (value - (input.min || 0)) / ((input.max || 100) - (input.min || 0) || 1)));
    let shown = null;
    let frame3 = 0;
    function halt() {
      if (input.dataset.now) go(input.dataset.now);
      else if (frame3) go(Math.round(Number(input.min || 0) + shown * ((input.max || 100) - (input.min || 0))));
      input.dataset.name ||= input.name;
      if (input.dataset.stop) input.dataset.to = input.dataset.stop;
      report(input, "stop", "stop");
    }
    function glide2(to) {
      cancelAnimationFrame(frame3);
      if (shown === null || matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) return paint2(to);
      const speed = 1 / Math.max(300, Number(input.dataset.seconds || 1.2) * 1e3);
      let before2 = performance.now();
      const step = (now) => {
        const far = Math.max(0, now - before2) * speed;
        before2 = now;
        const next2 = Math.abs(to - shown) <= far ? to : shown + Math.sign(to - shown) * far;
        paint2(next2);
        frame3 = next2 === to ? 0 : requestAnimationFrame(step);
        if (!frame3) say3();
      };
      frame3 = requestAnimationFrame(step);
    }
    function paint2(value) {
      shown = value;
      picture3.move(moves, value, slats ? (slats.value - (slats.min || 0)) / ((slats.max || 100) - (slats.min || 0) || 1) : 0.5);
      view.dataset.open = value > 0 ? "" : "no";
    }
    function say3() {
      const goal = share(input.value);
      const now = input.dataset.now ? share(input.dataset.now) : shown;
      const percent = `${Math.round(now * 100)}%`;
      text2.textContent = Math.abs(goal - now) > 0.015 ? `${t(goal > now ? "opening" : "closing")} ${percent}` : now <= 5e-3 ? t("sClosed") : now >= 0.995 ? t("sOpen") : `${percent} ${t("sOpen").toLowerCase()}`;
      box.dataset.moving = Math.abs(goal - now) > 0.015 ? "" : "no";
      input.setAttribute("aria-valuetext", text2.textContent);
    }
    function draw2() {
      input.style.setProperty("--wui-fill", String(share(input.value)));
      glide2(input.dataset.now ? share(input.dataset.now) : share(input.value));
      say3();
      const off2 = locked(input);
      [open, stopIt, close].forEach((one3) => {
        one3.disabled = off2;
      });
      if (!off2) {
        open.disabled = share(input.value) === 1;
        close.disabled = share(input.value) === 0;
      }
    }
    const stop = new AbortController();
    input.addEventListener("input", draw2, { signal: stop.signal });
    slats?.addEventListener("input", () => paint2(shown ?? 0), { signal: stop.signal });
    watchState(input, draw2, stop.signal);
    const news = new MutationObserver(draw2);
    news.observe(input, { attributes: true, attributeFilter: ["data-now"] });
    keepDrawn(element, input, draw2, stop.signal);
    return () => {
      stop.abort();
      news.disconnect();
      cancelAnimationFrame(frame3);
      box.firstChild.remove();
      made2.unwrap();
    };
  }
  var rect, line, g, range, PICTURES, last3;
  var init_mover = __esm({
    "src/js/behaviours/mover.js"() {
      init_dom();
      init_report();
      init_text();
      init_wrap();
      rect = (x, y, width, height, more = {}) => svg("rect", { x, y, width, height, ...more });
      line = (x1, y1, x2, y2) => svg("path", { d: `M${x1},${y1}L${x2},${y2}` });
      g = (name, ...children) => svg("g", { class: name }, ...children);
      range = (n, make2) => Array.from({ length: n }, (_, i) => make2(i));
      PICTURES = {
        shutter: () => ({ parts: [rect(14, 10, 92, 72, { class: "sky" }), line(60, 10, 60, 82), g("moves", ...range(9, (i) => rect(14, 10 + i * 8, 92, 7, { class: "solid" })))], move: (el, open) => el.setAttribute("transform", `translate(0 ${-open * 72})`), clip: [14, 10, 92, 72] }),
        screen: () => ({ parts: [rect(10, 6, 100, 6, { class: "solid" }), g("moves", rect(18, 12, 84, 62, { class: "paper" }), rect(16, 72, 88, 4, { class: "solid" }))], move: (el, open) => el.setAttribute("transform", `translate(0 ${-open * 64})`), clip: [10, 12, 100, 70] }),
        blind: () => ({ parts: [rect(14, 10, 92, 72, { class: "sky" }), g("moves", ...range(9, (i) => rect(14, 10 + i * 8, 92, 5, { class: "solid slat" }))), rect(12, 6, 96, 5, { class: "solid" })], move: (el, open, tilt) => [...el.children].forEach((slat, i) => {
          slat.setAttribute("y", 11 + i * 8 * (1 - open));
          slat.setAttribute("height", 1.5 + Math.abs(tilt - 0.5) * 11 * (open > 0.9 ? 0.3 : 1));
        }), clip: [12, 6, 96, 76] }),
        curtain: () => ({ parts: [rect(14, 10, 92, 72, { class: "sky" }), g("moves", ...range(2, (side2) => g("half", ...range(4, (i) => rect(side2 ? 60 + i * 11.5 : 14 + i * 11.5, 10, 10.5, 72, { class: "solid" }))))), rect(8, 5, 104, 4, { class: "solid" })], move: (el, open) => [...el.children].forEach((half, side2) => half.setAttribute("transform", side2 ? `translate(${106 * open * 0.8} 0) scale(${1 - open * 0.8} 1)` : `translate(${14 * open * 0.8} 0) scale(${1 - open * 0.8} 1)`)) }),
        awning: () => ({ parts: [rect(8, 10, 104, 7, { class: "solid" }), rect(30, 40, 60, 42, { class: "sky" }), g("moves", svg("path", { class: "solid striped" }))], move: (el, open) => el.firstChild.setAttribute("d", `M12,17H108L${108 + 6 * open},${19 + 26 * open}H${12 - 6 * open}Z`) }),
        window: () => ({ parts: [rect(14, 10, 92, 72, { class: "frame" }), rect(20, 16, 80, 60, { class: "sky" }), g("moves", svg("path", { class: "pane" }))], move: (el, open) => el.firstChild.setAttribute("d", `M20,16L${100 - 34 * open},${16 + 12 * open}V${76 - 12 * open}L20,76Z`) }),
        door: () => ({ parts: [rect(36, 8, 48, 76, { class: "frame" }), rect(40, 12, 40, 72, { class: "dark" }), g("moves", svg("path", { class: "solid" }))], move: (el, open) => el.firstChild.setAttribute("d", `M40,12L${80 - 28 * open},${12 + 7 * open}V${84 + 5 * open}L40,84Z`) }),
        garage: () => ({ parts: [svg("path", { d: "M8,34L60,6L112,34V84H8Z", class: "frame" }), rect(20, 38, 80, 46, { class: "dark" }), g("moves", ...range(5, (i) => rect(20, 38 + i * 9.2, 80, 8.2, { class: "solid" })))], move: (el, open) => el.setAttribute("transform", `translate(0 ${-open * 46})`), clip: [20, 38, 80, 46] }),
        gate: () => ({ parts: [rect(6, 26, 8, 58, { class: "solid" }), rect(106, 26, 8, 58, { class: "solid" }), g("moves", ...range(9, (i) => rect(16 + i * 10, 34, 5, 46, { class: "solid" })), rect(14, 42, 92, 4, { class: "solid" }), rect(14, 68, 92, 4, { class: "solid" }))], move: (el, open) => el.setAttribute("transform", `translate(${open * 90} 0)`), clip: [14, 20, 92, 66] }),
        valve: () => ({ parts: [rect(4, 38, 112, 18, { class: "frame" }), svg("path", { d: "M8,47H112", class: "water" }), svg("circle", { cx: 60, cy: 47, r: 20, class: "solid" }), g("moves", rect(57, 18, 6, 58, { class: "handle" }))], move: (el, open) => el.setAttribute("transform", `rotate(${90 * open} 60 47)`) })
      };
      last3 = 0;
    }
  });

  // src/js/behaviours/odometer.js
  var odometer_exports = {};
  __export(odometer_exports, {
    start: () => start57
  });
  function start57(element) {
    const decimals2 = Number(element.dataset.decimals ?? 0);
    const digits2 = Number(element.dataset.digits ?? 6);
    let wheels = [];
    return shows(element, "wui-odometer", (text2, before2, { name, box }) => {
      const value = numberOf(text2);
      element.toggleAttribute("data-unknown", value === null);
      element.toggleAttribute("data-minus", value < 0);
      const [whole2, rest = ""] = Math.abs(value ?? 0).toFixed(decimals2).split(".");
      const all2 = [...whole2.padStart(digits2, "0"), ...rest];
      if (wheels.length !== all2.length) {
        wheels = all2.map((_, i) => h("span", { class: i >= all2.length - decimals2 ? "rest" : null }, h("span", {}, Array.from("0123456789", (d) => h("b", {}, d)))));
        const row = h("span", { class: "wui-odometer-digits", "aria-hidden": "true" }, wheels);
        box.replaceChildren(h("span", {}, name), row, h("small", { "aria-hidden": "true" }, element.dataset.unit || ""), h("span", { class: "wui-sr" }));
      }
      all2.forEach((digit, i) => wheels[i].firstChild.style.setProperty("translate", `0 ${-digit * 10}%`));
      box.lastChild.textContent = value === null ? "–" : `${value.toLocaleString(language(), { minimumFractionDigits: decimals2, maximumFractionDigits: decimals2 })} ${element.dataset.unit || ""}`;
    });
  }
  var init_odometer = __esm({
    "src/js/behaviours/odometer.js"() {
      init_dom();
      init_shown();
      init_text();
    }
  });

  // src/js/behaviours/pad.js
  var pad_exports = {};
  __export(pad_exports, {
    start: () => start58
  });
  function start58(box) {
    const transport = box.dataset.wui === "transport";
    const undo = classes(box, transport ? "wui-transport" : "wui-pad");
    if (!box.hasAttribute("role")) box.setAttribute("role", "group");
    let timer2 = 0;
    let repeated = false;
    const stopIt = () => {
      clearTimeout(timer2);
      timer2 = 0;
    };
    const press = (what) => report(box, "key", what);
    const button = (what, icon, text2, { repeat = false, word: word3 } = {}) => {
      const one3 = h("button", { type: "button", "data-what": what, class: icon ? `wui-icon-${icon}` : null, "aria-label": word3 ? null : text2 }, word3 || null);
      one3.addEventListener("click", () => {
        if (!repeated) press(one3.dataset.what);
        repeated = false;
      });
      if (repeat) {
        one3.addEventListener("pointerdown", (event) => {
          if (event.button !== 0) return;
          repeated = false;
          const again = () => {
            repeated = true;
            press(what);
            timer2 = setTimeout(again, 140);
          };
          stopIt();
          timer2 = setTimeout(again, 450);
        });
        for (const type of ["pointerup", "pointerleave", "pointercancel", "blur"]) one3.addEventListener(type, stopIt);
      }
      return one3;
    };
    if (transport) {
      const play = button("play", "play", t("play"));
      box.append(button("previous", "previous", t("previousOne")), play, button("next", "next", t("nextOne")));
      box.dataset.wuiDraws = "";
      const draw2 = () => {
        const on2 = ["true", "1", "on"].includes(String(box.dataset.wuiValue ?? box.dataset.value));
        play.dataset.what = on2 ? "pause" : "play";
        play.className = `wui-icon-${on2 ? "pause" : "play"}`;
        play.setAttribute("aria-label", t(on2 ? "pause" : "play"));
      };
      draw2();
      const observer2 = new MutationObserver(draw2);
      observer2.observe(box, { attributes: true, attributeFilter: ["data-value", "data-wui-value"] });
      return () => {
        observer2.disconnect();
        box.replaceChildren();
        undo();
      };
    }
    const cross = h("div", { class: "wui-pad-cross" }, button("up", "up", t("upKey"), { repeat: true }), button("left", "left", t("leftKey"), { repeat: true }), button("ok", null, "OK", { word: "OK" }), button("right", "right", t("rightKey"), { repeat: true }), button("down", "down", t("downKey"), { repeat: true }));
    const more = (box.dataset.keys || "").split(" ").filter(Boolean);
    const icons = { back: "left", home: "home", menu: "menu", power: "power", mute: "volume", play: "play", pause: "pause", next: "next", previous: "previous", search: "search", settings: "settings" };
    const row = more.length ? h("div", { class: "wui-pad-row" }, more.map((key) => button(key, icons[key], t(`key_${key}`) || key, icons[key] ? {} : { word: key }))) : null;
    box.append(cross, ...row ? [row] : []);
    const keys2 = (event) => {
      const what = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[event.key];
      if (!what || !cross.contains(event.target)) return;
      event.preventDefault();
      cross.querySelector(`[data-what="${what}"]`).focus();
      press(what);
    };
    box.addEventListener("keydown", keys2);
    return () => {
      stopIt();
      box.removeEventListener("keydown", keys2);
      box.replaceChildren();
      undo();
    };
  }
  var init_pad = __esm({
    "src/js/behaviours/pad.js"() {
      init_dom();
      init_report();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/pins.js
  var pins_exports = {};
  __export(pins_exports, {
    start: () => start59
  });
  function start59(box) {
    const undo = classes(box, "wui-pins");
    const pins = () => [...box.querySelectorAll(":scope > [data-x]")];
    const place2 = () => pins().forEach((pin) => {
      pin.style.setProperty("left", `${pin.dataset.x}%`);
      pin.style.setProperty("top", `${pin.dataset.y}%`);
    });
    const put3 = (pin, x, y) => {
      pin.dataset.x = Math.min(100, Math.max(0, x)).toFixed(1);
      pin.dataset.y = Math.min(100, Math.max(0, y)).toFixed(1);
      place2();
    };
    const tell = (pin) => pin.dispatchEvent(new CustomEvent("wui:placed", { bubbles: true, detail: { id: pin.id || pin.dataset.id, x: Number(pin.dataset.x), y: Number(pin.dataset.y) } }));
    const editing = () => "edit" in box.dataset;
    const stop = new AbortController();
    const on2 = (type, handler, more = {}) => box.addEventListener(type, handler, { signal: stop.signal, ...more });
    let held = null;
    let moved = false;
    on2("pointerdown", (event) => {
      const pin = editing() && pins().find((one3) => one3.contains(event.target));
      if (!pin || event.button !== 0) return;
      event.preventDefault();
      held = pin;
      moved = false;
      box.setPointerCapture(event.pointerId);
    });
    on2("pointermove", (event) => {
      if (!held) return;
      const at = box.getBoundingClientRect();
      moved = true;
      put3(held, (event.clientX - at.x) / at.width * 100, (event.clientY - at.y) / at.height * 100);
    });
    on2("lostpointercapture", () => {
      if (held && moved) tell(held);
      held = null;
    });
    on2("click", (event) => editing() && moved && (event.preventDefault(), event.stopPropagation(), moved = false), { capture: true });
    on2("keydown", (event) => {
      const pin = editing() && pins().find((one3) => one3.contains(event.target));
      const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!pin || !by) return;
      event.preventDefault();
      put3(pin, Number(pin.dataset.x) + by[0], Number(pin.dataset.y) + by[1]);
      tell(pin);
    });
    const observer2 = new MutationObserver(place2);
    observer2.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-x", "data-y"] });
    place2();
    return () => {
      stop.abort();
      observer2.disconnect();
      undo();
    };
  }
  var init_pins = __esm({
    "src/js/behaviours/pins.js"() {
      init_wrap();
    }
  });

  // src/js/behaviours/press.js
  var press_exports = {};
  __export(press_exports, {
    start: () => start60
  });
  function start60(button) {
    const run = button.dataset.wui === "run";
    const undo = classes(button, "wui-press");
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    let count3 = 0;
    let timer2 = 0;
    let held = false;
    let down2 = false;
    const tell = (what) => {
      button.dataset.what = what;
      report(button, run ? "run" : "press", what);
    };
    function begin2() {
      if (down2 || button.disabled) return;
      down2 = true;
      button.dataset.down = "";
      clearTimeout(timer2);
      if (run) return tell("start");
      held = false;
      timer2 = setTimeout(() => {
        held = true;
        count3 = 0;
        tell("hold");
      }, HOLD2);
    }
    function end2() {
      if (!down2) return;
      down2 = false;
      delete button.dataset.down;
      clearTimeout(timer2);
      if (run) return tell("stop");
      if (held) return tell("release");
      count3 = Math.min(3, count3 + 1);
      const settle = () => {
        const what = ["single", "double", "triple"][count3 - 1];
        count3 = 0;
        tell(what);
      };
      if (count3 === 3) settle();
      else timer2 = setTimeout(settle, NEXT);
    }
    on2(button, "pointerdown", (event) => {
      if (event.button !== 0) return;
      button.setPointerCapture(event.pointerId);
      begin2();
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) on2(button, type, end2);
    on2(button, "keydown", (event) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      if (!event.repeat) begin2();
    });
    on2(button, "keyup", (event) => (event.key === " " || event.key === "Enter") && end2());
    on2(button, "contextmenu", (event) => event.preventDefault());
    on2(button, "click", (event) => {
      if (event.detail !== 0 || down2) return;
      if (!run) return tell("single");
      if (button.dataset.what === "start") tell("stop");
      else tell("start");
    });
    on2(window, "blur", end2);
    on2(window, "pagehide", end2);
    on2(document, "visibilitychange", () => document.hidden && end2());
    return () => {
      end2();
      clearTimeout(timer2);
      stop.abort();
      undo();
    };
  }
  var HOLD2, NEXT;
  var init_press = __esm({
    "src/js/behaviours/press.js"() {
      init_report();
      init_wrap();
      HOLD2 = 550;
      NEXT = 320;
    }
  });

  // src/js/behaviours/reading.js
  var reading_exports = {};
  __export(reading_exports, {
    start: () => start61
  });
  function start61(element) {
    const { unit: unit2 = "", icon, other: second } = element.dataset;
    const [unit22, times = 1, plus = 0] = second ? second.split(":").map((part, i) => i ? Number(part) : part) : [];
    const digits2 = Number(element.dataset.decimals ?? 1);
    const seen2 = [];
    const say3 = (value) => {
      const switched = unit22 && chosen2().has(unit22);
      return [(switched ? value * times + plus : value).toLocaleString(language(), { minimumFractionDigits: digits2, maximumFractionDigits: digits2 }), switched ? unit22 : unit2];
    };
    const title = h("span", { class: icon ? `wui-icon-${icon}` : null });
    const figure2 = h("strong", {});
    const way2 = h("i", { role: "img" });
    const span = h("small", { class: "wui-muted" });
    const label3 = unit22 ? h("button", { type: "button", class: "wui-unit", on: { click: () => {
      if (chosen2().has(unit22)) chosen2().delete(unit22);
      else chosen2().add(unit22);
      try {
        localStorage.setItem(KEY, JSON.stringify([...chosen2()]));
      } catch {
      }
      document.querySelectorAll('[data-wui="reading"][data-wui-ready]').forEach((one3) => one3.dispatchEvent(new Event("wui:refresh")));
    } } }) : h("small", {});
    let line2 = null;
    if ("spark" in element.dataset) {
      line2 = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      line2.setAttribute("data-wui", "spark");
      line2.setAttribute("aria-hidden", "true");
    }
    return shows(element, "wui-readout", (text2, before2, { name, box }) => {
      if (!box.contains(title)) {
        title.textContent = name;
        box.replaceChildren(title, h("div", {}, figure2, label3, way2), span, ...line2 ? [line2] : []);
      }
      const value = numberOf(text2);
      way2.hidden = value === null;
      if (value === null) {
        figure2.textContent = "–";
        label3.textContent = unit2;
        return;
      }
      if (before2 !== text2 || seen2.length === 0) seen2.push(value);
      if (seen2.length > 60) seen2.shift();
      const [number5, own5] = say3(value);
      const old = seen2.at(-Math.min(seen2.length, 6));
      const goes = Math.abs(value - old) < 0.6 * 10 ** -digits2 ? "steady" : value > old ? "rising" : "falling";
      figure2.textContent = number5;
      label3.textContent = own5;
      if (unit22) label3.setAttribute("aria-label", `${t("unit")}: ${own5}`);
      way2.className = `wui-way ${goes}`;
      way2.setAttribute("aria-label", t(goes));
      span.textContent = seen2.length > 1 ? [Math.min(...seen2), Math.max(...seen2)].map((one3) => say3(one3)[0]).join(" – ") : "";
      line2?.setAttribute("data-values", seen2.join(","));
      tone(element, value);
    });
  }
  var KEY, other, chosen2;
  var init_reading = __esm({
    "src/js/behaviours/reading.js"() {
      init_dom();
      init_live();
      init_shown();
      init_text();
      KEY = "wui-units";
      other = null;
      chosen2 = () => {
        if (other) return other;
        try {
          other = new Set(JSON.parse(localStorage.getItem(KEY)) || []);
        } catch {
          other = /* @__PURE__ */ new Set();
        }
        return other;
      };
    }
  });

  // src/js/behaviours/state.js
  var state_exports = {};
  __export(state_exports, {
    start: () => start62
  });
  function states(element) {
    const { kind, states: own5 } = element.dataset;
    if (own5) return own5.split(";").map((one3) => one3.split(":").map((part) => part.trim())).filter(([value]) => value).map(([value, word3 = value, icon, tone2 = "neutral"]) => ({ value, word: word3, icon, tone: tone2 }));
    const [, on2, off2] = KINDS[kind] || KINDS.power;
    return [on2, off2].map((one3, i) => {
      const [word3, icon, tone2] = one3.split(":");
      return { value: String(i === 0), word: t(word3), icon, tone: tone2 };
    });
  }
  function start62(element) {
    const all2 = states(element);
    const find2 = (value) => all2.find((one3) => one3.value === String(value)) || (["true", "false"].includes(all2[0].value) ? all2.find((one3) => one3.value === truth2(String(value))) : null) || { value, word: ["", "null", "unknown", "undefined"].includes(String(value)) ? t("unknown") : String(value), icon: "info", tone: "neutral" };
    const since = h("time", {});
    const clock = ago(since);
    const alarm = h("span", { class: "wui-sr", role: "alert" });
    const undo = shows(element, "wui-state", (value, before2, { name, box }) => {
      const now = find2(value);
      if (before2 !== void 0 && before2 !== value) element.dataset.since = (/* @__PURE__ */ new Date()).toISOString();
      element.dataset.tone = now.tone;
      box.className = `wui-shown wui-${now.tone}`;
      box.replaceChildren(h("i", { class: `wui-icon-${now.icon || "info"}`, "aria-hidden": "true" }), h("span", {}, name), h("strong", {}, now.word), since);
      clock.set(element.dataset.since);
      if (now.tone === "danger" && before2 !== void 0) alarm.textContent = `${name}: ${now.word}`;
      else alarm.textContent = "";
    });
    element.after(alarm);
    return () => {
      clock.stop();
      alarm.remove();
      undo();
    };
  }
  var KINDS, truth2;
  var init_state = __esm({
    "src/js/behaviours/state.js"() {
      init_dom();
      init_shown();
      init_ago();
      init_text();
      KINDS = {
        motion: ["motion", "sMotion:motion:warning", "sQuiet:motion:neutral"],
        contact: ["door", "sOpen:door:warning", "sClosed:door:success"],
        leak: ["drop", "sWet:drop:danger", "sDry:drop:success"],
        smoke: ["smoke", "sSmoke:smoke:danger", "sClear:smoke:success"],
        gas: ["cloud", "sGas:cloud:danger", "sClear:cloud:success"],
        tamper: ["shield", "sTampered:warning:danger", "sNormal:shield:success"],
        vibration: ["vibrate", "sVibration:vibrate:warning", "sQuiet:vibrate:neutral"],
        tilt: ["window", "sTilted:window:warning", "sUpright:window:success"],
        occupied: ["users", "sOccupied:users:info", "sEmpty:users:neutral"],
        light: ["bulb", "sOn:bulb:warning", "sOff:bulb:neutral"],
        power: ["power", "sOn:power:success", "sOff:power:neutral"],
        lock: ["lock", "sLocked:lock:success", "sUnlocked:unlock:warning"],
        alarm: ["siren", "sAlarm:siren:danger", "sCalm:siren:success"],
        jam: ["lock", "sJammed:warning:danger", "sNormal:lock:success"],
        online: ["wifi", "sOnline:wifi:success", "sOffline:wifi:danger"],
        button: ["hand", "sPressed:hand:info", "sReleased:hand:neutral"]
      };
      truth2 = (value) => /^(true|on|1|yes)$/i.test(value) ? "true" : /^(false|off|0|no)$/i.test(value) ? "false" : null;
    }
  });

  // src/js/behaviours/week.js
  var week_exports = {};
  __export(week_exports, {
    start: () => start63
  });
  function start63(element) {
    const made2 = wrap(element, "input", "wui-week");
    if (!made2) return;
    const { box, control: input } = made2;
    const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i));
    const word3 = (day, weekday) => day.toLocaleDateString(language(), { weekday });
    let plan = /* @__PURE__ */ new Set();
    const cells = Array.from({ length: 168 }, (_, i) => h("button", { type: "button", tabindex: i ? "-1" : "0", "data-at": i, "aria-label": `${word3(names[Math.floor(i / 24)], "long")} ${i % 24}:00` }));
    const grid = h(
      "div",
      { class: "wui-week-grid", role: "group", "aria-label": nameOf(input) },
      h("span"),
      Array.from({ length: 24 }, (_, hour) => h("small", { "aria-hidden": "true" }, hour % 3 ? "" : String(hour))),
      names.map((day, d) => [h("button", { type: "button", class: "day", "data-day": d, "aria-label": `${word3(day, "long")}: ${t("wholeDay")}` }, word3(day, "short")), ...cells.slice(d * 24, d * 24 + 24)])
    );
    box.append(grid);
    function parse4() {
      plan = /* @__PURE__ */ new Set();
      for (const part of input.value.split(";")) {
        const [day, hours = ""] = part.split(":");
        if (!(day >= 1 && day <= 7)) continue;
        for (const span of hours.split(",")) {
          const [from2, to] = span.split("-").map(Number);
          for (let hour = from2; hour < Math.min(24, to); hour++) if (hour >= 0) plan.add((day - 1) * 24 + hour);
        }
      }
    }
    function text2() {
      return names.map((_, d) => {
        const spans = [];
        for (let hour = 0; hour < 24; hour++) {
          if (!plan.has(d * 24 + hour)) continue;
          const from2 = hour;
          while (hour < 24 && plan.has(d * 24 + hour)) hour++;
          spans.push(`${from2}-${hour}`);
        }
        return spans.length ? `${d + 1}:${spans.join(",")}` : "";
      }).filter(Boolean).join("; ");
    }
    const paint2 = () => cells.forEach((cell, i) => cell.setAttribute("aria-pressed", String(plan.has(i))));
    const draw2 = () => {
      parse4();
      paint2();
      grid.toggleAttribute("data-off", locked(input));
    };
    const save = () => change(input, text2());
    const stop = new AbortController();
    const on2 = (type, handler) => grid.addEventListener(type, handler, { signal: stop.signal });
    let value = null;
    const set2 = (cell) => {
      if (!cell || !grid.contains(cell)) return;
      if (value) plan.add(Number(cell.dataset.at));
      else plan.delete(Number(cell.dataset.at));
      cell.setAttribute("aria-pressed", String(value));
    };
    const way2 = follow((x, y) => set2(document.elementFromPoint(x, y)?.closest?.("[data-at]")));
    on2("pointerdown", (event) => {
      const cell = event.target.closest("[data-at]");
      if (!cell || event.button !== 0 || locked(input)) return;
      event.preventDefault();
      value = !plan.has(Number(cell.dataset.at));
      cell.focus({ preventScroll: true });
      set2(cell);
      way2.begin(event);
      grid.setPointerCapture(event.pointerId);
      hold(box, true);
    });
    for (const type of ["pointermove", "pointerup"]) on2(type, (event) => value !== null && way2.move(event));
    on2("lostpointercapture", () => {
      if (value === null) return;
      value = null;
      hold(box, false);
      save();
    });
    on2("click", (event) => {
      if (locked(input)) return;
      const day = event.target.closest("[data-day]");
      if (day) {
        const first = Number(day.dataset.day) * 24;
        const full = Array.from({ length: 24 }, (_, i) => first + i).every((i) => plan.has(i));
        for (let i = first; i < first + 24; i++) full ? plan.delete(i) : plan.add(i);
      } else if (event.detail === 0 && event.target.closest("[data-at]")) {
        const i = Number(event.target.closest("[data-at]").dataset.at);
        if (plan.has(i)) plan.delete(i);
        else plan.add(i);
      } else return;
      paint2();
      save();
    });
    on2("keydown", (event) => {
      const cell = event.target.closest("[data-at]");
      const style2 = getComputedStyle(grid);
      const [hour, day] = style2.gridAutoFlow.includes("column") ? ["ArrowDown", "ArrowRight"] : ["ArrowRight", "ArrowDown"];
      const key = style2.direction === "rtl" ? { ArrowLeft: "ArrowRight", ArrowRight: "ArrowLeft" }[event.key] || event.key : event.key;
      const back = { ArrowRight: "ArrowLeft", ArrowDown: "ArrowUp" };
      const by = { [hour]: 1, [back[hour]]: -1, [day]: 24, [back[day]]: -24 }[key];
      if (!cell || !by) return;
      const next2 = cells[Number(cell.dataset.at) + by];
      event.preventDefault();
      if (!next2) return;
      cell.tabIndex = -1;
      next2.tabIndex = 0;
      next2.focus();
    });
    input.addEventListener("change", draw2, { signal: stop.signal });
    keepDrawn(element, input, draw2, stop.signal);
    return () => {
      stop.abort();
      grid.remove();
      made2.unwrap();
    };
  }
  var init_week = __esm({
    "src/js/behaviours/week.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/zones.js
  var zones_exports = {};
  __export(zones_exports, {
    start: () => start64
  });
  function start64(element) {
    const made2 = wrap(element, "meter", "wui-zones");
    if (!made2) return;
    const { box, control: meter } = made2;
    const all2 = zones(meter.dataset.zones || element.dataset.zones);
    const top = h("div", { class: "wui-zones-top", "aria-hidden": "true" });
    const mark2 = h("i", { class: "mark" });
    const inside = (value) => Math.min(meter.max, Math.max(meter.min, value));
    const bar2 = h("div", { class: "wui-zones-bar", "aria-hidden": "true" }, all2.map((zone, i) => {
      const part = h("span", { class: `wui-${zone.tone}`, title: zone.name });
      part.style.setProperty("flex-grow", String((inside(all2[i + 1]?.from ?? meter.max) - (i ? inside(zone.from) : meter.min)) / (meter.max - meter.min || 1)));
      return part;
    }), mark2);
    box.append(top, bar2);
    const draw2 = () => {
      const zone = zoneOf(all2, meter.value);
      const text2 = meter.value.toLocaleString(language(), { maximumFractionDigits: Number(meter.dataset.decimals ?? 1) }) + (meter.dataset.unit || "");
      top.replaceChildren(h("span", {}, nameOf(meter)), h("strong", {}, text2), h("span", { class: `wui-badge wui-${zone?.tone || "neutral"}` }, zone?.name || ""));
      mark2.style.setProperty("inset-inline-start", `${(meter.value - meter.min) / (meter.max - meter.min || 1) * 100}%`);
      bar2.querySelectorAll("span").forEach((part, i) => part.toggleAttribute("data-here", all2[i] === zone));
      meter.textContent = `${text2} ${zone?.name || ""}`;
      meter.setAttribute("aria-valuetext", meter.textContent);
    };
    const stop = new AbortController();
    keepDrawn(element, null, draw2, stop.signal);
    const observer2 = new MutationObserver(draw2);
    observer2.observe(meter, { attributes: true, attributeFilter: ["value", "min", "max"] });
    return () => {
      stop.abort();
      observer2.disconnect();
      top.remove();
      bar2.remove();
      made2.unwrap();
    };
  }
  var init_zones = __esm({
    "src/js/behaviours/zones.js"() {
      init_dom();
      init_shown();
      init_text();
      init_wrap();
    }
  });

  // src/js/shared/overview.js
  function filters(label3, items2, changed3) {
    const only = /* @__PURE__ */ new Set();
    const parts2 = new Map(items2.map(({ key, word: word3, icon, tone: tone2, mark: mark2 }) => {
      const count3 = h("b", {}, "0");
      const button = h("button", { type: "button", class: `wui-filter wui-${tone2}`, "aria-pressed": "false", on: { click: () => {
        if (!only.delete(key)) only.add(key);
        button.setAttribute("aria-pressed", String(only.has(key)));
        changed3();
      } } }, h("i", mark2 ? { "data-state": key, "aria-hidden": "true" } : { class: `wui-icon-${icon}`, "aria-hidden": "true" }), h("span", {}, word3), count3);
      return [key, { button, count: count3, last: 0 }];
    }));
    return {
      node: h("div", { class: "wui-filters", role: "group", "aria-label": label3 }, [...parts2.values()].map(({ button }) => button)),
      get active() {
        return only.size > 0;
      },
      has: (key) => only.size === 0 || only.has(key),
      count(key, value) {
        const part = parts2.get(key);
        if (part.last === value) return;
        part.last = value;
        part.count.textContent = String(value);
      }
    };
  }
  function tableTool(show2) {
    const button = h("button", { type: "button", class: "wui-tool wui-icon-menu", "aria-pressed": "false", "aria-label": t("asTable"), title: t("asTable"), on: { click: () => {
      const on2 = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(on2));
      show2(on2);
    } } });
    return button;
  }
  var init_overview = __esm({
    "src/js/shared/overview.js"() {
      init_dom();
      init_text();
    }
  });

  // src/js/behaviours/addresses.js
  var addresses_exports = {};
  __export(addresses_exports, {
    start: () => start65
  });
  function start65(element) {
    const made2 = wrap(element, "ul, ol", "wui-addresses");
    if (!made2) return;
    const { box, control: list3 } = made2;
    const known2 = [...list3.children].map((item) => {
      const [, from2, to, name2 = ""] = /^\s*(\d+\.\d+\.\d+\.\d+)(?:\s*[-–]\s*(?:\d+\.\d+\.\d+\.)?(\d+))?\s*(.*)$/s.exec(item.textContent) || [];
      return { from: number3(from2), last: to, name: name2.trim().replace(/\s+/g, " "), state: stateOf(item.dataset.state ?? "used") };
    }).filter((one3) => !Number.isNaN(one3.from));
    const [net, bits = "24"] = (element.dataset.net || words3(known2[0]?.from ?? 0)).split("/");
    const size2 = 2 ** (32 - Math.min(32, Math.max(24, Number(bits) || 24)));
    const first = Math.floor((number3(net) || 0) / size2) * size2;
    const all2 = Array.from({ length: size2 }, () => ({ state: "free", name: "" }));
    if (size2 > 2) {
      all2[0] = { state: "reserved", name: t("ipNet") };
      all2[size2 - 1] = { state: "reserved", name: t("ipAll") };
    }
    for (const { from: from2, last: last4, name: name2, state: state2 } of known2) for (let at2 = from2; at2 <= (last4 ? from2 - from2 % 256 + Number(last4) : from2) && at2 < first + size2; at2++) if (at2 >= first) all2[at2 - first] = { state: state2, name: name2 };
    const stop = new AbortController();
    const label3 = list3.getAttribute("aria-label") || "";
    const count3 = Object.fromEntries(Object.keys(STATES).map((key) => [key, 0]));
    let here = Math.max(0, all2.findIndex((_, i) => words3(first + i) === element.dataset.value));
    let chosen3 = words3(first + here) === element.dataset.value ? here : -1;
    let seen2 = -1;
    let rows = null;
    const legend = filters(t("ipStates"), Object.entries(STATES).map(([key, [tone2, word3]]) => ({ key, tone: tone2, word: t(word3), mark: true })), sift);
    const cells = all2.map((_, i) => h("button", { type: "button", tabindex: i === here ? "0" : "-1", "data-at": i }));
    const grid = h("div", { class: "wui-addresses-grid", role: "group", "aria-label": label3 || words3(first) }, cells.flatMap((cell2, i) => i % 16 ? [cell2] : [h("small", { "aria-hidden": "true", dir: "ltr" }, `.${(first + i) % 256}`), cell2]));
    const [address, badge2, name] = [h("strong", {}), h("span", { class: "wui-badge" }), h("span", {})];
    const next2 = h("button", { type: "button", class: "wui-button wui-small wui-line" });
    const now = h("div", { class: "wui-addresses-now" }, h("div", { "aria-hidden": "true" }, address, badge2, name), next2);
    const body = h("tbody", {});
    const table = h("div", { class: "wui-table-wrap wui-overview-table", hidden: true, tabindex: "0", role: "region", "aria-label": label3 || words3(first) }, h("table", { class: "wui-table" }, h("thead", {}, h("tr", {}, ["ipAddress", "ipState", "ipName"].map((word3) => h("th", { scope: "col" }, t(word3))))), body));
    const tool = tableTool((on3) => {
      if (on3 && !rows) {
        rows = all2.map((_, i) => h("tr", {}, h("th", { scope: "row" }, words3(first + i)), h("td", {}, h("span", { class: "wui-badge" })), h("td", {})));
        body.append(...rows);
        all2.forEach((_, i) => row(i));
      }
      grid.hidden = on3;
      now.hidden = on3;
      table.hidden = !on3;
    });
    const wasHidden = list3.hidden;
    list3.hidden = true;
    box.append(h("div", { class: "wui-overview-head" }, h("strong", { class: "wui-number" }, `${words3(first)}/${32 - Math.log2(size2)}`), legend.node, tool), grid, now, table);
    const parts2 = [...box.children].filter((child3) => child3 !== list3);
    function row(i) {
      if (!rows) return;
      const { state: state2, name: called } = all2[i];
      const [tone2, word3] = STATES[state2];
      rows[i].children[1].firstChild.className = `wui-badge wui-${tone2}`;
      rows[i].children[1].firstChild.textContent = t(word3);
      rows[i].children[2].textContent = called;
      rows[i].hidden = legend.active ? !legend.has(state2) : state2 === "free";
    }
    function cell(i) {
      const { state: state2, name: called } = all2[i];
      cells[i].dataset.state = state2;
      cells[i].toggleAttribute("data-out", !legend.has(state2));
      cells[i].setAttribute("aria-pressed", String(i === chosen3));
      cells[i].setAttribute("aria-label", [words3(first + i), t(STATES[state2][1]), called].filter(Boolean).join(", "));
      row(i);
    }
    function detail() {
      const i = seen2 >= 0 ? seen2 : chosen3 >= 0 ? chosen3 : here;
      const { state: state2, name: called } = all2[i];
      address.textContent = words3(first + i);
      badge2.className = `wui-badge wui-${STATES[state2][0]}`;
      badge2.textContent = t(STATES[state2][1]);
      name.textContent = called;
      const free = all2.findIndex((one3) => one3.state === "free");
      next2.hidden = free < 0;
      next2.dataset.at = String(free);
      const text2 = `${t("ipNext")}: ${words3(first + free)}`;
      if (next2.textContent !== text2) next2.textContent = text2;
    }
    function counts() {
      for (const key in count3) legend.count(key, count3[key]);
    }
    function sift() {
      all2.forEach((_, i) => cell(i));
    }
    function look2(i) {
      if (i < 0 || i === seen2) return;
      seen2 = i;
      detail();
    }
    function rest() {
      seen2 = grid.contains(document.activeElement) ? here : -1;
      detail();
    }
    function stand(i) {
      if (i !== here) {
        cells[here].tabIndex = -1;
        cells[i].tabIndex = 0;
        here = i;
      }
      look2(i);
    }
    function choose(i) {
      const old = chosen3;
      chosen3 = i;
      if (old >= 0) cell(old);
      cell(i);
      stand(i);
      const value = words3(first + i);
      element.dataset.value = value;
      const field2 = all2[i].state === "free" && element.dataset.fills && document.getElementById(element.dataset.fills);
      if (field2) change(field2, value);
      report(element, "address", value, { state: all2[i].state, title: all2[i].name });
    }
    const changed3 = /* @__PURE__ */ new Set();
    let frame3 = 0;
    function flush2() {
      frame3 = 0;
      changed3.forEach(cell);
      changed3.clear();
      counts();
      detail();
    }
    const prefix = `${element.dataset.live}.`;
    function take(value, key) {
      const i = key.startsWith(prefix) ? number3(key.slice(prefix.length)) - first : -1;
      if (!(i >= 0 && i < size2)) return;
      const [, word3, , called] = /^([^:]*)(:(.*))?$/s.exec(String(value));
      const state2 = stateOf(word3.trim().toLowerCase());
      const title = called === void 0 ? state2 === "free" ? "" : all2[i].name : called.trim();
      if (state2 === all2[i].state && title === all2[i].name) return;
      count3[all2[i].state]--;
      count3[state2]++;
      all2[i] = { state: state2, name: title };
      changed3.add(i);
      frame3 ||= requestAnimationFrame(flush2);
    }
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    const at = (target2) => {
      const one3 = target2?.closest?.("[data-at]");
      return one3 && grid.contains(one3) ? Number(one3.dataset.at) : -1;
    };
    let pressed = -1;
    on2(grid, "pointerdown", (event) => {
      pressed = event.button === 0 ? at(event.target) : -1;
    });
    on2(grid, "pointerover", (event) => event.pointerType === "mouse" && look2(at(event.target)));
    on2(grid, "pointermove", (event) => {
      if (event.pointerType === "mouse" || pressed < 0) return;
      look2(at(document.elementFromPoint(event.clientX, event.clientY)));
    });
    on2(grid, "pointerup", (event) => {
      if (event.pointerType !== "mouse" && pressed >= 0 && seen2 >= 0 && seen2 !== pressed) choose(seen2);
      pressed = -1;
    });
    on2(grid, "pointercancel", () => {
      pressed = -1;
    });
    on2(grid, "pointerleave", rest);
    on2(grid, "click", (event) => at(event.target) >= 0 && choose(at(event.target)));
    on2(grid, "focusin", (event) => at(event.target) >= 0 && stand(at(event.target)));
    on2(grid, "focusout", (event) => grid.contains(event.relatedTarget) || setTimeout(() => !stop.signal.aborted && rest()));
    on2(grid, "keydown", (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const wide = getComputedStyle(grid).gridTemplateColumns.split(" ").length - 1;
      const right = getComputedStyle(grid).direction === "rtl" ? -1 : 1;
      const to = { ArrowRight: here + right, ArrowLeft: here - right, ArrowDown: here + wide, ArrowUp: here - wide, Home: here - here % wide, End: here - here % wide + wide - 1, PageUp: here % wide, PageDown: size2 - wide + here % wide }[event.key];
      if (to === void 0) return;
      event.preventDefault();
      if (cells[to]) cells[to].focus();
    });
    on2(next2, "click", () => {
      const i = Number(next2.dataset.at);
      choose(i);
      cells[i].focus();
    });
    on2(element, "wui:refresh", () => {
      const i = all2.findIndex((_, k) => words3(first + k) === element.dataset.value);
      const old = chosen3;
      chosen3 = i;
      for (const one3 of [old, i]) if (one3 >= 0) cell(one3);
      detail();
    });
    for (const { state: state2 } of all2) count3[state2]++;
    if (chosen3 < 0) here = Math.max(0, all2.findIndex((one3, i) => i > 0 && one3.state !== "free"));
    cells.forEach((one3, i) => {
      one3.tabIndex = i === here ? 0 : -1;
    });
    sift();
    counts();
    detail();
    const off2 = element.dataset.live ? on("*", take) : () => {
    };
    if (element.dataset.live) all2.forEach((_, i) => {
      const value = get(prefix + words3(first + i));
      if (value !== void 0) take(value, prefix + words3(first + i));
    });
    return () => {
      stop.abort();
      off2();
      cancelAnimationFrame(frame3);
      parts2.forEach((part) => part.remove());
      list3.hidden = wasHidden;
      made2.unwrap();
    };
  }
  var STATES, OTHER, stateOf, number3, words3;
  var init_addresses = __esm({
    "src/js/behaviours/addresses.js"() {
      init_dom();
      init_live();
      init_overview();
      init_report();
      init_text();
      init_wrap();
      STATES = { used: ["success", "ipUsed"], free: ["neutral", "ipFree"], reserved: ["info", "ipReserved"], offline: ["warning", "sOffline"], conflict: ["danger", "ipConflict"] };
      OTHER = { true: "used", on: "used", online: "used", 1: "used", false: "offline", off: "offline", 0: "offline", null: "free", "": "free" };
      stateOf = (text2) => Object.hasOwn(STATES, text2) ? text2 : Object.hasOwn(OTHER, text2) ? OTHER[text2] : "used";
      number3 = (address) => {
        const parts2 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(address)?.slice(1).map(Number);
        return parts2?.every((part) => part < 256) ? parts2.reduce((sum2, part) => sum2 * 256 + part, 0) : NaN;
      };
      words3 = (value) => [24, 16, 8, 0].map((by) => Math.floor(value / 2 ** by) % 256).join(".");
    }
  });

  // src/js/behaviours/channels.js
  var channels_exports = {};
  __export(channels_exports, {
    start: () => start66
  });
  function start66(element) {
    const made2 = wrap(element, "table", "wui-channels");
    if (!made2) return;
    const { box, control: table } = made2;
    const undo = classes(table, "wui-table");
    const label3 = table.getAttribute("aria-label") || table.caption?.textContent.trim() || "Wi-Fi";
    const stop = new AbortController();
    const drawn = /* @__PURE__ */ new WeakMap();
    let nets = [];
    let here = null;
    let slot = 0;
    let frame3 = 0;
    let high = HIGH;
    const views = ["2.4", "5"].map((name) => {
      const view = { name, band: BANDS[name] };
      view.best = h("span", { class: "wui-badge wui-success wui-icon-check" });
      view.own = h("small", { class: "wui-muted" });
      view.back = svg("g", { class: "back" });
      view.hills = svg("g", {});
      view.words = svg("g", {});
      view.svg = svg("svg", { "aria-hidden": "true" }, view.back, view.hills, view.words);
      view.plot = h("div", { class: "wui-channels-plot", tabindex: "0", role: "group", "data-band": name }, view.svg);
      view.node = h("div", { class: "wui-channels-band" }, h("div", { class: "wui-channels-top" }, h("strong", { class: "wui-number", dir: "ltr" }, `${Number(name).toLocaleString(language())} GHz`), view.best, view.own), view.plot);
      return view;
    });
    const now = h("div", { class: "wui-channels-now", "aria-hidden": "true" });
    const status2 = h("p", { class: "wui-sr", role: "status" });
    const bands = h("div", { class: "wui-channels-bands" }, views.map((view) => view.node));
    const behind = h("div", { class: "wui-table-wrap wui-overview-table", hidden: true, tabindex: "0", role: "region", "aria-label": label3 });
    const tool = tableTool((on3) => {
      bands.hidden = on3;
      behind.hidden = !on3;
      if (!on3) draw2();
    });
    const head = h("div", { class: "wui-overview-head" }, now, tool);
    table.replaceWith(behind);
    behind.append(table);
    behind.style.setProperty("--own", JSON.stringify(` · ${t("wifiYours")}`));
    box.append(head, bands, behind, status2);
    function read6() {
      const value = (cell) => Number(cell?.dataset.wuiValue ?? cell?.textContent.replace("−", "-").replace(/[^\d.-]/g, ""));
      nets = [...table.rows].filter((row) => row.cells.length > 2 && row.parentElement.localName !== "thead" && row.querySelector("td")).map((row) => {
        const cells = [...row.cells];
        const [channel, width, dbm] = [value(cells[1]), cells.length > 3 ? value(cells[2]) || 20 : 20, value(cells.at(cells.length > 3 ? 3 : 2))];
        const band = channel >= 1 && channel <= 14 ? "2.4" : channel >= 36 && channel <= 177 ? "5" : null;
        return { row, name: cells[0].textContent.trim() || "–", channel, width, dbm, band, own: "own" in row.dataset };
      }).filter((net) => net.band && Number.isFinite(net.dbm)).map((net) => ({ ...net, span: BANDS[net.band].span(net.channel, net.width) }));
      high = Math.min(-20, Math.max(high, ...nets.map((net) => Math.ceil(net.dbm / 5) * 5)));
      if (!nets.some((net) => net.row === here)) here = null;
    }
    const load2 = (from2, to, others) => others.reduce((sum2, net) => sum2 + Math.max(0, Math.min(to, net.span[1]) - Math.max(from2, net.span[0])) / (to - from2) * strength(net.dbm), 0);
    function advice({ name, band, best, own: own5 }) {
      const mine = nets.filter((net) => net.band === name && net.own);
      const others = nets.filter((net) => net.band === name && !net.own);
      const all2 = band.try(mine[0]?.width ?? 80).map((one3) => ({ ...one3, load: load2(one3.from, one3.to, others) + (one3.radar ? 0.15 : 0) })).sort((a, b) => a.load - b.load);
      const usual = mine[0] && all2.find((one3) => mine[0].channel >= one3.channel && one3.from <= band.at(mine[0].channel) && one3.to >= band.at(mine[0].channel));
      const good = usual && usual.load <= all2[0].load + 0.02;
      const channel = good ? mine[0].channel : all2[0].channel;
      best.textContent = `${t("wifiQuiet")}: ${channel}`;
      own5.textContent = mine.length ? `${t("wifiYours")}: ${mine.map((net) => net.channel).join(", ")}` : "";
      return channel;
    }
    const describe = (net) => `${net.name}, ${t("wifiChannel")} ${net.channel}, ${net.width} MHz, ${net.dbm} dBm`;
    function detail() {
      const net = nets.find((one3) => one3.row === here) || nets.find((one3) => one3.own) || nets[0];
      if (!net) return now.replaceChildren(h("span", { class: "wui-muted" }, t("nothingYet")));
      now.replaceChildren(h("strong", {}, net.name), ...net.own ? [h("span", { class: "wui-badge wui-primary" }, t("wifiYours"))] : [], h("span", {}, `${t("wifiChannel")} ${net.channel}`), h("span", { dir: "ltr" }, `${net.width} MHz`), h("span", { dir: "ltr" }, `${net.dbm.toLocaleString(language())} dBm`));
      for (const one3 of nets) for (const node of Object.values(drawn.get(one3.row) || {})) if (node.toggleAttribute) node.toggleAttribute("data-here", one3.row === here);
    }
    const pen = document.createElement("canvas").getContext("2d");
    function picture3(view) {
      const { name, band, svg: paper, back, hills, words: words4 } = view;
      const mine = nets.filter((net) => net.band === name).sort((a, b) => a.own - b.own || a.dbm - b.dbm);
      view.node.hidden = mine.length === 0;
      if (mine.length === 0) return;
      const wide = view.plot.clientWidth;
      if (!wide) return;
      const css = getComputedStyle(paper);
      const text2 = parseFloat(css.fontSize);
      pen.font = `650 ${text2}px ${css.fontFamily}`;
      const measure = (word3) => pen.measureText(word3).width;
      const tall = Math.round(TALL * text2 / 12);
      const base = tall - text2 * 2;
      const left = measure("-80") + 8;
      const top = text2 * 2;
      const x = (place2) => left + (place2 - band.from) / (band.to - band.from) * (wide - left);
      const y = (dbm) => base - strength(dbm, high) * (base - top);
      paper.setAttribute("viewBox", `0 0 ${wide} ${tall}`);
      paper.setAttribute("height", tall);
      const quiet = advice(view);
      const unit2 = x(1) - x(0);
      const every2 = [1, 2, 4].find((step) => step * unit2 > measure("100") + 9) || 4;
      const own5 = new Set(mine.filter((net) => net.own).map((net) => net.channel));
      const half = (channel) => measure(String(channel)) / 2 + 5;
      const special2 = [quiet, ...own5].filter((one3, i, list3) => list3.indexOf(one3) === i && (i === 0 || Math.abs(x(band.at(one3)) - x(band.at(list3[0]))) > half(one3) + half(list3[0])));
      const marks = [];
      for (const dbm of [-40, -60, -80].filter((one3) => one3 <= high)) marks.push(svg("path", { class: "line", d: `M${left} ${y(dbm)}H${wide}` }), svg("text", { x: left - 6, y: y(dbm), dy: ".35em", "text-anchor": "end" }, String(dbm)));
      marks.push(svg("path", { class: "ground", d: `M${left} ${base}H${wide}` }));
      band.places.forEach((channel) => {
        const place2 = x(band.at(channel));
        marks.push(svg("path", { class: "tick", d: `M${place2} ${base}v4` }));
        const first = name === "5" ? PARTS2.find(([from2, to]) => from2 <= channel && channel <= to)[0] : 1;
        const chosen3 = special2.includes(channel);
        if (!chosen3 && ((channel - first) / (name === "5" ? 4 : 1) % every2 || special2.some((one3) => Math.abs(x(band.at(one3)) - place2) < half(one3) + half(channel)))) return;
        if (channel === quiet) marks.push(svg("rect", { class: "quiet", x: place2 - half(channel), y: base + 5, width: half(channel) * 2, height: text2 * 1.4, rx: 4 }));
        marks.push(svg("text", { class: chosen3 ? channel === quiet ? "best" : "mine" : "number", x: place2, y: base + 5 + text2 * 1.07, "text-anchor": "middle" }, String(channel)));
      });
      back.replaceChildren(...marks);
      const wanted2 = [];
      const labels = [];
      for (const net of mine) {
        let parts2 = drawn.get(net.row);
        if (!parts2) {
          parts2 = { hill: svg("path", { d: HILL }), pill: svg("rect", { rx: 4 }), word: svg("text", { "text-anchor": "middle" }), colour: slot++ % 7 + 2 };
          drawn.set(net.row, parts2);
        }
        const [from2, to] = net.span.map(x);
        const middle = (from2 + to) / 2;
        parts2.hill.setAttribute("class", net.own ? "hill own" : `hill wui-c${parts2.colour}`);
        parts2.hill.style.transform = `translate(${middle.toFixed(1)}px, ${base}px) scale(${((to - from2) / 2).toFixed(2)}, ${(base - y(net.dbm)).toFixed(2)})`;
        wanted2.push(parts2.hill);
        labels.push({ net, parts: parts2, middle, peak: y(net.dbm) });
      }
      if (wanted2.some((node, i) => hills.children[i] !== node) || hills.children.length !== wanted2.length) hills.replaceChildren(...wanted2);
      const taken = [];
      const put3 = [];
      for (const { net, parts: parts2, middle, peak } of labels.reverse()) {
        let word3 = net.name;
        const most = Math.min(wide * 0.45, text2 * 11);
        while (measure(word3) > most && word3.length > 2) word3 = `${word3.slice(0, -2).trimEnd()}…`;
        const size2 = measure(word3) + (net.own ? 12 : 4);
        const at = Math.min(wide - size2 / 2, Math.max(left + size2 / 2, middle));
        const line2 = text2 * 1.35;
        let bottom = null;
        for (const up of [0, 1, 2, 3]) {
          const y2 = peak - 5 - up * (line2 + 1);
          if (y2 - line2 < 0) break;
          if (taken.every((one3) => at + size2 / 2 < one3.from || at - size2 / 2 > one3.to || y2 < one3.top || y2 - line2 > one3.bottom)) {
            bottom = y2;
            break;
          }
        }
        const seen2 = bottom !== null;
        bottom ??= Math.max(line2, peak - 5);
        if (seen2) taken.push({ from: at - size2 / 2, to: at + size2 / 2, top: bottom - line2, bottom });
        if (parts2.word.textContent !== word3) parts2.word.textContent = word3;
        for (const node of [parts2.word, parts2.pill]) {
          node.toggleAttribute("data-crowded", !seen2);
          node.style.transform = `translate(${at.toFixed(1)}px, ${bottom.toFixed(1)}px)`;
        }
        parts2.word.setAttribute("y", (-line2 * 0.29).toFixed(1));
        parts2.word.setAttribute("class", net.own ? "name own" : "name");
        parts2.pill.setAttribute("class", net.own ? "pill own" : "pill");
        for (const [key, number5] of Object.entries({ x: -size2 / 2, y: -line2, width: size2, height: line2 })) parts2.pill.setAttribute(key, number5.toFixed(1));
        put3.unshift(parts2.pill, parts2.word);
      }
      if (put3.some((node, i) => words4.children[i] !== node) || words4.children.length !== put3.length) words4.replaceChildren(...put3);
      view.where = { x, base, high: y };
      view.plot.setAttribute("aria-label", `${label3}, ${name} GHz: ${mine.length} ${t("wifiNetworks")}. ${view.best.textContent}. ${view.own.textContent}`);
    }
    function draw2() {
      frame3 = 0;
      read6();
      if (!bands.hidden) views.forEach(picture3);
      detail();
    }
    const later2 = () => {
      frame3 ||= requestAnimationFrame(draw2);
    };
    function under(view, event) {
      if (!view.where) return null;
      const place2 = view.svg.getBoundingClientRect();
      const [px2, py] = [event.clientX - place2.x, event.clientY - place2.y];
      const all2 = nets.filter((net) => net.band === view.name).map((net) => ({ net, from: view.where.x(net.span[0]), to: view.where.x(net.span[1]), high: view.where.high(net.dbm) })).filter(({ from: from2, to }) => px2 >= from2 && px2 <= to);
      return (all2.filter(({ high: high2 }) => high2 <= py + 4).sort((a, b) => b.high - a.high)[0] || all2.sort((a, b) => a.high - b.high)[0])?.net.row || null;
    }
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    const show2 = (row) => {
      if (row === here) return;
      here = row;
      detail();
    };
    for (const view of views) {
      for (const type of ["pointermove", "pointerdown"]) on2(view.plot, type, (event) => show2(under(view, event)));
      on2(view.plot, "pointerleave", (event) => event.pointerType === "mouse" && show2(null));
      on2(view.plot, "keydown", (event) => {
        const list3 = nets.filter((net2) => net2.band === view.name).sort((a, b) => a.span[0] + a.span[1] - b.span[0] - b.span[1] || b.dbm - a.dbm);
        const i = list3.findIndex((net2) => net2.row === here);
        const to = { ArrowRight: i + 1, ArrowLeft: i < 0 ? list3.length - 1 : i - 1, Home: 0, End: list3.length - 1 }[event.key];
        if (to === void 0 || list3.length === 0) return;
        event.preventDefault();
        const net = list3[Math.min(list3.length - 1, Math.max(0, to))];
        show2(net.row);
        status2.textContent = describe(net);
      });
      on2(view.plot, "blur", () => show2(null));
    }
    on2(element, "wui:refresh", draw2);
    const changed3 = new MutationObserver(later2);
    changed3.observe(table, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["data-own", "data-wui-value"] });
    const sizes = new ResizeObserver(later2);
    sizes.observe(bands);
    draw2();
    return () => {
      stop.abort();
      changed3.disconnect();
      sizes.disconnect();
      cancelAnimationFrame(frame3);
      if (behind.contains(table)) behind.replaceWith(table);
      else behind.remove();
      for (const part of [head, bands, status2]) part.remove();
      undo();
      made2.unwrap();
    };
  }
  var LOW, HIGH, TALL, PARTS2, BANDS, HILL, strength;
  var init_channels = __esm({
    "src/js/behaviours/channels.js"() {
      init_dom();
      init_overview();
      init_text();
      init_wrap();
      LOW = -95;
      HIGH = -45;
      TALL = 200;
      PARTS2 = [[36, 64, 0], [100, 144, 9], [149, 177, 22]];
      BANDS = {
        2.4: {
          from: -1.4,
          to: 15.4,
          mhz: 5,
          places: Array.from({ length: 13 }, (_, i) => i + 1),
          at: (channel) => channel,
          try: () => [1, 6, 11].map((channel) => ({ channel, from: channel - 2, to: channel + 2 })),
          span: (channel, width) => width >= 40 ? channel < 8 ? [channel - 2, channel + 6] : [channel - 6, channel + 2] : [channel - 2, channel + 2]
        },
        5: {
          from: -0.9,
          to: 26.9,
          mhz: 20,
          places: PARTS2.flatMap(([from2, to]) => Array.from({ length: (Math.min(to, 165) - from2) / 4 + 1 }, (_, i) => from2 + i * 4)),
          at: (channel) => {
            const [from2, , place2] = PARTS2.findLast(([start76]) => start76 <= channel) || PARTS2[0];
            return place2 + (channel - from2) / 4;
          },
          // Wide channels stand on fixed blocks: 40 MHz is 36+40, 80 MHz is 36 to 48.
          span(channel, width) {
            const [from2, , place2] = PARTS2.findLast(([start76]) => start76 <= channel) || PARTS2[0];
            const many = Math.max(1, Math.round(width / 20));
            const block = place2 + Math.floor((channel - from2) / 4 / many) * many;
            return [block - 0.5, block + many - 0.5];
          },
          try(width) {
            const many = Math.max(1, Math.round(Math.min(width, 80) / 20));
            return [[36, 64], [100, 144], [149, 161]].flatMap(([from2, to]) => Array.from({ length: Math.floor(((to - from2) / 4 + 1) / many) }, (_, i) => from2 + i * many * 4)).map((channel) => {
              const [a, b] = this.span(channel, many * 20);
              return { channel, from: a, to: b, radar: channel > 48 && channel < 149 };
            });
          }
        }
      };
      HILL = "M-1 0C-.72 0-.78-1-.36-1L.36-1C.78-1 .72 0 1 0";
      strength = (dbm, high = -30) => Math.min(1, Math.max(0.04, (dbm - LOW) / (high - LOW)));
    }
  });

  // src/js/behaviours/log.js
  var log_exports = {};
  __export(log_exports, {
    start: () => start67
  });
  function moment(value) {
    const at = new Date(typeof value === "number" && value < 1e11 ? value * 1e3 : value ?? Date.now());
    return Number.isNaN(at.getTime()) ? /* @__PURE__ */ new Date() : at;
  }
  function read4(value) {
    if (Array.isArray(value)) return value.flatMap(read4);
    if (value && typeof value === "object") return [{ time: moment(value.time), level: NAMES.get(String(value.level ?? "").toLowerCase()) || "info", from: clean(value.from), text: clean(value.text) }];
    const text2 = String(value ?? "").trim();
    if (/^[[{]/.test(text2)) {
      try {
        return read4(JSON.parse(text2));
      } catch {
      }
    }
    return text2.split("\n").filter(Boolean).map((line2) => {
      const [, word3 = "", rest] = /^(\w+):\s+(.+)$/s.exec(line2) || [];
      const level = NAMES.get(word3.toLowerCase());
      return { time: /* @__PURE__ */ new Date(), level: level || "info", from: "", text: clean(level ? rest : line2) };
    });
  }
  function written(item) {
    const time = item.querySelector("time");
    const from2 = item.querySelector("b");
    const rest = [...item.childNodes].filter((node) => node !== time && node !== from2).map((node) => node.textContent).join("").trim().replace(/\s+/g, " ");
    return { ...read4({ time: time?.dateTime || void 0, level: item.dataset.level, from: from2?.textContent, text: rest })[0], said: time && !time.dateTime ? time.textContent : null };
  }
  function start67(element) {
    const made2 = wrap(element, "ol, ul", "wui-log");
    if (!made2) return;
    const { box, control: list3 } = made2;
    const before2 = [...list3.childNodes];
    const hadTab = list3.getAttribute("tabindex");
    const hadRole = list3.getAttribute("role");
    const keep2 = Math.max(1, Number(element.dataset.keep) || 500);
    const clock = new Intl.DateTimeFormat(language(), { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    const stop = new AbortController();
    const lines2 = [];
    const count3 = { error: 0, warning: 0, info: 0, debug: 0 };
    let waiting3 = [];
    let late = 0;
    let fresh = 0;
    let shown = 0;
    let follow3 = true;
    let paused = false;
    let frame3 = 0;
    let find2 = null;
    const levels = filters(t("logLevels"), Object.entries(LEVELS).map(([key, [icon, tone2, word3]]) => ({ key, icon, tone: tone2, word: t(word3) })), () => sift(false));
    const search = h("input", { type: "search", class: "wui-input", placeholder: t("search"), "aria-label": t("search"), autocomplete: "off", spellcheck: "false" });
    const hits = h("span", { class: "wui-log-hits", "aria-hidden": "true" });
    const late_ = h("b", { hidden: true });
    const pause = h("button", { type: "button", class: "wui-button wui-line wui-neutral wui-icon-pause", "aria-label": t("pause"), title: t("pause") }, late_);
    const copy = h("button", { type: "button", class: "wui-button wui-line wui-neutral wui-icon-copy", "aria-label": t("logCopy"), title: t("logCopy") });
    const top = h("div", { class: "wui-log-top" }, levels.node, h("div", { class: "wui-log-search wui-icon-search" }, search, hits), h("div", { class: "wui-log-tools" }, pause, copy));
    const down2 = h("button", { type: "button", class: "wui-button wui-small wui-log-new wui-icon-down", hidden: true });
    const none = h("p", { class: "wui-log-none", "aria-hidden": "true" });
    const status2 = h("p", { class: "wui-sr", role: "status" });
    const frameBox = h("div", { class: "wui-log-frame" });
    list3.replaceChildren();
    list3.setAttribute("role", "log");
    list3.setAttribute("aria-live", "off");
    if (hadTab === null) list3.tabIndex = 0;
    if (element.dataset.rows) box.style.setProperty("--rows", String(Number(element.dataset.rows) || 12));
    list3.replaceWith(frameBox);
    frameBox.append(list3, none, down2);
    box.append(top, frameBox, status2);
    const fits = (line2) => levels.has(line2.level) && (!find2 || line2.from.search(find2) >= 0 || line2.text.search(find2) >= 0);
    function mark2(node, text2) {
      if (!find2) return void (node.textContent = text2);
      const parts2 = [];
      let at = 0;
      for (const { 0: hit, index } of text2.matchAll(find2)) {
        parts2.push(text2.slice(at, index), h("mark", {}, hit));
        at = index + hit.length;
      }
      node.replaceChildren(...parts2, text2.slice(at));
    }
    function make2(line2) {
      const [icon, tone2, word3] = LEVELS[line2.level];
      const [from2, text2] = [h("b", {}), h("span", { class: "text" })];
      line2.row = h("li", { class: `wui-${tone2}`, "data-level": line2.level }, h("time", { datetime: line2.time.toISOString() }, line2.said ?? clock.format(line2.time)), h("i", { class: `wui-icon-${icon}` }, t(word3)), from2, text2);
      mark2(from2, line2.from);
      mark2(text2, line2.text);
      line2.row.hidden = !fits(line2);
      return line2.row;
    }
    function say3() {
      for (const key in count3) levels.count(key, count3[key]);
      const sifted = Boolean(find2) || levels.active;
      const number5 = (value) => value.toLocaleString(language());
      const put3 = (node, text2) => {
        if (node.textContent !== text2) node.textContent = text2;
      };
      put3(hits, sifted ? `${number5(shown)} ${t("found")}` : "");
      put3(late_, late ? number5(late) : "");
      late_.hidden = !late;
      const label3 = paused ? `${t("goOn")}${late ? `, ${number5(late)} ${t("logWaits")}` : ""}` : t("pause");
      if (pause.title !== label3) {
        pause.title = label3;
        pause.setAttribute("aria-label", label3);
      }
      if (down2.hidden !== (follow3 || shown === 0)) {
        const focused = down2 === document.activeElement;
        down2.hidden = follow3 || shown === 0;
        if (focused && down2.hidden) list3.focus({ preventScroll: true });
      }
      put3(down2, fresh ? `${number5(fresh)} ${t("logNew")}` : t("logEnd"));
      none.hidden = shown > 0;
      put3(none, shown ? "" : t(sifted ? "nothing" : "nothingYet"));
    }
    const toEnd = () => {
      list3.scrollTop = list3.scrollHeight;
    };
    function flush2() {
      frame3 = 0;
      if (paused) return say3();
      const more = waiting3.slice(-keep2);
      waiting3 = [];
      const over = lines2.splice(0, Math.max(0, lines2.length + more.length - keep2));
      if (over.length) {
        const tall = follow3 ? 0 : list3.scrollHeight;
        for (const line2 of over) {
          count3[line2.level]--;
          if (!line2.row.hidden) shown--;
          line2.row.remove();
        }
        if (!follow3) list3.scrollTop -= tall - list3.scrollHeight;
      }
      for (const line2 of more) {
        make2(line2);
        count3[line2.level]++;
        if (line2.row.hidden) continue;
        shown++;
        if (!follow3) fresh++;
      }
      list3.append(...more.map((line2) => line2.row));
      lines2.push(...more);
      fresh = Math.min(fresh, shown);
      if (follow3) toEnd();
      say3();
    }
    const later2 = () => {
      frame3 ||= requestAnimationFrame(flush2);
    };
    function add(value) {
      let found;
      try {
        found = read4(value);
      } catch {
        return;
      }
      waiting3.push(...found.slice(-keep2));
      if (paused) late += found.length;
      if (waiting3.length > keep2 * 2) waiting3 = waiting3.slice(-keep2);
      later2();
    }
    function sift(words4) {
      shown = 0;
      fresh = 0;
      for (const line2 of lines2) {
        line2.row.hidden = !fits(line2);
        if (!line2.row.hidden) shown++;
        if (words4) {
          mark2(line2.row.children[2], line2.from);
          mark2(line2.row.children[3], line2.text);
        }
      }
      if (follow3) toEnd();
      say3();
      status2.textContent = find2 || levels.active ? `${shown} ${t("found")}` : "";
    }
    const on2 = (target2, type, handler, options) => target2.addEventListener(type, handler, { signal: stop.signal, ...options });
    let typing = 0;
    const look2 = () => {
      clearTimeout(typing);
      const text2 = search.value.trim();
      find2 = text2 ? new RegExp(text2.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"), "gi") : null;
      sift(true);
    };
    on2(search, "input", () => {
      clearTimeout(typing);
      typing = setTimeout(look2, 120);
    });
    on2(search, "keydown", (event) => {
      if (event.key === "Enter") event.preventDefault();
      if (event.key === "Escape" && search.value) {
        event.preventDefault();
        event.stopPropagation();
        search.value = "";
        look2();
      }
    });
    on2(list3, "scroll", () => {
      if (list3.clientHeight === 0) return;
      const end2 = list3.scrollHeight - list3.scrollTop - list3.clientHeight < 12;
      if (end2 === follow3) return;
      follow3 = end2;
      fresh = 0;
      say3();
    }, { passive: true });
    on2(down2, "click", () => {
      follow3 = true;
      fresh = 0;
      list3.focus({ preventScroll: true });
      toEnd();
      say3();
    });
    on2(pause, "click", () => {
      paused = !paused;
      late = 0;
      box.toggleAttribute("data-paused", paused);
      pause.classList.toggle("wui-icon-pause", !paused);
      pause.classList.toggle("wui-icon-play", paused);
      status2.textContent = paused ? t("paused") : "";
      if (paused) say3();
      else flush2();
    });
    on2(copy, "click", async () => {
      const text2 = lines2.filter((line2) => !line2.row.hidden).map((line2) => [line2.time.toISOString(), line2.level.toUpperCase(), line2.from, line2.text].filter(Boolean).join("  ")).join("\n");
      try {
        await navigator.clipboard.writeText(text2);
        notify(t("copied"), { tone: "success", duration: 2500 });
      } catch {
        notify(t("notCopied"), { tone: "warning" });
      }
    });
    on2(element, "wui:log", ({ detail }) => add(detail));
    const sizes = new ResizeObserver(() => follow3 && toEnd());
    sizes.observe(list3);
    const off2 = element.dataset.live ? each(element.dataset.live, add) : () => {
    };
    waiting3 = before2.filter((node) => node.localName === "li").map(written);
    flush2();
    return () => {
      stop.abort();
      off2();
      sizes.disconnect();
      clearTimeout(typing);
      cancelAnimationFrame(frame3);
      if (frameBox.contains(list3)) {
        list3.replaceChildren(...before2);
        frameBox.replaceWith(list3);
      } else frameBox.remove();
      for (const [name, had] of [["role", hadRole], ["tabindex", hadTab]]) if (had === null) list3.removeAttribute(name);
      else list3.setAttribute(name, had);
      list3.removeAttribute("aria-live");
      top.remove();
      status2.remove();
      box.style.removeProperty("--rows");
      box.removeAttribute("data-paused");
      made2.unwrap();
    };
  }
  var LEVELS, NAMES, LONGEST, clean;
  var init_log = __esm({
    "src/js/behaviours/log.js"() {
      init_dom();
      init_live();
      init_notify();
      init_overview();
      init_text();
      init_wrap();
      LEVELS = { error: ["close", "danger", "logError"], warning: ["warning", "warning", "logWarning"], info: ["info", "info", "logInfo"], debug: ["more", "neutral", "logDebug"] };
      NAMES = new Map(Object.entries({ error: "error err danger fatal critical crit alert emergency emerg panic 0 1 2 3", warning: "warning warn 4", info: "info information notice success ok 5 6", debug: "debug trace verbose 7" }).flatMap(([level, names]) => names.split(" ").map((name) => [name, level])));
      LONGEST = 4e3;
      clean = (text2) => String(text2 ?? "").replace(/\u001b\[[\d;]*[A-Za-z]/g, "").slice(0, LONGEST);
    }
  });

  // src/js/shared/netlayout.js
  function hook(ax, ay, spine, top, bx, by, bend) {
    const turn = max(top, by - bend);
    const middle = (ay + top) / 2;
    return [ax, ay, ax, middle, spine, middle, spine, top, spine, turn, spine, by, bx, by];
  }
  function down(roots, { em, stack }) {
    const [gap, rowGap, spine, arm, step] = [1.75 * em, 2.75 * em, 1.5 * em, 1.25 * em, 0.55 * em];
    const rows = [];
    const measure = (node, depth) => {
      rows[depth] = max(rows[depth] || 0, node.h);
      const leaves = node.kids.filter((kid) => !kid.hub);
      const column = leaves.length >= stack ? { leaves, w: max(...leaves.map((leaf) => leaf.w)) } : null;
      column?.leaves.forEach((leaf) => {
        leaf.w = column.w;
      });
      node.units = [];
      for (const kid of node.kids) {
        if (column && !kid.hub) {
          if (!node.units.includes(column)) node.units.push(column);
        } else {
          measure(kid, depth + 1);
          node.units.push(kid);
        }
      }
      if (column) column.span = spine + arm + column.w;
      node.inner = node.units.reduce((sum2, unit2) => sum2 + unit2.span, 0) + gap * max(0, node.units.length - 1);
      node.span = max(node.w, node.inner);
    };
    roots.forEach((root) => measure(root, 0));
    const tops = rows.reduce((list3, height) => [...list3, list3.at(-1) + height + rowGap], [0]);
    const place2 = (node, from3, depth) => {
      node.y = tops[depth];
      const alone = node.units.length === 1 && node.units[0].leaves;
      let at = from3 + (alone ? 0 : (node.span - node.inner) / 2);
      const middles = [];
      for (const unit2 of node.units) {
        if (!unit2.leaves) middles.push(place2(unit2, at, depth + 1));
        else middles.push(at + spine);
        unit2.at = at;
        at += unit2.span + gap;
      }
      const middle = !middles.length || alone ? from3 + node.w / 2 : (middles[0] + middles.at(-1)) / 2;
      node.x = min(max(middle - node.w / 2, from3), from3 + node.span - node.w);
      const foot = node.y + node.h;
      for (const unit2 of node.units) {
        const start76 = alone ? node.x + spine : node.x + node.w / 2;
        if (unit2.leaves) {
          let y = tops[depth + 1] - (alone ? rowGap * 0.15 : 0);
          for (const leaf of unit2.leaves) {
            Object.assign(leaf, { hooked: true, x: unit2.at + spine + arm, y, line: hook(start76, foot, unit2.at + spine, tops[depth + 1] - rowGap * 0.3, unit2.at + spine + arm, y + leaf.h / 2, 0.8 * em) });
            y += leaf.h + step;
          }
        } else {
          const [x, half] = [unit2.x + unit2.w / 2, (foot + unit2.y) / 2];
          unit2.line = curve(start76, foot, start76, half, x, half, x, unit2.y);
        }
      }
      return node.x + node.w / 2;
    };
    let from2 = 0;
    for (const root of roots) {
      place2(root, from2, 0);
      from2 += root.span + gap;
    }
  }
  function side(roots, { em }) {
    const [gap, step] = [3.5 * em, 0.55 * em];
    const columns = [];
    const measure = (node, depth) => {
      columns[depth] = max(columns[depth] || 0, node.w);
      node.kids.forEach((kid) => measure(kid, depth + 1));
    };
    roots.forEach((root) => measure(root, 0));
    const lefts = columns.reduce((list3, width) => [...list3, list3.at(-1) + width + gap], [0]);
    let y = 0;
    let last4 = null;
    const place2 = (node, depth, parent) => {
      node.w = columns[depth];
      node.x = lefts[depth];
      if (node.kids.length) {
        node.kids.forEach((kid) => place2(kid, depth + 1, node));
        const [first, end2] = [node.kids[0], node.kids.at(-1)];
        node.y = (first.y + first.h / 2 + end2.y + end2.h / 2) / 2 - node.h / 2;
      } else {
        if (last4 && last4 !== parent) y += step * 1.6;
        node.y = y;
        y += node.h + step;
        last4 = parent;
      }
      for (const kid of node.kids) {
        const [ax, ay, bx, by] = [node.x + node.w, node.y + node.h / 2, kid.x, kid.y + kid.h / 2];
        kid.line = curve(ax, ay, (ax + bx) / 2, ay, (ax + bx) / 2, by, bx, by);
      }
    };
    roots.forEach((root) => place2(root, 0, null));
  }
  function ring(roots, { em }) {
    let centre = roots.length === 1 ? roots[0] : { kids: roots, w: 0, h: 0, r: 0, none: true };
    const before2 = [];
    while (centre.kids.length === 1 && centre.kids[0].kids.length) {
      before2.unshift(centre);
      [centre] = centre.kids;
    }
    const all2 = [];
    const weigh = (node) => node.weight = max(node.hub ? 1.35 : 1, node.kids.reduce((sum2, kid) => sum2 + weigh(kid), 0));
    weigh(centre);
    Object.assign(centre, { angle: 0, step: 0 });
    all2.push(centre);
    const total = centre.kids.reduce((sum2, kid) => sum2 + kid.weight, 0) || 1;
    const upstream = before2.length ? max(1, total * 0.09) : 0;
    const share = 2 * PI / (total + upstream);
    before2.forEach((node, i) => all2.push(Object.assign(node, { angle: -PI / 2, step: i + 1 })));
    const spread = (node, from2, step) => {
      for (const kid of node.kids) {
        if (before2.includes(kid)) continue;
        Object.assign(kid, { angle: from2 + kid.weight * share / 2, step });
        all2.push(kid);
        spread(kid, from2, step + 1);
        from2 += kid.weight * share;
      }
    };
    spread(centre, before2.length ? -PI / 2 + upstream * share / 2 : -PI / 2 - (centre.kids[0]?.weight || 0) * share / 2, 1);
    const wide = 1.35;
    const at = (angle, radius) => [wide * radius * cos(angle), radius * sin(angle)];
    const radii = [0];
    for (let i = 1; i <= max(...all2.map((node) => node.step)); i++) radii.push(radii[i - 1] + 6.25 * em);
    const put3 = (node) => {
      const [x, y] = at(node.angle, radii[node.step]);
      node.x = x - node.w / 2;
      node.y = y - node.r;
    };
    for (let round = 0; round < 400; round++) {
      all2.forEach(put3);
      const order = [...all2].sort((a, b) => a.x - b.x);
      let hit = 0;
      for (let i = 0; i < order.length && !hit; i++) {
        for (let k = i + 1; k < order.length && order[k].x < order[i].x + order[i].w + 0.35 * em; k++) {
          const [a, b] = [order[i], order[k]];
          if (a.y < b.y + b.h + 0.5 * em && b.y < a.y + a.h + 0.5 * em) {
            hit = max(a.step, b.step);
            break;
          }
        }
      }
      if (!hit) break;
      for (let i = hit; i < radii.length; i++) radii[i] += max(0.5 * em, radii[i] * 0.04);
    }
    const link2 = (a, b) => {
      const half = (radii[a.step] + radii[b.step]) / 2;
      return curve(...at(a.angle, radii[a.step]), ...at(a.step ? a.angle : b.angle, half), ...at(b.step ? b.angle : a.angle, half), ...at(b.angle, radii[b.step]));
    };
    const lines2 = (node) => node.kids.forEach((kid) => {
      kid.line = node.none ? null : link2(node, kid);
      lines2(kid);
    });
    lines2(before2.at(-1) || centre);
    return radii.slice(1).map((radius) => [wide * radius, radius]);
  }
  function list2(roots, { em, width }) {
    const [spine, arm, step] = [1.3 * em, 0.55 * em, 0.45 * em];
    let y = 0;
    const place2 = (node, depth) => {
      Object.assign(node, { x: depth * (spine + arm), y });
      node.w = max(6 * em, width - node.x);
      y += node.h + step;
      for (const kid of node.kids) {
        const chain = node.kids.length === 1 && kid.hub;
        place2(kid, chain ? depth : depth + 1);
        const [x, foot] = [node.x + spine, node.y + node.h];
        kid.hooked = !chain;
        kid.line = chain ? curve(x, foot, x, foot, x, kid.y, x, kid.y) : hook(x, foot, x, foot, kid.x, kid.y + kid.h / 2, 0.7 * em);
      }
    };
    roots.forEach((root) => place2(root, 0));
  }
  function place(roots, options) {
    const all2 = [];
    const walk = (node) => {
      all2.push(node);
      node.line = null;
      node.hooked = false;
      node.kids.forEach(walk);
    };
    roots.forEach(walk);
    if (!all2.length) return { width: 0, height: 0, rings: [] };
    const rings = { down, side, ring, list: list2 }[options.way](roots, options) || [];
    const [left, top] = [min(...all2.map((n) => n.x)), min(...all2.map((n) => n.y))];
    const width = max(...all2.map((n) => n.x + n.w)) - left;
    const height = max(...all2.map((n) => n.y + n.h)) - top;
    const flip = (x) => options.rtl ? width - (x - left) : x - left;
    for (const node of all2) {
      node.x = options.rtl ? flip(node.x) - node.w : flip(node.x);
      node.y -= top;
      node.line &&= node.line.map((v, i) => i % 2 ? v - top : flip(v));
    }
    return { width, height, rings: rings.map(([rx, ry]) => ({ rx, ry, cx: flip(0), cy: -top })) };
  }
  var max, min, PI, cos, sin, path2, trunkOf, armOf, curve;
  var init_netlayout = __esm({
    "src/js/shared/netlayout.js"() {
      ({ max, min, PI, cos, sin } = Math);
      path2 = (l) => {
        const n = l.map((v) => Math.round(v * 10) / 10);
        return `M${n[0]},${n[1]}C${n[2]},${n[3]} ${n[4]},${n[5]} ${n[6]},${n[7]}L${n[8]},${n[9]}Q${n[10]},${n[11]} ${n[12]},${n[13]}`;
      };
      trunkOf = (l) => {
        const n = l.map((v) => Math.round(v * 10) / 10);
        return `M${n[0]},${n[1]}C${n[2]},${n[3]} ${n[4]},${n[5]} ${n[6]},${n[7]}L${n[8]},${n[9]}`;
      };
      armOf = (l) => {
        const n = l.map((v) => Math.round(v * 10) / 10);
        return `M${n[8]},${n[9]}Q${n[10]},${n[11]} ${n[12]},${n[13]}`;
      };
      curve = (ax, ay, cx, cy, dx, dy, bx, by) => [ax, ay, cx, cy, dx, dy, bx, by, bx, by, bx, by, bx, by];
    }
  });

  // src/js/behaviours/netmap.js
  var netmap_exports = {};
  __export(netmap_exports, {
    start: () => start68
  });
  function listOf(data2) {
    const nodes = new Map((Array.isArray(data2?.nodes) ? data2.nodes : []).filter((node) => node?.id !== void 0).map((node) => [String(node.id), node]));
    const near = new Map([...nodes.keys()].map((id2) => [id2, []]));
    const links2 = (Array.isArray(data2?.links) ? data2.links : []).map((link2) => ({ ...link2, from: String(link2?.from), to: String(link2?.to) })).filter(({ from: from2, to }) => from2 !== to && nodes.has(from2) && nodes.has(to));
    for (const link2 of links2) {
      near.get(link2.from).push([link2.to, link2]);
      near.get(link2.to).push([link2.from, link2]);
    }
    const heads = new Set(links2.map(({ to }) => to));
    const all2 = [...nodes.values()];
    const first = all2.find((node) => node.root) || all2.find((node) => node.kind === "internet") || all2.find((node) => !heads.has(String(node.id))) || all2[0];
    const items2 = /* @__PURE__ */ new Map();
    const list3 = h("ul");
    const used = /* @__PURE__ */ new Set();
    const add = (id2, link2, parent) => {
      const node = nodes.get(id2);
      const item = h("li", { "data-id": id2, "data-kind": node.kind, "data-icon": node.icon, "data-note": node.note, "data-value": node.state ?? link2?.state, "data-load": link2?.load ?? node.load }, String(node.name ?? id2));
      items2.set(id2, item);
      if (!parent) list3.append(item);
      else (parent.querySelector(":scope > ul") || parent.appendChild(h("ul"))).append(item);
    };
    for (const start76 of [first, ...all2]) {
      if (!start76 || items2.has(String(start76.id))) continue;
      add(String(start76.id), null, null);
      const queue = [String(start76.id)];
      for (let id2 = queue.shift(); id2 !== void 0; id2 = queue.shift()) {
        for (const [next2, link2] of near.get(id2)) {
          if (items2.has(next2)) continue;
          used.add(link2);
          add(next2, link2, items2.get(id2));
          queue.push(next2);
        }
      }
    }
    for (const link2 of links2) {
      if (used.has(link2)) continue;
      const item = items2.get(link2.from);
      item.dataset.also = `${item.dataset.also || ""} ${link2.to}`.trim();
    }
    return list3;
  }
  function start68(element) {
    const inside = element.querySelector('script[type="application/json"]');
    const fresh = element.localName !== "ul" && !element.querySelector("ul") ? element.appendChild(h("ul")) : null;
    const made2 = wrap(element, "ul", "wui-map");
    const { box } = made2;
    let list3 = made2.control;
    const settings = element.dataset;
    const stop = new AbortController();
    const { signal } = stop;
    const lines2 = svg("svg", { "aria-hidden": "true" });
    const world = h("div", { class: "wui-map-world" }, lines2);
    const port = h("div", { class: "wui-map-port", role: "group", "aria-label": element.getAttribute("aria-label") || list3.getAttribute("aria-label") }, world);
    const tool = (icon, word3, run2) => h("button", { type: "button", class: `wui-tool wui-icon-${icon}`, "aria-label": t(word3), title: t(word3), on: { click: run2 } });
    const zooms = [tool("minus", "netZoomOut", () => zoom(1 / 1.35)), tool("plus", "netZoomIn", () => zoom(1.35)), tool("fit", "netFit", () => fit(true))];
    const swap = tool("menu", "netAsList", () => {
      choice = port.dataset.look === "list" ? look2() === "list" ? "down" : look2() : "list";
      arrange(true);
    });
    const said = h("p", { class: "wui-map-said" });
    const told = h("span", { class: "wui-sr", role: "status" });
    const foot = h("div", { class: "wui-map-foot" }, said, h("div", { class: "wui-tools" }, zooms, swap), told);
    list3.after(port, foot);
    world.append(list3);
    const nodes = /* @__PURE__ */ new Map();
    let roots = [];
    let chosen3 = null;
    let choice = null;
    const folds = /* @__PURE__ */ new Map();
    const look2 = () => settings.look === "ring" ? "ring" : ["side", "list"].includes(settings.way) ? settings.way : "down";
    const name = settings.live || "";
    function wire() {
      const [track, dots] = [svg("path", { class: "track" }), svg("path", { class: "dots" })];
      return { track, dots, box: svg("g", { class: "wui-map-link" }, track, dots), load: 0, run: null };
    }
    function read6(item, parent, i) {
      const own5 = [...item.childNodes].filter((node2) => node2.localName !== "ul");
      const words4 = own5.map((node2) => node2.textContent).join(" ").replace(/\s+/g, " ").trim();
      let id2 = item.dataset.id || `${parent?.id ?? "n"}-${i}`;
      while (nodes.has(id2)) id2 += "'";
      const node = { id: id2, item, own: own5, before: [...item.childNodes], parent, name: words4, kids: [], all: [], w: 0, h: 0, r: 0, now: null, link: own5.map((one3) => one3.localName === "a" ? one3 : one3.querySelector?.("a")).find(Boolean) };
      nodes.set(id2, node);
      const branch = item.querySelector(":scope > ul");
      node.all = branch ? [...branch.children].filter((one3) => one3.localName === "li").map((one3, k) => read6(one3, node, k)) : [];
      node.hub = node.all.length > 0;
      node.branch = branch;
      const icon = item.dataset.icon || KINDS2[item.dataset.kind] || (node.hub ? "switch" : "monitor");
      node.sign = h("i", { class: /^[a-z]+$/.test(icon) ? `wui-icon-${icon}` : null, "aria-hidden": "true" });
      node.word = h("b", {});
      node.note = h("span", {}, item.dataset.note || "");
      node.percent = h("span", { class: "wui-map-load" });
      node.card = h("button", { type: "button", class: "wui-map-node", tabindex: "-1", "aria-pressed": "false", "data-kind": item.dataset.kind, "data-hub": node.hub }, node.sign, h("span", { class: "wui-map-name" }, words4), h("small", {}, node.word, node.note), node.percent);
      node.fold = node.all.length > 1 ? h("button", { type: "button", class: "wui-map-fold", tabindex: "-1" }) : null;
      item.replaceChildren(node.card, ...node.fold ? [node.fold] : [], ...branch ? [branch] : []);
      const many = Number(settings.fold ?? 12);
      node.folded = Boolean(node.fold) && (folds.get(id2) ?? ("folded" in item.dataset || many > 0 && node.all.length > many));
      if (parent) node.wire = wire();
      if (node.hub) {
        node.trunk = wire();
        node.trunk.box.classList.add("trunk");
      }
      node.state = stateOf2(get(`${name}${id2}.state`) ?? item.dataset.value);
      node.load = loadOf(get(`${name}${id2}.load`) ?? item.dataset.load);
      return node;
    }
    function release2() {
      for (const node of nodes.values()) {
        node.wire?.run?.cancel();
        node.trunk?.run?.cancel();
        const mine = node.card.parentNode === node.item;
        node.fold?.remove();
        node.card.remove();
        if (mine && (!node.branch || node.branch.parentNode === node.item)) node.item.replaceChildren(...node.before);
        else if (mine) node.item.prepend(...node.own);
        if (node.branch) node.branch.hidden = false;
      }
      nodes.clear();
    }
    const halo = svg("path", { class: "wui-map-way" });
    const circles = svg("g", { class: "wui-map-rings" });
    let extras = [];
    function build3() {
      const focus = [...nodes.values()].find((node) => node.card === document.activeElement)?.id;
      const old = new Map([...nodes].map(([id2, node]) => [id2, node.now]));
      release2();
      roots = [...list3.children].filter((one3) => one3.localName === "li").map((one3, i) => read6(one3, null, i));
      extras = [];
      for (const node of nodes.values()) {
        node.now = old.get(node.id) || null;
        for (const id2 of (node.item.dataset.also || "").split(/\s+/)) {
          const other2 = nodes.get(id2);
          if (!other2 || other2 === node) continue;
          extras.push({ from: node, to: other2, line: svg("path", { class: "wui-map-also" }) });
          node.card.append(h("span", { class: "wui-sr" }, `, ${t("netAlso")} ${other2.name}`));
        }
      }
      lines2.replaceChildren(circles, halo, ...extras.map(({ line: line2 }) => line2), ...[...nodes.values()].flatMap((node) => [node.trunk?.box, node.wire?.box]).filter(Boolean));
      port.classList.toggle("wui-map-empty", nodes.size === 0);
      port.dataset.empty = t("noData");
      nodes.forEach(paint2);
      const first = nodes.get(focus) || roots[0];
      if (first) reach(first);
      choose(nodes.get(chosen3?.id) || nodes.get(settings.chosen) || null, true);
      arrange();
      if (focus !== void 0) nodes.get(focus)?.card.focus({ preventScroll: true });
      sizes.disconnect();
      sizes.observe(port);
      if (first) sizes.observe(roots[0].card);
      watch2.takeRecords();
    }
    function paint2(node) {
      const [word3, icon, tone2] = STATES2[node.state] || [];
      node.card.classList.remove(...Object.values(STATES2).map((one3) => `wui-${one3[2]}`));
      if (tone2 && node.state !== "up") node.card.classList.add(`wui-${tone2}`);
      if (node.state) node.card.dataset.state = node.state;
      else delete node.card.dataset.state;
      node.word.className = word3 ? node.state !== "up" || !node.note.textContent ? `wui-icon-${icon}` : "wui-sr" : "";
      node.word.textContent = word3 ? t(word3) : "";
      if (node.wire) {
        const { box: g2 } = node.wire;
        g2.dataset.state = node.state;
        g2.classList.toggle("wui-warning", node.state === "slow");
        g2.classList.toggle("wui-danger", node.state === "down");
        g2.classList.toggle("wui-neutral", node.state === "unknown");
      }
      flow(node);
    }
    function flow(node) {
      const text2 = node.load === null ? "" : `${Math.round(node.load)}%`;
      if (node.percent.textContent !== text2) node.percent.textContent = text2;
      if (!node.wire) return;
      carry(node.wire, node.state === "down" ? 0 : node.load || 0);
      if (node.hooked) share(node.parent);
    }
    const share = (node) => carry(node.trunk, Math.max(0, ...node.kids.map((kid) => kid.hooked ? kid.wire.load : 0)));
    function carry(one3, load3) {
      one3.load = load3;
      one3.box.style.setProperty("--load", (load3 / 100).toFixed(2));
      one3.box.toggleAttribute("data-flows", load3 > 0);
      run(one3);
    }
    let seen2 = false;
    const moving = () => seen2 && !document.hidden && !calm2.matches;
    function run(one3) {
      if (!one3.load || !one3.shown || !moving()) return void one3.run?.pause();
      one3.run ||= one3.dots.animate([{ strokeDashoffset: DOTS }, { strokeDashoffset: 0 }], { duration: 1300, iterations: Infinity });
      one3.run.updatePlaybackRate(0.35 + one3.load / 55);
      if (one3.run.playState !== "running") one3.run.play();
    }
    const runAll = () => nodes.forEach((node) => [node.wire, node.trunk].forEach((one3) => one3 && run(one3)));
    const rate = h("span", { class: "wui-map-rate" });
    const below = (node) => node.all.reduce((sum2, kid) => [...sum2, kid, ...below(kid)], []);
    function count3(list_) {
      const sums = { up: 0, slow: 0, down: 0, unknown: 0 };
      for (const node of list_) if (node.state) sums[node.state]++;
      return Object.entries(sums).filter(([, sum2]) => sum2 > 0);
    }
    const toned = (state2, words4) => h("span", { class: `wui-map-count wui-${STATES2[state2][2]} wui-icon-${STATES2[state2][1]}` }, words4);
    function summary() {
      for (const node of nodes.values()) {
        if (!node.fold) continue;
        const bad = node.folded ? count3(below(node)).filter(([state2]) => state2 === "down" || state2 === "slow") : [];
        const [worst] = bad.at(-1) || [];
        node.fold.className = `wui-map-fold${worst ? ` wui-${STATES2[worst][2]} wui-icon-${STATES2[worst][1]}` : ""}${node.folded ? "" : " wui-icon-minus"}`;
        node.fold.textContent = node.folded ? `+${below(node).length}` : "";
        node.fold.setAttribute("aria-expanded", String(!node.folded));
        node.fold.setAttribute("aria-label", [`${t(node.folded ? "unfold" : "fold")}: ${node.name}`, `${below(node).length} ${t("netDevices")}`, ...bad.map(([state2, sum2]) => `${sum2} ${t(STATES2[state2][0])}`)].join(", "));
      }
      if (!chosen3) {
        said.replaceChildren(...count3([...nodes.values()]).map(([state2, sum2]) => toned(state2, `${sum2} ${t(STATES2[state2][0]).toLocaleLowerCase()}`)));
        return;
      }
      said.replaceChildren(
        h("span", { class: "wui-map-path" }, way2(chosen3).map((node, i, all2) => h(i === all2.length - 1 ? "strong" : "span", {}, node.name))),
        chosen3.state && toned(chosen3.state, t(STATES2[chosen3.state][0])),
        ...[chosen3.item.dataset.note && h("span", {}, chosen3.item.dataset.note), rate, chosen3.link?.href && h("a", { href: chosen3.link.href, target: chosen3.link.target || null, rel: chosen3.link.rel || null }, t("openIt"))].filter(Boolean)
      );
      said.querySelectorAll(":scope > :empty:not(.wui-map-rate)").forEach((one3) => one3.remove());
      sayRate();
    }
    function sayRate() {
      const text2 = chosen3 && chosen3.load !== null ? `${Math.round(chosen3.load)}% ${t("netLoad")}` : "";
      if (rate.textContent !== text2) rate.textContent = text2;
    }
    let news = /* @__PURE__ */ new Map();
    let newsTimer = 0;
    function tell(node) {
      news.set(node, node.state);
      newsTimer ||= setTimeout(() => {
        newsTimer = 0;
        const list_ = [...news].filter(([one3]) => nodes.get(one3.id) === one3);
        news = /* @__PURE__ */ new Map();
        told.textContent = list_.length > 3 ? count3(nodes.values()).map(([state2, sum2]) => `${sum2} ${t(STATES2[state2][0])}`).join(", ") : list_.map(([one3]) => `${one3.name}: ${t(STATES2[one3.state]?.[0] || "unknown")}`).join(", ");
      }, 2500);
    }
    const way2 = (node) => node ? [...way2(node.parent), node] : [];
    function mark2() {
      const on3 = new Set(way2(chosen3));
      const kept2 = new Set(chosen3 ? below(chosen3) : []);
      for (const node of nodes.values()) {
        const part = !chosen3 ? "" : node === chosen3 ? "self" : on3.has(node) ? "way" : kept2.has(node) ? "below" : "other";
        node.card.dataset.part = part;
        node.card.setAttribute("aria-pressed", String(node === chosen3));
        if (node.fold) node.fold.dataset.part = part;
        if (node.wire) node.wire.box.dataset.part = part;
        if (node.trunk) node.trunk.box.dataset.part = on3.has(node) && node !== chosen3 ? "way" : part;
      }
      box.toggleAttribute("data-choosing", Boolean(chosen3));
    }
    function choose(node, quiet = false) {
      const before2 = chosen3;
      chosen3 = node;
      let opened = false;
      for (let one3 = node?.parent; one3; one3 = one3.parent) {
        if (!one3.folded) continue;
        one3.folded = false;
        folds.set(one3.id, false);
        opened = true;
      }
      mark2();
      if (opened && !quiet) arrange(true);
      drawWay();
      summary();
      if (quiet) return;
      if (node) reveal(node);
      if (before2 === node) return;
      if (node) told.textContent = way2(node).map((one3) => one3.name).join(", ");
      element.dispatchEvent(new CustomEvent("wui:choose", { bubbles: true, detail: node ? { id: node.id, name: node.name, state: node.state, load: node.load, path: way2(node).map((one3) => one3.id) } : { id: null, path: [] } }));
    }
    const drawWay = () => halo.setAttribute("d", way2(chosen3).filter((node) => node.now?.length > 2).map((node) => path2(node.now.slice(2))).join(""));
    const visible = () => {
      const all2 = [];
      const walk = (node) => {
        all2.push(node);
        node.kids.forEach(walk);
      };
      roots.forEach(walk);
      return all2;
    };
    let size2 = { width: 0, height: 0, rings: [] };
    const view = { x: 0, y: 0, k: 1 };
    let least = LEAST;
    let width = 0;
    function measure(kind, stack) {
      port.dataset.look = kind;
      const style2 = getComputedStyle(world);
      const options = (em2) => ({ way: kind, em: em2, stack, width: width - 2 * pad(), rtl: style2.direction === "rtl" });
      const em = parseFloat(style2.fontSize);
      const all2 = visible();
      for (const node of all2) node.card.style.removeProperty("width");
      if (kind === "list") {
        place(roots, options(em));
        for (const node of all2) node.card.style.setProperty("width", `${node.w}px`);
      }
      for (const node of all2) [node.w, node.h, node.r] = [node.card.offsetWidth + 1, node.card.offsetHeight, node.sign.offsetHeight / 2];
      return place(roots, options(em));
    }
    const pad = () => width < 480 ? 7 : 20;
    const room = (natural) => (width - 2 * pad()) / natural.width;
    let cancel = () => {
    };
    function glide2(step) {
      cancel();
      if (calm2.matches || document.hidden || !seen2) return step(1);
      const from2 = performance.now();
      let frame3 = requestAnimationFrame(function next3(now) {
        const share2 = Math.min(1, Math.max(0, now - from2) / 280);
        step(1 - (1 - share2) ** 3);
        if (share2 < 1) frame3 = requestAnimationFrame(next3);
      });
      cancel = () => {
        cancelAnimationFrame(frame3);
        cancel = () => {
        };
        step(1);
      };
    }
    function show2(one3, on_) {
      if (!one3) return;
      one3.shown = Boolean(on_);
      one3.box.style.setProperty("display", on_ ? "inline" : "none");
    }
    function arrange(smooth = false) {
      cancel();
      width = port.clientWidth;
      if (!width || !nodes.size) return;
      port.toggleAttribute("data-narrow", width < 420);
      for (const node of nodes.values()) {
        node.kids = node.folded ? [] : node.all;
        if (node.branch) node.branch.hidden = node.folded;
      }
      const wanted2 = choice || look2();
      least = choice ? 0.3 : LEAST;
      size2 = measure(wanted2, 3);
      if (wanted2 === "down" && room(size2) < 1) {
        const other2 = measure(wanted2, 2);
        size2 = other2.width < size2.width ? other2 : measure(wanted2, 3);
      }
      if (!choice && wanted2 !== "list" && room(size2) < LEAST) size2 = measure("list");
      const kind = port.dataset.look;
      const flat = kind === "list";
      zooms.forEach((button) => {
        button.hidden = flat;
      });
      swap.className = `wui-tool wui-icon-${flat ? "network" : "menu"}`;
      swap.title = t(flat ? "netAsMap" : "netAsList");
      swap.setAttribute("aria-label", swap.title);
      swap.hidden = flat && !choice && look2() === "list";
      lines2.setAttribute("width", size2.width);
      lines2.setAttribute("height", size2.height);
      circles.replaceChildren(...size2.rings.map((ring2) => svg("ellipse", ring2)));
      const shown = visible();
      const there = new Set(shown);
      for (const node of nodes.values()) {
        show2(node.wire, there.has(node) && node.line);
        show2(node.trunk, there.has(node) && node.kids.some((kid) => kid.hooked));
        if (node.trunk) share(node);
        if (!there.has(node)) node.now = null;
      }
      for (const { from: from3, to, line: line2 } of extras) line2.style.setProperty("display", !flat && there.has(from3) && there.has(to) ? "inline" : "none");
      const from2 = new Map(shown.map((node) => {
        node.card.style.setProperty("width", `${node.w}px`);
        const goal2 = [node.x, node.y, ...node.line || []];
        const origin = node.parent?.now || node.parent && [node.parent.x, node.parent.y];
        const start77 = node.now || (origin && smooth ? [origin[0], origin[1], ...(node.line || []).map((_, i) => node.line[i % 2])] : goal2);
        return [node, [goal2, start77.length === goal2.length ? start77 : goal2]];
      }));
      const height = tall(kind);
      const goal = home(height);
      const start76 = { ...view };
      port.style.setProperty("height", `${height}px`);
      const step = (share2) => {
        const mix = (a, b) => a + (b - a) * share2;
        for (const [node, [to, at]] of from2) {
          node.now = share2 === 1 ? to : to.map((v, i) => mix(at[i], v));
          draw2(node, kind);
        }
        drawWay();
        for (const { from: a, to: b, line: line2 } of extras) if (a.now && b.now) line2.setAttribute("d", beside(a, b));
        if (goal) look_({ x: mix(start76.x, goal.x), y: mix(start76.y, goal.y), k: mix(start76.k, goal.k) });
      };
      if (smooth) glide2(step);
      else step(1);
      runAll();
      summary();
    }
    function draw2(node, kind) {
      const [x, y, ...line2] = node.now;
      node.card.style.setProperty("transform", `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`);
      if (line2.length) {
        const d = node.hooked ? armOf(line2) : path2(line2);
        node.wire.track.setAttribute("d", d);
        node.wire.dots.setAttribute("d", d);
        if (node.hooked && node.parent.kids.findLast((kid) => kid.hooked) === node) for (const part of [node.parent.trunk.track, node.parent.trunk.dots]) part.setAttribute("d", trunkOf(line2));
      }
      if (!node.fold) return;
      const rtl = port.dataset.rtl === "";
      const first = node.kids[0]?.now;
      let at = { down: [first?.length > 2 ? first[2] : x + node.w / 2, y + node.h + 13], side: [rtl ? x - 13 : x + node.w + 13, y + node.h / 2], ring: [x + node.w / 2 + node.r * 0.78, y + node.r * 0.3], list: [rtl ? x : x + node.w, y + node.h / 2] }[kind];
      if (node.folded && kind === "down") at = [x + node.w / 2, y + node.h + 13];
      node.fold.style.setProperty("transform", `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px) translate(${kind === "list" ? rtl ? "12%" : "-112%" : "-50%"},-50%)`);
    }
    const middle = (node) => [node.now[0] + node.w / 2, port.dataset.look === "ring" ? node.now[1] + node.r : node.now[1] + node.h / 2];
    function beside(a, b) {
      const [[ax, ay], [bx, by]] = [middle(a), middle(b)];
      const kind = port.dataset.look;
      const em = size2.height && a.h / 3 || 15;
      if (kind === "side" && Math.abs(a.now[0] - b.now[0]) < 2) {
        const [x, out, low] = port.dataset.rtl === "" ? [ax - a.w / 2, -3 * em, a.h / 4] : [ax + a.w / 2, 3 * em, a.h / 4];
        return `M${x},${ay + low}C${x + out},${ay + low} ${x + out},${by - low} ${x},${by - low}`;
      }
      if (kind === "down" && a.now[1] === b.now[1]) return `M${ax},${ay - a.h / 2}C${ax},${ay - a.h / 2 - 2.4 * em} ${bx},${by - b.h / 2 - 2.4 * em} ${bx},${by - b.h / 2}`;
      const [mx, my] = [(ax + bx) / 2 + (by - ay) * 0.18, (ay + by) / 2 - (bx - ax) * 0.18];
      return `M${ax.toFixed(1)},${ay.toFixed(1)}Q${mx.toFixed(1)},${my.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`;
    }
    function tall(kind) {
      const all2 = size2.height * Math.min(1, Math.max(least, room(size2))) + 2 * pad();
      return kind === "list" ? all2 : Math.max(Math.min(all2, Math.max(360, innerHeight * 0.82)), choice ? 300 : 0);
    }
    const everything = (height = port.clientHeight) => Math.min(1, room(size2), (height - 2 * pad()) / size2.height);
    const middleOf = (k, height) => ({ k, x: (width - size2.width * k) / 2, y: (height - size2.height * k) / 2 });
    function home(height) {
      if (port.dataset.look === "list") return { x: pad(), y: pad(), k: 1 };
      const k = Math.max(least, everything(height));
      const goal = middleOf(k, height);
      const root = roots[0];
      if (size2.height * k > height - pad()) goal.y = port.dataset.look === "down" ? pad() : height / 2 - (root.y + root.h / 2) * k;
      if (size2.width * k > width) goal.x = port.dataset.look === "side" ? port.dataset.rtl === "" ? width - pad() - size2.width * k : pad() : width / 2 - (root.x + root.w / 2) * k;
      return inside_(goal, height);
    }
    function inside_(goal, height = port.clientHeight) {
      const keep2 = (at, whole2, all2) => whole2 <= all2 ? (all2 - whole2) / 2 : Math.min(pad(), Math.max(all2 - whole2 - pad(), at));
      return { k: goal.k, x: keep2(goal.x, size2.width * goal.k, width), y: keep2(goal.y, size2.height * goal.k, height) };
    }
    function look_(goal) {
      Object.assign(view, goal);
      world.style.setProperty("transform", `translate(${view.x.toFixed(1)}px,${view.y.toFixed(1)}px) scale(${view.k.toFixed(3)})`);
      for (const [key, value] of [["--x", `${view.x.toFixed(1)}px`], ["--y", `${view.y.toFixed(1)}px`], ["--k", view.k.toFixed(3)]]) port.style.setProperty(key, value);
      port.toggleAttribute("data-large", port.dataset.look !== "list" && (size2.width * view.k > width + 1 || size2.height * view.k > port.clientHeight + 1));
    }
    function glideTo(goal) {
      const start76 = { ...view };
      glide2((share2) => look_({ x: start76.x + (goal.x - start76.x) * share2, y: start76.y + (goal.y - start76.y) * share2, k: start76.k + (goal.k - start76.k) * share2 }));
    }
    const limits = () => [Math.min(everything(), LEAST), 2.5];
    function zoomed(by, x = width / 2, y = port.clientHeight / 2) {
      const k = Math.min(limits()[1], Math.max(limits()[0], view.k * by));
      return inside_({ k, x: x - (x - view.x) / view.k * k, y: y - (y - view.y) / view.k * k });
    }
    function zoom(by) {
      cancel();
      const at = chosen3 && chosen3.now ? middle(chosen3).map((v, i) => v * view.k + (i ? view.y : view.x)) : [];
      glideTo(zoomed(by, ...at));
    }
    function fit() {
      cancel();
      glideTo(inside_(middleOf(everything(), port.clientHeight)));
    }
    function reveal(node) {
      if (port.dataset.look === "list" || !node.now) return;
      cancel();
      const [left, top] = [view.x + node.now[0] * view.k, view.y + node.now[1] * view.k];
      const off2 = (from2, length, all2) => from2 < pad() ? pad() - from2 : from2 + length > all2 - pad() ? all2 - pad() - from2 - length : 0;
      const [dx, dy] = [off2(left, node.w * view.k, width), off2(top, node.h * view.k, port.clientHeight)];
      if (dx || dy) glideTo(inside_({ k: view.k, x: view.x + dx, y: view.y + dy }));
    }
    const on2 = (target2, type, handler, more = {}) => target2.addEventListener(type, handler, { signal, ...more });
    const nodeOf = (target2) => [...nodes.values()].find((node) => node.card === target2.closest?.(".wui-map-node") || node.fold && node.fold === target2.closest?.(".wui-map-fold"));
    let current = null;
    function reach(node) {
      if (current) [current.card, current.fold].forEach((one3) => one3?.setAttribute("tabindex", "-1"));
      current = node;
      [node.card, node.fold].forEach((one3) => one3?.setAttribute("tabindex", "0"));
    }
    function fold(node) {
      node.folded = !node.folded;
      folds.set(node.id, node.folded);
      if (node.folded && chosen3 && way2(chosen3).includes(node) && chosen3 !== node) choose(node);
      arrange(true);
      reveal(node);
    }
    let dragged = false;
    on2(world, "click", (event) => {
      if (dragged) return;
      const node = nodeOf(event.target);
      if (!node) return void (chosen3 && event.target.closest(".wui-map-port") && choose(null));
      reach(node);
      if (event.target.closest(".wui-map-fold")) fold(node);
      else choose(node === chosen3 ? null : node);
    });
    on2(port, "click", (event) => {
      if (!dragged && chosen3 && event.target === port) choose(null);
    });
    on2(world, "focusin", ({ target: target2 }) => {
      const node = nodeOf(target2);
      if (!node) return;
      reach(node);
      if (target2.matches(":focus-visible")) {
        box.dataset.active = "";
        reveal(node);
      }
    });
    on2(box, "focusout", ({ relatedTarget }) => relatedTarget && !box.contains(relatedTarget) && delete box.dataset.active);
    on2(document, "pointerdown", ({ target: target2 }) => port.contains(target2) || delete box.dataset.active);
    function next2(from2, [dx, dy]) {
      const [x, y] = middle(from2);
      let best = null;
      for (const node of visible()) {
        if (node === from2 || !node.now) continue;
        const [nx, ny] = middle(node);
        const ahead = (nx - x) * dx + (ny - y) * dy;
        const aside = Math.abs((nx - x) * dy) + Math.abs((ny - y) * dx);
        if (ahead < 4 || aside > ahead * 4) continue;
        const far = ahead + aside * 2;
        if (!best || far < best.far) best = { node, far };
      }
      return best?.node;
    }
    on2(world, "keydown", (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const node = nodeOf(event.target);
      const by = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
      const flat = port.dataset.look === "list";
      let to;
      if (by && node) {
        const all2 = visible();
        if (flat && by[1]) to = all2[all2.indexOf(node) + by[1]];
        else if (flat) {
          const inward = by[0] === (port.dataset.rtl === "" ? -1 : 1);
          if (inward === node.folded && node.fold) fold(node);
          else to = inward ? node.kids[0] : node.parent;
        } else to = next2(node, by);
      } else if (event.key === "Home") [to] = roots;
      else if (event.key === "End") to = visible().at(-1);
      else if (event.key === "Escape" && chosen3) choose(null);
      else if (!flat && ["+", "=", "-", "0"].includes(event.key)) event.key === "0" ? fit() : zoom(event.key === "-" ? 1 / 1.35 : 1.35);
      else return;
      event.preventDefault();
      if (!to) return;
      reach(to);
      to.card.focus({ preventScroll: true });
      if (flat) to.card.scrollIntoView({ block: "nearest" });
    });
    on2(port, "wheel", (event) => {
      if (!("active" in box.dataset) || port.dataset.look === "list") return;
      const at = port.getBoundingClientRect();
      const goal = zoomed(Math.exp(-event.deltaY * (event.deltaMode ? 0.05 : event.ctrlKey ? 0.01 : 16e-4)), event.clientX - at.x, event.clientY - at.y);
      if (Math.abs(goal.k - view.k) < 1e-3) return;
      event.preventDefault();
      cancel();
      look_(goal);
    }, { passive: false });
    const fingers = /* @__PURE__ */ new Map();
    let grip = null;
    const gripNow = () => {
      const at = port.getBoundingClientRect();
      const all2 = [...fingers.values()];
      const x = all2.reduce((sum2, one3) => sum2 + one3[0], 0) / all2.length - at.x;
      const y = all2.reduce((sum2, one3) => sum2 + one3[1], 0) / all2.length - at.y;
      return { x, y, wide: all2.length > 1 ? Math.hypot(all2[0][0] - all2[1][0], all2[0][1] - all2[1][1]) : 0 };
    };
    on2(port, "pointerdown", (event) => {
      box.dataset.active = "";
      if (event.button !== 0 || port.dataset.look === "list") return void (dragged = false);
      if (!fingers.size) dragged = false;
      fingers.set(event.pointerId, [event.clientX, event.clientY]);
      grip = gripNow();
    });
    on2(port, "pointermove", (event) => {
      if (!fingers.has(event.pointerId)) return;
      fingers.set(event.pointerId, [event.clientX, event.clientY]);
      const now = gripNow();
      if (!dragged) {
        if (Math.hypot(now.x - grip.x, now.y - grip.y) < 5 && Math.abs(now.wide - grip.wide) < 5) return;
        dragged = true;
        cancel();
        port.dataset.held = "";
        for (const id2 of fingers.keys()) port.setPointerCapture(id2);
      }
      const by = grip.wide && now.wide ? now.wide / grip.wide : 1;
      const goal = zoomed(by, grip.x, grip.y);
      look_(inside_({ k: goal.k, x: goal.x + now.x - grip.x, y: goal.y + now.y - grip.y }));
      grip = now;
    });
    const letGo = (event) => {
      if (!fingers.delete(event.pointerId)) return;
      if (fingers.size) grip = gripNow();
      else delete port.dataset.held;
    };
    for (const type of ["pointerup", "pointercancel"]) on2(document, type, letGo);
    on2(port, "touchmove", (event) => event.touches.length > 1 && port.dataset.look !== "list" && event.cancelable && event.preventDefault(), { passive: false });
    function hear(node, key, value) {
      if (key === "load") {
        const load3 = loadOf(value);
        if (load3 === node.load) return;
        node.load = load3;
        flow(node);
        if (node === chosen3) sayRate();
        return;
      }
      const state2 = stateOf2(value ?? "unknown");
      if (state2 === node.state) return;
      node.state = state2;
      paint2(node);
      tell(node);
      counting ||= requestAnimationFrame(() => {
        counting = 0;
        if (!signal.aborted) summary();
      });
    }
    let counting = 0;
    const deaf = on("*", (value, key) => {
      const cut = key.lastIndexOf(".");
      const what = key.slice(cut + 1);
      if (what !== "load" && what !== "state" || !key.startsWith(name)) return;
      const node = nodes.get(key.slice(name.length, cut));
      if (node) hear(node, what, value);
    });
    let asking = null;
    async function load2() {
      asking?.abort();
      if (inside && !settings.src) return take(JSON.parse(inside.textContent));
      if (!settings.src) return build3();
      const mine = asking = new AbortController();
      port.setAttribute("aria-busy", "true");
      try {
        const data2 = await askServer(settings.src, {}, { signal: mine.signal });
        if (!mine.signal.aborted) take(data2);
      } catch (error) {
        if (mine.signal.aborted) return;
        console.warn("wui: the network could not be loaded.", error);
        port.dataset.empty = t("notLoaded");
        port.classList.toggle("wui-map-empty", nodes.size === 0);
        told.textContent = t("notLoaded");
      } finally {
        if (mine === asking) port.removeAttribute("aria-busy");
      }
    }
    function take(data2) {
      const next_ = listOf(data2);
      list3.replaceChildren(...next_.childNodes);
      build3();
    }
    const watch2 = new MutationObserver((changes) => {
      const entry2 = (node) => node.localName === "li" || node.localName === "ul";
      if (changes.some((one3) => one3.type === "childList" && [...one3.addedNodes, ...one3.removedNodes].some(entry2)) || [...nodes.values()].some((node) => node.card.parentNode !== node.item)) return build3();
      for (const { type, target: target2, attributeName } of changes) {
        const node = type === "attributes" && [...nodes.values()].find((one3) => one3.item === target2);
        if (!node) continue;
        if (attributeName === "data-value") hear(node, "state", target2.dataset.value ?? "");
        else if (attributeName === "data-load") hear(node, "load", target2.dataset.load);
        else if (attributeName === "data-note") {
          node.note.textContent = target2.dataset.note || "";
          paint2(node);
          arrange();
        } else return build3();
      }
    });
    const asked = new MutationObserver((changes) => {
      if (changes.some((one3) => one3.attributeName === "data-src")) load2();
      if (changes.some((one3) => one3.attributeName === "data-chosen")) choose(nodes.get(settings.chosen) || null);
      if (changes.some((one3) => ["data-way", "data-look"].includes(one3.attributeName))) {
        choice = null;
        arrange(true);
      }
    });
    asked.observe(element, { attributes: true, attributeFilter: ["data-src", "data-way", "data-look", "data-chosen"] });
    let last4 = "";
    const sizes = new ResizeObserver(() => {
      const style2 = getComputedStyle(world);
      port.toggleAttribute("data-rtl", style2.direction === "rtl");
      const key = [port.clientWidth, style2.fontSize, style2.fontFamily, style2.getPropertyValue("--wui-control"), style2.direction, roots[0]?.card.offsetHeight, foot.offsetHeight > 0].join("|");
      if (key === last4 || !port.clientWidth) return;
      last4 = key;
      arrange();
    });
    const sight = new IntersectionObserver(([entry2]) => {
      seen2 = entry2.isIntersecting;
      runAll();
    });
    port.toggleAttribute("data-rtl", getComputedStyle(world).direction === "rtl");
    load2();
    watch2.observe(list3, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-value", "data-load", "data-note", "data-id", "data-kind", "data-icon", "data-also"] });
    sizes.observe(port);
    sight.observe(port);
    on2(document, "visibilitychange", runAll);
    on2(calm2, "change", runAll);
    on2(element, "wui:refresh", () => load2());
    on2(element, "wui:data", ({ detail }) => take(detail));
    document.fonts?.ready.then(() => signal.aborted || arrange());
    return () => {
      stop.abort();
      asking?.abort();
      deaf();
      cancel();
      clearTimeout(newsTimer);
      cancelAnimationFrame(counting);
      for (const one3 of [watch2, asked, sizes, sight]) one3.disconnect();
      release2();
      if (fresh) fresh.remove();
      else port.before(list3);
      port.remove();
      foot.remove();
      delete box.dataset.active;
      delete box.dataset.choosing;
      made2.unwrap();
    };
  }
  var KINDS2, STATES2, SAME, stateOf2, loadOf, DOTS, LEAST, calm2;
  var init_netmap = __esm({
    "src/js/behaviours/netmap.js"() {
      init_ask();
      init_dom();
      init_live();
      init_netlayout();
      init_text();
      init_wrap();
      KINDS2 = { internet: "globe", router: "router", switch: "switch", wifi: "wifi", server: "server", disk: "disk", desktop: "monitor", laptop: "laptop", phone: "phone", printer: "print", till: "till", camera: "camera", tv: "tv", speaker: "volume", meter: "meter", plug: "plug", house: "home", cloud: "cloud" };
      STATES2 = { up: ["netUp", "check", "success"], slow: ["netSlow", "warning", "warning"], down: ["netDown", "close", "danger"], unknown: ["unknown", "info", "neutral"] };
      SAME = { up: "up", true: "up", on: "up", online: "up", ok: "up", 1: "up", slow: "slow", warning: "slow", weak: "slow", down: "down", false: "down", off: "down", offline: "down", 0: "down" };
      stateOf2 = (value) => value === void 0 || value === "" ? "" : SAME[String(value).toLowerCase()] || "unknown";
      loadOf = (value) => value === void 0 || value === null || value === "" || !Number.isFinite(Number(value)) ? null : Math.min(100, Math.max(0, Number(value)));
      DOTS = 22.1;
      LEAST = 0.76;
      calm2 = matchMedia("(prefers-reduced-motion: reduce)");
    }
  });

  // src/js/shared/picture.js
  function figure(element, className) {
    const before2 = [...element.childNodes];
    const name = element.dataset.name ?? (element.querySelector("figcaption") || element).textContent.trim();
    const undo = classes(element, "wui-over", className);
    const role = element.getAttribute("role");
    if (!role && !element.matches("figure")) element.setAttribute("role", "group");
    return {
      name,
      caption: h(element.matches("figure") ? "figcaption" : "span", { class: "wui-over-name" }, name),
      undo() {
        undo();
        if (!role) element.removeAttribute("role");
        element.replaceChildren(...before2);
      }
    };
  }
  function watch(element, names, run, signal) {
    const observer2 = new MutationObserver(run);
    observer2.observe(element, { attributes: true, attributeFilter: names });
    signal.addEventListener("abort", () => observer2.disconnect());
  }
  function look(plot, { name, count: count3, at, place: place2, tell, begin: begin2 = () => {
  }, end: end2 = () => {
  } }, signal) {
    const tip = h("div", { class: "wui-over-tip", hidden: true });
    const line2 = h("i", { class: "wui-over-line", hidden: true });
    const status2 = h("p", { class: "wui-sr", role: "status" });
    const help = h("p", { class: "wui-sr", id: id("help") }, t("chartHelp"));
    for (const [key, value] of Object.entries({ tabindex: "0", role: "group", "aria-label": name, "aria-describedby": help.id })) plot.setAttribute(key, value);
    plot.append(line2, tip);
    plot.after(status2, help);
    let now = null;
    const show2 = (i, aloud = false) => {
      if (!count3()) return;
      if (now === null) begin2();
      now = Math.min(count3() - 1, Math.max(0, i));
      const { title, lines: lines2 } = tell(now);
      tip.replaceChildren(h("p", {}, title), ...lines2.map(([tone2, word3, text2]) => h("p", { class: tone2 }, word3 && h("span", {}, word3), text2 && h("strong", {}, text2))));
      if (plot.clientWidth > 380) plot.dataset.side = place2(now) > 0.5 ? "left" : "right";
      else delete plot.dataset.side;
      const share = `${(place2(now) * 100).toFixed(2)}%`;
      for (const part of [tip, line2]) {
        part.style.setProperty("--at", share);
        part.hidden = false;
      }
      if (aloud) status2.textContent = [title, ...lines2.map(([, word3, text2]) => [word3, text2].filter(Boolean).join(" "))].join(". ");
    };
    const hide = () => {
      if (now === null) return;
      now = null;
      tip.hidden = line2.hidden = true;
      status2.textContent = "";
      end2();
    };
    const on2 = (type, handler) => plot.addEventListener(type, handler, { signal });
    const point2 = (event) => {
      if (event.target.closest("button")) return;
      const box = plot.getBoundingClientRect();
      if (box.width) show2(at(Math.min(1, Math.max(0, (event.clientX - box.x) / box.width))));
    };
    on2("pointermove", point2);
    on2("pointerdown", point2);
    on2("pointerleave", (event) => event.pointerType !== "touch" && hide());
    on2("pointercancel", hide);
    on2("blur", hide);
    document.addEventListener("pointerdown", (event) => plot.contains(event.target) || hide(), { signal });
    on2("keydown", (event) => {
      if (event.target !== plot || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "Escape" && now !== null) {
        event.preventDefault();
        return hide();
      }
      const last4 = count3() - 1;
      const to = { ArrowLeft: now === null ? last4 : now - 1, ArrowRight: now === null ? last4 : now + 1, Home: 0, End: last4 }[event.key];
      if (to === void 0) return;
      event.preventDefault();
      if (now === null) begin2();
      now ??= last4;
      show2(event.key.startsWith("Arrow") ? to : event.key === "Home" ? 0 : count3() - 1, true);
    });
    return {
      get on() {
        return now !== null;
      },
      hide,
      again: () => now !== null && show2(now),
      stop() {
        for (const part of [tip, line2, status2, help]) part.remove();
      }
    };
  }
  var init_picture = __esm({
    "src/js/shared/picture.js"() {
      init_dom();
      init_text();
      init_wrap();
    }
  });

  // src/js/behaviours/ping.js
  var ping_exports = {};
  __export(ping_exports, {
    start: () => start69
  });
  function start69(element) {
    const { name, caption, undo } = figure(element, "wui-ping");
    const keep2 = Math.min(500, Math.max(2, Number(element.dataset.keep) || 60));
    const slow = Number(element.dataset.slow) || Infinity;
    const stop = new AbortController();
    const { signal } = stop;
    let values2 = [];
    let shown = [];
    let frame3 = 0;
    const latest = h("strong", {});
    const top = h("small", { class: "wui-ping-top", "aria-hidden": "true" });
    const bars = Array.from({ length: keep2 }, () => h("i"));
    const row = h("div", { class: "wui-ping-row", "aria-hidden": "true" }, bars);
    const plot = h("div", { class: "wui-over-plot" }, top, row);
    const facts = ["Lowest", "Average", "Highest", "Jitter", "Lost"].map((key) => ({ word: t(`flow${key}`), value: h("dd", {}) }));
    element.replaceChildren(h("div", { class: "wui-over-head" }, caption, latest), plot, h("dl", { class: "wui-ping-facts" }, facts.map(({ word: word3, value }) => h("div", {}, h("dt", {}, word3), value))));
    const toneOf2 = (value) => value === null ? "danger" : value >= slow ? "warning" : null;
    function draw2() {
      frame3 = 0;
      if (looking.on) return;
      shown = values2.slice();
      const came = shown.filter((value) => value !== null);
      const high = came.length ? Math.max(...came) : 0;
      const { high: most } = numbers(0, Math.max(high, 1) * 1.02, 2);
      top.textContent = came.length ? ms(most) : "";
      bars.forEach((bar2, i) => {
        const at = i - keep2 + shown.length;
        const value = shown[at];
        const look_ = at < 0 ? "none" : value === null ? "lost" : value >= slow ? "slow" : "";
        if (bar2.dataset.is !== look_) bar2.dataset.is = look_;
        bar2.style.setProperty("--tall", at < 0 || value === null ? "1" : (value / most).toFixed(3));
      });
      const now = shown.at(-1);
      latest.className = now === void 0 ? "" : `wui-${toneOf2(now) || "neutral"}${now === null ? " wui-icon-warning" : ""}`;
      latest.textContent = now === void 0 ? "–" : now === null ? t("flowNoAnswer") : ms(now);
      let [far, pairs2] = [0, 0];
      shown.forEach((value, i) => {
        if (!i || value === null || shown[i - 1] === null) return;
        far += Math.abs(value - shown[i - 1]);
        pairs2++;
      });
      const lost = shown.length - came.length;
      const say_ = [came.length ? Math.min(...came) : null, came.length ? came.reduce((a, b) => a + b, 0) / came.length : null, came.length ? high : null, pairs2 ? far / pairs2 : null].map(ms);
      [...say_, shown.length ? say(lost / shown.length, "share") : "–"].forEach((text2, i) => {
        if (facts[i].value.textContent !== text2) facts[i].value.textContent = text2;
      });
      facts[4].value.className = lost ? "wui-danger wui-icon-warning" : "";
    }
    const later2 = () => {
      if (!frame3 && !document.hidden) frame3 = requestAnimationFrame(draw2);
    };
    const looking = look(plot, {
      name,
      count: () => shown.length,
      at: (share) => Math.max(0, Math.min(keep2 - 1, Math.floor(share * keep2)) - keep2 + shown.length),
      place: (i) => (keep2 - shown.length + i + 0.5) / keep2,
      tell(i) {
        bars.forEach((bar2, k) => bar2.toggleAttribute("data-here", k === keep2 - shown.length + i));
        const back = shown.length - 1 - i;
        return { title: back ? t("flowBefore").replace("{n}", String(back)) : t("flowNewest"), lines: [[`wui-${toneOf2(shown[i]) || "neutral"}`, null, shown[i] === null ? t("flowNoAnswer") : ms(shown[i])]] };
      },
      end() {
        row.querySelector("[data-here]")?.removeAttribute("data-here");
        draw2();
      }
    }, signal);
    const fill3 = () => {
      const text2 = element.dataset.values || "";
      values2 = text2.trim() ? text2.split(",").map(one).slice(-keep2) : [];
      looking.hide();
      draw2();
    };
    const off2 = element.dataset.live ? on(element.dataset.live, (value) => {
      values2.push(one(value));
      if (values2.length > keep2) values2.shift();
      later2();
    }) : () => {
    };
    watch(element, ["data-values"], fill3, signal);
    element.addEventListener("wui:refresh", () => draw2(), { signal });
    document.addEventListener("visibilitychange", later2, { signal });
    fill3();
    return () => {
      stop.abort();
      cancelAnimationFrame(frame3);
      off2();
      looking.stop();
      undo();
    };
  }
  var ms, one;
  var init_ping = __esm({
    "src/js/behaviours/ping.js"() {
      init_dom();
      init_live();
      init_picture();
      init_text();
      init_units();
      init_scale();
      ms = (value) => value === null ? "–" : say(value / 1e3, "duration");
      one = (value) => {
        const number5 = value === null || String(value).trim() === "" ? NaN : Number(value);
        return Number.isFinite(number5) && number5 >= 0 ? number5 : null;
      };
    }
  });

  // src/js/shared/front.js
  function front(element, { className, values: values2, hint, keyOf, build: build3, draw: draw2, label: label3, about: about2, sum: sum2 }) {
    const made2 = wrap(element, "ol, ul", `wui-front ${className}`);
    if (!made2) return void 0;
    const { box, control: list3 } = made2;
    const wasHidden = list3.hidden;
    list3.hidden = true;
    const foot = h("div", { class: "wui-front-sum", id: id("front") });
    const panel = h("div", { class: "wui-front-panel", role: "listbox", "aria-describedby": foot.id });
    const line2 = h("div", { class: "wui-front-about" });
    const notice = h("span", { class: "wui-sr", role: "status" });
    box.append(panel, line2, foot, notice);
    let items2 = [];
    let stops2 = [];
    let chosen3 = null;
    let summed = "";
    const told = /* @__PURE__ */ new Map();
    const find2 = (key) => items2.find((item) => item.key === key);
    const tell = () => {
      const item = find2(chosen3);
      line2.replaceChildren(...item ? about2(item) : [h("span", { class: "wui-muted" }, hint)]);
    };
    const total = () => {
      const parts2 = sum2(items2);
      const text2 = parts2.map((part) => `${part.className}${part.textContent}`).join("|");
      if (text2 !== summed) foot.replaceChildren(...parts2);
      summed = text2;
    };
    const paint2 = (item) => {
      const before2 = item.state;
      item.state = stateOf3(item.li);
      item.name = nameOfItem(item.li);
      if (item.node.dataset.state !== item.state) item.node.dataset.state = item.state;
      draw2(item);
      const text2 = label3(item);
      if (text2 !== item.label) {
        item.label = text2;
        item.node.setAttribute("aria-label", text2);
        item.node.title = text2;
      }
      if (item.state === "error" && before2 && before2 !== "error" && !(Date.now() - told.get(item.key) < 6e4)) {
        told.set(item.key, Date.now());
        notice.textContent = text2;
      }
    };
    const mark2 = () => {
      const stop2 = find2(chosen3) || items2.find((item) => item.node === document.activeElement) || items2[0];
      for (const item of items2) {
        item.node.setAttribute("aria-selected", String(item.key === chosen3));
        item.node.tabIndex = item === stop2 ? 0 : -1;
      }
      tell();
    };
    const choose = (item) => {
      const key = item ? item.key : null;
      if (key === chosen3) return;
      chosen3 = key;
      if (key === null) delete list3.dataset.chosen;
      else list3.dataset.chosen = key;
      mark2();
      report(list3, "choose", key ?? "", item ? { label: item.name, state: item.state, item: item.li } : {});
    };
    const follow3 = (li, key) => {
      const name = list3.dataset.live || list3.dataset.name;
      if (!name) return;
      for (const what of values2) {
        const take = (value) => {
          li.dataset[what] = value === null ? "" : String(value);
        };
        const known2 = get(`${name}.${key}.${what}`);
        if (known2 !== void 0) take(known2);
        stops2.push(on(`${name}.${key}.${what}`, take));
      }
    };
    const all2 = () => {
      const focus = items2.find((item) => item.node === document.activeElement)?.key;
      stops2.forEach((stop2) => stop2());
      stops2 = [];
      items2 = [...list3.children].filter((one3) => one3.localName === "li").map((li, i) => ({ li, key: String(keyOf(li, i)), row: 0 }));
      for (const { li, key } of items2) follow3(li, key);
      panel.setAttribute("aria-label", list3.getAttribute("aria-label") || list3.dataset.name || t("choose"));
      items2 = build3(items2, panel) || items2;
      items2.forEach(paint2);
      chosen3 = list3.dataset.chosen ?? null;
      mark2();
      total();
      if (focus !== void 0) (find2(focus) || items2[0])?.node.focus({ preventScroll: true });
    };
    const stop = new AbortController();
    const on2 = (target2, type, handler) => target2.addEventListener(type, handler, { signal: stop.signal });
    const itemOf = (target2) => items2.find((item) => item.node === target2.closest?.('[role="option"]'));
    on2(panel, "click", ({ target: target2 }) => {
      const item = itemOf(target2);
      if (!item) return;
      item.node.focus({ preventScroll: true });
      choose(item.key === chosen3 ? null : item);
    });
    on2(panel, "keydown", (event) => {
      const item = itemOf(event.target);
      if (!item || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "Escape" && chosen3 !== null) {
        event.stopPropagation();
        return choose(null);
      }
      const to = next(event, item, items2);
      if (to === void 0) return;
      event.preventDefault();
      if (!to) return;
      to.node.focus();
      choose(to);
    });
    on2(element, "wui:refresh", all2);
    const observer2 = new MutationObserver((changes) => {
      const touched = /* @__PURE__ */ new Set();
      for (const { target: target2, attributeName } of changes) {
        if (target2 === list3) {
          if (attributeName !== "data-chosen") return all2();
          continue;
        }
        const item = items2.find(({ li }) => li.contains(target2));
        if (["data-at", "data-size", "data-kind", "data-port", "data-key"].includes(attributeName)) return all2();
        if (item) touched.add(item);
      }
      touched.forEach(paint2);
      if ((list3.dataset.chosen ?? null) !== chosen3) {
        chosen3 = list3.dataset.chosen ?? null;
        mark2();
      } else if ([...touched].some((item) => item.key === chosen3)) tell();
      if (touched.size) total();
    });
    observer2.observe(list3, { subtree: true, childList: true, characterData: true, attributes: true });
    all2();
    return () => {
      stop.abort();
      observer2.disconnect();
      stops2.forEach((end2) => end2());
      for (const part of [panel, line2, foot, notice]) part.remove();
      list3.hidden = wasHidden;
      made2.unwrap();
    };
  }
  function next({ key, currentTarget }, item, items2) {
    if (key === "Home") return items2[0];
    if (key === "End") return items2.at(-1);
    const middle = ({ node }) => {
      const r = node.getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    };
    const [x, y] = middle(item);
    const own5 = item.node.getBoundingClientRect();
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const by = key === "ArrowRight" === (getComputedStyle(currentTarget).direction !== "rtl") ? 1 : -1;
      const row = items2.filter((one3) => one3.row === item.row);
      const side2 = items2[items2.indexOf(item) + by];
      return side2 && side2.row !== item.row && Math.abs(middle(side2)[1] - y) < 6 ? side2 : row[row.indexOf(item) + by] || null;
    }
    if (key !== "ArrowUp" && key !== "ArrowDown") return void 0;
    let best = null;
    let least = Infinity;
    for (const one3 of items2) {
      const [cx, cy] = middle(one3);
      const down2 = (cy - y) * (key === "ArrowDown" ? 1 : -1);
      if (down2 <= 6) continue;
      const { left, right } = one3.node.getBoundingClientRect();
      const far = down2 + Math.max(0, left - own5.right, own5.left - right) + Math.abs(cx - x) / 100;
      if (far < least) [best, least] = [one3, far];
    }
    return best;
  }
  var STATES3, SAME2, stateOf3, nameOfItem, number4, badge, fact;
  var init_front = __esm({
    "src/js/shared/front.js"() {
      init_dom();
      init_live();
      init_report();
      init_text();
      init_wrap();
      STATES3 = { up: ["success", "check"], warning: ["warning", "warning"], error: ["danger", "warning"], down: ["neutral", "minus"], off: ["neutral", "power"], unknown: ["neutral", "info"] };
      SAME2 = { true: "up", on: "up", 1: "up", false: "down", 0: "down", "": "unknown" };
      stateOf3 = (li) => {
        const said = (li.dataset.state ?? "up").toLowerCase();
        const state2 = SAME2[said] ?? said;
        return Object.hasOwn(STATES3, state2) ? state2 : "unknown";
      };
      nameOfItem = (li) => li.dataset.name ?? li.textContent.trim().replace(/\s+/g, " ");
      number4 = (text2) => text2 === void 0 || text2.trim() === "" || !Number.isFinite(Number(text2)) ? null : Number(text2);
      badge = (state2, word3) => h("span", { class: `wui-badge wui-${STATES3[state2][0]}` }, h("i", { class: `wui-icon-${STATES3[state2][1]}`, "aria-hidden": "true" }), word3);
      fact = (name, ...value) => h("span", { class: "wui-front-fact" }, h("small", {}, name), h("strong", {}, value.map((one3) => typeof one3 === "string" ? h("bdi", {}, one3) : one3)));
    }
  });

  // src/js/behaviours/ports.js
  var ports_exports = {};
  __export(ports_exports, {
    start: () => start70
  });
  function build2(items2, panel, rows) {
    const groups = [];
    items2.forEach((item, i) => {
      item.fibre = item.li.dataset.kind === "fibre";
      let group2 = groups.at(-1);
      if (!group2 || group2.fibre !== item.fibre || group2.items.length === rows * 6) groups.push(group2 = { fibre: item.fibre, items: [] });
      item.row = group2.items.length % rows;
      const turned = item.row % 2 === 1;
      item.number = h("b", {}, item.key);
      item.speed = h("small", {});
      item.power = h("i", { class: "power wui-icon-bolt" });
      item.busy = h("i", { class: "busy" });
      item.busy.style.setProperty("--late", `${-(i * 7 % 11) / 10}s`);
      item.node = h("button", { type: "button", role: "option", class: "wui-port", "data-turned": turned }, h("span", { class: "text" }, item.number, item.speed), h("span", { class: "lights" }, h("i", { class: "link" }), item.power, item.busy), item.fibre ? fibre() : copper());
      group2.items.push(item);
    });
    const wide = groups.reduce((sum2, group2) => sum2 + Math.ceil(group2.items.length / rows) * (group2.fibre ? 1.3 : 1), 0);
    panel.style.setProperty("--rows", String(rows));
    panel.style.setProperty("--wide", String(wide));
    panel.style.setProperty("--gaps", String(groups.length - 1));
    panel.replaceChildren(...groups.map((group2) => h("div", { class: "wui-ports-group", role: "presentation", "data-kind": group2.fibre ? "fibre" : null }, group2.items.map((item) => item.node))));
  }
  function draw({ li, node, state: state2, speed, power, busy }) {
    const [rate, watt] = [number4(li.dataset.speed), number4(li.dataset.poe)];
    const runs = state2 === "up" || state2 === "warning";
    const text2 = runs && rate ? short(rate) : "";
    if (speed.textContent !== text2) speed.textContent = text2;
    power.toggleAttribute("data-on", runs && watt > 0);
    const load2 = runs ? number4(li.dataset.load) || 0 : 0;
    const pace = String(load2 < 1 ? 0 : load2 < 15 ? 1 : load2 < 50 ? 2 : load2 < 80 ? 3 : 4);
    if (busy.dataset.pace !== pace) busy.dataset.pace = pace;
    node.toggleAttribute("data-runs", runs);
  }
  function about({ li, key, name, state: state2 }) {
    const [rate, watt, load2] = [number4(li.dataset.speed), number4(li.dataset.poe), number4(li.dataset.load)];
    const runs = state2 === "up" || state2 === "warning";
    const bar2 = h("i", { class: "wui-front-bar", "aria-hidden": "true" }, h("b"));
    bar2.firstChild.style.setProperty("width", `${Math.min(100, Math.max(0, load2 || 0))}%`);
    return [
      h("div", { class: "wui-front-head" }, h("span", { class: "wui-front-key" }, key), h("span", { class: "wui-front-name" }, h("strong", {}, name || `${t("port")} ${key}`), li.dataset.about && h("small", { class: "wui-muted" }, li.dataset.about)), badge(state2, word(state2))),
      h("div", { class: "wui-front-facts" }, runs && rate > 0 && fact(t("speed"), long(rate)), runs && watt > 0 && fact(t("overCable"), `${digits(watt)} W`), runs && load2 !== null && fact(t("load"), `${digits(load2, 0)} %`, bar2))
    ];
  }
  function sum(items2, budget) {
    const parts2 = ["up", "warning", "error", "down", "off", "unknown"].map((state2) => [state2, items2.filter((item) => item.state === state2).length]).filter(([, count3]) => count3).map(([state2, count3]) => h("span", { class: `wui-${STATES3[state2][0]}` }, h("i", { class: `wui-icon-${STATES3[state2][1]}`, "aria-hidden": "true" }), h("strong", {}, String(count3)), ` ${word(state2)}`));
    const watt = items2.reduce((all2, { li, state: state2 }) => all2 + (state2 === "up" || state2 === "warning" ? number4(li.dataset.poe) || 0 : 0), 0);
    if (watt || budget) parts2.push(h("span", {}, h("i", { class: "wui-icon-bolt", "aria-hidden": "true" }), h("bdi", {}, h("strong", {}, digits(watt)), budget ? ` / ${digits(budget)} W` : " W")));
    return parts2;
  }
  function start70(element) {
    const list3 = element.matches("ol, ul") ? element : element.querySelector("ol, ul");
    return front(element, {
      className: "wui-ports",
      values: ["state", "load", "speed", "poe"],
      hint: t("choosePort"),
      keyOf: (li, i) => li.dataset.port ?? i + 1,
      build: (items2, panel) => build2(items2, panel, Math.min(4, Math.max(1, Math.round(number4(list3.dataset.rows) ?? 2)))),
      draw,
      label: label2,
      about,
      sum: (items2) => sum(items2, number4(list3.dataset.power))
    });
  }
  var digits, long, short, word, lines, copper, fibre, label2;
  var init_ports = __esm({
    "src/js/behaviours/ports.js"() {
      init_dom();
      init_front();
      init_text();
      init_wrap();
      digits = (value, most = 1) => value.toLocaleString(language(), { maximumFractionDigits: most });
      long = (speed) => speed >= 1e3 ? `${digits(speed / 1e3)} Gbit/s` : `${digits(speed)} Mbit/s`;
      short = (speed) => speed >= 1e3 ? `${digits(speed / 1e3)}G` : digits(speed);
      word = (state2) => t({ up: "pUp", down: "pDown", off: "pOff", error: "pError", warning: "pWarning", unknown: "unknown" }[state2]);
      lines = (from2, step, count3, rest) => Array.from({ length: count3 }, (_, i) => `M${(from2 + i * step).toFixed(2)} ${rest}`).join("");
      copper = () => svg(
        "svg",
        { viewBox: "0 0 40 32", "aria-hidden": "true" },
        svg("rect", { x: 0.75, y: 0.75, width: 38.5, height: 30.5, rx: 2, class: "metal" }),
        svg("path", { d: "M5 28.500V11.500H11.500V7.500H15V4H25V7.500H28.500V11.500H35V28.500Z", class: "hole" }),
        svg("path", { d: lines(9.8, 2.914, 8, "28V21.500"), class: "contacts" }),
        svg("g", { class: "plug" }, svg("path", { d: "M7 28V13.500H33V28Z", class: "body" }), svg("path", { d: "M15.500 13.500V8.500a1.500 1.500 0 011.500-1.500h6a1.500 1.500 0 011.500 1.500V13.500Z", class: "clip" }), svg("path", { d: "M13 28V19.500a2 2 0 012-2h10a2 2 0 012 2V28Z", class: "cable" }), svg("path", { d: "M16 21H24M16 24.500H24", class: "rib" })),
        svg("g", { class: "cap" }, svg("path", { d: "M7 28V13.500H15.500V8.500H24.500V13.500H33V28Z", class: "body" }), svg("path", { d: "M14 23.500L26 16", class: "rib" }))
      );
      fibre = () => svg(
        "svg",
        { viewBox: "0 0 52 32", "aria-hidden": "true" },
        svg("rect", { x: 0.75, y: 2.75, width: 50.5, height: 26.5, rx: 1.5, class: "metal" }),
        svg("rect", { x: 4.5, y: 6.5, width: 43, height: 19, rx: 1, class: "hole" }),
        svg("path", { d: "M10 25V21.500H42V25M4.500 10H8M44 10H47.500", class: "contacts" }),
        svg("g", { class: "plug" }, svg("rect", { x: 6.5, y: 8, width: 39, height: 16, rx: 1, class: "body" }), svg("rect", { x: 11, y: 10, width: 13, height: 12, rx: 1.5, class: "cable" }), svg("rect", { x: 28, y: 10, width: 13, height: 12, rx: 1.5, class: "cable" }), svg("circle", { cx: 17.5, cy: 16, r: 2.75, class: "core" }), svg("circle", { cx: 34.5, cy: 16, r: 2.75, class: "core" })),
        svg("g", { class: "cap" }, svg("rect", { x: 6.5, y: 8, width: 39, height: 16, rx: 1, class: "body" }), svg("path", { d: "M20 20L32 12", class: "rib" }))
      );
      label2 = ({ li, key, name, state: state2 }) => {
        const [rate, watt] = [number4(li.dataset.speed), number4(li.dataset.poe)];
        const runs = state2 === "up" || state2 === "warning";
        return [`${t("port")} ${key}`, name, word(state2), runs && rate > 0 && long(rate), runs && watt > 0 && `${digits(watt)} W`].filter(Boolean).join(", ");
      };
    }
  });

  // src/js/behaviours/rack.js
  var rack_exports = {};
  __export(rack_exports, {
    start: () => start71
  });
  function start71(element) {
    const list3 = element.matches("ol, ul") ? element : element.querySelector("ol, ul");
    if (!list3) return void 0;
    const parts2 = () => zones(list3.dataset.zones || `0:${t("sNormal")}:success; 35:${t("warm")}:warning; 45:${t("hot")}:danger`);
    const degrees = (value) => value.toLocaleString(language(), { maximumFractionDigits: 0 }) + (list3.dataset.unit ?? " °C");
    const heat2 = ({ li }) => {
      const value = number4(li.dataset.temperature);
      return value === null ? null : { value, text: degrees(value), zone: zoneOf(parts2(), value) };
    };
    let height = 0;
    let free = 0;
    function build3(items2, panel) {
      height = whole(list3.dataset.units, 1, 12);
      for (const item of items2) {
        item.at = whole(item.li.dataset.at, 1, 1);
        item.size = whole(item.li.dataset.size, 1, 1);
        height = Math.max(height, item.at + item.size - 1);
      }
      height = Math.min(height, 60);
      items2 = items2.filter((item) => item.at + item.size - 1 <= height).sort((a, b) => b.at + b.size - a.at - a.size);
      const taken = new Array(height + 1).fill(0);
      const place3 = (node, at, size2) => node.style.setProperty("grid-row", `${height - at - size2 + 2} / span ${size2}`);
      for (let i = 0; i < items2.length; ) {
        const lanes = [];
        let low = items2[i].at;
        for (; i < items2.length && (lanes.length === 0 || items2[i].at + items2[i].size > low); i++) {
          const item = items2[i];
          low = Math.min(low, item.at);
          let lane = lanes.findIndex((bottom) => bottom >= item.at + item.size);
          if (lane < 0) lane = lanes.length;
          lanes[lane] = item.at;
          item.lane = lane;
          item.lanes = lanes;
          for (let unit2 = item.at; unit2 < item.at + item.size; unit2++) taken[unit2] = 1;
        }
      }
      const holes = [];
      for (let unit2 = 1; unit2 <= height; unit2++) {
        if (taken[unit2]) continue;
        const from2 = unit2;
        while (unit2 < height && !taken[unit2 + 1]) unit2++;
        const node = h("span", { class: "wui-rack-free", "aria-hidden": "true" }, `${units(unit2 - from2 + 1)} ${t("free")}`);
        place3(node, from2, unit2 - from2 + 1);
        holes.push(node);
      }
      free = taken.filter((one3, unit2) => unit2 && !one3).length;
      for (const item of items2) {
        const { icon, front: face } = item.li.dataset;
        item.light = h("i", { class: "light" });
        item.text = h("strong", {});
        item.word = item.size > 1 ? h("small", {}) : null;
        item.value = h("bdi", { class: "value" });
        item.heat = h("bdi", { class: "heat" });
        item.node = h(
          "button",
          { type: "button", role: "option", class: "wui-rack-device", "data-tall": item.size > 1, "data-half": item.lanes.length > 1 },
          item.light,
          icon && /^[a-z]+$/.test(icon) && h("i", { class: `icon wui-icon-${icon}` }),
          h("span", { class: "name" }, item.text, item.word),
          FRONTS.includes(face) && item.lanes.length === 1 && h("i", { class: "face", "data-front": face }),
          h("span", { class: "numbers" }, item.value, item.heat)
        );
        place3(item.node, item.at, item.size);
        item.node.style.setProperty("--lanes", String(item.lanes.length));
        item.node.style.setProperty("--lane", String(item.lane));
      }
      const post3 = (side2) => Array.from({ length: height }, (_, i) => {
        const mark2 = h("span", { class: `wui-rack-unit ${side2}`, "aria-hidden": "true" }, String(i + 1));
        place3(mark2, i + 1, 1);
        return mark2;
      });
      panel.style.setProperty("--units", String(height));
      panel.replaceChildren(...post3("first"), ...post3("last"), ...holes, ...items2.map((item) => item.node));
      return items2;
    }
    const put3 = (node, text2) => node && node.textContent !== text2 && (node.textContent = text2);
    function draw2(item) {
      const seen2 = heat2(item);
      item.light.className = `light wui-${STATES3[item.state][0]} wui-icon-${STATES3[item.state][1]}`;
      put3(item.text, item.name);
      put3(item.word, word2(item.state));
      put3(item.value, item.li.dataset.value ?? "");
      put3(item.heat, seen2?.text ?? "");
      const warm = seen2 && seen2.zone.from !== parts2()[0]?.from;
      item.heat.className = `heat${warm ? ` wui-${seen2.zone.tone} wui-icon-thermometer` : ""}`;
    }
    const place2 = ({ at, size: size2 }) => size2 > 1 ? `${at}–${at + size2 - 1}` : String(at);
    return front(element, {
      className: "wui-rack",
      values: ["state", "value", "temperature"],
      hint: t("chooseDevice"),
      keyOf: (li, i) => li.dataset.key ?? li.dataset.at ?? i + 1,
      build: build3,
      draw: draw2,
      // Not the values: they change all the time, and are read in the line below.
      label: (item) => {
        const seen2 = heat2(item);
        return [nameOfItem(item.li), word2(item.state), `${t("unitAt")} ${place2(item)}`, seen2 && seen2.zone.from !== parts2()[0]?.from && seen2.zone.name].filter(Boolean).join(", ");
      },
      about: (item) => {
        const seen2 = heat2(item);
        return [
          h("div", { class: "wui-front-head" }, h("span", { class: "wui-front-key" }, place2(item)), h("span", { class: "wui-front-name" }, h("strong", {}, item.name), item.li.dataset.about && h("small", { class: "wui-muted" }, item.li.dataset.about)), badge(item.state, word2(item.state))),
          h("div", { class: "wui-front-facts" }, fact(t("height"), units(item.size)), item.li.dataset.value && fact(item.li.dataset.valueName || t("value"), item.li.dataset.value), seen2 && fact(t("temperature"), seen2.text, h("span", { class: `wui-badge wui-${seen2.zone.tone}` }, seen2.zone.name)))
        ];
      },
      sum: (items2) => {
        const bad = ["error", "warning", "down"].map((state2) => [state2, items2.filter((item) => item.state === state2).length]).filter(([, count3]) => count3);
        const hot = Math.max(...items2.map((item) => heat2(item)?.value ?? -Infinity));
        return [
          h("span", {}, h("i", { class: "wui-icon-server", "aria-hidden": "true" }), h("strong", {}, String(items2.length)), ` ${t("devices")}`),
          ...bad.map(([state2, count3]) => h("span", { class: `wui-${STATES3[state2][0]}` }, h("i", { class: `wui-icon-${STATES3[state2][1]}`, "aria-hidden": "true" }), h("strong", {}, String(count3)), ` ${word2(state2)}`)),
          h("span", {}, h("i", { class: "wui-icon-minus", "aria-hidden": "true" }), h("strong", {}, h("bdi", {}, units(free))), ` ${t("free")}`),
          Number.isFinite(hot) && h("span", {}, h("i", { class: "wui-icon-thermometer", "aria-hidden": "true" }), `${t("warmest")} `, h("strong", {}, h("bdi", {}, degrees(hot))))
        ].filter(Boolean);
      }
    });
  }
  var FRONTS, word2, whole, units;
  var init_rack = __esm({
    "src/js/behaviours/rack.js"() {
      init_dom();
      init_front();
      init_shown();
      init_text();
      FRONTS = ["ports", "disks", "vents", "screen"];
      word2 = (state2) => t({ up: "rUp", warning: "rWarning", error: "pError", down: "rDown", off: "pOff", unknown: "unknown" }[state2]);
      whole = (text2, least, other2) => Math.max(least, Math.round(number4(text2) ?? other2));
      units = (count3) => `${count3} U`;
    }
  });

  // src/js/behaviours/traffic.js
  var traffic_exports = {};
  __export(traffic_exports, {
    start: () => start72
  });
  function start72(element) {
    const { name, caption, undo } = figure(element, "wui-traffic");
    const kind = element.dataset.unit === "byte" ? "byterate" : "rate";
    const span = Math.max(5, Number(element.dataset.seconds) || 60) * 1e3;
    const calm3 = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = new AbortController();
    const { signal } = stop;
    let seen2 = [];
    const now = { down: null, up: null };
    let every2 = Math.max(0.05, Number(element.dataset.every) || 1) * 1e3;
    let [lag, scale, base] = [0, null, 0];
    let [moving, sliding, timer2, quiet, drawn] = [null, null, 0, 0, 0];
    let [visible, held] = [true, false];
    const pause = h("button", { type: "button", class: "wui-tool wui-icon-pause" });
    const shown = Object.fromEntries(SIDES.map((side2) => [side2, { number: h("strong", {}, "–"), unit: h("span", {}), peak: h("span", {}) }]));
    const lines2 = h("div", { class: "wui-traffic-scale", "aria-hidden": "true" });
    const fills = `wui-traffic-${++count2}`;
    const drawing = Object.fromEntries(SIDES.map((side2) => [side2, { area: svg("path", { class: "area", fill: `url(#${fills}-${side2})` }), line: svg("path", { class: "line" }) }]));
    const shapes = svg("g", {}, ...SIDES.map((side2) => svg("g", { class: side2 }, drawing[side2].area, drawing[side2].line)));
    const picture3 = svg(
      "svg",
      { viewBox: `0 0 ${SIZE} ${SIZE}`, preserveAspectRatio: "none", "aria-hidden": "true" },
      svg("defs", {}, ...SIDES.map((side2) => svg("linearGradient", { id: `${fills}-${side2}`, class: side2, gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: side2 === "down" ? -SIZE * 0.8 : SIZE * 0.8, y2: 0 }, svg("stop", { offset: 0 }), svg("stop", { offset: 1, class: "low" })))),
      shapes
    );
    const dots = SIDES.map((side2) => h("b", { class: side2, hidden: true }));
    const plot = h("div", { class: "wui-over-plot" }, lines2, h("div", { class: "wui-traffic-moving" }, picture3), ...dots);
    const word3 = { down: t("flowDown"), up: t("flowUp") };
    element.replaceChildren(
      h("div", { class: "wui-over-head" }, caption, pause),
      h("div", { class: "wui-traffic-now" }, SIDES.map((side2) => h("div", { class: side2 }, h("span", { class: `wui-icon-${side2}` }, word3[side2]), h("div", {}, shown[side2].number, " ", shown[side2].unit), h("small", {}, `${t("flowPeak")} `, shown[side2].peak)))),
      plot,
      h("div", { class: "wui-over-foot", "aria-hidden": "true" }, h("span", {}, before(span / 1e3)), h("span", {}, t("flowNow")))
    );
    const gap = () => Math.max(3e3, every2 * 3.5);
    function take(at, values2) {
      const last4 = seen2.at(-1);
      if (last4 && at - last4.at < span / 400) for (const side2 of SIDES) last4[side2] = Math.max(last4[side2], values2[side2]);
      else {
        seen2.push({ at, ...values2 });
        const steps = seen2.slice(-8).map((one3, i, all2) => i ? one3.at - all2[i - 1].at : 0).slice(1).sort((a, b) => a - b);
        if (steps.length > 2) every2 = steps[steps.length >> 1];
        const from2 = at - span - 8e3;
        if (seen2[0].at < from2) seen2 = seen2.filter((one3) => one3.at >= from2);
      }
    }
    const edge = () => base + (moving && !calm3.matches ? Number(moving.currentTime) || 0 : 0);
    const within2 = () => {
      const to = edge() + 1;
      const from2 = seen2.findIndex((one3) => one3.at >= to - span);
      return from2 < 0 ? [0, -1] : [from2, seen2.findLastIndex((one3) => one3.at <= to)];
    };
    function rescale(list3) {
      const [down2, up] = SIDES.map((side2) => list3.reduce((most, one3) => Math.max(most, one3[side2]), 0));
      const { step } = numbers(0, Math.max(1e3, (down2 + up) * 1.05), 6);
      const steps = [down2, up].map((most) => Math.max(1, Math.ceil(most * 1.04 / step - 1e-9)));
      if (scale && scale.step === step && String(scale.steps) === String(steps)) return;
      const old = scale;
      const total = (steps[0] + steps[1]) * step;
      scale = { step, steps, total, middle: steps[0] * step / total };
      const marks = [];
      for (let i = -steps[1]; i <= steps[0]; i++) {
        const mark2 = h("i", { class: i ? null : "middle" }, (i === steps[0] || i === -steps[1]) && h("small", {}, say(Math.abs(i) * step, kind, { trim: true })));
        mark2.style.setProperty("top", `${(steps[0] - i) / (steps[0] + steps[1]) * 100}%`);
        marks.push(mark2);
      }
      lines2.replaceChildren(...marks);
      const to = `translateY(${scale.middle * SIZE}px)`;
      shapes.style.setProperty("transform", to);
      sliding?.cancel();
      if (old && !calm3.matches) sliding = shapes.animate([{ transform: `translateY(${old.middle * SIZE}px) scaleY(${total / old.total})` }, { transform: `${to} scaleY(1)` }], { duration: 450, easing: "ease-out" });
    }
    function draw2() {
      drawn = performance.now();
      if (held) return;
      const clock = Date.now();
      const newest = seen2.at(-1)?.at ?? 0;
      const old = clock - newest > gap();
      element.toggleAttribute("data-quiet", old);
      clearTimeout(quiet);
      if (!old) quiet = setTimeout(later2, gap() - (clock - newest) + 50);
      const list3 = seen2.filter((one3) => one3.at >= clock - span - 4e3);
      for (const side2 of SIDES) {
        const { number: number5, unit: unit2 } = parts(now[side2], kind);
        put2(shown[side2].number, number5);
        put2(shown[side2].unit, unit2);
        put2(shown[side2].peak, list3.length ? say(list3.reduce((most, one3) => Math.max(most, one3[side2]), 0), kind) : "–");
      }
      if (looking.on) return;
      rescale(list3);
      const wanted2 = calm3.matches ? 0 : Math.min(3e3, every2 * 1.3 + 150);
      if (Math.abs(wanted2 - lag) > lag * 0.5 || !wanted2) lag = wanted2;
      const frame3 = Number(document.timeline.currentTime) || performance.now();
      base = clock - (performance.now() - frame3) - lag;
      const curve2 = getComputedStyle(element).getPropertyValue("--wui-chart-curve").trim();
      const runs = [];
      list3.forEach((one3, i) => i && one3.at - list3[i - 1].at <= gap() ? runs.at(-1).push(one3) : runs.push([one3]));
      const across = (at) => Number((SIZE - (base - at) / span * SIZE).toFixed(1));
      for (const [way2, side2] of [[-1, "down"], [1, "up"]]) {
        const pieces = runs.map((run) => {
          const points = run.map((one3) => [across(one3.at), Number((way2 * one3[side2] * SIZE / scale.total).toFixed(1))]);
          points.push([across(run.at(-1).at + (run === runs.at(-1) ? gap() : every2)), points.at(-1)[1]]);
          return [path(points, curve2), points[0][0], points.at(-1)[0]];
        });
        drawing[side2].line.setAttribute("d", pieces.map(([line2]) => line2).join(""));
        drawing[side2].area.setAttribute("d", pieces.map(([line2, from2, to]) => `${line2}L${to},0L${from2},0Z`).join(""));
      }
      moving?.cancel();
      moving = null;
      if (calm3.matches) sliding?.cancel();
      if (calm3.matches || !list3.length) return;
      moving = picture3.animate([{ transform: "translateX(0)" }, { transform: "translateX(-100%)" }], { duration: span, fill: "forwards" });
      moving.startTime = frame3;
    }
    function later2() {
      if (timer2 || document.hidden || !visible) return;
      timer2 = setTimeout(() => {
        timer2 = 0;
        draw2();
      }, Math.max(0, 200 - (performance.now() - drawn)));
    }
    const freeze = (on2) => {
      if (on2) moving?.pause();
      else if (!held && !looking.on) draw2();
    };
    const looking = look(plot, {
      name: `${name}, ${before(span / 1e3)} – ${t("flowNow")}`,
      count: () => {
        const [from2, to] = within2();
        return to - from2 + 1;
      },
      at(share) {
        const [from2, to] = within2();
        const wanted2 = edge() - (1 - share) * span;
        let best = from2;
        for (let i = from2; i <= to; i++) if (Math.abs(seen2[i].at - wanted2) < Math.abs(seen2[best].at - wanted2)) best = i;
        return best - from2;
      },
      place: (i) => 1 - (edge() - seen2[within2()[0] + i].at) / span,
      tell(i) {
        const one3 = seen2[within2()[0] + i];
        SIDES.forEach((side2, k) => {
          dots[k].hidden = false;
          dots[k].style.setProperty("--at", `${(1 - (edge() - one3.at) / span) * 100}%`);
          dots[k].style.setProperty("top", `${(scale.middle + (k ? 1 : -1) * one3[side2] / scale.total) * 100}%`);
        });
        return { title: new Date(one3.at).toLocaleTimeString(language()), lines: SIDES.map((side2) => [`${side2} wui-icon-${side2}`, word3[side2], say(one3[side2], kind)]) };
      },
      begin: () => freeze(true),
      end() {
        dots.forEach((dot) => {
          dot.hidden = true;
        });
        freeze(false);
      }
    }, signal);
    const label3 = () => {
      pause.classList.toggle("wui-icon-pause", !held);
      pause.classList.toggle("wui-icon-play", held);
      pause.setAttribute("aria-label", `${t(held ? "goOn" : "pause")}: ${name}`);
      element.toggleAttribute("data-held", held);
    };
    pause.addEventListener("click", () => {
      held = !held;
      label3();
      freeze(held);
    });
    function past() {
      const text2 = (element.dataset.values || "").trim();
      if (!text2) return;
      const clock = Date.now();
      const list3 = text2.split(",").map((one3) => one3.split("/").map(Number));
      seen2 = list3.map(([down2, up = 0], i) => ({ at: clock - (list3.length - 1 - i) * every2, down: down2 || 0, up: up || 0 })).slice(-400);
      [now.down, now.up] = [seen2.at(-1).down, seen2.at(-1).up];
    }
    let together = false;
    const offs = (element.dataset.live || "").split(/\s+/).filter(Boolean).slice(0, 2).map((key, i) => on(key, (value) => {
      const number5 = value === null || value === "" ? NaN : Number(value);
      if (!Number.isFinite(number5)) return;
      now[SIDES[i]] = Math.max(0, number5);
      if (together) return;
      together = true;
      queueMicrotask(() => {
        together = false;
        if (signal.aborted) return;
        take(Date.now(), { down: now.down ?? 0, up: now.up ?? 0 });
        later2();
      });
    }));
    const watcher = new IntersectionObserver((entries) => {
      visible = entries.at(-1).isIntersecting;
      if (visible) later2();
      else moving?.pause();
    });
    watcher.observe(plot);
    document.addEventListener("visibilitychange", () => later2(), { signal });
    calm3.addEventListener("change", () => draw2(), { signal });
    element.addEventListener("wui:refresh", () => draw2(), { signal });
    watch(element, ["data-values"], () => {
      past();
      draw2();
    }, signal);
    label3();
    past();
    draw2();
    return () => {
      stop.abort();
      offs.forEach((off2) => off2());
      watcher.disconnect();
      clearTimeout(timer2);
      clearTimeout(quiet);
      moving?.cancel();
      sliding?.cancel();
      looking.stop();
      undo();
    };
  }
  var SIDES, SIZE, count2, put2, before;
  var init_traffic = __esm({
    "src/js/behaviours/traffic.js"() {
      init_dom();
      init_live();
      init_picture();
      init_text();
      init_units();
      init_wrap();
      init_scale();
      init_shapes();
      SIDES = ["down", "up"];
      SIZE = 1e3;
      count2 = 0;
      put2 = (node, text2) => {
        if (node.textContent !== text2) node.textContent = text2;
      };
      before = (seconds) => {
        const [size2, unit2] = seconds % 3600 === 0 ? [3600, "hour"] : seconds % 60 === 0 ? [60, "minute"] : [1, "second"];
        return new Intl.RelativeTimeFormat(language()).format(-seconds / size2, unit2);
      };
    }
  });

  // src/js/behaviours/uptime.js
  var uptime_exports = {};
  __export(uptime_exports, {
    start: () => start73
  });
  function one2(value) {
    if (value !== null && typeof value === "object") return { ...one2(value.share ?? null), text: value.text };
    const number5 = typeof value === "boolean" ? Number(value) : value === null || String(value).trim() === "" ? NaN : Number(value);
    return { share: Number.isFinite(number5) ? Math.min(1, Math.max(0, number5 > 1 ? number5 / 100 : number5)) : null };
  }
  function read5(text2 = "") {
    if (!text2.trim().startsWith("[")) return text2.trim() ? text2.split(",").map(one2) : [];
    try {
      return JSON.parse(text2).map(one2);
    } catch (error) {
      console.warn("wui: data-values of an uptime could not be read.", error);
      return [];
    }
  }
  function start73(element) {
    const { name, caption, undo } = figure(element, "wui-uptime");
    const per = Object.hasOwn(PERIODS, element.dataset.per) ? element.dataset.per : "day";
    const [seconds, shift] = PERIODS[per];
    const stop = new AbortController();
    const { signal } = stop;
    let bars = [];
    let keep2 = 0;
    let added = 0;
    const share = h("strong", {});
    const last4 = h("span", {});
    const first = h("span", {});
    const state2 = h("i", { role: "img" });
    const row = h("ol", { class: "wui-uptime-row" });
    const plot = h("div", { class: "wui-over-plot" }, row);
    element.replaceChildren(
      h("div", { class: "wui-over-head" }, state2, caption, share),
      plot,
      h("div", { class: "wui-over-foot" }, first, last4, h("span", {}, relative(0)))
    );
    function relative(by) {
      return new Intl.RelativeTimeFormat(language(), { numeric: "auto" }).format(by, per);
    }
    const from2 = (date2, by) => {
      const d = new Date(date2);
      shift(d, by);
      return d;
    };
    const now = () => element.dataset.end ? from2(new Date(element.dataset.end).getTime() || Date.now(), added) : from2(Date.now(), 0);
    const begins = (i) => from2(now(), i - bars.length + 1);
    const out = (i) => {
      const [begin2, end2] = [begins(i).getTime(), begins(i + 1).getTime()];
      const passed = Date.now() > begin2 && Date.now() < end2 ? Date.now() - begin2 : end2 - begin2;
      const lost = (1 - bars[i].share) * passed / 1e3;
      return say(lost > 120 ? Math.round(lost / 60) * 60 : Math.max(1, lost), "duration");
    };
    const words4 = (i) => {
      const bar2 = bars[i];
      if (bar2.share === null) return [t("flowUnknown")];
      if (bar2.share === 1) return [t("flowFine")];
      return [bar2.share ? say(bar2.share, "share") : t("flowOut"), `${t("flowOutFor")} ${out(i)}`];
    };
    const title = (i) => begins(i).toLocaleString(language(), TITLE[per]);
    function dress(item, i) {
      const bar2 = bars[i];
      item.className = `wui-${toneOf(bar2)}`;
      item.toggleAttribute("data-none", bar2.share === null);
      item.toggleAttribute("data-out", bar2.share !== null && bar2.share < 1);
      item.style.setProperty("--up", String(bar2.share ?? 0));
      item.firstChild.textContent = `${title(i)}: ${[...words4(i), bar2.text].filter(Boolean).join(", ")}`;
    }
    const make2 = () => h("li", {}, h("span", { class: "wui-sr" }));
    function draw2() {
      if (looking.on) return;
      while (row.children.length > bars.length) row.firstChild.remove();
      while (row.children.length < bars.length) row.append(make2());
      [...row.children].forEach(dress);
      element.style.setProperty("--count", String(bars.length));
      const known2 = bars.filter((bar2) => bar2.share !== null);
      share.textContent = known2.length ? say(known2.reduce((sum2, bar2) => sum2 + bar2.share, 0) / known2.length, "share") : "–";
      const at = bars.findLastIndex((bar2) => bar2.share !== null && bar2.share < 1);
      const far = at < 0 ? 0 : Math.round((begins(at) - from2(Date.now(), 0)) / 1e3 / seconds);
      last4.textContent = !known2.length ? t("nothingYet") : at < 0 ? t("flowNoOutage") : `${t("flowLastOutage")} ${relative(Math.min(0, far))}`;
      first.textContent = bars.length > 1 ? relative(1 - bars.length) : "";
      const newest = bars.at(-1) || one2(null);
      const tone2 = toneOf(newest);
      state2.className = `wui-${tone2} wui-icon-${{ success: "check", warning: "warning", danger: "close", neutral: "minus" }[tone2]}`;
      state2.setAttribute("aria-label", bars.length ? words4(bars.length - 1)[0] : t("flowUnknown"));
    }
    const looking = look(plot, {
      name,
      count: () => row.children.length,
      at: (share_) => Math.min(row.children.length - 1, Math.floor(share_ * row.children.length)),
      place: (i) => (i + 0.5) / row.children.length,
      tell(i) {
        [...row.children].forEach((item, k) => item.toggleAttribute("data-here", k === i));
        const [head, more] = words4(i);
        return { title: title(i), lines: [[`wui-${toneOf(bars[i])}`, null, head], ...[more, bars[i].text].filter(Boolean).map((text2) => [null, text2])] };
      },
      end() {
        row.querySelector("[data-here]")?.removeAttribute("data-here");
        if (waiting3.length) add();
        else draw2();
      }
    }, signal);
    let waiting3 = [];
    function add(value) {
      if (value) waiting3.push(value);
      if (looking.on) return void (waiting3 = waiting3.slice(-keep2));
      for (const bar2 of waiting3) {
        bars.push(bar2);
        added++;
        row.append(make2());
      }
      waiting3 = [];
      bars = bars.slice(-keep2);
      while (row.children.length > bars.length) row.firstChild.remove();
      draw2();
    }
    const fill3 = () => {
      bars = read5(element.dataset.values);
      keep2 = Math.max(1, Number(element.dataset.keep) || Math.max(30, bars.length));
      bars = bars.slice(-keep2);
      [waiting3, added] = [[], 0];
      looking.hide();
      draw2();
    };
    const offs = [
      element.dataset.live && on(element.dataset.live, (value) => add(one2(value))),
      element.dataset.nowLive && on(element.dataset.nowLive, (value) => {
        const next2 = one2(value);
        if (!bars.length) return add(next2);
        bars[bars.length - 1] = { text: bars.at(-1).text, ...next2 };
        draw2();
      })
    ].filter(Boolean);
    watch(element, ["data-values", "data-end", "data-keep"], fill3, signal);
    element.addEventListener("wui:refresh", () => draw2(), { signal });
    document.addEventListener("visibilitychange", () => document.hidden || draw2(), { signal });
    fill3();
    return () => {
      stop.abort();
      offs.forEach((off2) => off2());
      looking.stop();
      element.style.removeProperty("--count");
      undo();
    };
  }
  var PERIODS, TITLE, toneOf;
  var init_uptime = __esm({
    "src/js/behaviours/uptime.js"() {
      init_dom();
      init_live();
      init_picture();
      init_text();
      init_units();
      PERIODS = {
        minute: [60, (d, by) => d.setMinutes(d.getMinutes() + by, 0, 0)],
        hour: [3600, (d, by) => d.setHours(d.getHours() + by, 0, 0, 0)],
        day: [86400, (d, by) => {
          d.setHours(0, 0, 0, 0);
          d.setDate(d.getDate() + by);
        }],
        week: [604800, (d, by) => {
          d.setHours(0, 0, 0, 0);
          d.setDate(d.getDate() - (d.getDay() + 6) % 7 + by * 7);
        }],
        month: [2629800, (d, by) => {
          d.setHours(0, 0, 0, 0);
          d.setMonth(d.getMonth() + by, 1);
        }]
      };
      TITLE = { minute: { hour: "2-digit", minute: "2-digit" }, hour: { weekday: "short", hour: "2-digit", minute: "2-digit" }, day: { weekday: "long", day: "numeric", month: "long" }, week: { day: "numeric", month: "long" }, month: { month: "long", year: "numeric" } };
      toneOf = ({ share }) => share === null ? "neutral" : share >= 1 ? "success" : share >= 0.95 ? "warning" : "danger";
    }
  });

  // src/js/behaviours/filter.js
  var filter_exports = {};
  __export(filter_exports, {
    start: () => start74
  });
  function start74(input) {
    const list3 = document.getElementById(input.dataset.of);
    if (!list3) return;
    const entries = () => input.dataset.items ? [...list3.querySelectorAll(input.dataset.items)] : [...list3.children];
    const status2 = h("span", { class: "wui-muted wui-filter-count", role: "status" });
    const nothing = h("p", { class: "wui-muted", hidden: true }, t("nothing"));
    (input.closest(".wui-adorn, .wui-group") || input).after(status2);
    list3.after(nothing);
    function draw2() {
      const words4 = plain(input.value).split(/\s+/).filter(Boolean);
      const all2 = entries();
      let left = 0;
      for (const one3 of all2) {
        const text2 = plain(`${one3.textContent} ${one3.dataset.words || ""}`);
        const fits = words4.every((word3) => text2.includes(word3));
        one3.hidden = !fits;
        left += fits;
      }
      for (const group2 of list3.querySelectorAll("[data-filter-group]")) group2.hidden = !all2.some((one3) => !one3.hidden && group2.contains(one3));
      status2.textContent = words4.length ? `${left} / ${all2.length}` : `${all2.length}`;
      nothing.hidden = left > 0;
    }
    const stop = new AbortController();
    input.addEventListener("input", draw2, { signal: stop.signal });
    input.addEventListener("wui:refresh", draw2, { signal: stop.signal });
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || input.value === "") return;
      event.preventDefault();
      input.value = "";
      draw2();
    }, { signal: stop.signal });
    draw2();
    return () => {
      stop.abort();
      entries().forEach((one3) => {
        one3.hidden = false;
      });
      list3.querySelectorAll("[data-filter-group]").forEach((group2) => {
        group2.hidden = false;
      });
      status2.remove();
      nothing.remove();
    };
  }
  var SPELLED, plain;
  var init_filter = __esm({
    "src/js/behaviours/filter.js"() {
      init_dom();
      init_text();
      SPELLED = { ø: "o", æ: "ae", ß: "ss", ł: "l", đ: "d" };
      plain = (text2) => text2.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[øæßłđ]/g, (letter) => SPELLED[letter]);
    }
  });

  // src/js/shared/registry.js
  var LOAD = {
    between: () => Promise.resolve().then(() => (init_between(), between_exports)),
    booking: () => Promise.resolve().then(() => (init_booking(), booking_exports)),
    guide: () => Promise.resolve().then(() => (init_guide(), guide_exports)),
    arrange: () => Promise.resolve().then(() => (init_arrange(), arrange_exports)),
    bell: () => Promise.resolve().then(() => (init_bell(), bell_exports)),
    board: () => Promise.resolve().then(() => (init_board(), board_exports)),
    calendar: () => Promise.resolve().then(() => (init_calendar(), calendar_exports)),
    carousel: () => Promise.resolve().then(() => (init_carousel(), carousel_exports)),
    command: () => Promise.resolve().then(() => (init_command(), command_exports)),
    compare: () => Promise.resolve().then(() => (init_compare(), compare_exports)),
    context: () => Promise.resolve().then(() => (init_context(), context_exports)),
    copy: () => Promise.resolve().then(() => (init_copy(), copy_exports)),
    counter: () => Promise.resolve().then(() => (init_counter(), counter_exports)),
    drag: () => Promise.resolve().then(() => (init_drag(), drag_exports)),
    chart: () => Promise.resolve().then(() => (init_chart2(), chart_exports)),
    dial: () => Promise.resolve().then(() => (init_dial(), dial_exports)),
    dropdown: () => Promise.resolve().then(() => (init_dropdown(), dropdown_exports)),
    nav: () => Promise.resolve().then(() => (init_nav(), nav_exports)),
    fader: () => Promise.resolve().then(() => (init_fader(), fader_exports)),
    files: () => Promise.resolve().then(() => (init_files(), files_exports)),
    fit: () => Promise.resolve().then(() => (init_fit(), fit_exports)),
    gauge: () => Promise.resolve().then(() => (init_gauge(), gauge_exports)),
    menu: () => Promise.resolve().then(() => (init_menu(), menu_exports)),
    paint: () => Promise.resolve().then(() => (init_paint(), paint_exports)),
    password: () => Promise.resolve().then(() => (init_password(), password_exports)),
    pick: () => Promise.resolve().then(() => (init_pick(), pick_exports)),
    portrait: () => Promise.resolve().then(() => (init_portrait(), portrait_exports)),
    range: () => Promise.resolve().then(() => (init_range(), range_exports)),
    settings: () => Promise.resolve().then(() => (init_settings(), settings_exports)),
    sheet: () => Promise.resolve().then(() => (init_sheet(), sheet_exports)),
    slide: () => Promise.resolve().then(() => (init_slide(), slide_exports)),
    spark: () => Promise.resolve().then(() => (init_spark(), spark_exports)),
    spy: () => Promise.resolve().then(() => (init_spy(), spy_exports)),
    sure: () => Promise.resolve().then(() => (init_sure(), sure_exports)),
    table: () => Promise.resolve().then(() => (init_table(), table_exports)),
    tabs: () => Promise.resolve().then(() => (init_tabs(), tabs_exports)),
    tally: () => Promise.resolve().then(() => (init_tally(), tally_exports)),
    tile: () => Promise.resolve().then(() => (init_tile(), tile_exports)),
    tip: () => Promise.resolve().then(() => (init_tip(), tip_exports)),
    unlock: () => Promise.resolve().then(() => (init_unlock(), unlock_exports)),
    widget: () => Promise.resolve().then(() => (init_widget(), widget_exports)),
    hue: () => Promise.resolve().then(() => (init_dial(), dial_exports)),
    level: () => Promise.resolve().then(() => (init_gauge(), gauge_exports)),
    ago: () => Promise.resolve().then(() => (init_ago2(), ago_exports)),
    bars: () => Promise.resolve().then(() => (init_bars(), bars_exports)),
    battery: () => Promise.resolve().then(() => (init_small(), small_exports)),
    compass: () => Promise.resolve().then(() => (init_compass(), compass_exports)),
    countdown: () => Promise.resolve().then(() => (init_countdown(), countdown_exports)),
    feed: () => Promise.resolve().then(() => (init_feed(), feed_exports)),
    keypad: () => Promise.resolve().then(() => (init_keypad(), keypad_exports)),
    knob: () => Promise.resolve().then(() => (init_knob(), knob_exports)),
    limits: () => Promise.resolve().then(() => (init_limits(), limits_exports)),
    main: () => Promise.resolve().then(() => (init_main(), main_exports)),
    mixer: () => Promise.resolve().then(() => (init_mixer(), mixer_exports)),
    mover: () => Promise.resolve().then(() => (init_mover(), mover_exports)),
    odometer: () => Promise.resolve().then(() => (init_odometer(), odometer_exports)),
    pad: () => Promise.resolve().then(() => (init_pad(), pad_exports)),
    pins: () => Promise.resolve().then(() => (init_pins(), pins_exports)),
    press: () => Promise.resolve().then(() => (init_press(), press_exports)),
    reading: () => Promise.resolve().then(() => (init_reading(), reading_exports)),
    run: () => Promise.resolve().then(() => (init_press(), press_exports)),
    signal: () => Promise.resolve().then(() => (init_small(), small_exports)),
    state: () => Promise.resolve().then(() => (init_state(), state_exports)),
    transport: () => Promise.resolve().then(() => (init_pad(), pad_exports)),
    week: () => Promise.resolve().then(() => (init_week(), week_exports)),
    zones: () => Promise.resolve().then(() => (init_zones(), zones_exports)),
    addresses: () => Promise.resolve().then(() => (init_addresses(), addresses_exports)),
    channels: () => Promise.resolve().then(() => (init_channels(), channels_exports)),
    log: () => Promise.resolve().then(() => (init_log(), log_exports)),
    netmap: () => Promise.resolve().then(() => (init_netmap(), netmap_exports)),
    ping: () => Promise.resolve().then(() => (init_ping(), ping_exports)),
    ports: () => Promise.resolve().then(() => (init_ports(), ports_exports)),
    rack: () => Promise.resolve().then(() => (init_rack(), rack_exports)),
    traffic: () => Promise.resolve().then(() => (init_traffic(), traffic_exports)),
    uptime: () => Promise.resolve().then(() => (init_uptime(), uptime_exports)),
    filter: () => Promise.resolve().then(() => (init_filter(), filter_exports))
  };
  var own4 = /* @__PURE__ */ new Map();
  var live = /* @__PURE__ */ new Map();
  function define(name, start76) {
    own4.set(name, start76);
    scan(document);
  }
  async function load(name) {
    return own4.get(name) || (Object.hasOwn(LOAD, name) ? (await LOAD[name]()).start : null);
  }
  async function begin(element) {
    const name = element.dataset.wui;
    if (!name || name === "none" || live.has(element)) return;
    const entry2 = { name, stop: null };
    live.set(element, entry2);
    try {
      const start76 = await load(name);
      if (live.get(element) !== entry2) return;
      if (!start76 || !element.isConnected) {
        live.delete(element);
        return;
      }
      const stop = start76(element);
      entry2.stop = typeof stop === "function" ? stop : () => {
      };
      element.dataset.wuiReady = "";
    } catch (error) {
      live.delete(element);
      console.error(`wui: ${name} could not start; the plain control stays.`, error);
    }
  }
  function end(element) {
    const entry2 = live.get(element);
    if (!entry2) return;
    live.delete(element);
    delete element.dataset.wuiReady;
    try {
      entry2.stop?.();
    } catch (error) {
      console.error(`wui: ${entry2.name} could not clean up.`, error);
    }
  }
  function scan(root) {
    if (root.dataset?.wui) begin(root);
    root.querySelectorAll?.("[data-wui]").forEach(begin);
  }
  function refresh(root = document) {
    for (const element of live.keys()) if (root.contains(element)) element.dispatchEvent(new Event("wui:refresh"));
  }
  var module_ = (name) => LOAD[name]();
  var running = () => live.size;
  var observer = null;
  function start75(root) {
    if (observer) return;
    observer = new MutationObserver((changes) => {
      const added = /* @__PURE__ */ new Set();
      let removed = false;
      for (const change2 of changes) {
        if (change2.type === "attributes") {
          if (live.get(change2.target)?.name !== change2.target.dataset.wui) {
            end(change2.target);
            added.add(change2.target);
          }
          continue;
        }
        change2.addedNodes.forEach((node) => node.nodeType === 1 && added.add(node));
        removed ||= change2.removedNodes.length > 0;
      }
      if (removed) {
        for (const element of [...live.keys()]) if (!element.isConnected) end(element);
      }
      added.forEach((node) => node.isConnected && scan(node));
    });
    observer.observe(root.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-wui"] });
    scan(root);
  }

  // src/js/shared/api.js
  init_ask();
  init_celebrate();

  // src/js/shared/create.js
  init_dom();
  var INPUT = { dial: "range", fader: "range", range: "range", hue: "range", mover: "range", bars: "range", knob: "number", keypad: "password", counter: "number", number: "number", text: "text", calendar: "date", switch: "checkbox", tile: "checkbox", password: "password" };
  var PLAIN = ["name", "min", "max", "step", "value", "placeholder", "required", "disabled", "low", "high", "optimum"];
  var DATA = ["unit", "icon", "now", "decimals", "tall", "tone", "tools", "values", "keep", "kind", "states", "since", "shape", "words", "zones", "speed", "digits", "charging", "seconds", "until", "control", "length", "other", "spark", "to"];
  function attributes(spec) {
    const result = {};
    for (const key of PLAIN) if (key in spec) result[key] = spec[key];
    for (const key of DATA) if (key in spec) result[`data-${key}`] = spec[key];
    if (spec.size) result["data-wui-size"] = spec.size;
    if (spec.colors) result["data-wui-colors"] = spec.colors;
    if (spec.id) result.id = spec.id;
    if (spec.save) result["data-wl-save"] = spec.save;
    if (spec.send) result["data-wui-send"] = spec.send;
    if (spec.wait) result["data-wui-wait"] = spec.wait;
    if (spec.done) result["data-wui-done"] = spec.done;
    if (spec.live) result["data-wui-live"] = spec.live === true ? spec.name : spec.live;
    if (spec.words) result["data-wui-words"] = spec.words;
    if (spec.tones) result["data-wui-tones"] = spec.tones;
    if (spec.stale) result["data-wui-stale"] = spec.stale;
    return result;
  }
  function create(spec) {
    if (Array.isArray(spec)) return spec.map(create);
    const { type, label: label3 = "" } = spec;
    const own5 = attributes(spec);
    const inside = () => [spec.items || []].flat().map(create);
    switch (type) {
      case "board":
        return h("div", { ...own5, "data-wui": "board", "data-remember": spec.remember }, inside());
      case "widget":
        return h("section", { ...own5, "data-wui": "widget", "data-title": label3, "data-wide": spec.wide, "data-collapsed": spec.collapsed, hidden: spec.closed }, inside());
      case "row":
      case "stack":
      case "grid":
        return h("div", { ...own5, class: `wui-${type}` }, inside());
      case "slide":
      case "pick":
      case "select":
        return field(label3, type, h(
          "select",
          { ...own5, class: "wui-input", "data-wui": type === "select" ? null : type, "aria-label": label3, multiple: spec.multiple },
          (spec.options || []).map((option) => {
            const { value, text: text2 = value, icon, tone: tone2 } = typeof option === "object" ? option : { value: option };
            return h("option", { value, "data-icon": icon, "data-tone": tone2, selected: String(value) === String(spec.value) }, String(text2));
          })
        ));
      case "gauge":
      case "level":
      case "zones":
      case "battery":
      case "signal":
        return h("meter", { ...own5, "data-wui": type, "aria-label": label3 });
      case "spark": {
        const line2 = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        for (const [name, value] of Object.entries({ ...own5, class: "wui-spark", "data-wui": "spark", role: "img", "aria-label": label3 })) line2.setAttribute(name, String(value));
        return line2;
      }
      case "state":
      case "reading":
      case "compass":
      case "odometer":
      case "countdown":
        return h("output", { ...own5, "data-wui": type, "data-value": spec.value, value: null }, label3);
      case "divider":
        return label3 ? h("div", { ...own5, class: "wui-divider" }, h("span", {}, label3)) : h("hr", { ...own5, class: "wui-divider" });
      case "value":
        return h("span", { ...own5, class: spec.badge ? "wui-badge" : "wui-number" }, spec.value === void 0 ? "–" : String(spec.value));
      case "button":
        return h("button", { ...own5, type: "button", class: `wui-button${spec.look ? ` wui-${spec.look}` : ""}${spec.icon ? ` wui-icon-${spec.icon}` : ""}`, on: spec.run && { click: spec.run } }, label3);
      case "tile":
        return h("label", { "data-wui": "tile", "data-icon": spec.icon }, h("input", { ...own5, type: "checkbox", checked: spec.value === true, value: null }), ` ${label3}`);
      default: {
        if (!INPUT[type]) throw new Error(`wui.create: there is no '${type}'.`);
        const plain2 = type === "text" || type === "number" || type === "switch";
        return field(label3, type, h("input", { ...own5, type: INPUT[type], class: type === "switch" ? "wui-box wui-switch" : "wui-input", role: type === "switch" ? "switch" : null, checked: type === "switch" && spec.value === true, "data-wui": plain2 ? null : type, "aria-label": label3 }));
      }
    }
  }
  var field = (label3, type, control) => type === "switch" ? h("label", { class: "wui-check" }, control, label3) : control;

  // src/js/shared/api.js
  init_live();
  init_link();
  init_send();
  init_notify();
  init_look();
  init_text();
  var find = (target2) => typeof target2 === "string" ? document.getElementById(target2) : target2;
  var api = Object.freeze({
    /** Adds a behaviour for data-wui="name". */
    define,
    /** Starts behaviours in root; only needed for a root the page does not contain. */
    scan,
    running,
    /** Call it after code has set values itself, such as select.value = 'x'. */
    refresh,
    notify,
    /** Elements from data, no HTML needed: wui.create({ type: 'dial', name: 'temperature', … }). */
    create,
    celebrate,
    /** A chart from code: const chart = await wui.chart(figure, { type: 'line', data }); chart.update(more). */
    chart: async (element, options) => (await module_("chart")).make(element, options),
    /** Asks for a change and shows how it goes: await wui.send('lamp', true, { to: '/home' }). */
    send,
    /** 'pending' while a change of that name is on its way, otherwise 'idle'. */
    state,
    /** A way of your own to carry changes, for data-wui-send="name:…". */
    way,
    /** One WebSocket for values in and changes out. */
    link,
    /** For pages without a server: answers what guides, menus and calendars ask for at this path. */
    answerFor,
    /** Values from outside, for every data-wui-live="name". */
    live: Object.freeze({ set, get, on, from }),
    text: setText,
    dialog: Object.freeze({
      open(target2) {
        const dialog = find(target2);
        if (dialog && !dialog.open) dialog.showModal();
        return dialog;
      },
      close: (target2, value) => find(target2)?.close(value)
    }),
    theme: Object.freeze({
      get: () => document.documentElement.dataset.wuiTheme || "",
      set: (name) => chosen("data-wui-theme", name),
      /** 'light', 'dark' or 'auto'. */
      scheme: (value) => chosen("data-wui-scheme", value),
      /** 'xs', 's', 'm', 'l' or 'xl', for the whole page; data-wui-size on an element is for that one. */
      size: (value) => chosen("data-wui-size", value)
    })
  });

  // src/js/shared/current.js
  var path3 = (url) => url.pathname.replace(/\/+$/, "") || "/";
  function markCurrent(root = document) {
    const here = path3(location);
    for (const menu of root.querySelectorAll("[data-current]")) {
      const links2 = [...menu.querySelectorAll("a[href]")].filter((link2) => link2.origin === location.origin && !link2.getAttribute("href").startsWith("#"));
      const fits = links2.filter((link2) => path3(link2) === here || path3(link2) !== "/" && here.startsWith(`${path3(link2)}/`));
      const closest = Math.max(0, ...fits.map((link2) => path3(link2).length));
      for (const link2 of links2) {
        const on2 = fits.includes(link2) && path3(link2).length === closest;
        if (on2 && link2.getAttribute("aria-current") !== "page") link2.setAttribute("aria-current", "page");
        else if (!on2 && link2.hasAttribute("aria-current")) link2.removeAttribute("aria-current");
      }
    }
  }

  // src/js/shared/weblogic.js
  init_live();
  init_look();
  init_notify();
  if (globalThis.WebLogic) connect(globalThis.WebLogic);
  else (globalThis.WebLogicPending ??= []).push(connect);
  function connect(wl) {
    wl.ui.use({ toast: (message, variant, options) => notify(message, { tone: variant, duration: options?.duration ?? 6e3 }) }, "weblogic-ui");
    wl.realtime?.subscribe("wui.live", ({ data: data2 }) => data2 && typeof data2 === "object" && set(data2));
    wl.on("navigate:end", ({ document: next2 }) => {
      follow2(next2);
      markCurrent();
    });
  }
  for (const type of ["wl:save-error", "wl:save-success"]) document.addEventListener(type, () => setTimeout(refresh));
  if (!("commandForElement" in HTMLButtonElement.prototype)) {
    document.addEventListener("click", (event) => {
      const button = event.target.closest?.("button[commandfor]");
      const target2 = button && document.getElementById(button.getAttribute("commandfor"));
      if (!(target2 instanceof HTMLDialogElement)) return;
      if (button.getAttribute("command") === "show-modal") target2.showModal();
      else if (button.getAttribute("command") === "close") target2.close();
    });
  }

  // src/js/wui.js
  init_live();
  init_colors();
  init_send();
  globalThis.wui = api;
  markCurrent();
  start75(document);
  start2();
  start51();
  start16();
  document.dispatchEvent(new CustomEvent("wui:ready", { detail: api }));
})();
