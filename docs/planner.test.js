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
