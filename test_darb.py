"""Self-check on a synthetic map: the route must go around a no-go wall and prefer a track."""
import numpy as np
from darb import cost_map, plan, stats

z = np.zeros((40, 40))
slope = np.zeros_like(z); slope[2:, 20] = 40            # steep slip face, only gap is at the top
tracks = np.zeros(z.shape, bool); tracks[1, :] = True     # existing track through that gap
L = dict(z=z, slope=slope, sabkha=np.zeros(z.shape, bool), veg=np.zeros(z.shape, bool), tracks=tracks)

path = plan(cost_map(L, 22), (20, 2), (20, 38))
s = stats(L, path, 22)
assert s["cells_over_slope_limit"] == 0, s
assert s["on_existing_tracks_pct"] > 0, s
print("ok", s)
