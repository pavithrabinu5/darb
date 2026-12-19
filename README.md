# Darb (درب)

**Safer, lower-impact 4x4 routes through the Liwa dunes.**
Tatweer Hackathon Edition 2 · Track 1: Environment · Al Dhafra · Team Offscript (Pavithra Binu, Abhay Das)

**Live demo: https://pavithrabinu5.github.io/darb/**. It opens in any phone browser with no account or install. Tap **Example route** to see a planned route straight away.

![Darb route vs straight line at Tal Moreeb](outputs/darb_map.png)

## The problem

Every winter the Liwa International Festival brings large crowds and many 4x4s into the dunes around Tal Moreeb. Drivers usually navigate by eye or with an arrow GPS that points straight at the destination. That straight line crosses steep slip faces, where vehicles roll over, and soft sabkha, where they get stuck. Each driver also cuts a fresh track, and off-road driving compacts desert soil and destroys the plants and the wildlife shelter that grow in it.

**Who it is for:** drivers visiting the Liwa dunes, and the people who guide them: camp operators, off-road clubs and festival organisers.

## What Darb does

Darb plans the route before you drive. Like a robot's path planner, it builds a cost map of the terrain from free satellite data and searches it for the cheapest route with A*. The route:

- stays under the chosen vehicle's slope limit (no slip faces)
- avoids soft sabkha and vegetation
- reuses existing tracks, so many drivers share one scar instead of cutting many

The map page has three parts:

1. **Route planner.** Pick a vehicle, tap a start (or use your location) and a destination. Darb draws its route next to the straight line, compares the two, shows a slope profile and downloads the route as GPX. The planner runs in the phone's browser. After one visit with signal, the page works offline, which matters deep in Liwa where there is no signal.
2. **Drive mode.** Follows the phone's GPS along the route and warns (with a buzz) when the driver is more than 60 m off route or next to too-steep ground. It keeps the screen awake and records the drive as GPX.
3. **Trip check-in.** The driver sets a return time and sends the trip link to a buddy from their own WhatsApp. If the driver hasn't checked in by the return time, Darb reminds them. After 15 more minutes it alerts the buddy, whose page shows the start, the destination and a 999 button. Darb asks for no names or phone numbers, and deletes trips 48 hours after they were due. Details: [`checkin/README.md`](checkin/README.md).

The whole page is in Arabic and English, right to left included. It also shows today's sunset at Liwa and warns when a return time is after dark.

## Results on real data

From the festival grounds (22.976, 53.781) to a camp area 8 km north-west (23.033, 53.737), for an SUV (22° slope limit), on Copernicus elevation, Sentinel-2 imagery from 6 December 2026 and OpenStreetMap tracks:

| | Straight line (arrow GPS) | Darb route |
|---|---|---|
| Length | 8.35 km | 9.24 km (+11%) |
| Steepest slope crossed | 22.8° | 15.1° |
| Cells over the 22° slope limit | 2 | **0** |
| Sabkha cells crossed | 25 | **1** |
| On existing tracks | 17.5% | **53.5%** |
| New tyre track, estimated | 17,134 m² | **11,092 m²** (6,042 m² less) |

The same trip for the other vehicles (`darb.py plan … --vehicle pickup|buggy`):

| Vehicle (limit) | Darb length | Steepest | Over limit (straight → Darb) | Sabkha cells | On tracks |
|---|---|---|---|---|---|
| Pickup (20°) | 9.26 km | 15.1° | 3 → 0 | 1 | 52.9% |
| Buggy (28°) | 9.32 km | 15.1° | 0 → 0 | 1 | 56.8% |

**These are simulations on real coordinates and real data, not measurements from a drive.** One grid cell is 30 m. The tyre-track estimate is the off-track distance × a 2.5 m band for a 4x4's two tyre tracks, a rough guide. The map page shows the steepest slope as 15° because it stores slope in quarter degrees.

*Corrected on 8 December 2026.* The numbers we gave at Check-in 2 came from an elevation grid that sat about 5.5 km too far north (the area crosses the 23° N edge of a Copernicus tile, and the first version read only one tile). Darb now stitches every tile the area touches.

Files: [`outputs/comparison.json`](outputs/comparison.json), [`outputs/routes.geojson`](outputs/routes.geojson) and [`outputs/darb_route.gpx`](outputs/darb_route.gpx), which loads into Ardhi or any GPS app.

