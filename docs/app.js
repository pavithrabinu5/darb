/* Darb map page: tap a start and an end, get a route that avoids no-go slopes, sabkha and vegetation. */
(async function () {
  const LF = window.L; // Leaflet; the name L is used below for the map layers
  const $ = (id) => document.getElementById(id);
  const hint = (t) => ($("hint").textContent = t);

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

  let meta, L;
  try {
    meta = await (await fetch("data/meta.json")).json();
    L = Darb.layers(await (await fetch("data/grid.bin")).arrayBuffer(), meta);
  } catch (e) {
    return hint("Could not load the map data. Open this page once with a connection so it can work offline.");
  }
  const [[south, west], [north, east]] = meta.bounds;
  const d = meta.scene_date;
  $("credits").textContent = `Imagery: Copernicus Sentinel-2, ${d.slice(6)}/${d.slice(4, 6)}/${d.slice(0, 4)}. ` +
    "Terrain: Copernicus DEM. Tracks: © OpenStreetMap contributors.";

  const map = LF.map("map", { zoomSnap: 0.25, maxBounds: meta.bounds, maxBoundsViscosity: 1, attributionControl: false });
  map.fitBounds(meta.bounds);
  map.setMinZoom(map.getZoom());
  LF.imageOverlay("data/basemap.jpg", meta.bounds).addTo(map);
  let hazards = null;

  const toCell = (ll) => [Math.floor((north - ll.lat) / (north - south) * meta.rows),
                          Math.floor((ll.lng - west) / (east - west) * meta.cols)];
  const toLatLng = ([r, c]) => [north - (r + 0.5) * (north - south) / meta.rows,
                                west + (c + 0.5) * (east - west) / meta.cols];
  const inside = ([r, c]) => r >= 0 && c >= 0 && r < meta.rows && c < meta.cols;

  function drawHazards() {
    const vehicle = $("vehicle").value, max = meta.vehicles[vehicle] * meta.slope_scale;
    const cv = document.createElement("canvas");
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
    if (start) LF.circleMarker(toLatLng(start), { radius: 8, color: "#fff", weight: 3, fillColor: "#1b1b1b", fillOpacity: 1 }).addTo(marks);
    if (!start) return hint("Tap the map to set your start, or start from your location.");
    if (!end) return hint("Now tap your destination.");
    LF.circleMarker(toLatLng(end), { radius: 8, color: "#fff", weight: 3, fillColor: "#1f3bff", fillOpacity: 1 }).addTo(marks);

    const vehicle = $("vehicle").value;
    const { path } = Darb.route(Darb.costMap(L, meta, vehicle), meta.rows, meta.cols, start, end);
    const line = Darb.straight(start, end);
    LF.polyline(line.map(toLatLng), { color: "#e8590c", weight: 3, dashArray: "8 7" }).addTo(marks);
    LF.polyline(path.map(toLatLng), { color: "#fff", weight: 7, opacity: 0.9 }).addTo(marks);
    LF.polyline(path.map(toLatLng), { color: "#1f3bff", weight: 4 }).addTo(marks);
    const a = Darb.stats(L, meta, line, vehicle), b = Darb.stats(L, meta, path, vehicle);
    result = { path, vehicle };

    const row = (label, x, y, better) =>
      `<tr><td>${label}</td><td>${x}</td><td class="${better ? "good" : ""}">${y}</td></tr>`;
    $("rows").innerHTML =
      row("Length", `${a.length_km} km`, `${b.length_km} km`, false) +
      row("Steepest slope", `${a.max_slope_deg}°`, `${b.max_slope_deg}°`, b.max_slope_deg < a.max_slope_deg) +
      row("Too-steep cells", a.cells_over_slope_limit, b.cells_over_slope_limit, b.cells_over_slope_limit < a.cells_over_slope_limit) +
      row("Sabkha cells", a.sabkha_cells, b.sabkha_cells, b.sabkha_cells < a.sabkha_cells) +
      row("Vegetation cells", a.vegetated_cells, b.vegetated_cells, b.vegetated_cells < a.vegetated_cells) +
      row("On existing tracks", `${a.on_existing_tracks_pct}%`, `${b.on_existing_tracks_pct}%`, b.on_existing_tracks_pct > a.on_existing_tracks_pct);
    $("result").hidden = false;
    $("gpx").disabled = false;
    hint(b.cells_over_slope_limit ? "No route avoids every steep slope here. Try another destination or vehicle."
      : "Route ready. Tap the map again to plan a new one.");
  }

  map.on("click", (ev) => {
    const cell = toCell(ev.latlng);
    if (!inside(cell)) return;
    if (!start || end) { start = cell; end = null; result = null; $("result").hidden = true; $("gpx").disabled = true; }
    else end = cell;
    plan();
  });

  $("vehicle").addEventListener("change", () => { drawHazards(); plan(); });

  $("clear").addEventListener("click", () => {
    start = end = result = null; $("result").hidden = true; $("gpx").disabled = true; plan();
  });

  $("locate").addEventListener("click", () => {
    if (!navigator.geolocation) return hint("This browser cannot share your location.");
    hint("Finding your location…");
    navigator.geolocation.getCurrentPosition((pos) => {
      const cell = toCell({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      if (!inside(cell)) return hint("You are outside the mapped area (Tal Moreeb). Tap the map to set a start.");
      start = cell; end = null; result = null; $("result").hidden = true; $("gpx").disabled = true;
      map.panTo(toLatLng(cell)); plan();
    }, () => hint("Location not available. Tap the map to set a start."), { enableHighAccuracy: true, timeout: 15000 });
  });

  $("gpx").addEventListener("click", () => {
    if (!result) return;
    const pts = result.path.map(toLatLng).map(([la, lo]) => `<trkpt lat="${la.toFixed(6)}" lon="${lo.toFixed(6)}"/>`).join("");
    const gpx = `<?xml version="1.0"?><gpx version="1.1" creator="Darb"><trk><name>Darb route (${result.vehicle})</name>` +
      `<desc>Planning aid, not for navigation.</desc><trkseg>${pts}</trkseg></trk></gpx>`;
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob([gpx], { type: "application/gpx+xml" })), download: "darb-route.gpx" });
    a.click(); URL.revokeObjectURL(a.href);
  });

  drawHazards();
  plan();
})();
