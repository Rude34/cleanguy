BEGIN;
-- Each source SKU can be moved only once within a ZLX report, even
-- when alternative merge modes suggest different destinations.
CREATE TABLE IF NOT EXISTS nakil_completions (
  change_id bigint GENERATED ALWAYS AS IDENTITY,
  report text NOT NULL,
  source text NOT NULL,
  sku text NOT NULL,
  quantity bigint NOT NULL CHECK (quantity > 0),
  target text NOT NULL,
  member_id uuid NOT NULL REFERENCES nakil_members(id),
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (report,source,sku,quantity)
);
COMMIT;
