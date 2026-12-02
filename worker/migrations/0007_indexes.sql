-- Indexes for queries that read a whole table (test/indexes.test.ts lists every route query and its plan).
-- Sweeps delete by time alone and the daily caps sum by day alone, but the keys lead with ip and library, so
-- those queries scanned every row; each index below leads with the column the query filters on.
CREATE INDEX pair_codes_expires ON pair_codes (expires);
CREATE INDEX pair_codes_created_by ON pair_codes (created_by);
CREATE INDEX claim_failures_at ON claim_failures (at);
-- Covering: the cap check reads library and the count from the index alone.
CREATE INDEX jev_usage_day ON jev_usage (day, library, n);
CREATE INDEX ai_usage_day ON ai_usage (day, library, neurons);
