<?php
require_once __DIR__ . '/../includes/bootstrap.php';

// Sweep for anything that's aged past 3 days and mark it delivered before
// we do anything else, so every response below (list, get, dashboard, etc.)
// reflects the current, correct status.
auto_deliver_aged_orders($pdo);

$data = input();
$action = $data['action'] ?? ($_GET['action'] ?? 'list');

switch ($action) {

    case 'list':
        $stmt = $pdo->query("SELECT * FROM orders ORDER BY id DESC");
        $ordersList = $stmt->fetchAll();

        // Attach each order's line items so the table can show item count + total
        $itemsStmt = $pdo->prepare("SELECT * FROM order_items WHERE order_id = :id");
        foreach ($ordersList as &$order) {
            $itemsStmt->execute([':id' => $order['id']]);
            $order['items'] = $itemsStmt->fetchAll();
        }
        unset($order);

        json_response(['success' => true, 'data' => $ordersList]);
        break;

    case 'get':
        $id = (int)($_GET['id'] ?? $data['id'] ?? 0);
        $stmt = $pdo->prepare("SELECT * FROM orders WHERE id = :id");
        $stmt->execute([':id' => $id]);
        $order = $stmt->fetch();
        if (!$order) json_response(['success' => false, 'error' => 'Not found'], 404);

        $itemsStmt = $pdo->prepare("SELECT * FROM order_items WHERE order_id = :id");
        $itemsStmt->execute([':id' => $id]);
        $order['items'] = $itemsStmt->fetchAll();
        json_response(['success' => true, 'data' => $order]);
        break;

        case 'update_status':

    $id = (int)($data['id'] ?? 0);
    $status = trim($data['status'] ?? '');

    if ($id <= 0) {
        json_response([
            'success' => false,
            'error' => 'Invalid order ID'
        ], 400);
    }

    if ($status === '') {
        json_response([
            'success' => false,
            'error' => 'Status is required'
        ], 400);
    }

    $allowedStatuses = [
        'Pending',
        'Processing',
        'Completed',
        'Cancelled'
    ];

    $validStatus = null;

    foreach ($allowedStatuses as $allowedStatus) {

        if (strcasecmp($allowedStatus, $status) === 0) {
            $validStatus = $allowedStatus;
            break;
        }
    }

    if ($validStatus === null) {
        json_response([
            'success' => false,
            'error' => 'Invalid status'
        ], 400);
    }

    $stmt = $pdo->prepare(
        "UPDATE orders
         SET status = :status
         WHERE id = :id"
    );

    $stmt->execute([
        ':status' => $validStatus,
        ':id' => $id
    ]);

    if ($stmt->rowCount() === 0) {

        $check = $pdo->prepare(
            "SELECT id
             FROM orders
             WHERE id = :id"
        );

        $check->execute([
            ':id' => $id
        ]);

        if (!$check->fetch()) {

            json_response([
                'success' => false,
                'error' => 'Order not found'
            ], 404);
        }
    }

    json_response([
        'success' => true,
        'id' => $id,
        'status' => $validStatus,
        'message' => 'Order status updated successfully'
    ]);

    break;
        
    case 'create':
    case 'update':
        $isUpdate = $action === 'update';
        $items = $data['items'] ?? [];               // array of {name, sku, qty, unit_price, product_id}
        $grandTotal = array_reduce($items, fn($sum, $it) => $sum + ($it['qty'] * $it['unit_price']), 0);

        $pdo->beginTransaction();
        try {
            if ($isUpdate) {
                $id = (int)$data['id'];
                $stmt = $pdo->prepare(
                    "UPDATE orders SET customer_id=:customer_id, customer_name=:customer_name,
                     customer_phone=:customer_phone, order_date=:order_date, expected_date=:expected_date,
                     channel=:channel, status=:status, payment_status=:payment_status,
                     payment_method=:payment_method, shipping_address=:shipping_address,
                     notes=:notes, grand_total=:grand_total WHERE id=:id"
                );
                $stmt->execute([
                    ':customer_id' => $data['customer_id'] ?? null,
                    ':customer_name' => $data['customer_name'] ?? '',
                    ':customer_phone' => $data['customer_phone'] ?? '',
                    ':order_date' => $data['order_date'] ?? null,
                    ':expected_date' => $data['expected_date'] ?? null,
                    ':channel' => $data['channel'] ?? 'in-store',
                    ':status' => $data['status'] ?? 'pending',
                    ':payment_status' => $data['payment_status'] ?? 'unpaid',
                    ':payment_method' => $data['payment_method'] ?? '',
                    ':shipping_address' => $data['shipping_address'] ?? '',
                    ':notes' => $data['notes'] ?? '',
                    ':grand_total' => $grandTotal,
                    ':id' => $id,
                ]);
                $pdo->prepare("DELETE FROM order_items WHERE order_id = :id")->execute([':id' => $id]);
            } else {
                // ---- Resolve or auto-create the customer for this order ----
                $customerId = !empty($data['customer_id']) ? (int) $data['customer_id'] : null;
                $customerName = trim($data['customer_name'] ?? '');
                $customerPhone = trim($data['customer_phone'] ?? '');
                $customerWasCreated = false;

                if (!$customerId && $customerPhone !== '') {
                    // Try to match an existing customer by phone number first
                    $find = $pdo->prepare("SELECT id FROM customers WHERE phone = :phone LIMIT 1");
                    $find->execute([':phone' => $customerPhone]);
                    $existing = $find->fetch();
                    if ($existing) {
                        $customerId = (int) $existing['id'];
                    }
                }

                if (!$customerId && $customerName !== '') {
                    // No existing customer matched (or no phone given) - add them as a new customer
                    $insertCustomer = $pdo->prepare(
                        "INSERT INTO customers (name, phone, status, total_orders, total_spend, last_order_date)
                         VALUES (:name, :phone, 'active', 0, 0, :last_order_date)"
                    );
                    $insertCustomer->execute([
                        ':name' => $customerName,
                        ':phone' => $customerPhone,
                        ':last_order_date' => $data['order_date'] ?? date('Y-m-d'),
                    ]);
                    $customerId = (int) $pdo->lastInsertId();
                    $customerWasCreated = true;
                }

                $stmt = $pdo->prepare(
                    "INSERT INTO orders (order_number, customer_id, customer_name, customer_phone,
                     order_date, expected_date, channel, status, payment_status, payment_method,
                     shipping_address, notes, grand_total)
                     VALUES (:order_number, :customer_id, :customer_name, :customer_phone,
                     :order_date, :expected_date, :channel, :status, :payment_status, :payment_method,
                     :shipping_address, :notes, :grand_total)"
                );
                $orderNumber = $data['order_number'] ?? ('ORD-' . time());
                $stmt->execute([
                    ':order_number' => $orderNumber,
                    ':customer_id' => $customerId,
                    ':customer_name' => $customerName,
                    ':customer_phone' => $customerPhone,
                    ':order_date' => $data['order_date'] ?? null,
                    ':expected_date' => $data['expected_date'] ?? null,
                    ':channel' => $data['channel'] ?? 'in-store',
                    ':status' => $data['status'] ?? 'pending',
                    ':payment_status' => $data['payment_status'] ?? 'unpaid',
                    ':payment_method' => $data['payment_method'] ?? '',
                    ':shipping_address' => $data['shipping_address'] ?? '',
                    ':notes' => $data['notes'] ?? '',
                    ':grand_total' => $grandTotal,
                ]);
                $id = (int)$pdo->lastInsertId();

                // Keep the customer's order count / lifetime spend up to date
                // (covers both a brand-new customer and one that already existed)
                if ($customerId) {
                    $pdo->prepare(
                        "UPDATE customers
                         SET total_orders = total_orders + 1,
                             total_spend = total_spend + :amount,
                             last_order_date = :last_order_date
                         WHERE id = :id"
                    )->execute([
                        ':amount' => $grandTotal,
                        ':last_order_date' => $data['order_date'] ?? date('Y-m-d'),
                        ':id' => $customerId,
                    ]);
                }
            }

            $itemStmt = $pdo->prepare(
                "INSERT INTO order_items (order_id, product_id, name, sku, qty, unit_price)
                 VALUES (:order_id, :product_id, :name, :sku, :qty, :unit_price)"
            );

            // Only brand-new orders deduct stock here - editing an existing
            // order's items does not currently re-adjust stock (that would
            // need diffing old vs. new quantities per product).
            $stockCheck  = $pdo->prepare("SELECT id, name, stock FROM products WHERE id = :id FOR UPDATE");
            $stockUpdate = $pdo->prepare("UPDATE products SET stock = stock - :qty WHERE id = :id");

            // Keep the Inventory tab moving in lockstep with the Products
            // tab: whenever an order deducts a product's stock, mirror that
            // same deduction onto its Inventory row (Main Warehouse) so the
            // Inventory tab shows the real, live quantity left immediately -
            // not just Products. Logs a "Stock Out" movement too, same as
            // the "Stock In" movement Purchases logs on receiving.
            $DEFAULT_WAREHOUSE = 'Main Warehouse';
            $findInventory   = $pdo->prepare(
                "SELECT id, stock_on_hand FROM inventory WHERE product_id = :pid AND warehouse = :wh LIMIT 1"
            );
            $createInventory = $pdo->prepare(
                "INSERT INTO inventory (product_id, warehouse, stock_on_hand, reserved, reorder_level, unit, unit_cost, notes)
                 VALUES (:pid, :wh, 0, 0, 5, 'pcs', 0, 'Auto-created to keep Inventory in sync with Products')"
            );
            $bumpInventoryStock = $pdo->prepare(
                "UPDATE inventory SET stock_on_hand = stock_on_hand - :qty WHERE id = :id"
            );
            $logMovement = $pdo->prepare(
                "INSERT INTO inventory_movements (inventory_id, type, change_qty, reason, notes)
                 VALUES (:inv_id, 'Stock Out', :qty, :reason, :notes)"
            );

            foreach ($items as $it) {
                $qty = (int) ($it['qty'] ?? 1);

                if (!$isUpdate && !empty($it['product_id'])) {
                    $stockCheck->execute([':id' => $it['product_id']]);
                    $product = $stockCheck->fetch();
                    if ($product) {
                        if ((int) $product['stock'] < $qty) {
                            throw new Exception(
                                "Not enough stock for \"{$product['name']}\" — only {$product['stock']} left, but {$qty} were ordered."
                            );
                        }
                        $stockUpdate->execute([':qty' => $qty, ':id' => $it['product_id']]);

                        // Mirror the same deduction onto the matching Inventory row.
                        $findInventory->execute([':pid' => $it['product_id'], ':wh' => $DEFAULT_WAREHOUSE]);
                        $invRow = $findInventory->fetch();
                        if ($invRow) {
                            $invId = (int) $invRow['id'];
                        } else {
                            $createInventory->execute([':pid' => $it['product_id'], ':wh' => $DEFAULT_WAREHOUSE]);
                            $invId = (int) $pdo->lastInsertId();
                        }
                        $bumpInventoryStock->execute([':qty' => $qty, ':id' => $invId]);
                        $logMovement->execute([
                            ':inv_id' => $invId,
                            ':qty' => -$qty,
                            ':reason' => 'Sold via Order',
                            ':notes' => "Order #$id",
                        ]);
                    }
                }

                $itemStmt->execute([
                    ':order_id' => $id,
                    ':product_id' => $it['product_id'] ?? null,
                    ':name' => $it['name'] ?? '',
                    ':sku' => $it['sku'] ?? '',
                    ':qty' => $qty,
                    ':unit_price' => $it['unit_price'] ?? 0,
                ]);
            }

            // ---- Auto-generate a matching invoice for every new order ----
            // Runs only on create (not update), inside this same transaction,
            // so the order and its invoice are always created together.
            $invoiceId = null;
            $invoiceNumber = null;
            if (!$isUpdate) {
                $customerEmail = '';
                if ($customerId) {
                    $custStmt = $pdo->prepare("SELECT email FROM customers WHERE id = :id");
                    $custStmt->execute([':id' => $customerId]);
                    $customerEmail = $custStmt->fetchColumn() ?: '';
                }

                $issueDate = $data['order_date'] ?? date('Y-m-d');
                $dueDate = $data['expected_date'] ?? date('Y-m-d', strtotime($issueDate . ' +7 days'));
                $paymentStatus = $data['payment_status'] ?? 'unpaid';
                $invoiceStatus = $paymentStatus === 'paid' ? 'paid' : 'sent';
                $amountPaid = $paymentStatus === 'paid' ? $grandTotal : 0;

                $invoiceNumber = 'INV-' . time() . '-' . $id; // suffix with order id - avoids clashing with same-second invoices

                $invStmt = $pdo->prepare(
                    "INSERT INTO invoices (invoice_number, order_id, order_ref, customer_id, customer_name,
                     customer_email, issue_date, due_date, status, payment_method, billing_address,
                     subtotal, discount, tax_percent, tax_amount, grand_total, amount_paid, notes)
                     VALUES (:invoice_number, :order_id, :order_ref, :customer_id, :customer_name,
                     :customer_email, :issue_date, :due_date, :status, :payment_method, :billing_address,
                     :subtotal, :discount, :tax_percent, :tax_amount, :grand_total, :amount_paid, :notes)"
                );
                $invStmt->execute([
                    ':invoice_number' => $invoiceNumber,
                    ':order_id' => $id,
                    ':order_ref' => $orderNumber,
                    ':customer_id' => $customerId,
                    ':customer_name' => $customerName,
                    ':customer_email' => $customerEmail,
                    ':issue_date' => $issueDate,
                    ':due_date' => $dueDate,
                    ':status' => $invoiceStatus,
                    ':payment_method' => $data['payment_method'] ?? '',
                    ':billing_address' => $data['shipping_address'] ?? '',
                    ':subtotal' => $grandTotal,
                    ':discount' => 0,
                    ':tax_percent' => 0,
                    ':tax_amount' => 0,
                    ':grand_total' => $grandTotal,
                    ':amount_paid' => $amountPaid,
                    ':notes' => "Auto-generated from order $orderNumber",
                ]);
                $invoiceId = (int) $pdo->lastInsertId();

                $invItemStmt = $pdo->prepare(
                    "INSERT INTO invoice_items (invoice_id, product_id, name, sku, qty, unit_price)
                     VALUES (:invoice_id, :product_id, :name, :sku, :qty, :unit_price)"
                );
                foreach ($items as $it) {
                    $invItemStmt->execute([
                        ':invoice_id' => $invoiceId,
                        ':product_id' => $it['product_id'] ?? null,
                        ':name' => $it['name'] ?? '',
                        ':sku' => $it['sku'] ?? '',
                        ':qty' => $it['qty'] ?? 1,
                        ':unit_price' => $it['unit_price'] ?? 0,
                    ]);
                }
            }

            $pdo->commit();
            $logMsg = ($isUpdate ? "Updated" : "Created") . " order #$id";
            if (!$isUpdate && !empty($customerWasCreated)) {
                $logMsg .= " and added new customer \"$customerName\"";
            }
            if (!$isUpdate && $invoiceId) {
                $logMsg .= " and auto-generated invoice $invoiceNumber";
            }
            log_action($pdo, $logMsg, 'Orders');
            json_response([
                'success' => true,
                'id' => $id,
                'customer_id' => $customerId ?? null,
                'customer_created' => $customerWasCreated ?? false,
                'invoice_id' => $invoiceId,
                'invoice_number' => $invoiceNumber,
            ]);
        } catch (Exception $e) {
            $pdo->rollBack();
            json_response(['success' => false, 'error' => $e->getMessage()], 500);
        }
        break;

        case 'update_status':

        $id = (int)($data['id'] ?? 0);
        $status = trim($data['status'] ?? '');

        if ($id <= 0) {
            json_response([
                'success' => false,
                'error' => 'Invalid order ID'
            ], 400);
        }

        if ($status === '') {
            json_response([
                'success' => false,
                'error' => 'Status is required'
            ], 400);
        }

        $allowedStatuses = [
            'Pending',
            'Processing',
            'Completed',
            'Cancelled'
        ];

        $matchedStatus = null;

        foreach ($allowedStatuses as $allowedStatus) {
            if (strcasecmp($allowedStatus, $status) === 0) {
                $matchedStatus = $allowedStatus;
                break;
            }
        }

        if ($matchedStatus === null) {
            json_response([
                'success' => false,
                'error' => 'Invalid status'
            ], 400);
        }

        $stmt = $pdo->prepare(
            "UPDATE orders
             SET status = :status
             WHERE id = :id"
        );

        $stmt->execute([
            ':status' => $matchedStatus,
            ':id' => $id
        ]);

        if ($stmt->rowCount() === 0) {

            $check = $pdo->prepare(
                "SELECT id FROM orders WHERE id = :id"
            );

            $check->execute([
                ':id' => $id
            ]);

            if (!$check->fetch()) {
                json_response([
                    'success' => false,
                    'error' => 'Order not found'
                ], 404);
            }
        }

        log_action(
            $pdo,
            "Updated order #$id status to $matchedStatus",
            'Orders'
        );

        json_response([
            'success' => true,
            'id' => $id,
            'status' => $matchedStatus,
            'message' => 'Order status updated successfully'
        ]);

        break;
        
    case 'delete':
        $id = (int)($data['id'] ?? 0);
        $pdo->prepare("DELETE FROM orders WHERE id = :id")->execute([':id' => $id]);
        log_action($pdo, "Deleted order #$id", 'Orders');
        json_response(['success' => true]);
        break;

    default:
        json_response(['success' => false, 'error' => 'Unknown action'], 400);
}