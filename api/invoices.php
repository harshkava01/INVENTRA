<?php
require_once __DIR__ . '/../includes/bootstrap.php';

$data = input();
$action = $data['action'] ?? ($_GET['action'] ?? 'list');

switch ($action) {

    case 'list':
        $stmt = $pdo->query("SELECT * FROM invoices ORDER BY id DESC");
        $invoicesList = $stmt->fetchAll();

        // Attach each invoice's line items so the table/stat cards can show item count + total
        $itemsStmt = $pdo->prepare("SELECT * FROM invoice_items WHERE invoice_id = :id");
        foreach ($invoicesList as &$inv) {
            $itemsStmt->execute([':id' => $inv['id']]);
            $inv['items'] = $itemsStmt->fetchAll();
        }
        unset($inv);

        json_response(['success' => true, 'data' => $invoicesList]);
        break;

    case 'get':
        $id = (int)($_GET['id'] ?? $data['id'] ?? 0);
        $stmt = $pdo->prepare("SELECT * FROM invoices WHERE id = :id");
        $stmt->execute([':id' => $id]);
        $inv = $stmt->fetch();
        if (!$inv) json_response(['success' => false, 'error' => 'Not found'], 404);
        $itemsStmt = $pdo->prepare("SELECT * FROM invoice_items WHERE invoice_id = :id");
        $itemsStmt->execute([':id' => $id]);
        $inv['items'] = $itemsStmt->fetchAll();
        json_response(['success' => true, 'data' => $inv]);
        break;

    case 'create':
    case 'update':
        $isUpdate = $action === 'update';
        $items = $data['items'] ?? [];
        $subtotal = array_reduce($items, fn($sum, $it) => $sum + ($it['qty'] * $it['unit_price']), 0);
        $discount = (float)($data['discount'] ?? 0);
        $taxPercent = (float)($data['tax_percent'] ?? 0);
        $taxAmount = round(($subtotal - $discount) * $taxPercent / 100, 2);
        $grandTotal = $subtotal - $discount + $taxAmount;
        $amountPaid = (float)($data['amount_paid'] ?? 0);

        $pdo->beginTransaction();
        try {
            $fields = [
                ':order_id' => $data['order_id'] ?? null,
                ':order_ref' => $data['order_ref'] ?? '',
                ':customer_id' => $data['customer_id'] ?? null,
                ':customer_name' => $data['customer_name'] ?? '',
                ':customer_email' => $data['customer_email'] ?? '',
                ':issue_date' => $data['issue_date'] ?? null,
                ':due_date' => $data['due_date'] ?? null,
                ':status' => $data['status'] ?? 'draft',
                ':payment_method' => $data['payment_method'] ?? '',
                ':billing_address' => $data['billing_address'] ?? '',
                ':subtotal' => $subtotal,
                ':discount' => $discount,
                ':tax_percent' => $taxPercent,
                ':tax_amount' => $taxAmount,
                ':grand_total' => $grandTotal,
                ':amount_paid' => $amountPaid,
                ':notes' => $data['notes'] ?? '',
            ];

            if ($isUpdate) {
                $id = (int)$data['id'];
                $fields[':id'] = $id;
                $stmt = $pdo->prepare(
                    "UPDATE invoices SET order_id=:order_id, order_ref=:order_ref, customer_id=:customer_id,
                     customer_name=:customer_name, customer_email=:customer_email, issue_date=:issue_date,
                     due_date=:due_date, status=:status, payment_method=:payment_method,
                     billing_address=:billing_address, subtotal=:subtotal, discount=:discount,
                     tax_percent=:tax_percent, tax_amount=:tax_amount, grand_total=:grand_total,
                     amount_paid=:amount_paid, notes=:notes WHERE id=:id"
                );
                $stmt->execute($fields);
                $pdo->prepare("DELETE FROM invoice_items WHERE invoice_id = :id")->execute([':id' => $id]);
            } else {
                $fields[':invoice_number'] = $data['invoice_number'] ?? ('INV-' . time());
                $stmt = $pdo->prepare(
                    "INSERT INTO invoices (invoice_number, order_id, order_ref, customer_id, customer_name,
                     customer_email, issue_date, due_date, status, payment_method, billing_address,
                     subtotal, discount, tax_percent, tax_amount, grand_total, amount_paid, notes)
                     VALUES (:invoice_number, :order_id, :order_ref, :customer_id, :customer_name,
                     :customer_email, :issue_date, :due_date, :status, :payment_method, :billing_address,
                     :subtotal, :discount, :tax_percent, :tax_amount, :grand_total, :amount_paid, :notes)"
                );
                $stmt->execute($fields);
                $id = (int)$pdo->lastInsertId();
            }

            $itemStmt = $pdo->prepare(
                "INSERT INTO invoice_items (invoice_id, product_id, name, sku, qty, unit_price)
                 VALUES (:invoice_id, :product_id, :name, :sku, :qty, :unit_price)"
            );
            foreach ($items as $it) {
                $itemStmt->execute([
                    ':invoice_id' => $id,
                    ':product_id' => $it['product_id'] ?? null,
                    ':name' => $it['name'] ?? '',
                    ':sku' => $it['sku'] ?? '',
                    ':qty' => $it['qty'] ?? 1,
                    ':unit_price' => $it['unit_price'] ?? 0,
                ]);
            }

            $pdo->commit();
            log_action($pdo, ($isUpdate ? "Updated" : "Created") . " invoice #$id", 'Invoices');
            json_response(['success' => true, 'id' => $id]);
        } catch (Exception $e) {
            $pdo->rollBack();
            json_response(['success' => false, 'error' => $e->getMessage()], 500);
        }
        break;

    case 'delete':
        $id = (int)($data['id'] ?? 0);
        $pdo->prepare("DELETE FROM invoices WHERE id = :id")->execute([':id' => $id]);
        log_action($pdo, "Deleted invoice #$id", 'Invoices');
        json_response(['success' => true]);
        break;

    default:
        json_response(['success' => false, 'error' => 'Unknown action'], 400);
}   