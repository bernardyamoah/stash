-- One library per person (no accounts). Every row is keyed by its library; a device key resolves to one.
-- The single library from 0001 becomes one row here, marked legacy, and everything it holds moves under it.
-- Device key hashes are untouched, so paired devices keep working.
CREATE TABLE libraries (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  recovery_hash TEXT UNIQUE,
  recovery_made INTEGER,
  -- Bytes uploaded to R2, for the per-library media cap.
  media_bytes INTEGER NOT NULL DEFAULT 0,
  -- The library from before this migration: its media sit at bare R2 keys, and the per-library caps skip it.
  legacy INTEGER NOT NULL DEFAULT 0
);
INSERT INTO libraries (id, created, recovery_hash, recovery_made, legacy)
  SELECT lower(hex(randomblob(16))), created, recovery_hash, recovery_made, 1 FROM library;
DROP TABLE library;

ALTER TABLE devices ADD COLUMN library TEXT NOT NULL DEFAULT '';
UPDATE devices SET library = (SELECT id FROM libraries);
CREATE INDEX devices_library ON devices (library);

-- Items, boards and classified: the primary key becomes (library, id), since ids are chosen by clients.
-- seq stays one counter across libraries; each library's cursor reads only its own rows.
CREATE TABLE items_new (
  library TEXT NOT NULL,
  id TEXT NOT NULL,
  seq INTEGER NOT NULL UNIQUE,
  data TEXT NOT NULL,
  updated INTEGER GENERATED ALWAYS AS (json_extract(data, '$.updated')) VIRTUAL,
  deleted INTEGER GENERATED ALWAYS AS (json_extract(data, '$.deleted')) VIRTUAL,
  url TEXT GENERATED ALWAYS AS (json_extract(data, '$.url')) VIRTUAL,
  type TEXT GENERATED ALWAYS AS (json_extract(data, '$.type')) VIRTUAL,
  PRIMARY KEY (library, id)
);
INSERT INTO items_new (library, id, seq, data) SELECT (SELECT id FROM libraries), id, seq, data FROM items;
DROP TABLE items;
ALTER TABLE items_new RENAME TO items;
CREATE INDEX items_library_seq ON items (library, seq);
CREATE INDEX items_url ON items (library, url);

CREATE TABLE boards_new (
  library TEXT NOT NULL,
  id TEXT NOT NULL,
  seq INTEGER NOT NULL UNIQUE,
  data TEXT NOT NULL,
  updated INTEGER GENERATED ALWAYS AS (json_extract(data, '$.updated')) VIRTUAL,
  deleted INTEGER GENERATED ALWAYS AS (json_extract(data, '$.deleted')) VIRTUAL,
  PRIMARY KEY (library, id)
);
INSERT INTO boards_new (library, id, seq, data) SELECT (SELECT id FROM libraries), id, seq, data FROM boards;
DROP TABLE boards;
ALTER TABLE boards_new RENAME TO boards;
CREATE INDEX boards_library_seq ON boards (library, seq);

CREATE TABLE classified_new (library TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (library, id));
INSERT INTO classified_new (library, id, at) SELECT (SELECT id FROM libraries), id, at FROM classified;
DROP TABLE classified;
ALTER TABLE classified_new RENAME TO classified;

-- Jev calls per library per UTC day (day = days since 1970), for the daily caps.
CREATE TABLE jev_usage (library TEXT NOT NULL, day INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (library, day));

-- Libraries made per IP, for the daily limits on POST /v1/library.
CREATE TABLE library_creations (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX library_creations_at ON library_creations (at, ip);
