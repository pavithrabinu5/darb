CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  driver TEXT NOT NULL,
  buddy TEXT NOT NULL,
  start_lat REAL, start_lon REAL, end_lat REAL, end_lon REAL,
  vehicle TEXT NOT NULL,
  due_at INTEGER NOT NULL,
  state TEXT NOT NULL,       -- filed, reminded, escalated, closed
  next_at INTEGER,           -- when the cron should look at this trip again
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS trips_due ON trips (state, next_at);
CREATE INDEX IF NOT EXISTS trips_driver ON trips (driver, state);
