<?php
require_once __DIR__ . '/../includes/bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    // Read-only list: entries are written automatically by log_action() in bootstrap.php
    $stmt = $pdo->query("SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 200");
    json_response(['success' => true, 'data' => $stmt->fetchAll()]);
}

if ($method === 'POST') {
    $data = input();
    $action = $data['action'] ?? '';

    if ($action === 'delete') {
        $id = $data['id'] ?? null;
        if (!$id) json_response(['success' => false, 'error' => 'Missing id'], 400);
        $stmt = $pdo->prepare("DELETE FROM audit_logs WHERE id = :id");
        $stmt->execute([':id' => $id]);
        json_response(['success' => true]);
    }

    json_response(['success' => false, 'error' => 'Unknown action'], 400);
}

json_response(['success' => false, 'error' => 'Method not allowed'], 405);