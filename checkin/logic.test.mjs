// Run: node checkin/logic.test.mjs
import assert from "assert";
import { validateTrip, validateSub, step, tripLink, notice, calendar } from "./logic.js";

const now = Date.parse("2026-12-12T10:00:00Z");
const good = { vehicle: "suv", due: new Date(now + 2 * 3600e3).toISOString(), start: [22.98, 53.79], end: [23.03, 53.74] };
const { trip } = validateTrip(good, now);
assert.ok(trip);
for (const [patch, why] of [[{ due: new Date(now - 60e3).toISOString() }, "past"], [{ due: "soon" }, "not a time"],
  [{ due: new Date(now + 25 * 3600e3).toISOString() }, "too far"], [{ start: [51.5, -0.1] }, "outside area"],
  [{ end: ["23", "53"] }, "not numbers"], [{ vehicle: "tank" }, "vehicle"]])
  assert.ok(validateTrip({ ...good, ...patch }, now).error, why);

let t = { ...trip, id: "abc", state: "filed", next_at: trip.due_at };
assert.strictEqual(step(t, trip.due_at - 1, 15), null, "nothing before due");
let r = step(t, trip.due_at, 15);
assert.deepStrictEqual([r.state, ...r.notify], ["reminded", "driver", "due"]);
t = { ...t, ...r };
assert.strictEqual(step(t, t.next_at - 1, 15), null, "grace period");
r = step(t, t.next_at, 15);
assert.deepStrictEqual([r.state, ...r.notify], ["escalated", "buddy", "overdue"]);
assert.strictEqual(step({ ...t, ...r }, t.due_at + 9e9, 15), null, "escalated is final");
assert.strictEqual(step({ ...t, state: "closed" }, t.due_at + 9e9, 15), null, "closed stops it");

assert.strictEqual(tripLink("https://x.test/darb/", t), "https://x.test/darb/?s=22.98000,53.79000&e=23.03000,53.74000&v=suv&trip=abc");
for (const lang of ["en", "ar"]) for (const kind of ["due", "overdue", "check"])
  assert.ok(notice(kind, lang, t).body.includes("16:00"), "due time shown in UAE time");

const sub = (endpoint, patch = {}) => ({ role: "buddy", lang: "ar", sub: { endpoint, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }, ...patch });
for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/x"])
  assert.strictEqual(validateSub(sub(ok)).sub.lang, "ar", ok);
for (const bad of ["http://fcm.googleapis.com/x", "https://evil.test/x", "https://fcm.googleapis.com.evil.test/x", "https://evilfcm.googleapis.com/x",
  "https://fcm.googleapis.com:8443/x", "https://127.0.0.1/x", "nope", undefined]) assert.ok(validateSub(sub(bad)).error, String(bad));
assert.ok(validateSub(sub("https://web.push.apple.com/x", { role: "admin" })).error);
assert.ok(validateSub(null).error);

const ics = calendar(t, "ar", 15, "https://x.test/?s=1,2", now);
assert.ok(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75), "lines folded to 75 bytes");
const flat = ics.replace(/\r\n /g, "");
assert.ok(flat.includes("DTSTART:20261212T121500Z"), "reminder at the return time plus grace");
assert.ok(flat.includes("URL:https://x.test/?s=1,2"));
console.log("ok: check-in logic");
