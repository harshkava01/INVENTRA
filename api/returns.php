<?php
require_once __DIR__ . '/../includes/bootstrap.php';

$data = input();
$action = $data['action'] ?? ($_GET['action'] ?? 'list');

switch ($action) {

    case 'list':
        $stmt = $pdo->query("SELECT * FROM returns ORDER BY id DESC");
        $returnsList = $stmt->fetchAll();

        // Attach each return's line items so the table/stat cards can show item count + total
        $itemsStmt = $pdo->prepare("SELECT * FROM return_items WHERE return_id = :id");
        foreach ($returnsList as &$ret) {
            $itemsStmt->execute([':id' => $ret['id']]);
            $ret['items'] = $itemsStmt->fetchAll();
        }
        unset($ret);

        json_response(['success' => true, 'data' => $returnsList]);
        break;

    case 'get':
        $id = (int)($_GET['id'] ?? $data['id'] ?? 0);
        $stmt = $pdo->prepare("SELECT * FROM returns WHERE id = :id");
        $stmt->execute([':id' => $id]);
        $ret = $stmt->fetch();
        if (!$ret) json_response(['success' => false, 'error' => 'Not found'], 404);
        $itemsStmt = $pdo->prepare("SELECT * FROM return_items WHERE return_id = :id");
        $itemsStmt->execute([':id' => $id]);
        $ret['items'] = $itemsStmt->fetchAll();
        json_response(['success' => true, 'data' => $ret]);
        break;

    case 'create':
    case 'update':
        $isUpdate = $action === 'update';
        $items = $data['items'] ?? [];
        $grandTotal = array_reduce($items, fn($sum, $it) => $sum + ($it['qty'] * $it['unit_price']), 0);
        $restock = !empty($data['restock']) ? 1 : 0;

        $pdo->beginTransaction();
        try {
            $fields = [
                ':order_id' => $data['order_id'] ?? null,
                ':order_number' => $data['order_number'] ?? '',
                ':customer_name' => $data['customer_name'] ?? '',
                ':customer_phone' => $data['customer_phone'] ?? '',
                ':return_date' => $data['return_date'] ?? null,
                ':reason' => $data['reason'] ?? '',
                ':status' => $data['status'] ?? 'pending',
                ':refund_method' => $data['refund_method'] ?? '',
                ':restock' => $restock,
                ':notes' => $data['notes'] ?? '',
                ':grand_total' => $grandTotal,
            ];

            if ($isUpdate) {
                $id = (int)$data['id'];
                $fields[':id'] = $id;
                $stmt = $pdo->prepare(
                    "UPDATE returns SET order_id=:order_id, order_number=:order_number,
                     customer_name=:customer_name, customer_phone=:customer_phone, return_date=:return_date,
                     reason=:reason, status=:status, refund_method=:refund_method, restock=:restock,
                     notes=:notes, grand_total=:grand_total WHERE id=:id"
                );
                $stmt->execute($fields);
                $pdo->prepare("DELETE FROM return_items WHERE return_id = :id")->execute([':id' => $id]);
            } else {
                $fields[':return_number'] = $data['return_number'] ?? ('RET-' . time());
                $stmt = $pdo->prepare(
                    "INSERT INTO returns (return_number, order_id, order_number, customer_name,
                     customer_phone, return_date, reason, status, refund_method, restock, notes, grand_total)
                     VALUES (:return_number, :order_id, :order_number, :customer_name,
                     :customer_phone, :return_date, :reason, :status, :refund_method, :restock, :notes, :grand_total)"
                );
                $stmt->execute($fields);
                $id = (int)$pdo->lastInsertId();
            }

            $itemStmt = $pdo->prepare(
                "INSERT INTO return_items (return_id, product_id, name, sku, qty, unit_price)
                 VALUES (:return_id, :product_id, :name, :sku, :qty, :unit_price)"
            );
            foreach ($items as $it) {
                $itemStmt->execute([
                    ':return_id' => $id,
                    ':product_id' => $it['product_id'] ?? null,
                    ':name' => $it['name'] ?? '',
                    ':sku' => $it['sku'] ?? '',
                    ':qty' => $it['qty'] ?? 1,
                    ':unit_price' => $it['unit_price'] ?? 0,
                ]);

                // Optional: put stock back if restock was checked and the return is approved
                if ($restock && ($data['status'] ?? '') === 'approved' && !empty($it['product_id'])) {
                    $pdo->prepare("UPDATE products SET stock = stock + :qty WHERE id = :pid")
                        ->execute([':qty' => $it['qty'] ?? 0, ':pid' => $it['product_id']]);
                }
            }

            $pdo->commit();
            log_action($pdo, ($isUpdate ? "Updated" : "Created") . " return #$id", 'Returns');
            json_response(['success' => true, 'id' => $id]);
        } catch (Exception $e) {
            $pdo->rollBack();
            json_response(['success' => false, 'error' => $e->getMessage()], 500);
        }
        break;

    case 'delete':
        $id = (int)($data['id'] ?? 0);
        $pdo->prepare("DELETE FROM returns WHERE id = :id")->execute([':id' => $id]);
        log_action($pdo, "Deleted return #$id", 'Returns');
        json_response(['success' => true]);
        break;

    default:
        json_response(['success' => false, 'error' => 'Unknown action'], 400);
}