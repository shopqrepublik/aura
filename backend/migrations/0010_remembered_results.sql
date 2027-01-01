-- Finished value estimates for works that were already scanned.
-- A rebuildable cache: no visitor data, safe to empty or drop at any time.
-- Until this is applied the API remembers results in memory only.
CREATE TABLE IF NOT EXISTS remembered_results (
    cache_key VARCHAR PRIMARY KEY,
    kind VARCHAR NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

-- Only the API's own connection may read or write it.
ALTER TABLE remembered_results ENABLE ROW LEVEL SECURITY;
