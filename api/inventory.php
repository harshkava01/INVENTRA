<?php
require_once __DIR__ . '/../includes/bootstrap.php';

// Keep the Inventory tab in sync with Products: any product that doesn't
// yet have a matching inventory row (added directly on the Products tab,
// auto-created from a Purchase Order, or already sitting in the database
// from before this sync existed) gets one created automatically before we
// list or act on anything below. See sync_inventory_from_products() in
// includes/bootstrap.php.
sync_inventory_from_products($pdo);

$data = input();
$action = $data['action'] ?? ($_GET['action'] ?? 'list');

switch ($action) {

    case 'list':
        $stmt = $pdo->query(
            "SELECT inv.*, p.name AS product_name, p.sku
             FROM inventory inv JOIN products p ON p.id = inv.product_id
             ORDER BY inv.id DESC"
        );
        json_response(['success' => true, 'data' => $stmt->fetchAll()]);
        break;

    case 'history':
        $id = (int)($_GET['id'] ?? $data['id'] ?? 0); // inventory_id
        $stmt = $pdo->prepare("SELECT * FROM inventory_movements WHERE inventory_id = :id ORDER BY movement_date DESC");
        $stmt->execute([':id' => $id]);
        json_response(['success' => true, 'data' => $stmt->fetchAll()]);
        break;

    case 'create':   // Add stock record (stockForm)
        $stmt = $pdo->prepare(
            "INSERT INTO inventory (product_id, warehouse, stock_on_hand, reserved, reorder_level, unit, unit_cost, notes)
             VALUES (:product_id, :warehouse, :stock_on_hand, :reserved, :reorder_level, :unit, :unit_cost, :notes)"
        );
        $stmt->execute([
            ':product_id' => $data['product_id'],
            ':warehouse' => $data['warehouse'] ?? '',
            ':stock_on_hand' => $data['stock_on_hand'] ?? 0,
            ':reserved' => $data['reserved'] ?? 0,
            ':reorder_level' => $data['reorder_level'] ?? 0,
            ':unit' => $data['unit'] ?? '',
            ':unit_cost' => $data['unit_cost'] ?? 0,
            ':notes' => $data['notes'] ?? '',
        ]);
        $id = (int)$pdo->lastInsertId();
        log_action($pdo, "Added stock record #$id", 'Inventory');
        json_response(['success' => true, 'id' => $id]);
        break;

    case 'update':   // Edit stock record (stockForm)
        $id = (int)($data['id'] ?? 0);
        $stmt = $pdo->prepare(
            "UPDATE inventory SET product_id=:product_id, warehouse=:warehouse, stock_on_hand=:stock_on_hand,
             reserved=:reserved, reorder_level=:reorder_level, unit=:unit, unit_cost=:unit_cost, notes=:notes
             WHERE id=:id"
        );
        $stmt->execute([
            ':product_id' => $data['product_id'],
            ':warehouse' => $data['warehouse'] ?? '',
            ':stock_on_hand' => $data['stock_on_hand'] ?? 0,
            ':reserved' => $data['reserved'] ?? 0,
            ':reorder_level' => $data['reorder_level'] ?? 0,
            ':unit' => $data['unit'] ?? '',
            ':unit_cost' => $data['unit_cost'] ?? 0,
            ':notes' => $data['notes'] ?? '',
            ':id' => $id,
        ]);
        log_action($pdo, "Updated stock record #$id", 'Inventory');
        json_response(['success' => true]);
        break;

    case 'adjust':   // adjustForm: +/- quantity with a reason
        $invId = (int)$data['inventory_id'];
        $qty = (int)$data['quantity'];
        $type = $data['type'] ?? 'Adjustment';   // 'Stock In' | 'Stock Out' | 'Adjustment'
        $signedQty = ($type === 'Stock Out') ? -abs($qty) : abs($qty);

        $pdo->beginTransaction();
        try {
            $pdo->prepare("UPDATE inventory SET stock_on_hand = stock_on_hand + :qty WHERE id = :id")
                ->execute([':qty' => $signedQty, ':id' => $invId]);
            $pdo->prepare(
                "INSERT INTO inventory_movements (inventory_id, type, change_qty, reason, notes)
                 VALUES (:inv_id, :type, :change_qty, :reason, :notes)"
            )->execute([
                ':inv_id' => $invId,
                ':type' => $type,
                ':change_qty' => $signedQty,
                ':reason' => $data['reason'] ?? '',
                ':notes' => $data['notes'] ?? '',
            ]);
            $pdo->commit();
            log_action($pdo, "Adjusted stock for inventory #$invId", 'Inventory');
            json_response(['success' => true]);
        } catch (Exception $e) {
            $pdo->rollBack();
            json_response(['success' => false, 'error' => $e->getMessage()], 500);
        }
        break;

    case 'transfer':  // transferForm: move stock between warehouses
        $productId = (int)$data['product_id'];
        $qty = (int)$data['quantity'];
        $from = $data['from'];
        $to = $data['to'];

        $pdo->beginTransaction();
        try {
            $src = $pdo->prepare("SELECT id FROM inventory WHERE product_id=:p AND warehouse=:w");
            $src->execute([':p' => $productId, ':w' => $from]);
            $srcId = $src->fetchColumn();
            if ($srcId) {
                $pdo->prepare("UPDATE inventory SET stock_on_hand = stock_on_hand - :qty WHERE id = :id")
                    ->execute([':qty' => $qty, ':id' => $srcId]);
                $pdo->prepare("INSERT INTO inventory_movements (inventory_id, type, change_qty, reason, notes)
                               VALUES (:id, 'Transfer Out', :qty, :reason, :notes)")
                    ->execute([':id' => $srcId, ':qty' => -$qty, ':reason' => "To $to", ':notes' => $data['notes'] ?? '']);
            }

            $dst = $pdo->prepare("SELECT id FROM inventory WHERE product_id=:p AND warehouse=:w");
            $dst->execute([':p' => $productId, ':w' => $to]);
            $dstId = $dst->fetchColumn();
            if ($dstId) {
                $pdo->prepare("UPDATE inventory SET stock_on_hand = stock_on_hand + :qty WHERE id = :id")
                    ->execute([':qty' => $qty, ':id' => $dstId]);
            } else {
                $pdo->prepare("INSERT INTO inventory (product_id, warehouse, stock_on_hand) VALUES (:p, :w, :qty)")
                    ->execute([':p' => $productId, ':w' => $to, ':qty' => $qty]);
                $dstId = $pdo->lastInsertId();
            }
            $pdo->prepare("INSERT INTO inventory_movements (inventory_id, type, change_qty, reason, notes)
                           VALUES (:id, 'Transfer In', :qty, :reason, :notes)")
                ->execute([':id' => $dstId, ':qty' => $qty, ':reason' => "From $from", ':notes' => $data['notes'] ?? '']);

            $pdo->commit();
            log_action($pdo, "Transferred stock for product #$productId", 'Inventory');
            json_response(['success' => true]);
        } catch (Exception $e) {
            $pdo->rollBack();
            json_response(['success' => false, 'error' => $e->getMessage()], 500);
        }
        break;

    case 'delete':
        $id = (int)($data['id'] ?? 0);
        $pdo->prepare("DELETE FROM inventory WHERE id = :id")->execute([':id' => $id]);
        log_action($pdo, "Deleted inventory record #$id", 'Inventory');
        json_response(['success' => true]);
        break;

    default:
        json_response(['success' => false, 'error' => 'Unknown action'], 400);
}