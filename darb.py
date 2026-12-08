"""Darb: plan a 4x4 route through the Liwa dunes that avoids rollover slopes,
soft sabkha and vegetation, and stays on existing tracks where it can.

    python darb.py fetch                      # download free data for the area once
    python darb.py plan 22.981,53.787 23.040,53.735 --vehicle suv

Data: Copernicus GLO-30 DEM, Sentinel-2 L2A (Earth Search), OpenStreetMap tracks.
"""
import argparse, json, os, sys
import numpy as np, requests, rasterio
from rasterio.windows import from_bounds
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from skimage.graph import route_through_array
from skimage.draw import line

BBOX = (53.72, 22.92, 53.86, 23.05)  # lon_min, lat_min, lon_max, lat_max: Tal Moreeb and the festival grounds
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
DEM_URL = ("/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N22_00_E053_00_DEM/"
           "Copernicus_DSM_COG_10_N22_00_E053_00_DEM.tif")
STAC = "https://earth-search.aws.element84.com/v1/search"
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
            "https://overpass.private.coffee/api/interpreter"]

# Max slope a vehicle should cross, in degrees. shortcut: one isotropic limit per vehicle;
# climbing and descending differ in reality, upgrade to direction-aware Hybrid A* later.
VEHICLES = {"suv": 22, "pickup": 20, "buggy": 28}


def fetch():
    os.makedirs(DATA, exist_ok=True)
    with rasterio.open(DEM_URL) as s:
        w = from_bounds(*BBOX, s.transform)
        z = s.read(1, window=w)
        prof = dict(driver="GTiff", dtype="float32", count=1, crs=s.crs,
                    transform=s.window_transform(w), width=z.shape[1], height=z.shape[0])
    with rasterio.open(f"{DATA}/dem.tif", "w", **prof) as d:
        d.write(z.astype("float32"), 1)

    q = {"collections": ["sentinel-2-l2a"], "bbox": list(BBOX), "limit": 1,
         "query": {"eo:cloud_cover": {"lt": 2}},
         "sortby": [{"field": "properties.datetime", "direction": "desc"}]}
    item = requests.post(STAC, json=q, timeout=60).json()["features"][0]
    bands = {}
    with rasterio.open(f"{DATA}/dem.tif") as dem:
        for k in ["red", "green", "blue", "nir"]:
            with rasterio.open(item["assets"][k]["href"]) as s, WarpedVRT(
                    s, crs=dem.crs, transform=dem.transform, width=dem.width, height=dem.height,
                    resampling=Resampling.average) as v:
                bands[k] = v.read(1).astype("float32")
    np.savez_compressed(f"{DATA}/s2.npz", **bands, scene=item["id"])

    s, w_, n, e = BBOX[1], BBOX[0], BBOX[3], BBOX[2]
    osm = None
    for url in OVERPASS:  # public mirrors are often busy or return error pages; try the next one
        try:
            osm = requests.post(url, data={"data": f'[out:json];way["highway"]({s},{w_},{n},{e});out geom;'},
                                headers={"User-Agent": "darb-hackathon-prototype"}, timeout=120).json()
            break
        except (requests.RequestException, ValueError) as err:
            print("OSM mirror failed:", url, err)
    if osm is None:
        sys.exit("all OpenStreetMap mirrors failed; run fetch again later")
    json.dump(osm, open(f"{DATA}/osm_tracks.json", "w"))
    print("fetched DEM, Sentinel-2", item["id"], "and", len(osm["elements"]), "OSM ways")


def load():
    with rasterio.open(f"{DATA}/dem.tif") as d:
        z, tf = d.read(1).astype("float64"), d.transform
    s2 = np.load(f"{DATA}/s2.npz")
    m_per_px = 30.87  # 1 arc-second
    gy, gx = np.gradient(z, m_per_px, m_per_px * np.cos(np.deg2rad(23.0)))
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    ndvi = (s2["nir"] - s2["red"]) / (s2["nir"] + s2["red"] + 1e-6)
    # Sabkha (salt flat) is whiter than the red dune sand, so its blue/red ratio is higher.
    sabkha = (s2["blue"] / (s2["red"] + 1e-6)) > 0.45
    # shortcut: vegetation = NDVI clearly above the sand baseline; sparse shrubs are faint at
    # 10-30 m, so this is a proxy until checked against geotagged photos from Liwa.
    veg = ndvi > np.median(ndvi) + 0.03
    tracks = np.zeros(z.shape, bool)
    for way in json.load(open(f"{DATA}/osm_tracks.json"))["elements"]:
        pts = [rowcol(tf, p["lat"], p["lon"]) for p in way.get("geometry", [])]
        for (r0, c0), (r1, c1) in zip(pts, pts[1:]):
            rr, cc = line(r0, c0, r1, c1)
            ok = (rr >= 0) & (rr < z.shape[0]) & (cc >= 0) & (cc < z.shape[1])
            tracks[rr[ok], cc[ok]] = True
    return dict(z=z, tf=tf, slope=slope, ndvi=ndvi, sabkha=sabkha, veg=veg, tracks=tracks,
                scene=str(s2["scene"]))


def rowcol(tf, lat, lon):
    c, r = ~tf * (lon, lat)
    return int(r), int(c)


