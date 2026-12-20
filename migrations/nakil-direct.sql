BEGIN;
-- NULL identifies the shared warehouse manager account on either side.
CREATE TABLE IF NOT EXISTS nakil_direct (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 sender uuid REFERENCES nakil_members(id),
 recipient uuid REFERENCES nakil_members(id),
 body text NOT NULL CHECK (length(body) BETWEEN 1 AND 1500),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (sender IS DISTINCT FROM recipient)
);
CREATE INDEX IF NOT EXISTS nakil_direct_sent ON nakil_direct(sender,recipient,id DESC);
CREATE INDEX IF NOT EXISTS nakil_direct_received ON nakil_direct(recipient,sender,id DESC);
-- Existing messages predate receipts. Only future messages start unread.
ALTER TABLE nakil_direct ADD COLUMN IF NOT EXISTS unread boolean NOT NULL DEFAULT false;
ALTER TABLE nakil_direct ALTER COLUMN unread SET DEFAULT true;
CREATE INDEX IF NOT EXISTS nakil_direct_unread ON nakil_direct(recipient,sender) WHERE unread;
COMMIT;
