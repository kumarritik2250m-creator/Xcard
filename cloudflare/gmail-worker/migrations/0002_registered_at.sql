-- Store the XCard account creation time used as the first Gmail scan boundary.
ALTER TABLE gmail_connections ADD COLUMN registered_at INTEGER;
