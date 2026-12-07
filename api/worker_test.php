<?php

require_once __DIR__ . '/../includes/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');

try {

    $stmt = $pdo->query("SELECT COUNT(*) AS total FROM products");

    $result = $stmt->fetch();

    echo json_encode([
        'success' => true,
        'message' => 'MySQL connection working',
        'products' => (int)$result['total']
    ]);

} catch (Throwable $e) {

    http_response_code(500);

    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}