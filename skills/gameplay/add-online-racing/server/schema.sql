-- One line per player and board: the best run only. `print` is the fingerprint of the physics, so a change of the physics starts a new table.
CREATE TABLE IF NOT EXISTS runs (
	board TEXT NOT NULL, print INTEGER NOT NULL, tag TEXT NOT NULL,
	name TEXT NOT NULL, ticks INTEGER NOT NULL, record TEXT NOT NULL, hash TEXT NOT NULL, at INTEGER NOT NULL,
	PRIMARY KEY ( board, print, tag )
);
CREATE INDEX IF NOT EXISTS runs_by_time ON runs ( board, print, ticks, at );
CREATE UNIQUE INDEX IF NOT EXISTS runs_once ON runs ( board, print, hash );
