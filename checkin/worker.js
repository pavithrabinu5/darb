// Darb trip check-in: a Cloudflare Worker with a D1 database and a one-minute cron.
//   POST /trips              file a trip from the map page -> {id, token}
//   POST /trips/:id/close    "I'm back" from the map page (needs the token)
//   POST /twilio             incoming WhatsApp reply; "OK" closes the sender's open trip
//   cron                     reminds overdue drivers, then alerts their buddy
// Without TWILIO_SID set, messages are logged instead of sent (local testing).
import { validateTrip, filedMessages, step, closeMessages } from "./logic.js";

export default {
  async fetch(req, env) {
    const cors = { "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN, "Access-Control-Allow-Headers": "content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS" };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, "content-type": "application/json" } });
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return json({ error: "Not found" }, 404);
    const url = new URL(req.url), now = Date.now();

    if (url.pathname === "/twilio") return twilioReply(req, env, url, now);

    let body;
    try { body = await req.json(); } catch { return json({ error: "Expected JSON." }, 400); }

    if (url.pathname === "/trips") {
      // shortcut: no rate limit; the Twilio WhatsApp sandbox only reaches numbers that joined it.
      // Add a per-number daily limit before moving to a production WhatsApp sender.
      const { trip, error } = validateTrip(body, now);
      if (error) return json({ error }, 400);
      const id = crypto.randomUUID(), token = crypto.randomUUID();
      // A new trip replaces any open one for the same driver.
      await env.DB.prepare("UPDATE trips SET state = 'closed', next_at = NULL WHERE driver = ? AND state != 'closed'")
        .bind(trip.driver).run();
      await env.DB.prepare(`INSERT INTO trips (id, token, driver, buddy, start_lat, start_lon, end_lat, end_lon, vehicle,
          due_at, state, next_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?, 'filed', ?, ?)`)
        .bind(id, token, trip.driver, trip.buddy, ...trip.start, ...trip.end, trip.vehicle, trip.due_at, trip.due_at, now).run();
      await sendAll(env, filedMessages(trip, env.PAGE_URL));
      return json({ id, token, due_at: trip.due_at });
    }

    const m = url.pathname.match(/^\/trips\/([0-9a-f-]{36})\/close$/);
    if (m) {
      const t = await getTrip(env, "id = ? AND token = ?", m[1], String(body.token || ""));
      if (!t) return json({ error: "Trip not found." }, 404);
      await close(env, t);
      return json({ closed: true });
    }
    return json({ error: "Not found" }, 404);
  },

  async scheduled(_event, env) {
    const now = Date.now(), grace = Number(env.GRACE_MIN || 15);
    const { results } = await env.DB.prepare(
      "SELECT * FROM trips WHERE state IN ('filed','reminded') AND next_at <= ?").bind(now).all();
    for (const row of results) {
      const t = fromRow(row), r = step(t, now, grace, env.PAGE_URL);
      if (!r) continue;
      // Save first, so a failed send is never repeated every minute.
      await env.DB.prepare("UPDATE trips SET state = ?, next_at = ? WHERE id = ? AND state = ?")
        .bind(r.state, r.next_at, t.id, t.state).run();
      await sendAll(env, r.messages);
    }
    // Phone numbers are kept only until 48 hours after the trip was due.
    await env.DB.prepare("DELETE FROM trips WHERE due_at < ?").bind(now - 48 * 3600e3).run();
  },
};

async function twilioReply(req, env, url, now) {
  const form = await req.formData(), params = Object.fromEntries(form);
  if (env.TWILIO_TOKEN && !(await validTwilioSignature(env.TWILIO_TOKEN, url.href, params, req.headers.get("X-Twilio-Signature")))) {
    return new Response("Forbidden", { status: 403 });
  }
  const from = String(params.From || "").replace(/^whatsapp:/, "");
  const text = String(params.Body || "").trim().toLowerCase();
  let reply = "Darb: reply OK to close your trip when you're back safe.";
  if (/^(ok|okay|back|safe|done|تم|بخير)\b/.test(text)) {
    const t = await getTrip(env, "driver = ? AND state != 'closed' AND due_at > ?", from, now - 48 * 3600e3);
    if (t) { await close(env, t); reply = ""; } else reply = "Darb: you have no open trip.";
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?><Response>${reply ? `<Message>${reply}</Message>` : ""}</Response>`;
  return new Response(xml, { headers: { "content-type": "text/xml" } });
}

async function close(env, t) {
  await env.DB.prepare("UPDATE trips SET state = 'closed', next_at = NULL WHERE id = ?").bind(t.id).run();
  if (t.state !== "closed") await sendAll(env, closeMessages(t));
}

async function getTrip(env, where, ...args) {
  const row = await env.DB.prepare(`SELECT * FROM trips WHERE ${where} ORDER BY created_at DESC LIMIT 1`).bind(...args).first();
  return row && fromRow(row);
}

const fromRow = (r) => ({ ...r, start: [r.start_lat, r.start_lon], end: [r.end_lat, r.end_lon] });

async function sendAll(env, messages) {
  for (const { to, body } of messages) {
    if (!env.TWILIO_SID) { console.log(`[dry run] WhatsApp to ${to}: ${body}`); continue; }
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_SID}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + btoa(`${env.TWILIO_SID}:${env.TWILIO_TOKEN}`),
        "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ From: env.TWILIO_FROM, To: `whatsapp:${to}`, Body: body }),
    });
    if (!res.ok) console.error("Twilio send failed", res.status, await res.text());
  }
}

// Twilio signs each webhook: base64(HMAC-SHA1(auth token, full URL + every param name and value, sorted by name)).
async function validTwilioSignature(token, href, params, signature) {
  if (!signature) return false;
  const data = href + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(token), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
  const expected = new TextEncoder().encode(btoa(String.fromCharCode(...mac)));
  const given = new TextEncoder().encode(signature);
  return expected.length === given.length && crypto.subtle.timingSafeEqual(expected, given);
}
