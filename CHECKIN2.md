# Check-in 2: Darb

Paste into the dashboard at tatweerhackathon.com/dashboard by 10 December, 23:59 UAE time.

**GitHub repository:** https://github.com/pavithrabinu5/darb

**First piece of work:** https://github.com/pavithrabinu5/darb#first-result-tal-moreeb-check-in-2
(A working route planner on real satellite data for Tal Moreeb, with a map and a before/after comparison.)

## Plan

**What we are building.** Darb (درب) is a route planner for 4x4 drivers in the Liwa dunes. It works like a robot's path planner: it maps slope, soft sabkha, vegetation and existing tracks from free satellite data, then finds the route that stays under the vehicle's safe slope limit, avoids sabkha and plants, and reuses existing tracks. The aim is fewer rollovers and fewer new tracks scarring the desert.

**For whom.** Drivers who visit the Liwa dunes during the festival season, and the people who guide them: camp operators, off-road clubs and the festival organisers.

**What we protect and what threatens it.** The dune and interdune habitat around Tal Moreeb. Every new off-road track compacts the soil and destroys plants; the festival brings thousands of vehicles into the dunes each winter.

**Done so far.** On real data (Copernicus elevation, Sentinel-2 imagery from 6 December 2026, OpenStreetMap tracks), Darb's route from the festival grounds to a camp area 8 km away crosses 0 cells over the SUV slope limit (the straight line crosses 8), 1 sabkha cell instead of 25, and runs 54% on existing tracks instead of 17.5%, for 19% more distance.

**What we will finish by 15 December.**
1. Planner covering the wider Liwa festival area, with vehicle profiles.
2. A mobile web page: pick a start and an end on the map, see the route, download it as GPX. Works offline once loaded.
3. A trip check-in: drivers file their route and return time; if they do not check in, a WhatsApp message goes to them and then to a buddy, with the planned route.
4. Tests with at least 2 real drivers at the Liwa International Festival (from 11 December), with their consent: their feedback and, where they agree, their GPS tracks compared with Darb's routes.
5. Checking the vegetation layer against geotagged photos taken in Liwa.
