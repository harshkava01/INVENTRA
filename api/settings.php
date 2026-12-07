<?php
require_once __DIR__ . '/../includes/bootstrap.php';

$data = input();
$action = $data['action'] ?? ($_GET['action'] ?? 'get');

switch ($action) {
    case 'get':
        $row = $pdo->query("SELECT * FROM business_settings ORDER BY id DESC LIMIT 1")->fetch();
        json_response(['success' => true, 'data' => $row ?: new stdClass()]);
        break;

    case 'save':
        $existing = $pdo->query("SELECT id FROM business_settings LIMIT 1")->fetch();
        $fields = [
            ':business_name' => $data['bizName'] ?? '',
            ':business_email' => $data['bizEmail'] ?? '',
            ':business_phone' => $data['bizPhone'] ?? '',
            ':business_address' => $data['bizAddress'] ?? '',
            ':gst_number' => $data['bizGST'] ?? '',
            ':currency' => $data['bizCurrency'] ?? 'INR',
            ':date_format' => $data['bizDateFormat'] ?? 'DD/MM/YYYY',
            ':timezone' => $data['bizTimezone'] ?? 'Asia/Kolkata',
            ':low_stock_threshold' => $data['lowStockThreshold'] ?? 5,
        ];
        if ($existing) {
            $fields[':id'] = $existing['id'];
            $pdo->prepare(
                "UPDATE business_settings SET business_name=:business_name, business_email=:business_email,
                 business_phone=:business_phone, business_address=:business_address, gst_number=:gst_number,
                 currency=:currency, date_format=:date_format, timezone=:timezone,
                 low_stock_threshold=:low_stock_threshold WHERE id=:id"
            )->execute($fields);
        } else {
            $pdo->prepare(
                "INSERT INTO business_settings (business_name, business_email, business_phone, business_address,
                 gst_number, currency, date_format, timezone, low_stock_threshold)
                 VALUES (:business_name, :business_email, :business_phone, :business_address,
                 :gst_number, :currency, :date_format, :timezone, :low_stock_threshold)"
            )->execute($fields);
        }
        log_action($pdo, "Updated business settings", 'Settings');
        json_response(['success' => true]);
        break;

    default:
        json_response(['success' => false, 'error' => 'Unknown action'], 400);
}
