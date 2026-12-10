ALTER TABLE wp_streamfinder_users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0;

-- A list or item write already in flight must not recreate data after account deletion.
CREATE TRIGGER sf_lists_require_account BEFORE INSERT ON wp_streamfinder_lists
WHEN NOT EXISTS (SELECT 1 FROM wp_streamfinder_users WHERE id=NEW.user_id)
BEGIN
    SELECT RAISE(ABORT, 'Missing account');
END;
CREATE TRIGGER sf_items_require_account BEFORE INSERT ON wp_streamfinder_items
WHEN NOT EXISTS (SELECT 1 FROM wp_streamfinder_users WHERE id=NEW.user_id)
BEGIN
    SELECT RAISE(ABORT, 'Missing account');
END;
