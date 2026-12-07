<?php

require_once __DIR__ . '/../includes/bootstrap.php';

try {

    $stmt = $pdo->query("
        SELECT
            id,
            sku,
            barcode,
            name,
            description,
            category,
            category_id,
            supplier,
            supplier_id,
            unit,
            price,
            cost,
            stock,
            low_stock_threshold,
            status,
            image,
            created_at
        FROM products
        ORDER BY id DESC
    ");

    $products = $stmt->fetchAll(PDO::FETCH_ASSOC);

    json_response([
        'success' => true,
        'data' => $products
    ]);

} catch (Throwable $e) {

    json_response([
        'success' => false,
        'error' => 'Unable to load products'
    ], 500);
}