<?php

require_once __DIR__ . '/../includes/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');

// ===============================
// WORKER SECURITY KEY
// ===============================

$WORKER_KEY = 'InventraWorker_2026_X7p9K2';

$receivedKey = $_SERVER['HTTP_X_WORKER_KEY'] ?? '';

if (
    empty($receivedKey) ||
    !hash_equals($WORKER_KEY, $receivedKey)
) {

    http_response_code(401);

    echo json_encode([
        'success' => false,
        'error' => 'Unauthorized'
    ]);

    exit;
}


// ===============================
// READ JSON REQUEST
// ===============================

$raw = file_get_contents('php://input');

$data = json_decode($raw, true);

if (!is_array($data)) {

    http_response_code(400);

    echo json_encode([
        'success' => false,
        'error' => 'Invalid JSON'
    ]);

    exit;
}


// ===============================
// TEST MYSQL
// ===============================

try {

    $stmt = $pdo->query(
        "SELECT COUNT(*) AS total FROM products"
    );

    $result = $stmt->fetch();

    echo json_encode([
        'success' => true,
        'message' => 'Worker to MySQL endpoint working',
        'products' => (int)$result['total']
    ]);

} catch (Throwable $e) {

    http_response_code(500);

    echo json_encode([
        'success' => false,
        'error' => 'Database operation failed'
    ]);
}