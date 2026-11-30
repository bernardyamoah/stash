-- Search by meaning (src/ai.ts). One row per item the AI has looked at: what it saw in the picture, the words
-- it read there, and the item version (its updated) whose vector is in Vectorize. tries counts failures since.
CREATE TABLE ai_notes (
  library TEXT NOT NULL,
  id TEXT NOT NULL,
  seen TEXT,
  seen_text TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  tries INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (library, id)
);

-- Workers AI Neurons spent per library per UTC day, for the free-plan budget (src/ai.ts).
CREATE TABLE ai_usage (
  library TEXT NOT NULL,
  day INTEGER NOT NULL,
  neurons REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (library, day)
);
