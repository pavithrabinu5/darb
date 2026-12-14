// Trip check-in rules, kept free of I/O so they can be tested on their own.
// A trip moves: filed -> (due time passes) reminded -> (no check-in within grace) escalated; closed at any point stops it.

export const VEHICLES = ["suv", "pickup", "buggy"];
const AREA = { latMin: 22, latMax: 24.5, lonMin: 51, lonMax: 56 }; // Al Dhafra, loosely
const hhmm = (ms) => new Date(ms + 4 * 3600e3).toISOString().slice(11, 16); // UAE is UTC+4, no daylight saving

// Validate a new trip from the page (the public internet): return {trip} or {error}.
export function validateTrip(body, now) {
  const b = body || {};
  const due = Date.parse(b.due);
  if (!(due > now && due <= now + 24 * 3600e3)) return { error: "Return time must be within the next 24 hours." };
  const pt = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
    p[0] >= AREA.latMin && p[0] <= AREA.latMax && p[1] >= AREA.lonMin && p[1] <= AREA.lonMax;
  if (!pt(b.start) || !pt(b.end)) return { error: "Start and destination must be in Al Dhafra." };
  if (!VEHICLES.includes(b.vehicle)) return { error: "Unknown vehicle." };
  return { trip: { start: b.start, end: b.end, vehicle: b.vehicle, due_at: due } };
}

// The Worker POSTs to the address a browser gives it, so only real browser push services are accepted.
const PUSH_HOST = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
export function validateSub(body) {
  const { role, lang, sub } = body || {}, k = sub?.keys || {};
  let url;
  try { url = new URL(sub?.endpoint); } catch { return { error: "Bad subscription." }; }
  const key = (s, n) => typeof s === "string" && new RegExp(`^[\\w-]{${n}}=*$`).test(s); // base64url: 65 and 16 bytes
  if (!["driver", "buddy"].includes(role) || url.protocol !== "https:" || url.port || !PUSH_HOST.test(url.hostname) ||
    url.href.length > 1000 || !key(k.p256dh, 87) || !key(k.auth, 22)) return { error: "Bad subscription." };
  return { sub: { role, endpoint: url.href, p256dh: k.p256dh, auth: k.auth, lang: lang === "ar" ? "ar" : "en" } };
}

// The link the driver sends to the buddy. It carries the route itself, so the map still opens if the service is down.
export function tripLink(pageUrl, t) {
  const f = (p) => p.map((x) => x.toFixed(5)).join(",");
  return `${pageUrl}${pageUrl.includes("?") ? "&" : "?"}s=${f(t.start)}&e=${f(t.end)}&v=${t.vehicle}&trip=${t.id}`;
}

// One tick of the scheduler for one trip. Returns the new state, when to look again, and who to notify.
export function step(t, now, graceMin) {
  if (t.state === "filed" && now >= t.due_at) return { state: "reminded", next_at: now + graceMin * 60e3, notify: ["driver", "due"] };
  if (t.state === "reminded" && now >= t.next_at) return { state: "escalated", next_at: null, notify: ["buddy", "overdue"] };
  return null;
}

const WORDS = {
  en: {
    due: ["Are you back safe?", "You were due back at {t}. Open Darb and tap “I'm back safe”, or your buddy will be alerted."],
    overdue: ["Your driver has not checked in", "They were due back from the dunes at {t}. Call them now. Tap to see their route."],
    safe: ["Your driver is back safe", "They checked in. No need to act."],
    check: ["Check that your driver is back from the dunes", "They were due back at {t}. Open the link to see if they checked in. If not, call them. If you can't reach them, call 999 and share the route."],
  },
  ar: {
    due: ["هل عدت بأمان؟", "كان موعد عودتك {t}. افتح درب واضغط «عدت بأمان»، وإلا سننبّه رفيقك."],
    overdue: ["السائق لم يسجّل عودته", "كان موعد عودته من الكثبان {t}. اتصل به الآن. اضغط لعرض مساره."],
    safe: ["عاد السائق بأمان", "سجّل عودته. لا حاجة إلى أي إجراء."],
    check: ["تأكد من عودة السائق من الكثبان", "كان موعد عودته {t}. افتح الرابط لمعرفة ما إذا سجّل عودته. إن لم يفعل فاتصل به. وإن تعذّر الوصول إليه فاتصل بالرقم 999 وشارك المسار."],
  },
};
export function notice(kind, lang, t) {
  const [title, body] = WORDS[lang][kind];
  return { title, body: body.replace("{t}", hhmm(t.due_at)) };
}

// Calendar reminder for phones whose browser can't receive notifications (iPhone Safari).
export function calendar(t, lang, graceMin, link, now) {
  const { title, body } = notice("check", lang, t), at = t.due_at + graceMin * 60e3;
  const utc = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const esc = (s) => s.replace(/[\;,]/g, "\\$&").replace(/\n/g, "\\n");
  // Lines over 75 bytes must be folded; Arabic letters take 2 bytes each, so 36 characters always fit.
  const fold = (s) => [...s].reduce((o, c, i) => o + (i && i % 36 === 0 ? "\r\n " : "") + c, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Darb//Trip check-in//EN", "BEGIN:VEVENT", `UID:${t.id}@darb`,
    `DTSTAMP:${utc(now)}`, `DTSTART:${utc(at)}`, `DTEND:${utc(at + 15 * 60e3)}`, `SUMMARY:${esc(title)}`,
    `DESCRIPTION:${esc(body + "\n" + link)}`, `URL:${link}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`,
    "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].map(fold).join("\r\n");
}
