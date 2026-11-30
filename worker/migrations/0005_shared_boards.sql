-- Shared boards (API.md, Shared boards). A board lives on its owner's Worker; friends join with an invite
-- code and get a member key for that one board. No accounts: a member is a name and a key hash.
CREATE TABLE shared_boards (
  id TEXT PRIMARY KEY,
  owner_library TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  -- Set when the owner deletes the board for everyone; every member key then gets 410.
  deleted INTEGER,
  -- Kept in the clear: anyone in the board may share it again, and it only lets a person join.
  invite_code TEXT UNIQUE,
  invite_expires INTEGER,
  media_bytes INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE members (
  id TEXT PRIMARY KEY,
  board TEXT NOT NULL,
  name TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  owner INTEGER NOT NULL DEFAULT 0,
  joined INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  -- Left, or removed by the owner. The key stops working; their saves stay unless the owner took them too.
  gone INTEGER,
  -- The member's own library when they joined from a device paired on this Worker; null for a friend whose
  -- library is elsewhere. It is what lets someone be invited from inside the app (invites below).
  library TEXT
);
CREATE INDEX members_board ON members (board);
CREATE INDEX members_library ON members (library);

-- In-app invites: to a person (a library on this Worker) who already shares a board with the inviter.
-- The invite carries the board's code at the time; accepting joins with it.
CREATE TABLE invites (
  id TEXT PRIMARY KEY,
  board TEXT NOT NULL,
  from_member TEXT NOT NULL,
  to_library TEXT NOT NULL,
  created INTEGER NOT NULL,
  -- Accepted or declined; null while it waits.
  done INTEGER,
  UNIQUE (board, to_library)
);
CREATE INDEX invites_to ON invites (to_library, done);

-- A save on a shared board is a copy (no note, no tags). `by` is the member who added it.
CREATE TABLE shared_items (
  board TEXT NOT NULL,
  id TEXT NOT NULL,
  seq INTEGER NOT NULL UNIQUE,
  by TEXT NOT NULL,
  data TEXT NOT NULL,
  updated INTEGER GENERATED ALWAYS AS (json_extract(data, '$.updated')) VIRTUAL,
  deleted INTEGER GENERATED ALWAYS AS (json_extract(data, '$.deleted')) VIRTUAL,
  PRIMARY KEY (board, id)
);
CREATE INDEX shared_items_board_seq ON shared_items (board, seq);
