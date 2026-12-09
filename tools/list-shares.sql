CREATE TABLE IF NOT EXISTS sf_list_shares (
    list_id INTEGER PRIMARY KEY,
    token TEXT NOT NULL UNIQUE
);
CREATE TRIGGER IF NOT EXISTS sf_remove_list_share AFTER DELETE ON wp_streamfinder_lists
BEGIN
    DELETE FROM sf_list_shares WHERE list_id = OLD.id;
END;
