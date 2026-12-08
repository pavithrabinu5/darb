// Trip check-in rules, kept free of I/O so they can be tested on their own.
// A trip moves: filed -> (due time passes) reminded -> (no reply within grace) escalated; closed at any point stops it.

export const VEHICLES = ["suv", "pickup", "buggy"];
const AREA = { latMin: 22, latMax: 24.5, lonMin: 51, lonMax: 56 }; // Al Dhafra, loosely

// Accepts +971..., 00971... or a UAE mobile like 050 123 4567. Returns +E.164 or null.
export function normPhone(raw) {
  let p = String(raw || "").replace(/[\s()-]/g, "");
  if (p.startsWith("00")) p = "+" + p.slice(2);
  else if (/^05\d{8}$/.test(p)) p = "+971" + p.slice(1);
  return /^\+\d{8,15}$/.test(p) ? p : null;
}

export const mask = (p) => "•••" + p.slice(-4);
const hhmm = (ms) => new Date(ms + 4 * 3600e3).toISOString().slice(11, 16); // UAE is UTC+4, no daylight saving

// Validate a new trip from the page (the public internet): return {trip} or {error}.
export function validateTrip(body, now) {
  const b = body || {};
  if (b.consent !== true) return { error: "Both numbers are stored only with your consent." };
  const driver = normPhone(b.driver), buddy = normPhone(b.buddy);
  if (!driver || !buddy) return { error: "Enter both WhatsApp numbers, for example +971 50 123 4567." };
  if (driver === buddy) return { error: "Your buddy needs a different number from yours." };
  const due = Date.parse(b.due);
  if (!(due > now && due <= now + 24 * 3600e3)) return { error: "Return time must be within the next 24 hours." };
  const pt = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
    p[0] >= AREA.latMin && p[0] <= AREA.latMax && p[1] >= AREA.lonMin && p[1] <= AREA.lonMax;
  if (!pt(b.start) || !pt(b.end)) return { error: "Start and destination must be in Al Dhafra." };
  if (!VEHICLES.includes(b.vehicle)) return { error: "Unknown vehicle." };
  return { trip: { driver, buddy, start: b.start.map(Number), end: b.end.map(Number), vehicle: b.vehicle, due_at: due } };
}

// Link that reopens the same planned route on the map page (the planner is deterministic).
export function routeLink(pageUrl, t) {
  const f = (p) => p.map((x) => x.toFixed(5)).join(",");
  return `${pageUrl}?s=${f(t.start)}&e=${f(t.end)}&v=${t.vehicle}`;
}
const gmaps = (p) => `https://maps.google.com/?q=${p[0].toFixed(5)},${p[1].toFixed(5)}`;

export function filedMessages(t, pageUrl) {
  return [
    { to: t.driver, body: `Darb: trip filed. You're due back by ${hhmm(t.due_at)} (UAE time). Reply OK when you're back safe. ` +
      `If we don't hear from you, we'll alert your buddy (${mask(t.buddy)}).` },
    { to: t.buddy, body: `Darb: ${mask(t.driver)} named you as their safety buddy for a dune drive near Tal Moreeb, ` +
      `due back by ${hhmm(t.due_at)} (UAE time). You'll only hear from us again if they don't check in. ` +
      `Planned route: ${routeLink(pageUrl, t)}` },
  ];
}

// One tick of the scheduler for one trip. Returns the new state, when to look again, and messages to send.
export function step(t, now, graceMin, pageUrl) {
  const grace = graceMin * 60e3;
  if (t.state === "filed" && now >= t.due_at) {
    return { state: "reminded", next_at: now + grace, messages: [{ to: t.driver, body:
      `Darb: you were due back at ${hhmm(t.due_at)}. Reply OK if you're safe. ` +
      `If we don't hear from you in ${graceMin} minutes, we'll alert your buddy.` }] };
  }
  if (t.state === "reminded" && now >= t.next_at) {
    return { state: "escalated", next_at: null, messages: [{ to: t.buddy, body:
      `Darb ALERT: ${mask(t.driver)} has not checked in. They were due back at ${hhmm(t.due_at)} (UAE time) ` +
      `and have not replied for ${graceMin} minutes. Try calling them now. If you can't reach them, call 999 ` +
      `and share their planned route: ${routeLink(pageUrl, t)} Start: ${gmaps(t.start)} Destination: ${gmaps(t.end)}` }] };
  }
  return null;
}

export function closeMessages(t) {
  const out = [{ to: t.driver, body: "Darb: welcome back. Your trip is closed." }];
  if (t.state === "escalated") out.push({ to: t.buddy, body: `Darb: ${mask(t.driver)} has checked in safe. No need to act.` });
  return out;
}
