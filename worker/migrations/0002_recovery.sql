-- The library's recovery code (only its hash): typed like a pairing code, it lets a device in when
-- every device has lost its key. Made with the library, replaced from Devices.
ALTER TABLE library ADD COLUMN recovery_hash TEXT;
ALTER TABLE library ADD COLUMN recovery_made INTEGER;
