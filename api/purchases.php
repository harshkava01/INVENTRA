<?php
require_once __DIR__ . '/../includes/bootstrap.php';

$data = input();
$action = $data['action'] ?? ($_GET['action'] ?? 'list');

switch ($action) {

    case 'list':
        $stmt = $pdo->query(
            "SELECT pu.*, s.name AS supplier_name,
             (SELECT COALESCE(SUM(qty),0) FROM purchase_items WHERE purchase_id = pu.id) AS item_count
             FROM purchases pu LEFT JOIN suppliers s ON s.id = pu.supplier_id
             ORDER BY pu.id DESC"
        );
        json_response(['success' => true, 'data' => $stmt->fetchAll()]);
        break;

    case 'get':
        $id = (int)($_GET['id'] ?? $data['id'] ?? 0);
        $stmt = $pdo->prepare(
            "SELECT pu.*, s.name AS supplier_name
             FROM purchases pu LEFT JOIN suppliers s ON s.id = pu.supplier_id
             WHERE pu.id = :id"
        );
        $stmt->execute([':id' => $id]);
        $po = $stmt->fetch();
        if (!$po) json_response(['success' => false, 'error' => 'Not found'], 404);
        $itemsStmt = $pdo->prepare("SELECT * FROM purchase_items WHERE purchase_id = :id");
        $itemsStmt->execute([':id' => $id]);
        $po['items'] = $itemsStmt->fetchAll();
        json_response(['success' => true, 'data' => $po]);
        break;

    case 'create':
    case 'update':
        $isUpdate = $action === 'update';
        $items = $data['items'] ?? [];
        $grandTotal = array_reduce($items, fn($sum, $it) => $sum + ($it['qty'] * $it['unit_cost']), 0);

        $pdo->beginTransaction();
        try {
            $fields = [
                ':supplier_id' => $data['supplier_id'] ?? null,
                ':order_date' => $data['order_date'] ?? null,
                ':expected_date' => $data['expected_date'] ?? null,
                ':status' => $data['status'] ?? 'pending',
                ':payment_status' => $data['payment_status'] ?? 'unpaid',
                ':notes' => $data['notes'] ?? '',
                ':grand_total' => $grandTotal,
            ];

            if ($isUpdate) {
                $id = (int)$data['id'];
                $fields[':id'] = $id;

                // Remember the status this PO had *before* this save, so we
                // can tell whether it's only just now being marked
                // "received" (see $justReceived below) vs. already having
                // been received on a previous save.
                $prevStatusStmt = $pdo->prepare("SELECT status FROM purchases WHERE id = :id");
                $prevStatusStmt->execute([':id' => $id]);
                $previousStatus = $prevStatusStmt->fetchColumn();
                if ($previousStatus === false) $previousStatus = null;

                $stmt = $pdo->prepare(
                    "UPDATE purchases SET supplier_id=:supplier_id, order_date=:order_date,
                     expected_date=:expected_date, status=:status, payment_status=:payment_status,
                     notes=:notes, grand_total=:grand_total WHERE id=:id"
                );
                $stmt->execute($fields);
                $pdo->prepare("DELETE FROM purchase_items WHERE purchase_id = :id")->execute([':id' => $id]);
            } else {
                $previousStatus = null;   // brand-new PO - nothing "before" it
                $fields[':po_number'] = $data['po_number'] ?? ('PO-' . time());
                $stmt = $pdo->prepare(
                    "INSERT INTO purchases (po_number, supplier_id, order_date, expected_date, status,
                     payment_status, notes, grand_total)
                     VALUES (:po_number, :supplier_id, :order_date, :expected_date, :status,
                     :payment_status, :notes, :grand_total)"
                );
                $stmt->execute($fields);
                $id = (int)$pdo->lastInsertId();
            }

            // True only the moment a PO *becomes* "received" - whether that's
            // creating it as received straight away, or editing an existing
            // Pending/Ordered PO and changing its status to Received once the
            // goods actually arrive. If it was already "received" before this
            // save (e.g. you're just editing the notes), this stays false so
            // stock isn't added a second time.
            $justReceived = (($data['status'] ?? '') === 'received') && ($previousStatus !== 'received');

            // ---- Resolve every line item to a real product row ----
            // A PO line item can arrive three ways:
            //   1) product_id already set (picked from an existing product), or
            //   2) its SKU matches a product that already exists, or
            //   3) it's a brand-new item typed straight into the PO - in that
            //      case we create the product here, right now, so it shows up
            //      on the Products tab immediately (not only once received).
            $findProductById  = $pdo->prepare("SELECT id FROM products WHERE id = :id");
            $findProductBySku = $pdo->prepare("SELECT id FROM products WHERE sku = :sku AND sku <> '' LIMIT 1");
            $createProduct    = $pdo->prepare(
                "INSERT INTO products (sku, name, category, unit, price, cost, stock, low_stock_threshold, status)
                 VALUES (:sku, :name, 'Others', 'pcs', :price, :cost, 0, 5, 'active')"
            );

            // ---- And make sure each resolved product has an Inventory row ----
            // (Main Warehouse) so it also shows up on the Inventory tab right
            // away. See sync_inventory_from_products() in bootstrap.php for
            // the safety-net that also catches products added elsewhere.
            $findInventory   = $pdo->prepare(
                "SELECT id FROM inventory WHERE product_id = :pid AND warehouse = :wh LIMIT 1"
            );
            $createInventory = $pdo->prepare(
                "INSERT INTO inventory (product_id, warehouse, stock_on_hand, reserved, reorder_level, unit, unit_cost, notes)
                 VALUES (:pid, :wh, 0, 0, 5, 'pcs', :unit_cost, :notes)"
            );

            $bumpProductStock   = $pdo->prepare("UPDATE products SET stock = stock + :qty WHERE id = :id");
            $bumpInventoryStock = $pdo->prepare(
                "UPDATE inventory SET stock_on_hand = stock_on_hand + :qty, unit_cost = :unit_cost WHERE id = :id"
            );
            $logMovement = $pdo->prepare(
                "INSERT INTO inventory_movements (inventory_id, type, change_qty, reason, notes)
                 VALUES (:inv_id, 'Stock In', :qty, :reason, :notes)"
            );

            $itemStmt = $pdo->prepare(
                "INSERT INTO purchase_items (purchase_id, product_id, name, sku, qty, unit_cost)
                 VALUES (:purchase_id, :product_id, :name, :sku, :qty, :unit_cost)"
            );

            $DEFAULT_WAREHOUSE = 'Main Warehouse';
            $newProductNames = [];

            foreach ($items as $it) {
                $qty       = (int)   ($it['qty'] ?? 1);
                $unitCost  = (float) ($it['unit_cost'] ?? 0);
                $name      = trim($it['name'] ?? '');
                $sku       = trim($it['sku'] ?? '');
                $productId = !empty($it['product_id']) ? (int) $it['product_id'] : null;

                // 1) explicit product_id - confirm it still exists
                if ($productId) {
                    $findProductById->execute([':id' => $productId]);
                    if (!$findProductById->fetch()) $productId = null;
                }

                // 2) fall back to matching an existing product by SKU
                if (!$productId && $sku !== '') {
                    $findProductBySku->execute([':sku' => $sku]);
                    $match = $findProductBySku->fetch();
                    if ($match) $productId = (int) $match['id'];
                }

                // 3) genuinely new item - create the product now
                if (!$productId && $name !== '') {
                    $createProduct->execute([
                        ':sku' => $sku,
                        ':name' => $name,
                        ':price' => $unitCost,
                        ':cost' => $unitCost,
                    ]);
                    $productId = (int) $pdo->lastInsertId();
                    $newProductNames[] = $name;
                }

                // Make sure the product has a matching Inventory record.
                $invId = null;
                if ($productId) {
                    $findInventory->execute([':pid' => $productId, ':wh' => $DEFAULT_WAREHOUSE]);
                    $invRow = $findInventory->fetch();
                    if ($invRow) {
                        $invId = (int) $invRow['id'];
                    } else {
                        $createInventory->execute([
                            ':pid' => $productId,
                            ':wh' => $DEFAULT_WAREHOUSE,
                            ':unit_cost' => $unitCost,
                            ':notes' => 'Auto-created from purchase order',
                        ]);
                        $invId = (int) $pdo->lastInsertId();
                    }
                }

                // Stock only actually moves the moment a PO transitions
                // *into* "received" - whether it was created that way, or an
                // existing Pending/Ordered PO was edited and its status
                // changed to Received once the goods arrived. Editing a PO
                // that's already received (without changing its status)
                // won't add stock again. Note: reducing an item's quantity,
                // or moving a PO *out* of "received" after the fact, does
                // not reverse the stock that was already added - handle
                // that as a manual Inventory adjustment / a Return instead.
                if ($justReceived && $productId && $invId) {
                    $bumpProductStock->execute([':qty' => $qty, ':id' => $productId]);
                    $bumpInventoryStock->execute([':qty' => $qty, ':unit_cost' => $unitCost, ':id' => $invId]);
                    $logMovement->execute([
                        ':inv_id' => $invId,
                        ':qty' => $qty,
                        ':reason' => 'Received from Purchase Order',
                        ':notes' => "PO #$id",
                    ]);
                }

                $itemStmt->execute([
                    ':purchase_id' => $id,
                    ':product_id' => $productId,
                    ':name' => $name,
                    ':sku' => $sku,
                    ':qty' => $qty,
                    ':unit_cost' => $unitCost,
                ]);
            }

            $pdo->commit();
            $logMsg = ($isUpdate ? "Updated" : "Created") . " purchase order #$id";
            if ($newProductNames) {
                $logMsg .= " and added new product(s): " . implode(', ', $newProductNames);
            }
            if ($justReceived) {
                $logMsg .= " (marked received — stock updated)";
            }
            log_action($pdo, $logMsg, 'Purchases');
            json_response([
                'success' => true,
                'id' => $id,
                'stock_updated' => $justReceived,
                'new_products' => $newProductNames,
            ]);
        } catch (Exception $e) {
            $pdo->rollBack();
            json_response(['success' => false, 'error' => $e->getMessage()], 500);
        }
        break;

    case 'delete':
        $id = (int)($data['id'] ?? 0);
        $pdo->prepare("DELETE FROM purchases WHERE id = :id")->execute([':id' => $id]);
        log_action($pdo, "Deleted purchase order #$id", 'Purchases');
        json_response(['success' => true]);
        break;

    default:
        json_response(['success' => false, 'error' => 'Unknown action'], 400);
}