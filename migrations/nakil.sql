BEGIN;
CREATE TABLE IF NOT EXISTS nakil_members (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 username text UNIQUE NOT NULL,
 name text NOT NULL,
 password_hash text NOT NULL,
 active boolean NOT NULL DEFAULT true,
 session_hash text UNIQUE,
 expires_at timestamptz
);
CREATE TABLE IF NOT EXISTS nakil_attempts (
 key text PRIMARY KEY, attempts integer NOT NULL, until_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS nakil_entries (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 author uuid REFERENCES nakil_members(id),
 private boolean NOT NULL,
 body text NOT NULL CHECK (length(body) BETWEEN 1 AND 1500),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (NOT private OR author IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS nakil_feed ON nakil_entries(private,id DESC);
CREATE INDEX IF NOT EXISTS nakil_notes ON nakil_entries(author,id DESC) WHERE private;
CREATE TABLE IF NOT EXISTS nakil_snapshot (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 published_at timestamptz NOT NULL DEFAULT now(),
 data jsonb NOT NULL
);
COMMIT;
