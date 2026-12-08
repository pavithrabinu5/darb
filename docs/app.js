/* Darb map page: tap a start and an end, get a route that avoids no-go slopes, sabkha and vegetation. */
(async function () {
  const LF = window.L; // Leaflet; the name L is used below for the map layers
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  // Trip check-in service (checkin/worker.js). Empty hides the trip form; ?api= overrides it for testing.
  const CHECKIN_API = params.get("api") || "";
  const OFF_ROUTE_M = 60; // two grid cells: further than this from the planned line counts as off route
  const LIWA = [23.0, 53.79];

  // ---- Words, in English and Arabic ----
  const T = {
    en: {
      tagline: "Safer, lower-impact dune routes · Tal Moreeb, Liwa", vehicle: "Vehicle",
      suv: "SUV (22°)", pickup: "Pickup (20°)", buggy: "Buggy (28°)",
      loading: "Loading terrain and imagery", loadingPct: "Loading terrain and imagery · {p}%", building: "Building the map",
      loadFail: "Could not load the map data. Open this page once with a connection so it can work offline.",
      setStart: "Tap the map to set your start, or start from your location.", setEnd: "Now tap your destination.",
      noSafe: "No route avoids every steep slope here. Try another destination or vehicle.",
      ready: "Route ready. Tap the map again to plan a new one.",
      locating: "Finding your location…", noGeo: "This browser cannot share your location.",
      outside: "You are outside the mapped area (Tal Moreeb). Tap the map to set a start.",
      geoFail: "Location not available. Tap the map to set a start.", welcome: "Welcome back. Your trip is closed.",
      fSteep: "too-steep cells avoided", fVeg: "vegetation cells avoided", fLess: "m² less fresh tyre track", fMore: "m² more fresh tyre track",
      sunToday: "Sunset today at {t}. Plan to be off the dunes before dark.",
      profileTitle: "Slope along the route", darb: "Darb", straight: "Straight line", limit: "Limit {n}°", km: "km",
      chartLabel: "Slope along each route. Darb stays under the {n}° limit; the straight line reaches {s}°.",
      rLength: "Length", rSteepest: "Steepest slope", rOver: "Too-steep cells", rSabkha: "Sabkha cells",
      rVeg: "Vegetation cells", rTracks: "On existing tracks", rFresh: "Fresh tyre track (est.)",
      drive: "Drive this route", locate: "Start from my location", gpx: "Download GPX", clear: "Clear", stopDrive: "Stop",
      driveTitle: "My drive", driveGpx: "Download my drive (GPX)",
      recorded: "Recorded {km} km · {pct}% within 60 m of the Darb route",
      d_wait: "Waiting for GPS…", d_noFix: "No GPS fix yet. Keep the phone where it can see the sky.",
      d_outside: "Outside the mapped area", d_on: "On route", d_off: "Off route by {m} m", d_steep: "Too-steep ground next to you",
      tripTitle: "Trip check-in",
      tripWhat: "If you don't check in by your return time, Darb messages you on WhatsApp, then sends your buddy this route.",
      backBy: "Back by", yourNumber: "Your WhatsApp number", buddyNumber: "Buddy's WhatsApp number",
      consent: "We both agree that Darb keeps these two numbers until 48 hours after the trip, only to send these messages.",
      startTrip: "Start trip", back: "I'm back safe",
      sunset: "Sunset that day is at {t}.", afterDark: "Your return time is after sunset ({t}). Dune driving after dark is much riskier.",
      filed: "Trip filed. If you haven't checked in by {t}, Darb messages you on WhatsApp, then alerts your buddy.",
      fileFail: "Could not file the trip.", offline: "No connection. File your trip before you leave signal.",
      closeOffline: "No connection yet. You can also reply OK to Darb on WhatsApp.",
      lgSlope: "Too steep for this vehicle", lgSabkha: "Sabkha (soft ground)", lgVeg: "Vegetation", lgRoute: "Darb route",
      disclaimer: "A planning aid, not for navigation. 30 m terrain data misses small slip faces: drive with an experienced group.",
      credits: "Imagery: Copernicus Sentinel-2, {d}. Terrain: Copernicus DEM. Tracks: © OpenStreetMap contributors.",
      switchLang: "Switch language",
    },
    ar: {
      tagline: "مسارات أكثر أمانًا وأقل أثرًا في الكثبان · تل مرعب، ليوا", vehicle: "المركبة",
      suv: "دفع رباعي (22°)", pickup: "بيك أب (20°)", buggy: "باجي (28°)",
      loading: "جارٍ تحميل التضاريس وصور الأقمار الصناعية", loadingPct: "جارٍ تحميل التضاريس وصور الأقمار الصناعية · {p}%",
      building: "جارٍ تجهيز الخريطة",
      loadFail: "تعذّر تحميل بيانات الخريطة. افتح هذه الصفحة مرة واحدة مع اتصال بالإنترنت لتعمل بعدها دون اتصال.",
      setStart: "اضغط على الخريطة لتحديد نقطة البداية، أو ابدأ من موقعك.", setEnd: "الآن اضغط على وجهتك.",
      noSafe: "لا يوجد مسار يتجنب كل المنحدرات الشديدة هنا. جرّب وجهة أو مركبة أخرى.",
      ready: "المسار جاهز. اضغط على الخريطة مرة أخرى لتخطيط مسار جديد.",
      locating: "جارٍ تحديد موقعك…", noGeo: "هذا المتصفح لا يستطيع مشاركة موقعك.",
      outside: "أنت خارج المنطقة المغطاة (تل مرعب). اضغط على الخريطة لتحديد نقطة البداية.",
      geoFail: "الموقع غير متاح. اضغط على الخريطة لتحديد نقطة البداية.", welcome: "أهلًا بعودتك. أُغلقت رحلتك.",
      fSteep: "خلايا شديدة الانحدار تم تجنّبها", fVeg: "خلايا نباتية تم تجنّبها", fLess: "م² أقل من آثار الإطارات الجديدة",
      fMore: "م² أكثر من آثار الإطارات الجديدة",
      sunToday: "غروب الشمس اليوم الساعة {t}. خطّط لمغادرة الكثبان قبل حلول الظلام.",
      profileTitle: "الانحدار على طول المسار", darb: "درب", straight: "خط مستقيم", limit: "الحد {n}°", km: "كم",
      chartLabel: "الانحدار على طول كل مسار. يبقى درب تحت حد {n}°، بينما يصل الخط المستقيم إلى {s}°.",
      rLength: "الطول", rSteepest: "أشد انحدار", rOver: "خلايا شديدة الانحدار", rSabkha: "خلايا سبخة",
      rVeg: "خلايا نباتية", rTracks: "على مسارات قائمة", rFresh: "آثار إطارات جديدة (تقديري)",
      drive: "قُد على هذا المسار", locate: "ابدأ من موقعي", gpx: "تنزيل GPX", clear: "مسح", stopDrive: "إيقاف",
      driveTitle: "رحلتي", driveGpx: "تنزيل رحلتي (GPX)",
      recorded: "تم تسجيل {km} كم · {pct}% ضمن 60 م من مسار درب",
      d_wait: "بانتظار إشارة GPS…", d_noFix: "لا توجد إشارة GPS بعد. ضع الهاتف حيث يرى السماء.",
      d_outside: "خارج المنطقة المغطاة", d_on: "على المسار", d_off: "خارج المسار بمسافة {m} م", d_steep: "أرض شديدة الانحدار بجانبك",
      tripTitle: "تسجيل الرحلة",
      tripWhat: "إذا لم تسجّل عودتك بحلول الموعد، يراسلك درب عبر واتساب، ثم يرسل هذا المسار إلى رفيقك.",
      backBy: "العودة بحلول", yourNumber: "رقم واتساب الخاص بك", buddyNumber: "رقم واتساب رفيقك",
      consent: "نوافق نحن الاثنين على أن يحتفظ درب بهذين الرقمين حتى 48 ساعة بعد الرحلة، فقط لإرسال هذه الرسائل.",
      startTrip: "ابدأ الرحلة", back: "عدت بأمان",
      sunset: "غروب الشمس في ذلك اليوم الساعة {t}.",
      afterDark: "موعد عودتك بعد غروب الشمس ({t}). القيادة في الكثبان بعد الظلام أخطر بكثير.",
      filed: "تم تسجيل الرحلة. إذا لم تسجّل عودتك بحلول {t}، يراسلك درب عبر واتساب ثم ينبّه رفيقك.",
      fileFail: "تعذّر تسجيل الرحلة.", offline: "لا يوجد اتصال. سجّل رحلتك قبل أن تفقد الإشارة.",
      closeOffline: "لا يوجد اتصال بعد. يمكنك أيضًا الرد بكلمة OK على درب في واتساب.",
      lgSlope: "شديد الانحدار لهذه المركبة", lgSabkha: "سبخة (أرض رخوة)", lgVeg: "غطاء نباتي", lgRoute: "مسار درب",
      disclaimer: "أداة للتخطيط وليست للملاحة. بيانات التضاريس بدقة 30 م لا تُظهر المنحدرات الصغيرة: قُد مع مجموعة ذات خبرة.",
      credits: "الصور: Copernicus Sentinel-2، {d}. التضاريس: Copernicus DEM. المسارات: © مساهمو OpenStreetMap.",
      switchLang: "تغيير اللغة",
    },
  };
  let lang = params.get("lang") || localStorage.getItem("darb-lang") || (navigator.language || "").slice(0, 2);
  if (!T[lang]) lang = "en";
  const t = (k, v = {}) => T[lang][k].replace(/\{(\w+)\}/g, (_, n) => v[n]);
  let hintArgs = null; // last hint, so a language switch can re-say it
  const hint = (k, v) => { hintArgs = [k, v]; $("hint").textContent = t(k, v); };
  const num = (x) => Math.round(x).toLocaleString("en");
  const rtlRun = (s) => (lang === "ar" ? `\u202B${s}\u202C` : s); // Arabic text inside the left-to-right chart
  const uaeTime = (ms) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" });

  function applyLang() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
    $("lang").textContent = lang === "ar" ? "English" : "عربي";
    $("lang").lang = lang === "ar" ? "en" : "ar";
    $("lang").setAttribute("aria-label", t("switchLang"));
    if (hintArgs) hint(...hintArgs);
  }
  applyLang();

  // ---- Loader: real progress, drawn as the route in the mark ----
  function progress(p) {
    $("loadRoute").style.strokeDashoffset = 1 - p;
    $("loadBar").style.width = `${p * 100}%`;
    $("loadStep").textContent = p < 1 ? t("loadingPct", { p: Math.round(p * 100) }) : t("building");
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
    return hint("loadFail");
  }

  const [[south, west], [north, east]] = meta.bounds;
  const d = meta.scene_date, sceneDate = `${d.slice(6)}/${d.slice(4, 6)}/${d.slice(0, 4)}`;

  const map = LF.map("map", { zoomSnap: 0.25, maxBounds: meta.bounds, maxBoundsViscosity: 1, attributionControl: false });
  map.fitBounds(meta.bounds);
  map.setMinZoom(map.getZoom());
  const basemap = LF.imageOverlay(basemapUrl, meta.bounds).addTo(map);
  let hazards = null;

  const toCell = (ll) => [Math.floor((north - ll.lat) / (north - south) * meta.rows),
                          Math.floor((ll.lng - west) / (east - west) * meta.cols)];
  const toLatLng = ([r, c]) => [north - (r + 0.5) * (north - south) / meta.rows,
                                west + (c + 0.5) * (east - west) / meta.cols];
  const inside = ([r, c]) => r >= 0 && c >= 0 && r < meta.rows && c < meta.cols;
  const maxQ = () => meta.vehicles[$("vehicle").value] * meta.slope_scale; // vehicle limit in grid units

  function drawHazards() {
    const max = maxQ(), cv = document.createElement("canvas");
    cv.width = meta.cols; cv.height = meta.rows;
    const ctx = cv.getContext("2d"), img = ctx.createImageData(meta.cols, meta.rows), px = img.data;
    for (let i = 0; i < L.slope.length; i++) {
      const f = L.flags[i], o = i * 4;
      const rgba = L.slope[i] > max ? [214, 39, 40, 210] : f & Darb.VEG ? [43, 154, 62, 200]
        : f & Darb.SABKHA ? [143, 188, 217, 120] : null;
      if (rgba) px.set(rgba, o);
    }
    ctx.putImageData(img, 0, 0);
    if (hazards) hazards.remove();
    hazards = LF.imageOverlay(cv.toDataURL(), meta.bounds, { className: "hazards" }).addTo(map);
  }

  let start = null, end = null, result = null;
  const marks = LF.layerGroup().addTo(map);

  function plan() {
    marks.clearLayers();
    $("result").hidden = !end; $("gpx").disabled = !end;
    if (start) LF.circleMarker(toLatLng(start), { radius: 8, color: "#fff", weight: 3, fillColor: "#17130e", fillOpacity: 1 }).addTo(marks);
    if (!start) { result = null; renderDrive(); showTrip(); return hint("setStart"); }
    if (!end) { result = null; renderDrive(); showTrip(); return hint("setEnd"); }
    LF.circleMarker(toLatLng(end), { radius: 8, color: "#fff", weight: 3, fillColor: "#1f3bff", fillOpacity: 1 }).addTo(marks);

    const vehicle = $("vehicle").value;
    const { path } = Darb.route(Darb.costMap(L, meta, vehicle), meta.rows, meta.cols, start, end);
    const line = Darb.straight(start, end);
    LF.polyline(line.map(toLatLng), { color: "#e8590c", weight: 3, dashArray: "8 7" }).addTo(marks);
    LF.polyline(path.map(toLatLng), { color: "#fff", weight: 7, opacity: 0.9 }).addTo(marks);
    LF.polyline(path.map(toLatLng), { color: "#1f3bff", weight: 4 }).addTo(marks);
    const a = Darb.stats(L, meta, line, vehicle), b = Darb.stats(L, meta, path, vehicle);
    result = { path, line, vehicle, a, b, start: toLatLng(start), end: toLatLng(end) };
    renderResult();
    hint(b.cells_over_slope_limit ? "noSafe" : "ready");
    renderDrive();
    showTrip();
  }

  function renderResult() {
    const { a, b, vehicle } = result;
    const fig = (n, label) => `<div><b>${num(n)}</b><span>${label}</span></div>`;
    const fresh = a.fresh_track_m2 - b.fresh_track_m2;
    $("figures").innerHTML = fig(Math.max(0, a.cells_over_slope_limit - b.cells_over_slope_limit), t("fSteep")) +
      fig(Math.max(0, a.vegetated_cells - b.vegetated_cells), t("fVeg")) +
      fig(Math.abs(fresh), fresh >= 0 ? t("fLess") : t("fMore"));
    $("sunNote").textContent = t("sunToday", { t: uaeTime(Darb.sunset(Date.now(), ...LIWA)) });

    const row = (k, x, y, better) => `<tr><td>${t(k)}</td><td>${x}</td><td class="${better ? "good" : ""}">${y}</td></tr>`;
    $("rows").innerHTML =
      row("rLength", `${a.length_km} ${t("km")}`, `${b.length_km} ${t("km")}`, false) +
      row("rSteepest", `${a.max_slope_deg}°`, `${b.max_slope_deg}°`, b.max_slope_deg < a.max_slope_deg) +
      row("rOver", a.cells_over_slope_limit, b.cells_over_slope_limit, b.cells_over_slope_limit < a.cells_over_slope_limit) +
      row("rSabkha", a.sabkha_cells, b.sabkha_cells, b.sabkha_cells < a.sabkha_cells) +
      row("rVeg", a.vegetated_cells, b.vegetated_cells, b.vegetated_cells < a.vegetated_cells) +
      row("rTracks", `${a.on_existing_tracks_pct}%`, `${b.on_existing_tracks_pct}%`, b.on_existing_tracks_pct > a.on_existing_tracks_pct) +
      row("rFresh", `${num(a.fresh_track_m2)} m²`, `${num(b.fresh_track_m2)} m²`, b.fresh_track_m2 < a.fresh_track_m2);
    drawProfile([
      { key: "straight", color: "#e8590c", pts: Darb.profile(L, meta, result.line) },
      { key: "darb", color: "#1f3bff", pts: Darb.profile(L, meta, result.path) },
    ], meta.vehicles[vehicle]);
  }

  // ---- Slope profile: one axis (degrees) against distance, the vehicle limit as a reference line ----
  let chart = null;
  function drawProfile(series, limit) {
    const svg = $("profileSvg"), W = svg.clientWidth || 340, H = 132, m = { l: 28, r: 78, t: 10, b: 20 };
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
      out += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(y)}" y2="${Y(y)}" stroke="#ece4d6"/><text x="${m.l - 6}" y="${Y(y) + 4}" text-anchor="end">${y}°</text>`;
    out += `<text x="${m.l}" y="${H - 4}">0</text><text x="${m.l + pw}" y="${H - 4}" text-anchor="end">${rtlRun(`${xMax.toFixed(1)} ${t("km")}`)}</text>`;
    out += `<line x1="${m.l}" x2="${m.l + pw}" y1="${Y(limit)}" y2="${Y(limit)}" stroke="#17130e" stroke-width="1.5" stroke-dasharray="4 3"/>` +
      `<text x="${m.l + 4}" y="${Y(limit) - 5}" class="halo" style="fill:#17130e;font-weight:600">${rtlRun(t("limit", { n: limit }))}</text>`;
    const ends = [];
    for (const s of series) {
      out += `<polyline fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" points="${s.bins.map((p) => `${X(p.km).toFixed(1)},${Y(p.deg).toFixed(1)}`).join(" ")}"/>`;
      const last = s.bins[s.bins.length - 1];
      ends.push({ y: Y(last.deg), label: rtlRun(t(s.key)) });
    }
    // Direct labels in the right margin, level with each line's last point, nudged apart when they would overlap.
    if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 13) {
      const mid = (ends[0].y + ends[1].y) / 2, up = ends[0].y < ends[1].y ? 0 : 1;
      ends[up].y = mid - 6.5; ends[1 - up].y = mid + 6.5;
    }
    for (const e of ends) out += `<text x="${m.l + pw + 6}" y="${e.y + 4}" style="fill:#17130e">${e.label}</text>`;
    out += `<g id="cross" visibility="hidden"><line y1="${m.t}" y2="${m.t + ph}" stroke="#17130e" stroke-opacity=".35"/>` +
      series.map((s) => `<circle r="4" fill="${s.color}" stroke="#fffcf6" stroke-width="2"/>`).join("") + "</g>";
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("aria-label", t("chartLabel", { n: limit, s: Math.round(Math.max(...series[0].pts.map((p) => p.deg))) }));
    svg.innerHTML = out;
    chart = { series, X, Y, xMax, m, pw, W };
  }

  function chartHover(ev) {
    if (!chart) return;
    const { series, X, Y, xMax, m, pw, W } = chart, svg = $("profileSvg"), box = svg.getBoundingClientRect();
    const km = Math.max(0, Math.min(xMax, (ev.clientX - box.left - m.l) / pw * xMax));
    const near = series.map((s) => s.bins.reduce((best, p) => (Math.abs(p.km - km) < Math.abs(best.km - km) ? p : best)));
    const cross = $("cross"), x = X(km);
    cross.setAttribute("visibility", "visible");
    cross.querySelector("line").setAttribute("x1", x); cross.querySelector("line").setAttribute("x2", x);
    cross.querySelectorAll("circle").forEach((c, i) => {
      const p = near[i], on = Math.abs(p.km - km) < xMax / 20;
      c.setAttribute("cx", X(p.km)); c.setAttribute("cy", Y(p.deg)); c.setAttribute("visibility", on ? "visible" : "hidden");
    });
    const tip = $("tip");
    tip.hidden = false;
    tip.dir = lang === "ar" ? "rtl" : "ltr";
    tip.textContent = `${km.toFixed(1)} ${t("km")} · ` +
      series.map((s, i) => (Math.abs(near[i].km - km) < xMax / 20 ? `${t(s.key)} ${Math.round(near[i].deg)}°` : null)).filter(Boolean).join(" · ");
    tip.style.left = `${Math.max(0, Math.min(x + 10, W - tip.offsetWidth))}px`;
  }
  $("profileSvg").addEventListener("pointermove", chartHover);
  $("profileSvg").addEventListener("pointerdown", chartHover);
  $("profileSvg").addEventListener("pointerleave", () => { $("tip").hidden = true; $("cross")?.setAttribute("visibility", "hidden"); });

  // ---- Drive mode: where am I, am I on the route, is the ground next to me too steep; records the drive ----
  const DRIVE_KEY = "darb-drive";
  const savedDrive = () => JSON.parse(localStorage.getItem(DRIVE_KEY) || "[]"); // [[lat, lon, ms, onRoute]]
  let drive = null;
  const you = LF.layerGroup().addTo(map);
  const trackKm = (p) => p.reduce((s, q, i) => {
    if (!i) return 0;
    const a = p[i - 1], r = Math.PI / 180;
    const h = Math.sin((q[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(q[0] * r) * Math.sin((q[1] - a[1]) * r / 2) ** 2;
    return s + 12742 * Math.asin(Math.sqrt(h)); // haversine, Earth's diameter in km
  }, 0);

  function startDrive() {
    if (!navigator.geolocation) return hint("noGeo");
    localStorage.setItem(DRIVE_KEY, "[]");
    drive = { pts: [], state: "wait", v: {} };
    drive.watch = navigator.geolocation.watchPosition(onFix, () => { if (drive) { drive.state = "noFix"; renderDrive(); } },
      { enableHighAccuracy: true, maximumAge: 5000 });
    navigator.wakeLock?.request("screen").then((w) => { if (drive) drive.wake = w; else w.release(); }).catch(() => {});
    renderDrive();
  }

  function stopDrive() {
    if (!drive) return;
    navigator.geolocation.clearWatch(drive.watch);
    drive.wake?.release().catch(() => {});
    drive = null;
    renderDrive();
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
    if (drive.pts.length > 1) LF.polyline(drive.pts.map((p) => [p[0], p[1]]), { color: "#17130e", weight: 3, opacity: 0.8 }).addTo(you);
    LF.circle([lat, lng], { radius: accuracy, weight: 0, fillColor: "#1f3bff", fillOpacity: 0.12 }).addTo(you);
    LF.circleMarker([lat, lng], { radius: 9, color: "#fff", weight: 3, fillColor: "#1f3bff", fillOpacity: 1 }).addTo(you);
    if (inside(cell)) map.panTo([lat, lng]); // follow the driver
    renderDrive();
  }

  function renderDrive() {
    const pts = drive ? drive.pts : savedDrive();
    $("banner").hidden = !drive;
    document.body.classList.toggle("driving", !!drive);
    map.invalidateSize();
    if (drive) { $("banner").dataset.state = drive.state; $("bannerText").textContent = t("d_" + drive.state, drive.v); }
    $("driveBtn").hidden = !!drive || !result || !!result.b.cells_over_slope_limit;
    $("drive").hidden = !pts.length;
    $("driveGpx").disabled = !!drive;
    if (pts.length) $("driveStats").textContent = t("recorded", {
      km: trackKm(pts).toFixed(2), pct: Math.round(100 * pts.filter((p) => p[3]).length / pts.length) });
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
  function showTrip() {
    const trip = activeTrip();
    $("active").hidden = !trip;
    if (trip) $("activeText").textContent = t("filed", { t: uaeTime(trip.due_at) });
    $("trip").hidden = !!trip || !CHECKIN_API || !result;
  }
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

  $("trip").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    $("tripError").textContent = "";
    try {
      const res = await fetch(`${CHECKIN_API}/trips`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ driver: $("driver").value, buddy: $("buddy").value, due: dueDate().toISOString(),
          consent: $("consent").checked, vehicle: result.vehicle, start: result.start, end: result.end }) });
      const out = await res.json();
      if (!res.ok) return ($("tripError").textContent = out.error || t("fileFail"));
      localStorage.setItem(TRIP_KEY, JSON.stringify(out));
      showTrip();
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
      showTrip();
      hint("welcome");
    } catch (e) {
      $("activeText").textContent = t("closeOffline");
    }
  });

  // ---- Controls ----
  map.on("click", (ev) => {
    if (drive) return; // no accidental re-planning while driving
    const cell = toCell(ev.latlng);
    if (!inside(cell)) return;
    if (!start || end) { start = cell; end = null; } else end = cell;
    plan();
  });
  $("vehicle").addEventListener("change", () => { drawHazards(); plan(); });
  $("clear").addEventListener("click", () => { stopDrive(); start = end = null; plan(); });
  $("driveBtn").addEventListener("click", startDrive);
  $("stopDrive").addEventListener("click", stopDrive);
  $("driveGpx").addEventListener("click", () => downloadGpx("My Darb drive", "darb-drive.gpx", savedDrive()));
  $("gpx").addEventListener("click", () => result &&
    downloadGpx(`Darb route (${result.vehicle})`, "darb-route.gpx", result.path.map(toLatLng)));
  $("lang").addEventListener("click", () => {
    lang = lang === "ar" ? "en" : "ar";
    localStorage.setItem("darb-lang", lang);
    applyLang();
    $("credits").textContent = t("credits", { d: sceneDate });
    if (result) renderResult();
    renderDrive(); showTrip(); showSunset();
  });

  $("locate").addEventListener("click", () => {
    if (!navigator.geolocation) return hint("noGeo");
    hint("locating");
    navigator.geolocation.getCurrentPosition((pos) => {
      const cell = toCell({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      if (!inside(cell)) return hint("outside");
      start = cell; end = null;
      map.panTo(toLatLng(cell)); plan();
    }, () => hint("geoFail"), { enableHighAccuracy: true, timeout: 15000 });
  });

  // A shared link (?s=lat,lon&e=lat,lon&v=suv), as sent to a buddy, reopens the same planned route.
  const pt = (k) => (params.get(k) || "").split(",").map(Number);
  if (params.has("s") && params.has("e")) {
    const s = toCell({ lat: pt("s")[0], lng: pt("s")[1] }), e = toCell({ lat: pt("e")[0], lng: pt("e")[1] });
    if (meta.vehicles[params.get("v")]) $("vehicle").value = params.get("v");
    if (inside(s) && inside(e)) { start = s; end = e; }
  }
  $("credits").textContent = t("credits", { d: sceneDate });
  drawHazards();

  // Hide the loader once the satellite image is decoded, so the map appears whole; then lay out the panel.
  const img = basemap.getElement();
  if (img.decode) await img.decode().catch(() => {});
  $("loadDot").style.opacity = 1;
  $("loader").classList.add("done");
  setTimeout(() => $("loader").remove(), 400);
  plan();
})();
