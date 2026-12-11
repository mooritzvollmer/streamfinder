<?php
declare(strict_types=1);

require_once __DIR__ . '/storage.php';

if (session_status() !== PHP_SESSION_ACTIVE) {
    session_name('streamfinder_session');
    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 30,
        'path' => '/',
        'secure' => true,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

set_exception_handler(static function (Throwable $error): void {
    error_log('Streamfinder request failed: ' . get_class($error) . ' (' . $error->getCode() . ')');
    respond(['error' => 'Der Dienst ist vorübergehend nicht verfügbar.'], 503);
});

function respond($data, int $status = 200): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function body(): array {
    $decoded = json_decode((string) file_get_contents('php://input'), true);
    return is_array($decoded) ? $decoded : [];
}

function session_user(): ?array {
    if (empty($_SESSION['streamfinder_user_id'])) return null;
    $row = statement('SELECT id,username,email,session_version FROM wp_streamfinder_users WHERE id=?', [$_SESSION['streamfinder_user_id']])->fetch();
    if (!$row || (int)$row['session_version'] !== (int)($_SESSION['streamfinder_version'] ?? 0)) {
        unset($_SESSION['streamfinder_user_id'], $_SESSION['streamfinder_version']);
        return null;
    }
    unset($row['session_version']);
    return $row;
}

function reset_session(): void {
    $_SESSION = [];
    session_regenerate_id(true);
    $_SESSION['streamfinder_csrf'] = bin2hex(random_bytes(24));
}

function require_user(): int {
    $id = (int)(session_user()['id'] ?? 0);
    if (!$id) respond(['error' => 'Bitte zuerst einloggen.'], 401);
    return $id;
}

function require_csrf(): void {
    $token = isset($_SERVER['HTTP_X_CSRF_TOKEN']) ? (string) $_SERVER['HTTP_X_CSRF_TOKEN'] : '';
    if (!$token || empty($_SESSION['streamfinder_csrf']) || !hash_equals($_SESSION['streamfinder_csrf'], $token)) {
        respond(['error' => 'Die Sitzung ist abgelaufen. Bitte lade die Seite neu.'], 403);
    }
}

function clean_name($value, int $max = 80): string {
    return mb_substr(trim(strip_tags((string) $value)), 0, $max);
}

function ensure_default_list(int $user_id): int {
    $id = statement('SELECT id FROM wp_streamfinder_lists WHERE user_id=? AND name=? ORDER BY id LIMIT 1', [$user_id,'watchlist'])->fetchColumn();
    if ($id) return (int)$id;
    $legacy = statement('SELECT id FROM wp_streamfinder_lists WHERE user_id=? AND name=? ORDER BY id LIMIT 1', [$user_id,'Meine Watchlist'])->fetchColumn();
    if ($legacy) {
        statement('UPDATE wp_streamfinder_lists SET name=? WHERE id=? AND user_id=?', ['watchlist',$legacy,$user_id]);
        return (int)$legacy;
    }
    statement('INSERT INTO wp_streamfinder_lists (user_id,name) VALUES (?,?)', [$user_id,'watchlist']);
    return (int)streamfinder_db()->lastInsertId();
}

function owned_list(int $list_id, int $user_id): bool {
    return (bool)statement('SELECT id FROM wp_streamfinder_lists WHERE id=? AND user_id=?', [$list_id,$user_id])->fetchColumn();
}

function fetch_json(string $url, ?array $payload = null, array $headers = []): ?array {
    $handle = curl_init($url);
    curl_setopt_array($handle, [
        CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 3, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_ENCODING => '', CURLOPT_HTTPHEADER => $headers,
        CURLOPT_USERAGENT => 'Streamfinder/3.0 (+https://streamfinder.moritzvollmer.de)',
    ]);
    if ($payload !== null) curl_setopt($handle, CURLOPT_POSTFIELDS, json_encode($payload));
    $body = curl_exec($handle);
    $status = curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
    if ($body === false || $status < 200 || $status >= 300) return null;
    $data = json_decode($body, true);
    return is_array($data) ? $data : null;
}

function remote_json(string $url): array {
    $data = fetch_json($url);
    if ($data === null) respond(['error' => 'Der Filmdienst ist gerade nicht erreichbar.'], 502);
    return $data;
}

function poster_url(array $entry): ?string {
    if (empty($entry['i']['imageUrl'])) return null;
    return preg_replace('/\._V1_.*\.jpg$/', '._V1_SX300.jpg', (string) $entry['i']['imageUrl']);
}

// German presentation metadata, independent of the original language of a film.
// IMDb IDs remain unchanged so existing list entries and provider links still match.
function german_metadata(array $ids): array {
    $result = []; $missing = [];
    foreach (array_unique($ids) as $id) {
        if (!preg_match('/^tt\d+$/', (string)$id)) continue;
        $cached = cache_read('sf_de_v2_' . $id);
        if (is_array($cached)) $result[$id] = $cached;
        else $missing[] = $id;
    }
    foreach (array_chunk($missing, 20) as $batch) {
        $fields = [];
        foreach ($batch as $i => $id) {
            $fields[] = 't'.$i.':title(id:"'.$id.'"){titleText{text} originalTitleText{text} ratingsSummary{aggregateRating} plot{plotText{plainText}} genres{genres{text}}}';
        }
        $json = fetch_json('https://api.graphql.imdb.com/', ['query' => '{'.implode(' ', $fields).'}'], [
            'Content-Type: application/json','Accept-Language: de-DE,de;q=0.9',
            'x-imdb-client-name: imdb-web-next-localized','x-imdb-user-country: DE','x-imdb-user-language: de-DE',
        ]);
        if (!$json) continue;
        foreach ($batch as $i => $id) {
            $entry = $json['data']['t'.$i] ?? null;
            if (!is_array($entry) || empty($entry['titleText']['text'])) continue;
            $meta = ['title'=>(string)$entry['titleText']['text'],
                'original_title'=>(string)($entry['originalTitleText']['text']??''),
                'overview'=>(string)($entry['plot']['plotText']['plainText']??''),
                'rating'=>$entry['ratingsSummary']['aggregateRating'] ?? null,
                'genres'=>array_column($entry['genres']['genres']??[], 'text')];
            $result[$id] = $meta;
            cache_write('sf_de_v2_'.$id, $meta, 7 * 86400);
        }
    }
    return $result;
}

function localize_entries(array $entries, string $id_key = 'id'): array {
    $metadata = german_metadata(array_column($entries, $id_key));
    foreach ($entries as &$entry) {
        $meta = $metadata[$entry[$id_key]] ?? null;
        $entry['original_title'] = $meta['original_title'] ?? $entry['title'];
        if ($meta) $entry['title'] = $meta['title'];
        // Do not quietly display an English synopsis when a German one is absent.
        $entry['overview'] = $meta['overview'] ?? '';
        $map = ['Action'=>'Action','Adventure'=>'Abenteuer','Animation'=>'Animation','Biography'=>'Biografie',
            'Comedy'=>'Komödie','Crime'=>'Krimi','Documentary'=>'Dokumentation','Drama'=>'Drama','Family'=>'Familie',
            'Fantasy'=>'Fantasy','History'=>'Geschichte','Horror'=>'Horror','Music'=>'Musik','Musical'=>'Musical',
            'Mystery'=>'Mystery','Romance'=>'Romanze','Sci-Fi'=>'Science-Fiction','Sport'=>'Sport',
            'Thriller'=>'Thriller','War'=>'Krieg','Western'=>'Western','Short'=>'Kurzfilm','News'=>'Nachrichten',
            'Reality-TV'=>'Reality-TV','Talk-Show'=>'Talkshow','Game-Show'=>'Spielshow'];
        $entry['genres'] = array_map(static function($g) use ($map) { return $map[$g] ?? $g; }, $meta['genres'] ?? $entry['genres'] ?? []);
        $entry['rating'] = $meta['rating'] ?? null;
        $entry['metadata_language'] = $meta ? 'de' : 'original';
    }
    unset($entry);
    return $entries;
}

// Keep IMDb's typo-tolerant suggestions, then broaden sparse result sets with
// a significant title word/prefix. Exact-query suggestions always stay first.
function search_suggestions(string $query): array {
    $cache_key = 'sf_search_titles_v3_' . md5(mb_strtolower($query));
    $cached = cache_read($cache_key);
    if (is_array($cached)) return $cached;
    $read = static function(string $term): array {
        $json = remote_json('https://v3.sg.media-imdb.com/suggestion/titles/x/' . rawurlencode(mb_strtolower($term)) . '.json');
        return array_values(array_filter($json['d'] ?? [], static function($entry) {
            return !empty($entry['l']) && preg_match('/^tt\d+$/', (string)($entry['id'] ?? ''));
        }));
    };
    $entries = $read($query);
    if (count($entries) < 3 && mb_strlen($query) >= 3) {
        $words = preg_split('/\s+/u', trim(preg_replace('/[^\p{L}\p{N}\s]/u', ' ', mb_strtolower($query))));
        $significant = array_values(array_filter($words, static function($word) {
            return mb_strlen($word) >= 3 && !in_array($word, ['der','die','das','ein','eine','und','the','and','von','mit'], true);
        }));
        $word = $significant[0] ?? '';
        $fallback = count($significant) > 1 ? $word : (mb_strlen($word) >= 5 ? mb_substr($word, 0, max(3, min(6, mb_strlen($word)-2))) : '');
        if ($fallback !== '' && $fallback !== mb_strtolower($query)) {
            $entries = array_merge($entries, $read($fallback));
        }
    }
    $unique = [];
    foreach ($entries as $entry) {
        if (!isset($unique[$entry['id']])) $unique[$entry['id']] = $entry;
        if (count($unique) >= 12) break;
    }
    $results = array_values($unique);
    cache_write($cache_key, $results, 15 * 60);
    return $results;
}

if (empty($_SESSION['streamfinder_csrf'])) $_SESSION['streamfinder_csrf'] = bin2hex(random_bytes(24));

$action = isset($_GET['action']) ? (string) $_GET['action'] : 'session';
$method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';
if (!in_array($method, ['GET', 'HEAD'], true)) require_csrf();

function validated_list_name($value): string {
    $name = clean_name($value);
    if (mb_strtolower($name) === 'watchlist') respond(['error'=>'Die Standardliste watchlist besteht bereits.'], 409);
    if ($name === '') respond(['error' => 'Bitte einen Listennamen angeben.'], 422);
    return $name;
}

function save_list_item(int $user_id, int $list_id, array $input): void {
    $media_id = clean_name($input['media_id'] ?? '', 32); $type = ($input['media_type'] ?? '') === 'tv' ? 'tv' : 'movie'; $title = clean_name($input['title'] ?? '', 255);
    if (!$media_id || !$title) respond(['error' => 'Titel ist unvollständig.'], 422);
    $poster = (string)($input['poster'] ?? '');
    if (!in_array(parse_url($poster, PHP_URL_SCHEME), ['http','https'], true)) $poster = '';
    statement('INSERT INTO wp_streamfinder_items(list_id,user_id,media_id,media_type,title,year,poster,overview)
        VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(list_id,media_id,media_type)
        DO UPDATE SET title=excluded.title,poster=excluded.poster,overview=excluded.overview',
        [$list_id,$user_id,$media_id,$type,$title,clean_name($input['year']??'',12),$poster,strip_tags((string)($input['overview']??''))]);
}

if ($action === 'session') {
    $user = session_user();
    respond(['user' => $user, 'csrf' => $_SESSION['streamfinder_csrf']]);
}

if ($action === 'signup' && $method === 'POST') {
    $input = body();
    $username = clean_name($input['username'] ?? '', 60);
    $email = trim((string) ($input['email'] ?? ''));
    $password = (string) ($input['password'] ?? '');
    if (mb_strlen($username) < 2 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 8) respond(['error' => 'Bitte Username, gültige E-Mail und mindestens 8 Passwortzeichen angeben.'], 422);
    $exists = statement("SELECT id FROM wp_streamfinder_users WHERE username=? OR email=?", [$username, $email])->fetchColumn();
    if ($exists) respond(['error' => 'Username oder E-Mail ist bereits registriert.'], 409);
    streamfinder_db()->beginTransaction();
    statement('INSERT INTO wp_streamfinder_users(username,email,password_hash) VALUES(?,?,?)', [$username,$email,password_hash($password,PASSWORD_DEFAULT)]);
    $userId = (int)streamfinder_db()->lastInsertId();
    ensure_default_list($userId);
    streamfinder_db()->commit();
    session_regenerate_id(true);
    $_SESSION['streamfinder_user_id'] = $userId;
    $_SESSION['streamfinder_version'] = 0;
    respond(['user' => ['id' => $userId, 'username' => $username, 'email' => $email]], 201);
}

if ($action === 'login' && $method === 'POST') {
    $input = body();
    $login = trim((string) ($input['login'] ?? ''));
    $row = statement("SELECT id,username,email,password_hash,session_version FROM wp_streamfinder_users WHERE username=? OR email=? LIMIT 1", [$login, $login])->fetch();
    if (!$row || !password_verify((string) ($input['password'] ?? ''), $row['password_hash'])) respond(['error' => 'Login oder Passwort ist falsch.'], 401);
    session_regenerate_id(true);
    $_SESSION['streamfinder_user_id'] = (int) $row['id'];
    $_SESSION['streamfinder_version'] = (int)$row['session_version'];
    ensure_default_list((int) $row['id']);
    respond(['user' => ['id' => (int) $row['id'], 'username' => $row['username'], 'email' => $row['email']]]);
}

if (in_array($action, ['account-email','account-password','account-delete'], true) && $method === 'POST') {
    require_once __DIR__ . '/account.php';
    change_account($action, require_user(), body());
}

if ($action === 'logout' && $method === 'POST') {
    reset_session();
    respond(['ok' => true, 'csrf' => $_SESSION['streamfinder_csrf']]);
}

if ($action === 'list-share' && in_array($method, ['POST', 'DELETE'], true)) {
    $user_id = require_user();
    $list_id = (int)(body()['list_id'] ?? 0);
    $list = owned_list($list_id, $user_id);
    if (!$list) respond(['error'=>'Liste nicht gefunden.'], 404);
    if ($list_id === ensure_default_list($user_id)) respond(['error'=>'Bitte wähle eine selbst erstellte Liste.'], 422);
    if ($method === 'DELETE') {
        statement('DELETE FROM sf_list_shares WHERE list_id=? AND EXISTS
            (SELECT 1 FROM wp_streamfinder_lists WHERE id=? AND user_id=?)', [$list_id,$list_id,$user_id]);
        respond(['ok'=>true]);
    }
    $db = streamfinder_db();
    $db->beginTransaction();
    statement('INSERT INTO sf_list_shares (list_id,token)
        SELECT id,? FROM wp_streamfinder_lists WHERE id=? AND user_id=?
        ON CONFLICT(list_id) DO NOTHING', [bin2hex(random_bytes(12)), $list_id, $user_id]);
    $token = statement('SELECT token FROM sf_list_shares WHERE list_id=?', [$list_id])->fetchColumn();
    $db->commit();
    if (!$token) respond(['error'=>'Liste nicht gefunden.'], 404);
    respond(['token'=>$token]);
}

if ($action === 'shared-list' && $method === 'GET') {
    $token = (string)($_GET['token'] ?? '');
    $missing = ['error'=>'Diese Liste ist nicht verfügbar. Der Freigabelink ist ungültig oder wurde aufgehoben.'];
    if (!preg_match('/^(?:[a-f0-9]{24}|[a-f0-9]{48})$/D', $token)) respond($missing, 404);
    $db = streamfinder_db();
    $db->beginTransaction();
    $list = statement('SELECT l.id,l.user_id,l.name FROM sf_list_shares s JOIN wp_streamfinder_lists l ON l.id=s.list_id
        WHERE s.token=?', [$token])->fetch();
    if (!$list) { $db->commit(); respond($missing, 404); }
    $items = statement('SELECT media_id AS id,media_type AS type,title,year,poster FROM wp_streamfinder_items
        WHERE list_id=? AND user_id=? ORDER BY created_at DESC,id DESC', [$list['id'],$list['user_id']])->fetchAll();
    $db->commit();
    respond(['name'=>$list['name'], 'items'=>$items]);
}

if ($action === 'lists' && $method === 'GET') {
    $user_id = require_user();
    ensure_default_list($user_id);
    $lists = statement("SELECT l.id,l.name,l.created_at,COUNT(i.id) item_count FROM wp_streamfinder_lists l LEFT JOIN wp_streamfinder_items i ON i.list_id=l.id WHERE l.user_id=? GROUP BY l.id ORDER BY l.id", [$user_id])->fetchAll();
    foreach ($lists as &$list) { $list['id'] = (int) $list['id']; $list['item_count'] = (int) $list['item_count']; }
    $saved_ids = [];
    if (isset($_GET['media_id'], $_GET['media_type'])) {
        $saved_ids = array_map('intval', statement('SELECT list_id FROM wp_streamfinder_items WHERE user_id=? AND media_id=? AND media_type=?',
            [$user_id,clean_name($_GET['media_id'],32),$_GET['media_type'] === 'tv' ? 'tv' : 'movie'])->fetchAll(PDO::FETCH_COLUMN));
    }
    $summary = [];
    if (($_GET['include'] ?? '') === 'assignment_counts') {
        $rows = statement('SELECT media_type, media_id, COUNT(DISTINCT list_id) AS list_count
            FROM wp_streamfinder_items WHERE user_id=? GROUP BY media_type, media_id', [$user_id]);
        $counts = [];
        foreach ($rows as $row) {
            $counts[$row['media_type'].'-'.$row['media_id']] = (int) $row['list_count'];
        }
        $summary['assignment_counts'] = (object) $counts;
        $title_count = count($counts);
    } else {
        $title_count = (int) statement(
            'SELECT COUNT(*) FROM (SELECT DISTINCT media_type, media_id FROM wp_streamfinder_items WHERE user_id=?)',
            [$user_id]
        )->fetchColumn();
    }
    respond(['lists' => $lists, 'default_list_id' => ensure_default_list($user_id), 'saved_ids' => $saved_ids, 'title_count' => $title_count] + $summary);
}

if ($action === 'lists' && $method === 'POST') {
    $user_id = require_user();
    $name = validated_list_name(body()['name'] ?? '');
    if (statement('SELECT id FROM wp_streamfinder_lists WHERE user_id=? AND name=?', [$user_id,$name])->fetchColumn()) respond(['error'=>'Eine Liste mit diesem Namen gibt es bereits.'], 409);
    statement('INSERT INTO wp_streamfinder_lists(user_id,name) VALUES(?,?)', [$user_id,$name]);
    respond(['list' => ['id' => (int) streamfinder_db()->lastInsertId(), 'name' => $name, 'item_count' => 0]], 201);
}

if ($action === 'list' && $method === 'PATCH') {
    $user_id = require_user(); $input = body(); $id = (int) ($input['id'] ?? 0); $name = clean_name($input['name'] ?? '');
    if (!$id || !owned_list($id, $user_id) || $name === '') respond(['error' => 'Liste nicht gefunden oder Name ungültig.'], 404);
    if ($id === ensure_default_list($user_id)) respond(['error'=>'Die Standardliste heißt immer watchlist.'], 409);
    if (mb_strtolower($name) === 'watchlist') respond(['error'=>'Dieser Name ist für die Standardliste reserviert.'], 409);
    statement('UPDATE wp_streamfinder_lists SET name=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?', [$name,$id,$user_id]);
    respond(['ok' => true]);
}

if ($action === 'list' && $method === 'DELETE') {
    $user_id = require_user(); $id = (int) (body()['id'] ?? 0);
    if (!owned_list($id, $user_id)) respond(['error' => 'Liste nicht gefunden.'], 404);
    if ($id === ensure_default_list($user_id)) respond(['error'=>'Die Standardliste watchlist bleibt bestehen.'], 409);
    $count = (int) statement("SELECT COUNT(*) FROM wp_streamfinder_lists WHERE user_id=?", [$user_id])->fetchColumn();
    if ($count <= 1) respond(['error' => 'Mindestens eine Liste muss bestehen bleiben.'], 409);
    streamfinder_db()->beginTransaction();
    statement('DELETE FROM wp_streamfinder_items WHERE list_id=? AND user_id=?', [$id,$user_id]);
    statement('DELETE FROM wp_streamfinder_lists WHERE id=? AND user_id=?', [$id,$user_id]);
    streamfinder_db()->commit();
    respond(['ok' => true]);
}

if ($action === 'items' && $method === 'GET') {
    $user_id = require_user(); $list_id = (int) ($_GET['list_id'] ?? 0);
    if (!owned_list($list_id, $user_id)) respond(['error' => 'Liste nicht gefunden.'], 404);
    $items = statement("SELECT id,media_id,media_type,title,year,poster,overview,watched,created_at FROM wp_streamfinder_items WHERE list_id=? AND user_id=? ORDER BY created_at DESC,id DESC", [$list_id, $user_id])->fetchAll();
    foreach ($items as &$item) { $item['id'] = (int) $item['id']; $item['watched'] = (bool) $item['watched']; }
    respond(['items' => localize_entries($items, 'media_id')]);
}

function assignment_list_ids($value): array {
    if (!is_array($value)) respond(['error'=>'Ungültige Listenauswahl.'], 422);
    foreach ($value as $id) {
        if (!is_int($id) || $id < 1) respond(['error'=>'Ungültige Listenauswahl.'], 422);
    }
    return array_unique($value);
}

if ($action === 'assignment' && $method === 'POST') {
    $user_id = require_user();
    $input = body();
    $ids = assignment_list_ids($input['list_ids'] ?? []);
    $remove_ids = assignment_list_ids($input['remove_list_ids'] ?? []);
    if (array_intersect($ids, $remove_ids)) respond(['error'=>'Widersprüchliche Listenauswahl.'], 422);
    if ($remove_ids && !in_array($input['media_type'] ?? '', ['movie','tv'], true)) {
        respond(['error'=>'Ungültiger Titeltyp.'], 422);
    }
    $create = isset($input['new_name']);
    if (!$create && !$ids && !$remove_ids) respond(['error'=>'Bitte wähle eine Liste aus.'], 422);
    $name = $create ? validated_list_name($input['new_name']) : '';
    if (!clean_name($input['media_id'] ?? '',32) || !clean_name($input['title'] ?? '',255)) {
        respond(['error'=>'Titel ist unvollständig.'], 422);
    }
    $db = streamfinder_db();
    $db->beginTransaction();
    foreach (array_merge($ids, $remove_ids) as $id) {
        if (!owned_list($id, $user_id)) {
            $db->rollBack();
            respond(['error'=>'Liste nicht gefunden.'], 404);
        }
    }
    $created = null;
    if ($create) {
        if (statement('SELECT id FROM wp_streamfinder_lists WHERE user_id=? AND name=?', [$user_id,$name])->fetchColumn()) {
            $db->rollBack();
            respond(['error'=>'Eine Liste mit diesem Namen gibt es bereits.'], 409);
        }
        statement('INSERT INTO wp_streamfinder_lists(user_id,name) VALUES(?,?)', [$user_id,$name]);
        $created = (int)$db->lastInsertId();
        $ids[] = $created;
    }
    foreach ($ids as $id) save_list_item($user_id, $id, $input);
    foreach ($remove_ids as $id) {
        statement('DELETE FROM wp_streamfinder_items WHERE list_id=? AND user_id=? AND media_id=? AND media_type=?',
            [$id, $user_id, clean_name($input['media_id'],32), $input['media_type']]);
    }
    $db->commit();
    respond(['ok'=>true, 'created_id'=>$created]);
}

if ($action === 'items' && $method === 'POST') {
    $user_id = require_user(); $input = body(); $list_id = (int) ($input['list_id'] ?? 0);
    if (!$list_id) $list_id = ensure_default_list($user_id);
    if (!owned_list($list_id, $user_id)) respond(['error' => 'Liste nicht gefunden.'], 404);
    save_list_item($user_id, $list_id, $input);
    respond(['ok' => true, 'list_id'=>$list_id]);
}

if ($action === 'item' && $method === 'PATCH') {
    $user_id = require_user(); $input = body(); $id = (int) ($input['id'] ?? 0);
    statement('UPDATE wp_streamfinder_items SET watched=? WHERE id=? AND user_id=?', [!empty($input['watched'])?1:0,$id,$user_id]);
    respond(['ok' => true]);
}

if ($action === 'item' && $method === 'DELETE') {
    $user_id = require_user(); $input = body();
    statement('DELETE FROM wp_streamfinder_items WHERE list_id=? AND user_id=? AND media_id=? AND media_type=?', [(int)($input['list_id']??0),$user_id,clean_name($input['media_id']??'',32),($input['media_type']??'')==='tv'?'tv':'movie']);
    respond(['ok' => true]);
}

if ($action === 'genres' && $method === 'GET') {
    $ids = explode(',', (string)($_GET['ids'] ?? ''));
    if (count($ids) > 20 || count(preg_grep('/^tt\d+$/D', $ids)) !== count($ids)) {
        respond(['error' => 'Ungültige Titelauswahl.'], 422);
    }
    $entries = array_map(static function ($id) { return ['id'=>$id, 'title'=>'']; }, $ids);
    $localized = localize_entries($entries);
    respond(['genres' => array_column($localized, 'genres', 'id'), 'ratings' => array_column($localized, 'rating', 'id')]);
}

function search_results(string $query): array {
    if ($query === '') return [];
    $suggestions = search_suggestions($query);
    $results = [];
    foreach ($suggestions as $entry) {
        if (empty($entry['id']) || strpos((string)$entry['id'], 'tt') !== 0 || empty($entry['l'])) continue;
        $qid = (string) ($entry['qid'] ?? '');
        $type = (stripos($qid, 'tv') === 0 && $qid !== 'tvMovie') ? 'tv' : 'movie';
        $results[] = ['id'=>(string)$entry['id'],'type'=>$type,'title'=>(string)$entry['l'],'year'=>(string)($entry['y']??''),'poster'=>poster_url($entry),'overview'=>(string)($entry['s']??'')];
        if (count($results) >= 12) break;
    }
    return localize_entries($results);
}

if (in_array($action, ['search','search-offers','search-subscriptions'], true)) {
    session_write_close();
    $results = search_results(clean_name($_GET['q'] ?? '', 100));
    if ($action === 'search') respond(['results'=>$results]);
    require_once __DIR__ . '/search-subscriptions.php';
    if ($action === 'search-offers') respond(['offers'=>(object)search_offer_kinds($results)]);
    respond(['included'=>search_subscriptions($results)]);
}

function usable_german_offer(array $offer): bool {
    return in_array($offer['presentationType'] ?? '', ['SD','HD','_4K'], true)
        && !empty($offer['package']['clearName'])
        && preg_match('~^https?://~i', $offer['standardWebURL'] ?? '');
}

function stream_availability(string $id, string $type, string $title): array {
    $key = 'sf_offers_de_v3_'.$type.'_'.$id;
    $cached = cache_read($key);
    if (is_array($cached)) return $cached;
    $query = <<<'GQL'
query GermanOffers($title: String!, $types: [ObjectType!]!) {
  popularTitles(country: DE, first: 10, filter: {searchQuery: $title, objectTypes: $types}) {
    edges { node { ... on MovieOrShow {
      content(country: DE, language: de) { fullPath externalIds { imdbId } credits { role name } }
      offers(country: DE, platform: WEB) {
        monetizationType presentationType retailPrice(language: de) currency elementCount
        standardWebURL package { clearName icon(profile: S100) }
      }
    } } }
  }
}
GQL;
    $response = fetch_json('https://apis.justwatch.com/graphql', [
        'query'=>$query, 'variables'=>['title'=>$title, 'types'=>[$type === 'tv' ? 'SHOW' : 'MOVIE']]
    ], ['Content-Type: application/json']);
    foreach ($response['data']['popularTitles']['edges'] ?? [] as $edge) {
        $node = $edge['node'];
        if (($node['content']['externalIds']['imdbId'] ?? null) !== $id || !is_array($node['offers'] ?? null)) continue;
        $offers = [];
        $logos = [];
        foreach ($node['offers'] as $row) {
            if (!usable_german_offer($row)) continue;
            $name = $row['package']['clearName'] ?? '';
            $link = $row['standardWebURL'] ?? '';
            $icon = $row['package']['icon'] ?? '';
            if (strpos($icon, '/icon/') === 0) {
                $logos[$name] = 'https://images.justwatch.com'.str_replace('{format}', 'webp', $icon);
            }
            $kind = $row['monetizationType'];
            $cents = null;
            if ($row['currency'] === 'EUR' && preg_match('/^(\d[\d.]*)[,]([0-9]{2})\s*€/u', trim((string)$row['retailPrice']), $price)) {
                $cents = (int)str_replace('.', '', $price[1]) * 100 + (int)$price[2];
            }
            $seasons = $type === 'tv' ? (int)$row['elementCount'] : 0;
            $offer_key = $kind.'-'.$seasons;
            $existing = $offers[$name][$offer_key] ?? null;
            if (!$existing || ($cents !== null && ($existing['cents'] === null || $cents < $existing['cents']))) {
                $offers[$name][$offer_key] = ['kind'=>$kind, 'cents'=>$cents, 'seasons'=>$seasons, 'link'=>$link];
            }
        }
        $providers = [];
        foreach ($offers as $name=>$options) {
            $options = array_values($options);
            $providers[] = ['provider_name'=>$name, 'logo'=>$logos[$name] ?? null, 'link'=>$options[0]['link'], 'offer'=>implode(', ', array_unique(array_column($options,'kind'))), 'options'=>$options];
        }
        $actors = [];
        foreach ($node['content']['credits'] ?? [] as $credit) {
            if (($credit['role'] ?? '') === 'ACTOR' && !empty($credit['name'])) $actors[] = $credit['name'];
        }
        $result = ['cast_names'=>array_values(array_unique($actors)), 'providers'=>$providers, 'offer_source'=>'https://www.justwatch.com'.$node['content']['fullPath']];
        cache_write($key, $result, 900);
        return $result;
    }

    $streams = fetch_json('https://watchhub.strem.io/stream/'.($type === 'tv' ? 'series' : 'movie').'/'.$id.'.json');
    $providers = [];
    foreach ($streams['streams'] ?? [] as $stream) {
        if (empty($stream['name']) || !preg_match('~^https?://~i', $stream['externalUrl'] ?? '')) continue;
        $providers[] = ['provider_name'=>$stream['name'], 'offer'=>$stream['title'] ?? '', 'link'=>$stream['externalUrl']];
    }
    return ['providers'=>$providers, 'offers_unavailable'=>!is_array($streams['streams'] ?? null)];
}

if ($action === 'title') {
    session_write_close(); // Remote providers can be slow; other tabs and navigation must stay responsive.
    $id = clean_name($_GET['id'] ?? '', 32); $type = ($_GET['type'] ?? '') === 'tv' ? 'tv' : 'movie';
    if (!preg_match('/^tt\d+$/', $id)) respond(['error' => 'Ungültiger Titel.'], 422);
    $stremio_type = $type === 'tv' ? 'series' : 'movie';
    $meta_json = remote_json("https://v3-cinemeta.strem.io/meta/$stremio_type/$id.json");
    $meta = $meta_json['meta'] ?? [];
    $localized = localize_entries([['id'=>$id,'type'=>$type,'title'=>(string)($meta['name']??$id),'year'=>substr((string)($meta['releaseInfo']??$meta['released']??''),0,4),'poster'=>$meta['poster']??null,'backdrop'=>!empty($meta['background'])?$meta['background']:null,'overview'=>(string)($meta['description']??''),'genres'=>array_values($meta['genre']??[])]]);
    $entry = $localized[0];
    $availability = stream_availability($id, $type, $entry['title']);
    $cast = array_values(array_filter((array)($meta['cast'] ?? []), 'is_string'));
    $other_cast = array_diff($availability['cast_names'] ?? [], $cast);
    unset($availability['cast_names']);
    $entry['credits'] = [
        'directors'=>array_values(array_filter((array)($meta['director'] ?? []), 'is_string')),
        'writers'=>array_values(array_filter((array)($meta['writer'] ?? []), 'is_string')),
        'cast'=>$cast, 'other_cast'=>array_slice(array_values($other_cast), 0, 6),
    ];
    respond(['title'=>$entry + $availability]);
}

if ($action === 'stats') {
    $count = (int) statement("SELECT COUNT(*) FROM wp_streamfinder_users")->fetchColumn();
    respond(['users' => $count]);
}

respond(['error' => 'Endpunkt nicht gefunden.'], 404);
