<?php
declare(strict_types=1);

// The database is provisioned from the existing Streamfinder tables, never from an empty file.
function streamfinder_db(): PDO {
    static $db;
    if ($db) return $db;
    $path = dirname(__DIR__, 2) . '/.streamfinder-data/.ht.accounts.sqlite';
    $db = new PDO('sqlite:file:' . $path . '?mode=rw', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    return $db;
}

function statement(string $sql, array $params = []): PDOStatement {
    $query = streamfinder_db()->prepare($sql);
    $query->execute($params);
    return $query;
}

function cache_read(string $key) {
    $value = statement('SELECT value FROM sf_cache WHERE key=? AND expires>?', [$key,time()])->fetchColumn();
    return $value === false ? null : json_decode($value,true);
}

function cache_write(string $key, array $value, int $ttl): void {
    statement('DELETE FROM sf_cache WHERE expires<=?', [time()]);
    statement('INSERT OR REPLACE INTO sf_cache(key,value,expires) VALUES(?,?,?)', [$key,json_encode($value),time()+$ttl]);
}
