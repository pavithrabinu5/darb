// Darb route planner for the browser. Same cost model as darb.py (weights come from data/meta.json),
// same path cost as skimage's route_through_array(geometric=True): step = length * (cost_a + cost_b) / 2.
(function (root) {
  const SABKHA = 1, VEG = 2, TRACK = 4;

  function layers(buf, meta) {
    const n = meta.rows * meta.cols, b = new Uint8Array(buf);
    return { slope: b.subarray(0, n), flags: b.subarray(n, 2 * n), rows: meta.rows, cols: meta.cols };
  }

  function costMap(L, meta, vehicle) {
    const W = meta.weights, max = meta.vehicles[vehicle], k = meta.slope_scale;
    const cost = new Float64Array(L.slope.length);
    for (let i = 0; i < cost.length; i++) {
      const s = L.slope[i] / k, f = L.flags[i];
      let c = 1 + W.slope * (s / max) ** 2 + (f & SABKHA ? W.sabkha : 0) + (f & VEG ? W.veg : 0);
      if (f & TRACK) c *= W.track_factor;
      cost[i] = s > max ? W.nogo : c;
    }
    return cost;
  }

  // A* over the 8-connected grid; the heuristic (octile distance x cheapest cell) never overestimates.
  function route(cost, rows, cols, start, end) {
    let minC = Infinity;
    for (let i = 0; i < cost.length; i++) if (cost[i] < minC) minC = cost[i];
    const n = rows * cols, g = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1);
    const done = new Uint8Array(n), s = start[0] * cols + start[1], t = end[0] * cols + end[1];
    const er = end[0], ec = end[1], D2 = Math.SQRT2;
    const h = (i) => {
      const dr = Math.abs(((i / cols) | 0) - er), dc = Math.abs((i % cols) - ec);
      return minC * (Math.max(dr, dc) + (D2 - 1) * Math.min(dr, dc));
    };
    const heap = new Heap();
    g[s] = 0; heap.push(s, h(s));
    while (heap.size) {
      const i = heap.pop();
      if (done[i]) continue;
      if (i === t) break;
      done[i] = 1;
      const r = (i / cols) | 0, c = i % cols;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
        const j = rr * cols + cc;
        if (done[j]) continue;
        const ng = g[i] + (dr && dc ? D2 : 1) * (cost[i] + cost[j]) / 2;
        if (ng < g[j]) { g[j] = ng; prev[j] = i; heap.push(j, ng + h(j)); }
      }
    }
    const path = [];
    for (let i = t; i !== -1; i = prev[i]) path.push([(i / cols) | 0, i % cols]);
    return { path: path.reverse(), cost: g[t] };
  }

  function straight(a, b) { // Bresenham line, like skimage.draw.line
    const out = []; let [r, c] = a; const [r1, c1] = b;
    const dr = Math.abs(r1 - r), dc = Math.abs(c1 - c), sr = r < r1 ? 1 : -1, sc = c < c1 ? 1 : -1;
    let err = dc - dr;
    for (;;) {
      out.push([r, c]);
      if (r === r1 && c === c1) return out;
      const e2 = 2 * err;
      if (e2 > -dr) { err -= dr; c += sc; }
      if (e2 < dc) { err += dc; r += sr; }
    }
  }

  function stats(L, meta, path, vehicle) {
    const max = meta.vehicles[vehicle], k = meta.slope_scale;
    let len = 0, fresh = 0, maxS = 0, over = 0, veg = 0, sab = 0, trk = 0;
    path.forEach(([r, c], n) => {
      const i = r * L.cols + c, s = L.slope[i] / k, f = L.flags[i];
      const step = n ? Math.hypot(r - path[n - 1][0], c - path[n - 1][1]) * meta.cell_m : 0;
      len += step; if (!(f & TRACK)) fresh += step;
      maxS = Math.max(maxS, s); over += s > max; veg += !!(f & VEG); sab += !!(f & SABKHA); trk += !!(f & TRACK);
    });
    return { length_km: +(len / 1000).toFixed(2), max_slope_deg: +maxS.toFixed(1), cells_over_slope_limit: over,
      vegetated_cells: veg, sabkha_cells: sab, on_existing_tracks_pct: +(100 * trk / path.length).toFixed(1),
      fresh_track_m2: Math.round(fresh * TYRE_BAND_M) };
  }

  // shortcut: one 2.5 m band for a 4x4's two tyre tracks, a rough guide; measure real track widths to refine it.
  const TYRE_BAND_M = 2.5;

  // Slope under each cell of a path, against distance travelled: the data behind the profile chart.
  function profile(L, meta, path) {
    let km = 0;
    return path.map(([r, c], n) => {
      if (n) km += Math.hypot(r - path[n - 1][0], c - path[n - 1][1]) * meta.cell_m / 1000;
      return { km, deg: L.slope[r * L.cols + c] / meta.slope_scale };
    });
  }

  // Ground distance in metres from a cell to the closest cell of a path (columns are narrower than rows).
  function distToPath(meta, path, [r, c]) {
    let best = Infinity;
    for (const [pr, pc] of path) best = Math.min(best, Math.hypot(pr - r, (pc - c) * meta.lat_scale));
    return best * meta.cell_m;
  }

  // Sunset (ms since epoch) on the local day of `ms`, at lat/lon. NOAA's simplified solar equations, good to a few minutes.
  function sunset(ms, lat, lon) {
    const local = new Date(ms + lon / 15 * 36e5), y = local.getUTCFullYear();
    const day0 = Date.UTC(y, local.getUTCMonth(), local.getUTCDate());
    const g = 2 * Math.PI / 365 * ((day0 - Date.UTC(y, 0, 1)) / 864e5 + 0.5);
    const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
      + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const phi = lat * Math.PI / 180, rad = Math.PI / 180;
    const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(phi) * Math.cos(decl)) - Math.tan(phi) * Math.tan(decl)) / rad;
    return day0 + (720 - 4 * (lon - ha) - eqt) * 6e4;
  }

  class Heap { // binary min-heap of (index, priority)
    constructor() { this.i = []; this.p = []; }
    get size() { return this.i.length; }
    push(i, p) {
      const I = this.i, P = this.p; let n = I.length; I.push(i); P.push(p);
      while (n) { const u = (n - 1) >> 1; if (P[u] <= p) break; I[n] = I[u]; P[n] = P[u]; n = u; }
      I[n] = i; P[n] = p;
    }
    pop() {
      const I = this.i, P = this.p, top = I[0], li = I.pop(), lp = P.pop();
      if (I.length) {
        let n = 0; const m = I.length;
        for (;;) {
          let c = 2 * n + 1; if (c >= m) break;
          if (c + 1 < m && P[c + 1] < P[c]) c++;
          if (P[c] >= lp) break;
          I[n] = I[c]; P[n] = P[c]; n = c;
        }
        I[n] = li; P[n] = lp;
      }
      return top;
    }
  }

  const api = { layers, costMap, route, straight, stats, profile, distToPath, sunset, SABKHA, VEG, TRACK };
  if (typeof module !== "undefined") module.exports = api; else root.Darb = api;
})(this);
