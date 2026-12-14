// Darb trip check-in: a Cloudflare Worker with a D1 database and a one-minute cron.
//   POST /trips                   file a trip from the map page -> {id, token, due_at, link}
//   GET  /trips/:id               trip status, for the buddy's page
//   GET  /trips/:id/reminder.ics  calendar reminder, for phones that can't receive notifications
//   POST /trips/:id/watch         notify this browser about the trip (as the driver, needs the token)
//   POST /trips/:id/close         "I'm back safe" (needs the token)
//   GET  /key                     public key browsers need to subscribe to notifications
//   cron                          reminds overdue drivers, then alerts their buddy
// The driver sends the link to the buddy from their own WhatsApp, so no phone number ever reaches this service.
// Without VAPID_PRIVATE set, notifications are logged instead of sent (local testing).
import { generateRequestDetails } from "web-push";
import { validateTrip, validateSub, tripLink, step, notice, calendar } from "./logic.js";

const MAX_SUBS = 10; // per trip
const CONTACT = "https://github.com/pavithrabinu5/darb"; // push services require an https contact for the sender

export default {
  async fetch(req, env, ctx) {
    const cors = { "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN, "Access-Control-Allow-Headers": "content-type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Cache-Control": "no-store" };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, "content-type": "application/json" } });
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    const url = new URL(req.url), now = Date.now(), get = req.method === "GET";
    const [, id, action = ""] = url.pathname.match(/^\/trips\/([0-9a-f-]{36})(?:\/([\w.]+))?$/) || [];

    if (get && url.pathname === "/key") return json({ key: env.VAPID_PUBLIC || "" });
    if (get && id && ["", "reminder.ics"].includes(action)) {
      const t = await getTrip(env, id);
      if (!t) return json({ error: "Trip not found." }, 404);
      if (!action) return json({ state: t.state, due_at: t.due_at, start: t.start, end: t.end, vehicle: t.vehicle });
      const lang = url.searchParams.get("lang") === "ar" ? "ar" : "en";
      return new Response(calendar(t, lang, Number(env.GRACE_MIN), tripLink(env.PAGE_URL, t), now),
        { headers: { ...cors, "content-type": "text/calendar; charset=utf-8", "content-disposition": 'inline; filename="darb.ics"' } });
    }
    if (req.method !== "POST") return json({ error: "Not found" }, 404);

    let body;
    try { body = await req.json(); } catch { return json({ error: "Expected JSON." }, 400); }

    if (url.pathname === "/trips") {
      // shortcut: no rate limit; a trip only writes one row and can't message anyone. Add one if the table gets flooded.
      const { trip, error } = validateTrip(body, now);
      if (error) return json({ error }, 400);
      const t = { ...trip, id: crypto.randomUUID() }, token = crypto.randomUUID();
      await env.DB.prepare(`INSERT INTO trips (id, token, start_lat, start_lon, end_lat, end_lon, vehicle, due_at, state, next_at, created_at)
          VALUES (?,?,?,?,?,?,?,?, 'filed', ?, ?)`)
        .bind(t.id, token, ...t.start, ...t.end, t.vehicle, t.due_at, t.due_at, now).run();
      return json({ id: t.id, token, due_at: t.due_at, link: tripLink(env.PAGE_URL, t) });
    }

    const t = id && (await getTrip(env, id));
    if (!t) return json({ error: "Trip not found." }, 404);
    const isDriver = body?.token === t.token;

    if (action === "watch") {
      const { sub, error } = validateSub(body);
      if (error) return json({ error }, 400);
      if (sub.role === "driver" && !isDriver) return json({ error: "Not your trip." }, 403);
      const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM subs WHERE trip_id = ?").bind(id).first("n");
      if (n >= MAX_SUBS) return json({ error: "Too many people are watching this trip." }, 429);
      await env.DB.prepare("INSERT OR REPLACE INTO subs (trip_id, role, endpoint, p256dh, auth, lang) VALUES (?,?,?,?,?,?)")
        .bind(id, sub.role, sub.endpoint, sub.p256dh, sub.auth, sub.lang).run();
      return json({ watching: true });
    }
    if (action === "close") {
      if (!isDriver) return json({ error: "Not your trip." }, 403);
      const { meta } = await env.DB.prepare("UPDATE trips SET state = 'closed', next_at = NULL WHERE id = ? AND state != 'closed'").bind(id).run();
      if (meta.changes) ctx.waitUntil(notify(env, t, "buddy", "safe")); // the driver's phone needn't wait for this
      return json({ closed: true });
    }
    return json({ error: "Not found" }, 404);
  },

  async scheduled(_event, env) {
    const now = Date.now();
    const { results } = await env.DB.prepare(
      "SELECT * FROM trips WHERE state IN ('filed','reminded') AND next_at <= ?").bind(now).all();
    for (const row of results) {
      const t = fromRow(row), r = step(t, now, Number(env.GRACE_MIN));
      if (!r) continue;
      // Save first, so a failed send is never repeated every minute. No change means the driver just checked in.
      const { meta } = await env.DB.prepare("UPDATE trips SET state = ?, next_at = ? WHERE id = ? AND state = ?")
        .bind(r.state, r.next_at, t.id, t.state).run();
      if (meta.changes) await notify(env, t, ...r.notify);
    }
    // Trips are kept only until 48 hours after they were due.
    const old = now - 48 * 3600e3;
    await env.DB.batch([
      env.DB.prepare("DELETE FROM subs WHERE trip_id IN (SELECT id FROM trips WHERE due_at < ?)").bind(old),
      env.DB.prepare("DELETE FROM trips WHERE due_at < ?").bind(old),
    ]);
  },
};

async function getTrip(env, id) {
  const row = await env.DB.prepare("SELECT * FROM trips WHERE id = ?").bind(id).first();
  return row && fromRow(row);
}

const fromRow = (r) => ({ ...r, start: [r.start_lat, r.start_lon], end: [r.end_lat, r.end_lon] });

async function notify(env, t, role, kind) {
  const { results } = await env.DB.prepare("SELECT * FROM subs WHERE trip_id = ? AND role = ?").bind(t.id, role).all();
  for (const s of results) {
    const message = JSON.stringify({ ...notice(kind, s.lang, t), tag: t.id, url: role === "buddy" ? tripLink(env.PAGE_URL, t) : env.PAGE_URL });
    if (!env.VAPID_PRIVATE) { console.log(`[dry run] to ${role}: ${message}`); continue; }
    try { // one bad subscription must not stop the others
      const r = generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, message,
        { TTL: 6 * 3600, urgency: "high", vapidDetails: { subject: CONTACT, publicKey: env.VAPID_PUBLIC, privateKey: env.VAPID_PRIVATE } });
      const { "Content-Length": _, ...headers } = r.headers;
      const res = await fetch(r.endpoint, { method: "POST", headers, body: r.body });
      console.log(`push ${kind} to ${role}: ${res.status}`);
      if (!res.ok) console.error("push failed", res.status, await res.text());
    } catch (e) { console.error("push failed", e); }
  }
}
