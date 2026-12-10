<?php
declare(strict_types=1);

function change_account(string $action, int $user_id, array $input): void {
    $row = statement('SELECT id,username,email,password_hash,session_version FROM wp_streamfinder_users WHERE id=?', [$user_id])->fetch();
    $password = $input['current_password'] ?? null;
    if (!$row || !is_string($password) || str_contains($password, "\0") || !password_verify($password, $row['password_hash'])) {
        respond(['error'=>'Das aktuelle Passwort ist falsch.'], 403);
    }

    if ($action === 'account-email') {
        $email = is_string($input['email'] ?? null) ? trim($input['email']) : '';
        if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)) respond(['error'=>'Gib eine gültige E-Mail-Adresse ein.'], 422);
    } elseif ($action === 'account-password') {
        $new = $input['new_password'] ?? null;
        if (!is_string($new) || mb_strlen($new) < 8 || strlen($new) > 72 || str_contains($new, "\0")) {
            respond(['error'=>'Verwende mindestens 8 Zeichen und höchstens 72 Byte für dein neues Passwort.'], 422);
        }
        if (password_verify($new, $row['password_hash'])) respond(['error'=>'Wähle ein anderes Passwort als bisher.'], 422);
        $new_hash = password_hash($new, PASSWORD_DEFAULT);
    } elseif (($input['confirm_delete'] ?? false) !== true) {
        respond(['error'=>'Bestätige die endgültige Kontolöschung.'], 422);
    }

    $db = streamfinder_db();
    $db->exec('BEGIN IMMEDIATE');
    try {
        $version = statement('SELECT session_version FROM wp_streamfinder_users WHERE id=?', [$user_id])->fetchColumn();
        if ($version === false || (int)$version !== (int)($_SESSION['streamfinder_version'] ?? 0)) {
            $db->exec('ROLLBACK');
            respond(['error'=>'Bitte melde dich erneut an.'], 401);
        }
        if ($action === 'account-email') {
            if (statement('SELECT id FROM wp_streamfinder_users WHERE id<>? AND (email=? OR username=?)', [$user_id,$email,$email])->fetchColumn()) {
                $db->exec('ROLLBACK');
                respond(['error'=>'Diese E-Mail-Adresse ist bereits vergeben.'], 409);
            }
            statement('UPDATE wp_streamfinder_users SET email=? WHERE id=?', [$email,$user_id]);
        } elseif ($action === 'account-password') {
            statement('UPDATE wp_streamfinder_users SET password_hash=?, session_version=session_version+1 WHERE id=?', [$new_hash,$user_id]);
        } else {
            statement('DELETE FROM sf_list_shares WHERE list_id IN (SELECT id FROM wp_streamfinder_lists WHERE user_id=?)', [$user_id]);
            statement('DELETE FROM wp_streamfinder_items WHERE user_id=?', [$user_id]);
            statement('DELETE FROM wp_streamfinder_lists WHERE user_id=?', [$user_id]);
            statement('DELETE FROM wp_streamfinder_users WHERE id=?', [$user_id]);
        }
        $db->exec('COMMIT');
    } catch (Throwable $error) {
        $db->exec('ROLLBACK');
        throw $error;
    }

    if ($action === 'account-delete') reset_session();
    if ($action === 'account-password') {
        session_regenerate_id(true);
        $_SESSION['streamfinder_version'] = (int)$version + 1;
    }
    respond(['ok'=>true, 'csrf'=>$_SESSION['streamfinder_csrf'], 'email'=>$action === 'account-email' ? $email : null]);
}
