-- One personal library (brief A1). The single library row is what makes
-- POST /v1/library a one-time call; it is never deleted.
CREATE TABLE library (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  created INTEGER NOT NULL
);

-- One row per paired device. Only the SHA-256 of its key is kept; deleting
-- the row revokes the key (Desk sync's device-key model).
CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  created INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);

-- Pairing codes, stored hashed. used is set on the one successful claim.
CREATE TABLE pair_codes (
  code_hash TEXT PRIMARY KEY,
  created_by TEXT NOT NULL,
  expires INTEGER NOT NULL,
  used INTEGER
);

-- Failed claims per IP, for the 10-per-hour limit.
CREATE TABLE claim_failures (
  ip TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX claim_failures_ip ON claim_failures (ip, at);

-- Items and boards keep the whole row as JSON in data; the other columns are
-- read from it. seq is the server-assigned change order behind the
-- since-cursor; updated is the client's clock and only decides last-write-wins.
CREATE TABLE items (
  id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL UNIQUE,
  data TEXT NOT NULL,
  updated INTEGER GENERATED ALWAYS AS (json_extract(data, '$.updated')) VIRTUAL,
  deleted INTEGER GENERATED ALWAYS AS (json_extract(data, '$.deleted')) VIRTUAL,
  url TEXT GENERATED ALWAYS AS (json_extract(data, '$.url')) VIRTUAL,
  type TEXT GENERATED ALWAYS AS (json_extract(data, '$.type')) VIRTUAL
);
CREATE INDEX items_url ON items (url);

CREATE TABLE boards (
  id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL UNIQUE,
  data TEXT NOT NULL,
  updated INTEGER GENERATED ALWAYS AS (json_extract(data, '$.updated')) VIRTUAL,
  deleted INTEGER GENERATED ALWAYS AS (json_extract(data, '$.deleted')) VIRTUAL
);
