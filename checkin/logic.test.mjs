// Run: node checkin/logic.test.mjs
import assert from "assert";
import { normPhone, validateTrip, step, closeMessages, filedMessages } from "./logic.js";

const PAGE = "https://example.test/darb/";
const now = Date.parse("2026-12-12T10:00:00Z");

assert.strictEqual(normPhone("050 123 4567"), "+971501234567");
assert.strictEqual(normPhone("00971501234567"), "+971501234567");
assert.strictEqual(normPhone("12345"), null);

const good = { consent: true, driver: "0501234567", buddy: "+971559876543", vehicle: "suv",
  due: new Date(now + 2 * 3600e3).toISOString(), start: [22.98, 53.79], end: [23.03, 53.74] };
const { trip } = validateTrip(good, now);
assert.ok(trip && trip.driver === "+971501234567");
for (const [patch, why] of [[{ consent: false }, "consent"], [{ buddy: "0501234567" }, "same number"],
  [{ due: new Date(now - 60e3).toISOString() }, "past"], [{ due: new Date(now + 25 * 3600e3).toISOString() }, "too far"],
  [{ start: [51.5, -0.1] }, "outside area"], [{ vehicle: "tank" }, "vehicle"]])
  assert.ok(validateTrip({ ...good, ...patch }, now).error, why);

let t = { ...trip, state: "filed", next_at: trip.due_at };
assert.strictEqual(step(t, trip.due_at - 1, 15, PAGE), null, "nothing before due");
let r = step(t, trip.due_at, 15, PAGE);
assert.strictEqual(r.state, "reminded"); assert.strictEqual(r.messages[0].to, trip.driver);
t = { ...t, ...r };
assert.strictEqual(step(t, t.next_at - 1, 15, PAGE), null, "grace period");
r = step(t, t.next_at, 15, PAGE);
assert.strictEqual(r.state, "escalated"); assert.strictEqual(r.messages[0].to, trip.buddy);
assert.ok(r.messages[0].body.includes("?s=22.98000,53.79000&e=23.03000,53.74000&v=suv"));
t = { ...t, ...r };
assert.strictEqual(step(t, t.due_at + 9e9, 15, PAGE), null, "escalated is final");
assert.strictEqual(closeMessages(t).length, 2, "buddy told when driver checks in after an alert");
assert.ok(filedMessages(trip, PAGE)[0].body.includes("16:00"), "due time shown in UAE time");
console.log("ok: check-in logic");
