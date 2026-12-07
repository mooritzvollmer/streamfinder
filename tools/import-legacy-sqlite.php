<?php
declare(strict_types=1);
umask(0077);
$source = $argv[1];
$target = $argv[2];
if (!is_file($source) || file_exists($target) || file_exists($target.'.pending')) throw new RuntimeException('Check source and destination');
$db = new PDO('sqlite:'.$target.'.pending', null, null, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$db->exec("ATTACH DATABASE ".$db->quote('file:'.realpath($source).'?mode=ro')." AS original");
$db->beginTransaction();
foreach (['wp_streamfinder_users','wp_streamfinder_lists','wp_streamfinder_items'] as $table) {
    $q=$db->prepare("SELECT sql FROM original.sqlite_master WHERE tbl_name=? AND type IN ('table','index') AND sql IS NOT NULL ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END");
    $q->execute([$table]);
    $schema=$q->fetchAll(PDO::FETCH_COLUMN);
    if (!$schema) throw new RuntimeException("Missing ".$table);
    foreach($schema as $sql) $db->exec($sql);
    $db->exec("INSERT INTO main.$table SELECT * FROM original.$table");
    $diff=$db->query("SELECT count(*) FROM (SELECT * FROM original.$table EXCEPT SELECT * FROM main.$table)")->fetchColumn();
    $count=$db->query("SELECT count(*) FROM main.$table")->fetchColumn();
    if($diff || $count != $db->query("SELECT count(*) FROM original.$table")->fetchColumn()) throw new RuntimeException("Copy mismatch");
    $db->exec("DELETE FROM main.sqlite_sequence WHERE name=".$db->quote($table));
    $db->exec("INSERT INTO main.sqlite_sequence SELECT * FROM original.sqlite_sequence WHERE name=".$db->quote($table));
    echo "$table: $count verified\n";
}
$db->exec("CREATE TABLE sf_cache(key TEXT PRIMARY KEY, value TEXT NOT NULL, expires INTEGER NOT NULL)");
$db->exec("CREATE INDEX sf_cache_expiry ON sf_cache(expires)");
$db->commit();
if ($db->query('PRAGMA integrity_check')->fetchColumn() !== 'ok') throw new RuntimeException('Integrity check failed');
$db=null;
if (!rename($target.'.pending',$target)) throw new RuntimeException('Activation failed');