def cost_map(L, max_slope):
    """Cost of driving through each 30 m cell. Above the vehicle's slope limit is a no-go."""
    cost = 1 + 4 * (L["slope"] / max_slope) ** 2
    cost += 6 * L["sabkha"] + 25 * L["veg"]
    cost = np.where(L["tracks"], 0.4 * cost, cost)  # reuse existing tracks: one scar, not many
    cost[L["slope"] > max_slope] = 1e4
    return cost


def plan(cost, start, end):
    path, _ = route_through_array(cost, start, end, fully_connected=True, geometric=True)
    return np.array(path)


def straight(start, end):
    rr, cc = line(*start, *end)
    return np.column_stack([rr, cc])


def stats(L, path, max_slope):
    r, c = path[:, 0], path[:, 1]
    step = np.hypot(*np.diff(path, axis=0).T) * 30.87
    return {"length_km": round(step.sum() / 1000, 2),
            "max_slope_deg": round(float(L["slope"][r, c].max()), 1),
            "cells_over_slope_limit": int((L["slope"][r, c] > max_slope).sum()),
            "vegetated_cells": int(L["veg"][r, c].sum()),
            "sabkha_cells": int(L["sabkha"][r, c].sum()),
            "on_existing_tracks_pct": round(100 * float(L["tracks"][r, c].mean()), 1)}


def to_lonlat(tf, path):
    return [list(tf * (c + 0.5, r + 0.5)) for r, c in path]


def write_outputs(L, routes, out):
    os.makedirs(out, exist_ok=True)
    feats = [{"type": "Feature", "properties": {"name": n},
              "geometry": {"type": "LineString", "coordinates": to_lonlat(L["tf"], p)}} for n, p in routes.items()]
    json.dump({"type": "FeatureCollection", "features": feats}, open(f"{out}/routes.geojson", "w"))
    pts = "".join(f'<trkpt lat="{la:.6f}" lon="{lo:.6f}"/>' for lo, la in to_lonlat(L["tf"], routes["darb"]))
    open(f"{out}/darb_route.gpx", "w").write(
        '<?xml version="1.0"?><gpx version="1.1" creator="Darb"><trk><name>Darb route</name>'
        f"<trkseg>{pts}</trkseg></trk></gpx>")


def render(L, routes, max_slope, path):
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    from matplotlib.colors import ListedColormap
    fig, ax = plt.subplots(figsize=(13, 7.6))
    ax.imshow(L["z"], cmap="Greys_r", alpha=0.55)
    ax.imshow(np.ma.masked_less_equal(L["slope"], max_slope), cmap=ListedColormap(["#d62728"]), alpha=0.85)
    ax.imshow(np.ma.masked_where(~L["sabkha"], L["sabkha"]), cmap=ListedColormap(["#9ecae1"]), alpha=0.6)
    ax.imshow(np.ma.masked_where(~L["veg"], L["veg"]), cmap=ListedColormap(["#2ca02c"]), alpha=0.8)
    ax.imshow(np.ma.masked_where(~L["tracks"], L["tracks"]), cmap=ListedColormap(["#222222"]), alpha=0.9)
    ax.plot(routes["straight"][:, 1], routes["straight"][:, 0], "--", color="#ff7f0e", lw=2, label="Straight line (arrow GPS)")
    ax.plot(routes["darb"][:, 1], routes["darb"][:, 0], color="#1f3bff", lw=2.5, label="Darb route")
    ax.plot(*routes["darb"][0][::-1], "o", color="k"); ax.plot(*routes["darb"][-1][::-1], "*", color="k", ms=14)
    for lab, col in [(f"Slope over {max_slope}° (rollover risk)", "#d62728"), ("Sabkha (soft ground)", "#9ecae1"),
                     ("Vegetation proxy", "#2ca02c"), ("Existing tracks (OSM)", "#222222")]:
        ax.plot([], [], "s", color=col, label=lab)
    ax.legend(loc="lower left", fontsize=9, framealpha=0.9)
    ax.set_title(f"Darb: Tal Moreeb, Liwa. Copernicus DEM 30 m + Sentinel-2 {L['scene']}", fontsize=11)
    ax.set_xticks([]); ax.set_yticks([])
    plt.tight_layout(); plt.savefig(path, dpi=110)


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("fetch")
    p = sub.add_parser("plan")
    p.add_argument("start", help="lat,lon"); p.add_argument("end", help="lat,lon")
    p.add_argument("--vehicle", choices=VEHICLES, default="suv")
    p.add_argument("--out", default="outputs")
    a = ap.parse_args()
    if a.cmd == "fetch":
        return fetch()
    L, max_slope = load(), VEHICLES[a.vehicle]
    (s, e) = [rowcol(L["tf"], *map(float, x.split(","))) for x in (a.start, a.end)]
    for name, rc in (("start", s), ("end", e)):
        if not (0 <= rc[0] < L["z"].shape[0] and 0 <= rc[1] < L["z"].shape[1]):
            sys.exit(f"{name} point is outside the mapped area {BBOX}")
    routes = {"darb": plan(cost_map(L, max_slope), s, e), "straight": straight(s, e)}
    report = {n: stats(L, p, max_slope) for n, p in routes.items()}
    report["vehicle"], report["max_slope_deg"] = a.vehicle, max_slope
    write_outputs(L, routes, a.out)
    json.dump(report, open(f"{a.out}/comparison.json", "w"), indent=2)
    render(L, routes, max_slope, f"{a.out}/darb_map.png")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
