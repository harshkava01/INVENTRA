<?php
require_once __DIR__ . '/../includes/bootstrap.php';

$data = input();
$action = $data['action'] ?? '';

switch ($action) {

    case 'login':
        $stmt = $pdo->prepare("SELECT * FROM users WHERE email = :email AND status='active'");
        $stmt->execute([':email' => $data['email'] ?? '']);
        $user = $stmt->fetch();

        if (!$user || !password_verify($data['password'] ?? '', $user['password_hash'])) {
            log_action($pdo, "Failed login attempt for " . ($data['email'] ?? ''), 'Auth', 'failed');
            json_response(['success' => false, 'error' => 'Invalid email or password'], 401);
        }

        $_SESSION['user_id'] = $user['id'];
        $_SESSION['user_name'] = $user['full_name'];
        $_SESSION['user_email'] = $user['email'];

        log_action($pdo, "Logged in", 'Auth');
        json_response(['success' => true, 'user' => [
            'id' => $user['id'], 'name' => $user['full_name'], 'email' => $user['email']
        ]]);
        break;

    case 'signup':
        $existing = $pdo->prepare("SELECT id FROM users WHERE email = :email");
        $existing->execute([':email' => $data['email'] ?? '']);
        if ($existing->fetch()) {
            json_response(['success' => false, 'error' => 'Email already registered'], 409);
        }

        $hash = password_hash($data['password'] ?? '', PASSWORD_BCRYPT);
        $stmt = $pdo->prepare(
            "INSERT INTO users (full_name, email, password_hash, status) VALUES (:name, :email, :hash, 'active')"
        );
        $stmt->execute([
            ':name' => $data['fullName'] ?? $data['full_name'] ?? '',
            ':email' => $data['email'] ?? '',
            ':hash' => $hash,
        ]);
        json_response(['success' => true, 'id' => (int)$pdo->lastInsertId()]);
        break;

    case 'logout':
        log_action($pdo, "Logged out", 'Auth');
        session_destroy();
        json_response(['success' => true]);
        break;

    case 'me':
        if (empty($_SESSION['user_id'])) json_response(['success' => false], 401);
        json_response(['success' => true, 'user' => [
            'id' => $_SESSION['user_id'], 'name' => $_SESSION['user_name'], 'email' => $_SESSION['user_email']
        ]]);
        break;

    default:
        json_response(['success' => false, 'error' => 'Unknown action'], 400);
}
