# Darb (درب)

**Safe, low-impact 4x4 routes through the Liwa dunes.**
Tatweer Hackathon Edition 2 · Track 1: Environment · Al Dhafra

**Map page: https://pavithrabinu5.github.io/darb/**

Every winter, thousands of 4x4s drive into the dunes around Tal Moreeb for the Liwa International Festival. Most drivers navigate by eye or with an arrow GPS that points straight at the destination. That straight line crosses steep slip faces, where vehicles roll over, and soft sabkha, where they get stuck. Each driver also cuts a fresh track. Off-road driving compacts desert soil and destroys the plants and the wildlife shelter that grow in it.

Darb plans the route before you drive. It works like a robot's path planner: it builds a cost map of the terrain from free satellite data, then searches for the cheapest route with A*. The route:

- stays under your vehicle's safe slope limit (no slip faces)
- avoids soft sabkha and vegetation
- reuses existing tracks, so many drivers share one scar instead of cutting many

## First result: Tal Moreeb (Check-in 2)

![Darb route vs straight line at Tal Moreeb](outputs/darb_map.png)

From the festival grounds to a camp area 8 km north-west, for an SUV (22° slope limit), on Sentinel-2 imagery from 6 December 2026:

| | Straight line (arrow GPS) | Darb route |
|---|---|---|
| Length | 8.35 km | 9.24 km (+11%) |
| Steepest slope crossed | 22.8° | 15.1° |
| Cells over the 22° slope limit | 2 | **0** |
| Sabkha cells crossed | 25 | **1** |
| On existing tracks | 17.5% | **53.5%** |

*Corrected on 8 December 2026.* The numbers we gave at Check-in 2 came from an elevation grid that sat about 5.5 km too far north: the study area crosses the 23° N edge of a Copernicus elevation tile, and the first version read only one tile. Darb now stitches every tile the area touches.

Files: [`outputs/comparison.json`](outputs/comparison.json), [`outputs/routes.geojson`](outputs/routes.geojson), and [`outputs/darb_route.gpx`](outputs/darb_route.gpx), which you can load into Ardhi or any GPS app.

## Try the map page

**Live: https://pavithrabinu5.github.io/darb/** (open it once with signal; after that it works offline). To run it locally, serve [`docs/`](docs/index.html) with any web server, for example `python3 -m http.server --directory docs`. Pick a vehicle, tap a start and a destination (or start from your location), and Darb draws its route next to the straight line, with the comparison and a GPX download. The planner runs in the phone's browser, and after the first visit the page works offline, which matters deep in Liwa where there is no signal.

What else the page does:

- **Guided in three steps.** Start, destination, route: one question and one main button at each step, on a monochrome satellite map so the hazards and the route stand out.
- **Arabic and English.** One tap switches the whole page, right to left included.
- **Slope profile.** A chart of the slope along Darb's route and along the straight line, against the vehicle's limit.
- **Impact figures.** Too-steep cells and vegetation avoided, and an estimate of fresh tyre track saved (off-track distance × a 2.5 m band).
- **Sunset warning.** Shows today's sunset at Liwa, and warns when a trip's return time is after dark.
- **Drive mode.** Follows the phone's GPS on the planned route, warns (with a buzz) when the driver is more than 60 m off route or next to too-steep ground, keeps the screen awake, and records the drive. The recording survives a reload and downloads as GPX, so test drives leave evidence.
- **Installable.** It can be added to the home screen as an app, with its own icon.

## Trip check-in

Deep in the dunes there is usually no signal, so Darb treats silence as the alarm. Before leaving, the driver sets a return time and sends the trip link to a buddy from their own WhatsApp. The buddy's page shows the route and whether the driver is out, late or back, and can turn on alerts. If the driver hasn't checked in by the return time, Darb reminds them. After 15 more minutes it alerts the buddy, with the start, the destination and a 999 button. iPhone browsers can't receive these alerts, so there the buddy adds a calendar reminder instead. Darb never asks for a name or phone number, and trips are deleted 48 hours after they were due. How it works: [`checkin/README.md`](checkin/README.md).

## Run it

```bash
uv venv .venv && uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/python darb.py fetch          # downloads the elevation, satellite and track data for the area once
.venv/bin/python darb.py plan 22.976,53.781 23.033,53.737 --vehicle suv
.venv/bin/python darb.py export         # writes the map page's data to docs/data
.venv/bin/python test_darb.py           # self-check on a synthetic map
node docs/planner.test.js               # the browser planner must match the Python planner on real data
node checkin/logic.test.mjs             # trip check-in rules
```

Vehicles: `suv` (22°), `pickup` (20°), `buggy` (28°).

## How it works

| Layer | Source | Used as |
|---|---|---|
| Slope | Copernicus GLO-30 elevation (30 m) | Cost rises with slope; above the vehicle limit is a no-go |
| Sabkha | Sentinel-2 L2A (blue/red ratio) | Higher cost (soft ground) |
| Vegetation | Sentinel-2 L2A (NDVI above the sand baseline) | High cost |
| Existing tracks | OpenStreetMap | Discounted cost, so traffic is consolidated |

The route search is minimum-cost path finding over the 30 m grid (`skimage.graph.route_through_array`).

## Known limits (being worked on)

- **30 m elevation** shows the big Liwa slip faces clearly but not small ones. Darb plans a safe corridor; it does not replace driving judgment. **Not for navigation.**
- **Vegetation proxy:** sparse desert shrubs are faint at 10–30 m. We will check the layer against geotagged photos taken in Liwa.
- **Slope is direction-blind:** climbing and descending are scored the same. Direction-aware Hybrid A* is planned.
- The map covers the Tal Moreeb area only for now.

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

- Claude (Anthropic): research and documentation drafting, reviewed by the team.
