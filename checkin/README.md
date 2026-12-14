# Darb trip check-in

The driver files their route and return time from the map page. Deep in the dunes there is usually no signal, so **silence is the trigger**:

1. **Filed:** the driver taps "Send to buddy on WhatsApp". Their own WhatsApp opens with the message and trip link ready to send.
2. **The buddy opens the link:** it shows the route, the return time and the trip's status. One tap turns on alerts.
3. **Return time passes, no check-in:** the driver gets a notification asking if they're safe.
4. **No check-in for 15 more minutes:** the buddy gets an alert. Their page shows the start, the destination and a button to call 999.
5. **Driver taps "I'm back safe":** the trip closes and the buddy is told.

## What it stores

The route, vehicle, return time and, for people who turn on alerts, the address their browser gives for notifications. No names and no phone numbers: the WhatsApp message goes from the driver's phone, not from Darb. Anyone with the link can see the trip, and only the driver's phone can close it. Everything is deleted 48 hours after the trip was due.

## Limits

- **iPhone:** Safari only allows notifications for pages added to the home screen. An iPhone buddy gets a calendar reminder for 15 minutes after the return time instead. An iPhone driver gets no reminder, only the question on the page when they open it.
- **The buddy needs signal** for alerts to arrive.
- The driver needs signal when they file the trip and when they check in.

## How it's built

- [`worker.js`](worker.js): Cloudflare Worker with a D1 database and a cron that runs every minute.
- [`logic.js`](logic.js): the rules (validation, when to remind and when to alert, message text). It does no I/O and is tested by `node checkin/logic.test.mjs`.
- Notifications use Web Push through the [`web-push`](https://github.com/web-push-libs/web-push) library. It's free and needs no messaging account.

## Try it locally (no accounts needed)

```bash
cd checkin && npm install
npx wrangler d1 execute darb-checkin --local --file schema.sql
npx wrangler dev --port 8787 --test-scheduled --var ALLOWED_ORIGIN:http://localhost:8765 --var GRACE_MIN:0 --var "PAGE_URL:http://localhost:8765/?api=http://localhost:8787"
# in another terminal: python3 -m http.server 8765 --directory docs
# open http://localhost:8765/?api=http://localhost:8787 , plan a route, file a trip
curl "localhost:8787/__scheduled?cron=*+*+*+*+*"     # one cron tick; run it after the return time
```

Without a notification key, alerts are printed instead of sent. For real ones, run `npx web-push generate-vapid-keys` and put the two keys in `checkin/.dev.vars` as `VAPID_PUBLIC=...` and `VAPID_PRIVATE=...` (git ignores that file).

## Go live

You need a free Cloudflare account.

```bash
cd checkin && npm install
npx wrangler login
npx wrangler d1 create darb-checkin          # copy the database_id it prints into wrangler.toml
npx wrangler d1 execute darb-checkin --remote --file schema.sql
npx web-push generate-vapid-keys             # public key goes in VAPID_PUBLIC in wrangler.toml
npx wrangler secret put VAPID_PRIVATE        # paste the private key; never commit it
npx wrangler deploy                          # prints https://darb-checkin.<your-subdomain>.workers.dev
```

Then set `CHECKIN_API` in [`../docs/app.js`](../docs/app.js) to the Worker URL, bump `VERSION` in [`../docs/sw.js`](../docs/sw.js), and push.
