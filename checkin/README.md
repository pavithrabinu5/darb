# Darb trip check-in

The driver files their route and return time from the map page. Deep in the dunes there is usually no signal, so **silence is the trigger**:

1. **Filed:** the driver and their buddy each get a WhatsApp message. The buddy's message has a link that reopens the planned route.
2. **Return time passes, no check-in:** the driver gets a WhatsApp reminder: "Reply OK if you're safe."
3. **No reply within 15 minutes:** the buddy gets an alert. It has the planned route, the start and the destination, and tells them to call 999 if they can't reach the driver.
4. **Driver checks in** (replies OK on WhatsApp or taps "I'm back safe"): the trip closes. If the buddy was alerted, they're told the driver is safe.

Phone numbers are stored only with consent, and are deleted 48 hours after the trip was due.

## How it's built

- [`worker.js`](worker.js): Cloudflare Worker with a D1 database and a cron that runs every minute.
- [`logic.js`](logic.js): the rules (validation, when to remind and when to alert, message text). It does no I/O and is tested by `node checkin/logic.test.mjs`.
- WhatsApp goes through Twilio. Incoming replies are accepted only with a valid Twilio signature.

## Try it locally (no accounts needed)

Messages are printed instead of sent while `TWILIO_SID` is not set.

```bash
cd checkin && npm install
npx wrangler d1 execute darb-checkin --local --file schema.sql
npx wrangler dev --port 8787 --test-scheduled --var ALLOWED_ORIGIN:http://localhost:8765 --var GRACE_MIN:0 --var PAGE_URL:http://localhost:8765/
# in another terminal: python3 -m http.server 8765 --directory docs
# open http://localhost:8765/?api=http://localhost:8787 , plan a route, file a trip
curl "localhost:8787/__scheduled?cron=*+*+*+*+*"     # one cron tick; run it after the return time
```

## Go live (about 20 minutes)

You need a free Cloudflare account and a free Twilio account.

1. **Twilio WhatsApp test sender.** In the Twilio console, open All products → Messaging → Send a WhatsApp message. It shows the sender number and join code (for a new trial account: `join twilio-trial` to +1 737 221 2163); put that number in `TWILIO_FROM` in `wrangler.toml`. Each tester sends the join message from WhatsApp **on the day of the trip**. It only reaches numbers that joined, and free-form messages only within 24 hours of a person's last message to it. A trial account reaches only one verified number at a time, so in a trial test only one of driver and buddy gets messages; sends to the other fail and are logged.
2. **Deploy the Worker:**
   ```bash
   cd checkin && npm install
   npx wrangler login
   npx wrangler d1 create darb-checkin          # copy the database_id it prints into wrangler.toml
   npx wrangler d1 execute darb-checkin --remote --file schema.sql
   npx wrangler secret put TWILIO_SID           # Account SID from the Twilio console
   npx wrangler secret put TWILIO_TOKEN         # Auth token from the Twilio console
   npx wrangler deploy                          # prints https://darb-checkin.<your-subdomain>.workers.dev
   ```
3. **Point Twilio at it.** In the sandbox settings, set "When a message comes in" to `https://darb-checkin.<your-subdomain>.workers.dev/twilio` (POST).
4. **Turn the form on.** In [`../docs/app.js`](../docs/app.js), set `CHECKIN_API` to the Worker URL, bump `VERSION` in [`../docs/sw.js`](../docs/sw.js), and push.

Never commit the Twilio SID or token. They live only in Cloudflare secrets.
