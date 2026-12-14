CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,       -- random; whoever has the link can see the trip
  token TEXT NOT NULL,       -- only the driver's phone has it; needed to close the trip
  start_lat REAL, start_lon REAL, end_lat REAL, end_lon REAL,
  vehicle TEXT NOT NULL,
  due_at INTEGER NOT NULL,
  state TEXT NOT NULL,       -- filed, reminded, escalated, closed
  next_at INTEGER,           -- when the cron should look at this trip again
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS trips_due ON trips (state, next_at);
-- Browsers that asked to be notified about a trip.
CREATE TABLE IF NOT EXISTS subs (
  trip_id TEXT NOT NULL,
  role TEXT NOT NULL,        -- driver, buddy
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  lang TEXT NOT NULL,
  PRIMARY KEY (trip_id, role, endpoint)
);
