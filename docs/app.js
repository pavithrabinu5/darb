/* Darb map page: tap a start and an end, get a route that avoids no-go slopes, sabkha and vegetation. */
(async function () {
  const LF = window.L; // Leaflet; the name L is used below for the map layers
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  // Trip check-in service (checkin/worker.js). Empty hides check-in; ?api= overrides it for testing.
  const CHECKIN_API = params.get("api") || "https://darb-checkin.pavithrabinu115.workers.dev";
  const OFF_ROUTE_M = 60; // two grid cells: further than this from the planned line counts as off route
  const LIWA = [23.0, 53.79];
  const C = { route: "#5c9cff", straight: "#ff5a36", ivory: "#efe8de", night: "#0e0d0c", solid: "#1a1816" };
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- Words, in English and Arabic ----
  const T = {
    en: {
      tagline: "Safer, lower-impact dune routes · Tal Moreeb, Liwa", toggleSheet: "Show or hide the panel", switchLang: "Switch language",
      loading: "Loading terrain", building: "Building the map",
      loadFail: "Could not load the map data. Open this page once with a connection so it can work offline.",
      stStart: "Start", stEnd: "Destination", stRoute: "Route",
      tStart: "Where are you starting?", sStart: "Tap the map, or use your location.",
      tEnd: "Where to?", sEnd: "Tap your destination on the map. Red areas are too steep for your vehicle.",
      locate: "Use my location", restart: "Start over", vehicle: "Vehicle", suv: "SUV", pickup: "Pickup", buggy: "Buggy",
      lgSteep: "Too steep", lgSabkha: "Sabkha", lgVeg: "Vegetation",
      locating: "Finding your location…", noGeo: "This browser cannot share your location.",
      outside: "You are outside the mapped area (Tal Moreeb). Tap the map instead.",
      geoFail: "Location not available. Tap the map instead.",
      tReady: "Route ready", sReady: "Sunset at {t}. Plan to be off the dunes before dark.",
      tNoSafe: "No safe route here", sNoSafe: "Every way to this point crosses slopes too steep for this vehicle. Try another destination or vehicle.",
      stDist: "Distance", stSteep: "Steepest", stAvoid: "Steep spots avoided", stFresh: "New tyre track saved", stFreshMore: "Extra new tyre track",
      limitOf: "limit {n}", km: "km", m2: "m²",
      drive: "Drive this route", tripBtn: "Trip check-in", gpx: "Download GPX", newRoute: "New route",
      lastDrive: "Last drive: {km} km, {pct}% on the Darb route.", driveGpx: "Download it",
      details: "Route details", profileTitle: "Slope along the route", darb: "Darb", straight: "Straight line", limit: "Limit {n}",
      chartLabel: "Slope along each route. Darb stays under the {n}° limit; the straight line reaches {s}°.",
      rLength: "Length", rSteepest: "Steepest slope", rOver: "Too-steep cells", rSabkha: "Sabkha cells",
      rVeg: "Vegetation cells", rTracks: "On existing tracks", rFresh: "New tyre track (est.)",
      disclaimer: "A planning aid, not for navigation. 30 m terrain data misses small slip faces: drive with an experienced group.",
      credits: "Imagery: Copernicus Sentinel-2, {d}. Terrain: Copernicus DEM. Tracks: © OpenStreetMap contributors.",
      wpStart: "Start", wpEnd: "Destination",
      driving: "Driving", stopDrive: "Stop drive",
      d_wait: "Waiting for GPS…", d_noFix: "No GPS fix yet. Keep the phone where it can see the sky.",
      d_outside: "Outside the mapped area", d_on: "On route", d_off: "Off route by {m}\u00a0m", d_steep: "Too-steep ground next to you",
      recorded: "{km} km recorded · {pct}% within 60 m of the route",
      backToRoute: "Back to route", tripTitle: "Trip check-in",
      tripWhat: "If you don't check in by your return time, Darb messages you on WhatsApp, then sends your buddy this route.",
      backBy: "Back by", yourNumber: "Your WhatsApp number", buddyNumber: "Buddy's WhatsApp number",
      consent: "We both agree that Darb keeps these two numbers until 48 hours after the trip, only to send these messages.",
      startTrip: "Start trip", back: "I'm back safe", filed: "Trip filed. Back by {t}.",
      sunset: "Sunset that day is at {t}.", afterDark: "Your return time is after sunset ({t}). Dune driving after dark is much riskier.",
      fileFail: "Could not file the trip.", offline: "No connection. File your trip before you leave signal.",
      closeOffline: "No connection. Reply OK to Darb on WhatsApp instead.", welcome: "Welcome back. Your trip is closed.",
    },
    ar: {
      tagline: "مسارات أكثر أمانًا وأقل أثرًا في الكثبان · تل مرعب، ليوا", toggleSheet: "إظهار اللوحة أو إخفاؤها", switchLang: "تغيير اللغة",
      loading: "جارٍ تحميل التضاريس", building: "جارٍ تجهيز الخريطة",
      loadFail: "تعذّر تحميل بيانات الخريطة. افتح هذه الصفحة مرة واحدة مع اتصال بالإنترنت لتعمل بعدها دون اتصال.",
      stStart: "البداية", stEnd: "الوجهة", stRoute: "المسار",
      tStart: "من أين تنطلق؟", sStart: "اضغط على الخريطة، أو استخدم موقعك.",
      tEnd: "إلى أين؟", sEnd: "اضغط على وجهتك على الخريطة. المناطق الحمراء شديدة الانحدار لمركبتك.",
      locate: "استخدم موقعي", restart: "ابدأ من جديد", vehicle: "المركبة", suv: "دفع رباعي", pickup: "بيك أب", buggy: "باجي",
      lgSteep: "شديد الانحدار", lgSabkha: "سبخة", lgVeg: "غطاء نباتي",
      locating: "جارٍ تحديد موقعك…", noGeo: "هذا المتصفح لا يستطيع مشاركة موقعك.",
      outside: "أنت خارج المنطقة المغطاة (تل مرعب). اضغط على الخريطة بدلًا من ذلك.",
      geoFail: "الموقع غير متاح. اضغط على الخريطة بدلًا من ذلك.",
      tReady: "المسار جاهز", sReady: "غروب الشمس الساعة {t}. خطّط لمغادرة الكثبان قبل حلول الظلام.",
      tNoSafe: "لا يوجد مسار آمن هنا", sNoSafe: "كل الطرق إلى هذه النقطة تمر بمنحدرات شديدة على هذه المركبة. جرّب وجهة أو مركبة أخرى.",
      stDist: "المسافة", stSteep: "أشد انحدار", stAvoid: "منحدرات شديدة تم تجنّبها", stFresh: "آثار إطارات جديدة تم تجنّبها",
      stFreshMore: "آثار إطارات جديدة إضافية", limitOf: "الحد {n}", km: "كم", m2: "م²",
      drive: "قُد على هذا المسار", tripBtn: "تسجيل الرحلة", gpx: "تنزيل GPX", newRoute: "مسار جديد",
      lastDrive: "آخر رحلة: {km} كم، {pct}% على مسار درب.", driveGpx: "نزّلها",
      details: "تفاصيل المسار", profileTitle: "الانحدار على طول المسار", darb: "درب", straight: "خط مستقيم", limit: "الحد {n}",
      chartLabel: "الانحدار على طول كل مسار. يبقى درب تحت حد {n}°، بينما يصل الخط المستقيم إلى {s}°.",
      rLength: "الطول", rSteepest: "أشد انحدار", rOver: "خلايا شديدة الانحدار", rSabkha: "خلايا سبخة",
      rVeg: "خلايا نباتية", rTracks: "على مسارات قائمة", rFresh: "آثار إطارات جديدة (تقديري)",
      disclaimer: "أداة للتخطيط وليست للملاحة. بيانات التضاريس بدقة 30 م لا تُظهر المنحدرات الصغيرة: قُد مع مجموعة ذات خبرة.",
      credits: "الصور: Copernicus Sentinel-2، {d}. التضاريس: Copernicus DEM. المسارات: © مساهمو OpenStreetMap.",
      wpStart: "البداية", wpEnd: "الوجهة",
      driving: "أثناء القيادة", stopDrive: "إنهاء القيادة",
      d_wait: "بانتظار إشارة GPS…", d_noFix: "لا توجد إشارة GPS بعد. ضع الهاتف حيث يرى السماء.",
      d_outside: "خارج المنطقة المغطاة", d_on: "على المسار", d_off: "خارج المسار بمسافة {m}\u00a0م", d_steep: "أرض شديدة الانحدار بجانبك",
      recorded: "تم تسجيل {km} كم · {pct}% ضمن 60 م من المسار",
      backToRoute: "العودة إلى المسار", tripTitle: "تسجيل الرحلة",
      tripWhat: "إذا لم تسجّل عودتك بحلول الموعد، يراسلك درب عبر واتساب، ثم يرسل هذا المسار إلى رفيقك.",
      backBy: "العودة بحلول", yourNumber: "رقم واتساب الخاص بك", buddyNumber: "رقم واتساب رفيقك",
      consent: "نوافق نحن الاثنين على أن يحتفظ درب بهذين الرقمين حتى 48 ساعة بعد الرحلة، فقط لإرسال هذه الرسائل.",
      startTrip: "ابدأ الرحلة", back: "عدت بأمان", filed: "تم تسجيل الرحلة. العودة بحلول {t}.",
      sunset: "غروب الشمس في ذلك اليوم الساعة {t}.",
      afterDark: "موعد عودتك بعد غروب الشمس ({t}). القيادة في الكثبان بعد الظلام أخطر بكثير.",
      fileFail: "تعذّر تسجيل الرحلة.", offline: "لا يوجد اتصال. سجّل رحلتك قبل أن تفقد الإشارة.",
      closeOffline: "لا يوجد اتصال. ردّ بكلمة OK على درب في واتساب بدلًا من ذلك.", welcome: "أهلًا بعودتك. أُغلقت رحلتك.",
    },
  };
  let lang = params.get("lang") || localStorage.getItem("darb-lang") || (navigator.language || "").slice(0, 2);
  if (!T[lang]) lang = "en";
  const t = (k, v = {}) => T[lang][k].replace(/\{(\w+)\}/g, (_, n) => v[n]);
  const num = (x, dec = 0) => Number(x).toLocaleString("en", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const rtlRun = (s) => (lang === "ar" ? `‫${s}‬` : s); // Arabic text inside the left-to-right chart
  const deg = (n) => `\u2066${n}°\u2069`; // keeps "22°" in one piece inside Arabic text
  const uaeTime = (ms) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" });

  function applyLang() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
    $("lang").textContent = lang === "ar" ? "EN" : "عربي";
    $("lang").lang = lang === "ar" ? "en" : "ar";
    $("lang").setAttribute("aria-label", t("switchLang"));
  }
  applyLang();

  // ---- Loader: real download progress, drawn as the route in the mark ----
  function progress(p) {
    $("loadRoute").style.strokeDashoffset = 1 - p;
    $("loadBar").style.transform = `scaleX(${p})`;
    $("loadPct").textContent = Math.round(p * 100);
    $("loadStep").textContent = t(p < 1 ? "loading" : "building");
  }
  async function fetchBytes(url, onPart) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url);
    const total = +res.headers.get("content-length");
    if (!res.body || !total) { const b = await res.arrayBuffer(); onPart(1); return b; }
    const reader = res.body.getReader(), parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length;
      onPart(Math.min(got / total, 0.99)); // a gzipped response can deliver more bytes than its content-length
    }
    onPart(1);
    return new Blob(parts).arrayBuffer();
  }

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

  let meta, L, basemapUrl;
  try {
    const parts = [0, 0], weight = [0.45, 0.55]; // grid, basemap: roughly their share of the bytes
    const report = (i) => (f) => { parts[i] = f; progress(parts[0] * weight[0] + parts[1] * weight[1]); };
    progress(0);
    meta = await (await fetch("data/meta.json")).json();
    const [grid, jpg] = await Promise.all([fetchBytes("data/grid.bin", report(0)), fetchBytes("data/basemap.jpg", report(1))]);
    L = Darb.layers(grid, meta);
    basemapUrl = URL.createObjectURL(new Blob([jpg], { type: "image/jpeg" }));
  } catch (e) {
    $("loader").classList.add("failed");
    $("loadStep").textContent = t("loadFail");
    return;
  }

  const [[south, west], [north, east]] = meta.bounds;
  const d = meta.scene_date, sceneDate = `${d.slice(6)}/${d.slice(4, 6)}/${d.slice(0, 4)}`;

  const map = LF.map("map", { zoomSnap: 0.25, attributionControl: false, zoomControl: false,
    maxBounds: LF.latLngBounds(meta.bounds).pad(0.6), maxBoundsViscosity: 1 }); // slack so a route near the edge can sit above the sheet
  LF.control.zoom({ position: "topright" }).addTo(map);
  // Fit what matters into the part of the map that the top bar and the sheet leave visible.
  function fitVisible(bounds, opts = {}) {
    const wide = innerWidth >= 900, side = $("sheet").offsetWidth + 32, top = document.querySelector(".topbar").getBoundingClientRect().bottom + 12;
    const near = wide ? [side, 24] : [16, top], far = wide ? [24, 24] : [16, $("sheet").offsetHeight + 12];
    const rtl = wide && lang === "ar"; // on wide screens the panel sits on the reading side
    map.fitBounds(bounds, { paddingTopLeft: rtl ? [far[0], near[1]] : near, paddingBottomRight: rtl ? [near[0], far[1]] : far, ...opts });
  }
  fitVisible(meta.bounds);
  map.setMinZoom(map.getZoom() - 0.5);
  const basemap = LF.imageOverlay(basemapUrl, meta.bounds, { className: "basemap" }).addTo(map);
  let hazards = null;

  const toCell = (ll) => [Math.floor((north - ll.lat) / (north - south) * meta.rows),
                          Math.floor((ll.lng - west) / (east - west) * meta.cols)];
  const toLatLng = ([r, c]) => [north - (r + 0.5) * (north - south) / meta.rows,
                                west + (c + 0.5) * (east - west) / meta.cols];
  const inside = ([r, c]) => r >= 0 && c >= 0 && r < meta.rows && c < meta.cols;

  let vehicle = meta.vehicles[params.get("v")] ? params.get("v") : localStorage.getItem("darb-vehicle") || "suv";
  if (!meta.vehicles[vehicle]) vehicle = "suv";
  const maxQ = () => meta.vehicles[vehicle] * meta.slope_scale; // vehicle limit in grid units

  function drawHazards() {
    const max = maxQ(), cv = document.createElement("canvas");
    cv.width = meta.cols; cv.height = meta.rows;
    const ctx = cv.getContext("2d"), img = ctx.createImageData(meta.cols, meta.rows), px = img.data;
    for (let i = 0; i < L.slope.length; i++) {
      const f = L.flags[i], o = i * 4;
      const rgba = L.slope[i] > max ? [255, 69, 58, 200] : f & Darb.VEG ? [140, 192, 110, 190]
        : f & Darb.SABKHA ? [127, 176, 216, 72] : null;
      if (rgba) px.set(rgba, o);
    }
    ctx.putImageData(img, 0, 0);
    if (hazards) hazards.remove();
    hazards = LF.imageOverlay(cv.toDataURL(), meta.bounds, { className: "hazards" }).addTo(map);
  }

  // ---- Route drawing: smooth line, direction arrows, labelled waypoints ----
  // Display only: the smoothing moves the line by under half a cell; GPX, stats and drive mode use the raw path.
  function chaikin(pts, rounds = 3) {
    for (let k = 0; k < rounds; k++) {
      const out = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i], pts[i + 1]];
        out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      out.push(pts[pts.length - 1]);
      pts = out;
    }
    return pts;
  }
  const ARROW = `<svg width="14" height="14" viewBox="0 0 14 14"><path d="M3.5 2.5 L11.5 7 L3.5 11.5 Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
  function arrows(lls, group) {
    const P = lls.map((ll) => map.project(ll, 18)), dist = [0];
    for (let i = 1; i < P.length; i++) dist.push(dist[i - 1] + P[i].distanceTo(P[i - 1]));
    const total = dist[dist.length - 1], n = Math.max(2, Math.min(7, Math.round(result.b.length_km / 1.3)));
    for (let k = 1; k <= n; k++) {
      const target = total * k / (n + 1), at = (x) => Math.max(0, dist.findIndex((y) => y >= x));
      const i = at(target), i0 = at(target - total * 0.03), i1 = at(target + total * 0.03); // heading over a stretch, not one grid step
      const ang = Math.atan2(P[i1].y - P[i0].y, P[i1].x - P[i0].x) * 180 / Math.PI;
      LF.marker(lls[i], { interactive: false, keyboard: false, icon: LF.divIcon({ className: "arrow", iconSize: [14, 14],
        html: ARROW.replace("<svg", `<svg style="transform:rotate(${ang.toFixed(0)}deg)"`) }) }).addTo(group);
    }
  }
  function waypoint(ll, label, group) {
    LF.circleMarker(ll, { radius: 7, color: C.night, weight: 2.5, fillColor: C.ivory, fillOpacity: 1, interactive: false })
      .bindTooltip(label, { permanent: true, direction: lang === "ar" ? "left" : "right", offset: [lang === "ar" ? -10 : 10, 0], className: "wp" })
      .addTo(group);
  }
  function drawOn(layer) { // the route draws itself once, start to destination
    const el = layer.getElement();
    if (calm || !el || !el.getTotalLength) return;
    const len = el.getTotalLength();
    el.style.strokeDasharray = len; el.style.strokeDashoffset = len;
    el.getBoundingClientRect();
    el.style.transition = "stroke-dashoffset 1s cubic-bezier(.16,1,.3,1)";
    el.style.strokeDashoffset = 0;
    const clear = () => { el.style.strokeDasharray = ""; el.style.strokeDashoffset = ""; el.style.transition = ""; };
    el.addEventListener("transitionend", clear, { once: true });
    map.once("zoomstart", clear);
  }

  let start = null, end = null, result = null, view = "plan", animate = false;
  const marks = LF.layerGroup().addTo(map);

  function plan() {
    marks.clearLayers();
    result = null;
    if (start && end) {
      const { path } = Darb.route(Darb.costMap(L, meta, vehicle), meta.rows, meta.cols, start, end);
      const line = Darb.straight(start, end);
      result = { path, line, vehicle, a: Darb.stats(L, meta, line, vehicle), b: Darb.stats(L, meta, path, vehicle),
        start: toLatLng(start), end: toLatLng(end) };
      const smooth = chaikin(path.map(toLatLng));
      LF.polyline([toLatLng(start), toLatLng(end)], { color: C.straight, weight: 2.5, dashArray: "1 8", lineCap: "round", opacity: 0.95 }).addTo(marks);
      LF.polyline(smooth, { color: C.night, weight: 7, opacity: 0.45, interactive: false }).addTo(marks);
      const line2 = LF.polyline(smooth, { color: C.route, weight: 3.5, interactive: false }).addTo(marks);
      arrows(smooth, marks);
      result.layer = line2; result.bounds = LF.latLngBounds(smooth);
    }
    if (start) waypoint(toLatLng(start), t("wpStart"), marks);
    if (end) waypoint(toLatLng(end), t("wpEnd"), marks);
    render();
    if (animate && result) { // a new route: frame it, then let it draw itself
      fitVisible(result.bounds, { animate: false, maxZoom: 15 });
      drawOn(result.layer);
    }
    animate = false;
  }

  // ---- What the sheet shows: one view at a time, the steps above it ----
  function render() {
    const stage = !start ? 0 : !end ? 1 : 2;
    ["stStart", "stEnd", "stRoute"].forEach((id, i) => {
      $(id).className = i < stage || (i === 2 && drive) ? "done" : i === stage ? "now" : "";
    });
    const v = drive ? "vDrive" : view === "trip" && result ? "vTrip" : result ? "vRoute" : "vPick";
    ["vPick", "vRoute", "vDrive", "vTrip"].forEach((id) => ($(id).hidden = id !== v));
    if (v === "vPick") {
      $("title").textContent = t(stage ? "tEnd" : "tStart");
      if (!$("sub").dataset.note) $("sub").textContent = t(stage ? "sEnd" : "sStart");
      $("locate").hidden = !!stage; $("restart").hidden = !stage;
    }
    if (v === "vRoute") renderResult();
    if (v === "vDrive") renderDrive();
    document.querySelectorAll("#vehicles button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === vehicle));
    const trip = activeTrip();
    $("activeTrip").hidden = !trip;
    if (trip) $("activeText").textContent = t("filed", { t: uaeTime(trip.due_at) });
    $("tripBtn").hidden = !CHECKIN_API || !!trip;
  }
  const note = (k) => { $("sub").dataset.note = k; $("sub").textContent = t(k); };
  const clearNote = () => delete $("sub").dataset.note;

  function countUp(el, to, dec, suffix = "") { // numbers roll up once when a route appears
    if (calm) return (el.textContent = num(to, dec) + suffix);
    const t0 = performance.now();
    requestAnimationFrame(function f(now) {
      const p = Math.min(1, (now - t0) / 900);
      el.textContent = num(to * (1 - (1 - p) ** 3), dec) + suffix;
      if (p < 1) requestAnimationFrame(f);
    });
  }

  let shown = null; // the result last shown, so numbers only roll up for a new route
  function renderResult() {
    const { a, b } = result, safe = !b.cells_over_slope_limit, fresh = a.fresh_track_m2 - b.fresh_track_m2;
    $("rTitle").textContent = t(safe ? "tReady" : "tNoSafe");
    $("rSub").textContent = safe ? t("sReady", { t: uaeTime(Darb.sunset(Date.now(), ...LIWA)) }) : t("sNoSafe");
    const stats = [
      ["stDist", b.length_km, 1, t("km")],
      ["stSteep", b.max_slope_deg, 0, `<small>${t("limitOf", { n: deg(meta.vehicles[result.vehicle]) })}</small>`, "°"],
      ["stAvoid", Math.max(0, a.cells_over_slope_limit - b.cells_over_slope_limit), 0, ""],
      [fresh >= 0 ? "stFresh" : "stFreshMore", Math.abs(fresh), 0, t("m2")],
    ];
    $("stats").innerHTML = stats.map(([k, , , unit]) =>
      `<div><dt class="label">${t(k)}</dt><dd><span class="n" dir="ltr"></span>${unit.startsWith("<") || !unit ? unit : `<small>${unit}</small>`}</dd></div>`).join("");
    const fresh_ = shown !== result;
    $("stats").querySelectorAll(".n").forEach((el, i) => (fresh_ ? countUp(el, stats[i][1], stats[i][2], stats[i][4]) : (el.textContent = num(stats[i][1], stats[i][2]) + (stats[i][4] || ""))));
    shown = result;
    $("driveBtn").hidden = !safe;
    const pts = savedDrive();
    $("lastDrive").hidden = !pts.length;
    if (pts.length) $("lastDriveText").textContent = t("lastDrive", { km: trackKm(pts).toFixed(1), pct: onPct(pts) });

    const row = (k, x, y, better) => `<tr><td>${t(k)}</td><td>${x}</td><td class="${better ? "good" : ""}">${y}</td></tr>`;
    $("rows").innerHTML =
      row("rLength", `${a.length_km} ${t("km")}`, `${b.length_km} ${t("km")}`, false) +
      row("rSteepest", `${a.max_slope_deg}°`, `${b.max_slope_deg}°`, b.max_slope_deg < a.max_slope_deg) +
      row("rOver", a.cells_over_slope_limit, b.cells_over_slope_limit, b.cells_over_slope_limit < a.cells_over_slope_limit) +
      row("rSabkha", a.sabkha_cells, b.sabkha_cells, b.sabkha_cells < a.sabkha_cells) +
      row("rVeg", a.vegetated_cells, b.vegetated_cells, b.vegetated_cells < a.vegetated_cells) +
      row("rTracks", `${a.on_existing_tracks_pct}%`, `${b.on_existing_tracks_pct}%`, b.on_existing_tracks_pct > a.on_existing_tracks_pct) +
      row("rFresh", `${num(a.fresh_track_m2)} ${t("m2")}`, `${num(b.fresh_track_m2)} ${t("m2")}`, b.fresh_track_m2 < a.fresh_track_m2);
    if ($("details").open) drawChart();
  }
  const drawChart = () => result && drawProfile([
    { key: "straight", color: C.straight, dash: "2 3", pts: Darb.profile(L, meta, result.line) },
    { key: "darb", color: C.route, pts: Darb.profile(L, meta, result.path) },
  ], meta.vehicles[result.vehicle]);
  $("details").addEventListener("toggle", drawChart); // the chart needs the panel's width, so draw it when opened

  // ---- Slope profile: one axis (degrees) against distance, the vehicle limit as a reference line ----
  let chart = null;
  function drawProfile(series, limit) {
    const svg = $("profileSvg"), W = svg.clientWidth || 340, H = 140, m = { l: 28, r: 78, t: 10, b: 20 };
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const xMax = Math.max(...series.map((s) => s.pts[s.pts.length - 1].km)) || 1;
    const peak = Math.max(...series.flatMap((s) => s.pts.map((p) => p.deg)));
    const yMax = Math.ceil(Math.max(limit + 4, peak) / 10) * 10;
    const X = (km) => m.l + km / xMax * pw, Y = (deg) => m.t + ph - deg / yMax * ph;
    // Keep the steepest cell in every 3 px column: the peaks are what a driver needs to see.
    for (const s of series) {
      const bins = new Map();
      for (const p of s.pts) { const k = Math.round(X(p.km) / 3); if (!bins.has(k) || bins.get(k).deg < p.deg) bins.set(k, p); }
      s.bins = [...bins.values()];
    }
    let out = "";
    for (let y = 0; y <= yMax; y += 10)
      out += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(y)}" y2="${Y(y)}" stroke="rgb(239 232 222 / .08)"/><text x="${m.l - 6}" y="${Y(y) + 4}" text-anchor="end">${y}°</text>`;
    out += `<text x="${m.l}" y="${H - 4}">0</text><text x="${m.l + pw}" y="${H - 4}" text-anchor="end">${rtlRun(`${xMax.toFixed(1)} ${t("km")}`)}</text>`;
    out += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(limit)}" y2="${Y(limit)}" stroke="${C.ivory}" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="4 3"/>` +
      `<text x="${m.l + 4}" y="${Y(limit) - 5}" class="halo" style="fill:${C.ivory};font-weight:500">${rtlRun(t("limit", { n: deg(limit) }))}</text>`;
    const ends = [];
    for (const s of series) {
      out += `<polyline fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""} points="${s.bins.map((p) => `${X(p.km).toFixed(1)},${Y(p.deg).toFixed(1)}`).join(" ")}"/>`;
      ends.push({ y: Y(s.bins[s.bins.length - 1].deg), label: rtlRun(t(s.key)) });
    }
    // Direct labels in the right margin, level with each line's last point, nudged apart when they would overlap.
    if (Math.abs(ends[0].y - ends[1].y) < 13) {
      const mid = (ends[0].y + ends[1].y) / 2, up = ends[0].y < ends[1].y ? 0 : 1;
      ends[up].y = mid - 6.5; ends[1 - up].y = mid + 6.5;
    }
    for (const e of ends) out += `<text x="${m.l + pw + 6}" y="${e.y + 4}" style="fill:${C.ivory}">${e.label}</text>`;
    out += `<g id="cross" visibility="hidden"><line y1="${m.t}" y2="${m.t + ph}" stroke="${C.ivory}" stroke-opacity=".35"/>` +
      series.map((s) => `<circle r="4" fill="${s.color}" stroke="${C.solid}" stroke-width="2"/>`).join("") + "</g>";
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("aria-label", t("chartLabel", { n: limit, s: Math.round(Math.max(...series[0].pts.map((p) => p.deg))) }));
    svg.innerHTML = out;
    chart = { series, X, Y, xMax, m, pw, W };
  }

  function chartHover(ev) {
    if (!chart) return;
    const { series, X, Y, xMax, m, pw, W } = chart, box = $("profileSvg").getBoundingClientRect();
    const km = Math.max(0, Math.min(xMax, (ev.clientX - box.left - m.l) / pw * xMax));
    const near = series.map((s) => s.bins.reduce((best, p) => (Math.abs(p.km - km) < Math.abs(best.km - km) ? p : best)));
    const hit = near.map((p) => Math.abs(p.km - km) < xMax / 20);
    const cross = $("cross"), x = X(km);
    cross.setAttribute("visibility", "visible");
    cross.querySelector("line").setAttribute("x1", x); cross.querySelector("line").setAttribute("x2", x);
    cross.querySelectorAll("circle").forEach((c, i) => {
      c.setAttribute("cx", X(near[i].km)); c.setAttribute("cy", Y(near[i].deg)); c.setAttribute("visibility", hit[i] ? "visible" : "hidden");
    });
    const tip = $("tip");
    tip.hidden = false;
    tip.dir = lang === "ar" ? "rtl" : "ltr";
    tip.textContent = `${km.toFixed(1)} ${t("km")} · ` + series.map((s, i) => (hit[i] ? `${t(s.key)} ${Math.round(near[i].deg)}°` : null)).filter(Boolean).join(" · ");
    tip.style.left = `${Math.max(0, Math.min(x + 10, W - tip.offsetWidth))}px`;
  }
  $("profileSvg").addEventListener("pointermove", chartHover);
  $("profileSvg").addEventListener("pointerdown", chartHover);
  $("profileSvg").addEventListener("pointerleave", () => { $("tip").hidden = true; $("cross")?.setAttribute("visibility", "hidden"); });

  // ---- Drive mode: where am I, am I on the route, is the ground next to me too steep; records the drive ----
  const DRIVE_KEY = "darb-drive";
  const savedDrive = () => JSON.parse(localStorage.getItem(DRIVE_KEY) || "[]"); // [[lat, lon, ms, onRoute]]
  const onPct = (pts) => Math.round(100 * pts.filter((p) => p[3]).length / pts.length);
  let drive = null;
  const you = LF.layerGroup().addTo(map);
  const trackKm = (p) => p.reduce((s, q, i) => {
    if (!i) return 0;
    const a = p[i - 1], r = Math.PI / 180;
    const h = Math.sin((q[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(q[0] * r) * Math.sin((q[1] - a[1]) * r / 2) ** 2;
    return s + 12742 * Math.asin(Math.sqrt(h)); // haversine, Earth's diameter in km
  }, 0);

  function startDrive() {
    if (!navigator.geolocation) return;
    localStorage.setItem(DRIVE_KEY, "[]");
    drive = { pts: [], state: "wait", v: {} };
    drive.watch = navigator.geolocation.watchPosition(onFix, () => { if (drive) { drive.state = "noFix"; render(); } },
      { enableHighAccuracy: true, maximumAge: 5000 });
    navigator.wakeLock?.request("screen").then((w) => { if (drive) drive.wake = w; else w.release(); }).catch(() => {});
    render();
  }
  function stopDrive() {
    if (!drive) return;
    navigator.geolocation.clearWatch(drive.watch);
    drive.wake?.release().catch(() => {});
    drive = null;
    render();
  }
  function onFix(pos) {
    if (!drive) return;
    const { latitude: lat, longitude: lng, accuracy } = pos.coords, cell = toCell({ lat, lng });
    let state = "outside", v = {}, on = false;
    if (inside(cell) && result) {
      const max = maxQ(), [r0, c0] = cell;
      let steep = false;
      for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++)
        if (inside([r, c]) && L.slope[r * meta.cols + c] > max) steep = true;
      const off = Darb.distToPath(meta, result.path, cell);
      on = off <= OFF_ROUTE_M;
      state = steep ? "steep" : on ? "on" : "off";
      v = { m: Math.round(off / 10) * 10 };
    }
    if (accuracy <= 100) { // a coarse fix would draw a wandering track
      drive.pts.push([+lat.toFixed(6), +lng.toFixed(6), pos.timestamp, on]);
      localStorage.setItem(DRIVE_KEY, JSON.stringify(drive.pts)); // survives a reload or a closed tab
    }
    if ((state === "off" || state === "steep") && state !== drive.state) navigator.vibrate?.([200, 100, 200]);
    drive.state = state; drive.v = v;
    you.clearLayers();
    if (drive.pts.length > 1) LF.polyline(drive.pts.map((p) => [p[0], p[1]]), { color: C.ivory, weight: 2.5, opacity: 0.8, dashArray: "1 6", lineCap: "round" }).addTo(you);
    LF.circle([lat, lng], { radius: accuracy, weight: 0, fillColor: C.ivory, fillOpacity: 0.12 }).addTo(you);
    LF.circleMarker([lat, lng], { radius: 9, color: C.ivory, weight: 3, fillColor: C.route, fillOpacity: 1 }).addTo(you);
    if (inside(cell)) map.panTo([lat, lng]); // follow the driver
    render();
  }
  function renderDrive() {
    const s = $("driveStatus");
    s.dataset.state = drive.state;
    s.textContent = t("d_" + drive.state, drive.v);
    $("driveStats").textContent = drive.pts.length ? t("recorded", { km: trackKm(drive.pts).toFixed(2), pct: onPct(drive.pts) }) : "";
  }

  function downloadGpx(name, file, pts) { // pts: [lat, lon, ms?]
    const trk = pts.map(([la, lo, ms]) =>
      `<trkpt lat="${la.toFixed(6)}" lon="${lo.toFixed(6)}">${ms ? `<time>${new Date(ms).toISOString()}</time>` : ""}</trkpt>`).join("");
    const gpx = `<?xml version="1.0"?><gpx version="1.1" creator="Darb"><trk><name>${name}</name>` +
      `<desc>Planning aid, not for navigation.</desc><trkseg>${trk}</trkseg></trk></gpx>`;
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob([gpx], { type: "application/gpx+xml" })), download: file });
    a.click(); URL.revokeObjectURL(a.href);
  }

  // ---- Trip check-in: file the route with a return time; the service messages the driver, then the buddy ----
  const TRIP_KEY = "darb-trip";
  const activeTrip = () => JSON.parse(localStorage.getItem(TRIP_KEY) || "null");
  function dueDate() {
    const [h, m] = $("due").value.split(":").map(Number), due = new Date();
    due.setHours(h, m, 0, 0);
    if (due <= new Date()) due.setDate(due.getDate() + 1); // a time earlier than now means tomorrow
    return due;
  }
  function showSunset() {
    if (!$("due").value) return ($("sunset").textContent = "");
    const due = dueDate(), sun = Darb.sunset(due.getTime(), ...LIWA), late = due.getTime() > sun;
    $("sunset").className = late ? "fine warn" : "fine";
    $("sunset").textContent = t(late ? "afterDark" : "sunset", { t: uaeTime(sun) });
  }
  $("due").addEventListener("input", showSunset);

  $("vTrip").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    $("tripError").textContent = "";
    try {
      const res = await fetch(`${CHECKIN_API}/trips`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ driver: $("driver").value, buddy: $("buddy").value, due: dueDate().toISOString(),
          consent: $("consent").checked, vehicle: result.vehicle, start: result.start, end: result.end }) });
      const out = await res.json();
      if (!res.ok) return ($("tripError").textContent = out.error || t("fileFail"));
      localStorage.setItem(TRIP_KEY, JSON.stringify(out));
      view = "plan"; render();
    } catch (e) {
      $("tripError").textContent = t("offline");
    }
  });

  $("back").addEventListener("click", async () => {
    const trip = activeTrip();
    try {
      const res = await fetch(`${CHECKIN_API}/trips/${trip.id}/close`, { method: "POST",
        headers: { "content-type": "application/json" }, body: JSON.stringify({ token: trip.token }) });
      if (!res.ok && res.status !== 404) throw new Error(res.status);
      localStorage.removeItem(TRIP_KEY);
      render();
      $(result ? "rSub" : "sub").textContent = t("welcome");
    } catch (e) {
      $("activeText").textContent = t("closeOffline");
    }
  });

  // ---- Controls ----
  const sheet = $("sheet");
  const expand = (open) => { sheet.classList.toggle("collapsed", !open); $("handle").setAttribute("aria-expanded", open); };
  $("handle").addEventListener("click", () => expand(sheet.classList.contains("collapsed")));

  map.on("click", (ev) => {
    if (drive) return; // no accidental re-planning while driving
    const cell = toCell(ev.latlng);
    if (!inside(cell)) return;
    clearNote(); view = "plan";
    if (!start || end) { start = cell; end = null; } else { end = cell; animate = true; expand(true); }
    plan();
  });
  $("vehicles").addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-v]");
    if (!b) return;
    vehicle = b.dataset.v; localStorage.setItem("darb-vehicle", vehicle);
    drawHazards(); plan();
  });
  const reset = () => { stopDrive(); start = end = null; view = "plan"; clearNote(); plan(); };
  $("restart").addEventListener("click", reset);
  $("newRoute").addEventListener("click", reset);
  $("driveBtn").addEventListener("click", startDrive);
  $("stopDrive").addEventListener("click", stopDrive);
  $("tripBtn").addEventListener("click", () => { view = "trip"; render(); });
  $("tripBack").addEventListener("click", () => { view = "plan"; render(); });
  $("driveGpx").addEventListener("click", () => downloadGpx("My Darb drive", "darb-drive.gpx", savedDrive()));
  $("gpx").addEventListener("click", () => result &&
    downloadGpx(`Darb route (${result.vehicle})`, "darb-route.gpx", result.path.map(toLatLng)));
  $("lang").addEventListener("click", () => {
    lang = lang === "ar" ? "en" : "ar";
    localStorage.setItem("darb-lang", lang);
    applyLang();
    if ($("sub").dataset.note) note($("sub").dataset.note);
    $("credits").textContent = t("credits", { d: sceneDate });
    showSunset();
    plan(); // re-labels the waypoints and the sheet
  });
  $("locate").addEventListener("click", () => {
    if (!navigator.geolocation) return note("noGeo");
    note("locating");
    navigator.geolocation.getCurrentPosition((pos) => {
      const cell = toCell({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      if (!inside(cell)) return note("outside");
      clearNote(); start = cell; end = null;
      map.panTo(toLatLng(cell)); plan();
    }, () => note("geoFail"), { enableHighAccuracy: true, timeout: 15000 });
  });

  // A shared link (?s=lat,lon&e=lat,lon&v=suv), as sent to a buddy, reopens the same planned route.
  const pt = (k) => (params.get(k) || "").split(",").map(Number);
  if (params.has("s") && params.has("e")) {
    const s = toCell({ lat: pt("s")[0], lng: pt("s")[1] }), e = toCell({ lat: pt("e")[0], lng: pt("e")[1] });
    if (inside(s) && inside(e)) { start = s; end = e; }
  }
  $("credits").textContent = t("credits", { d: sceneDate });
  drawHazards();

  // Hide the loader once the satellite image is decoded, so the map appears whole; then draw the route.
  const img = basemap.getElement();
  if (img.decode) await img.decode().catch(() => {});
  $("loadDot").style.opacity = 1;
  // Let the wordmark finish rising (it lands about 0.9 s after the page opens), so a fast load never flashes it blurred.
  await new Promise((r) => setTimeout(r, calm ? 0 : Math.max(350, 1300 - performance.now())));
  $("loader").classList.add("done");
  setTimeout(() => $("loader").remove(), 600);
  animate = true;
  plan();
})();
