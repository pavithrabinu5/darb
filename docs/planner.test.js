// Parity check: the browser planner must find a route as cheap as darb.py's on the real Moreeb data.
// Run: node docs/planner.test.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const D = require("./planner.js");
const dir = path.join(__dirname, "data");
const meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json")));
const L = D.layers(fs.readFileSync(path.join(dir, "grid.bin")).buffer.slice(0), meta);
const ref = meta.reference;

const t0 = Date.now();
const { path: p, cost } = D.route(D.costMap(L, meta, ref.vehicle), meta.rows, meta.cols, ref.start, ref.end);
const ms = Date.now() - t0;
assert.deepStrictEqual(p[0], ref.start); assert.deepStrictEqual(p[p.length - 1], ref.end);
assert.ok(Math.abs(cost - ref.cost) / ref.cost < 1e-6, `cost ${cost} vs python ${ref.cost}`);
const s = D.stats(L, meta, p, ref.vehicle);
assert.strictEqual(s.cells_over_slope_limit, 0, JSON.stringify(s));
console.log("ok", { cost: +cost.toFixed(2), python: +ref.cost.toFixed(2), ms, ...s });

// Sunset at Liwa on 8 Dec 2026 is about 17:36 UAE time (13:36 UTC); the simplified formula must land within 5 minutes.
const ss = new Date(D.sunset(Date.UTC(2026, 11, 8, 6), 23.0, 53.79));
const ssMin = ss.getUTCHours() * 60 + ss.getUTCMinutes();
assert.ok(Math.abs(ssMin - (13 * 60 + 36)) <= 5, `sunset ${ss.toISOString()}`);
// Profile ends at the route's length; a point on the route is 0 m from it; a fresh-track estimate is reported.
const pr = D.profile(L, meta, p);
assert.ok(Math.abs(pr[pr.length - 1].km - s.length_km) < 0.01 && pr.every((x) => x.deg <= meta.vehicles.suv));
assert.strictEqual(D.distToPath(meta, p, p[10]), 0);
assert.ok(s.fresh_track_m2 > 0);
console.log("ok sunset", ss.toISOString().slice(11, 16), "UTC; fresh track", s.fresh_track_m2, "m2");