## Testing

- **People.** Two Liwa participants/visitors from outside the team used Darb in person through the live link on their own phones, one on an iPhone and one on a Samsung Android. Both planned a route. They found the route and the analysis correct, and found Darb working and efficient. It worked from the link alone on both phones, with no account or install, and they reported no blocking problems.
- **Automated checks.** The browser planner must find a route exactly as cheap as the Python planner on the real Tal Moreeb data (`docs/planner.test.js`). The Python planner must go around a no-go slope on a synthetic map (`test_darb.py`). The check-in rules are tested on their own (`checkin/logic.test.mjs`).
- **Not tested yet:** no one has driven a Darb route in the dunes.

## How it works

| Layer | Source | Used as |
|---|---|---|
| Slope | Copernicus GLO-30 elevation (30 m) | Cost rises with slope; above the vehicle limit is a no-go |
| Sabkha | Sentinel-2 L2A (blue/red ratio) | Higher cost (soft ground) |
| Vegetation | Sentinel-2 L2A (NDVI above the sand baseline) | High cost |
| Existing tracks | OpenStreetMap | Discounted cost, so traffic is consolidated |

`darb.py` builds the layers and plans with minimum-cost path finding over the 30 m grid (`skimage.graph.route_through_array`). `darb.py export` writes the layers for the map page, and `docs/planner.js` runs the same cost model with A* in the browser. The trip check-in is a Cloudflare Worker with a small database and a one-minute timer (`checkin/`), and sends alerts with Web Push.

## Run it

```bash
uv venv .venv && uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/python darb.py fetch          # downloads the elevation, satellite and track data for the area once
.venv/bin/python darb.py plan 22.976,53.781 23.033,53.737 --vehicle suv
.venv/bin/python darb.py export         # writes the map page's data to docs/data
.venv/bin/python test_darb.py           # self-check on a synthetic map
node docs/planner.test.js               # the browser planner must match the Python planner on real data
node checkin/logic.test.mjs             # trip check-in rules
python3 -m http.server --directory docs # then open http://localhost:8000
```

Vehicles: `suv` (22°), `pickup` (20°), `buggy` (28°).

## Limits

- **A planning aid, not for navigation.** 30 m elevation shows the big Liwa slip faces but not small ones. Drive with an experienced group.
- **Tal Moreeb only** for now, not the wider Liwa area.
- **Vegetation proxy:** sparse desert shrubs are faint at 10–30 m, and the layer hasn't been checked against photos taken in Liwa yet.
- **Slope is direction-blind:** climbing and descending are scored the same.
- **Not driven yet:** the results above are simulations on real data.
- **iPhone alerts:** iPhone browsers can't receive Darb's alerts, so an iPhone buddy adds a calendar reminder instead, and an iPhone driver sees the "are you safe?" question only when they open the page.

## Impact

Each trip planned with Darb avoids slopes over the vehicle's limit and shifts driving onto tracks that already exist. On the example trip, about half the route runs on existing tracks instead of under a fifth, and the estimated new tyre track drops by about a third. If drivers share routes instead of each cutting a new line, damage concentrates on fewer tracks and the plants and soil between them are left alone. The trip check-in turns silence into an alarm for the people who go out of signal. Next: cover the wider Liwa area, check the vegetation layer against photos from Liwa, and drive a Darb route with an experienced group.

## What already exists

- **Ardhi** (Land Rover MENA), **Desert Maps**, **Arrow GPS**: offline maps, GPX tracks or a direction arrow. None of them plans a route around slope, sabkha or vegetation.
- **Robot and rover path planners** (for example ROS 2 Nav2 costmaps): the same method, built for robots, not for desert drivers.
- *Off the Grid, On the Map* (Zayed University): a design study on off-road safety platforms in the UAE, which notes the lack of environmental localisation in current tools.

## Data and credits

- Elevation: Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA.
- Imagery: contains modified Copernicus Sentinel data 2026, via Earth Search (Element 84).
- Tracks: © OpenStreetMap contributors, ODbL.
- Typeface and logo wordmark: Alexandria by Mohamed Gaber and Julieta Ulanovsky, SIL Open Font License 1.1 (bundled in `docs/fonts/`, licence alongside).

## AI tools used

- Claude (Anthropic): writing code, design, testing, research and documentation, directed and reviewed by the team.
