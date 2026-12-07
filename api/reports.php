<?php
require_once __DIR__ . '/../includes/bootstrap.php';

$action = $_GET['action'] ?? 'data';
$type   = $_GET['type']   ?? 'sales';
$range  = $_GET['range']  ?? '30d';

if ($action !== 'data') {
    json_response(['success' => false, 'error' => 'Unknown action'], 400);
}

/** Works out the "from" date and whether to group the trend by day or month. */
function resolve_range(string $range): array {
    switch ($range) {
        case '7d':
            return [date('Y-m-d', strtotime('-6 days')), 'day'];
        case '30d':
            return [date('Y-m-d', strtotime('-29 days')), 'day'];
        case 'quarter':
            $qStartMonth = (int) (floor(((int) date('n') - 1) / 3) * 3 + 1);
            return [date('Y-' . str_pad((string)$qStartMonth, 2, '0', STR_PAD_LEFT) . '-01'), 'month'];
        case 'year':
            return [date('Y-01-01'), 'month'];
        case 'all':
        default:
            return [null, 'month'];
    }
}

function trend_group_expr(string $col, string $groupFormat): string {
    return $groupFormat === 'day' ? "DATE($col)" : "DATE_FORMAT($col, '%Y-%m')";
}

function trend_label(string $raw, string $groupFormat): string {
    if ($groupFormat === 'day') return date('d M', strtotime($raw));
    return date('M Y', strtotime($raw . '-01'));
}

[$from, $groupFormat] = resolve_range($range);

try {
    switch ($type) {

        // ============================================================
        case 'sales':
            $where = "1=1";
            $params = [];
            if ($from) { $where .= " AND order_date >= :from"; $params[':from'] = $from; }

            $stmt = $pdo->prepare("SELECT COUNT(*) AS orders, COALESCE(SUM(grand_total),0) AS revenue
                                    FROM orders WHERE $where AND status != 'cancelled'");
            $stmt->execute($params);
            $row = $stmt->fetch();
            $revenue = (float) $row['revenue'];
            $orderCount = (int) $row['orders'];
            $avgOrder = $orderCount ? $revenue / $orderCount : 0;

            $profitParams = $params;
            $stmt = $pdo->prepare("SELECT COALESCE(SUM((oi.unit_price - COALESCE(p.cost,0)) * oi.qty),0) AS profit
                                    FROM order_items oi
                                    JOIN orders o ON o.id = oi.order_id
                                    LEFT JOIN products p ON p.id = oi.product_id
                                    WHERE o.status != 'cancelled'" . ($from ? " AND o.order_date >= :from" : ""));
            $stmt->execute($profitParams);
            $profit = (float) $stmt->fetchColumn();

            $groupExpr = trend_group_expr('order_date', $groupFormat);
            $stmt = $pdo->prepare("SELECT $groupExpr AS grp, COALESCE(SUM(grand_total),0) AS val
                                    FROM orders WHERE $where AND status != 'cancelled'
                                    GROUP BY grp ORDER BY grp");
            $stmt->execute($params);
            $trend = ['labels' => [], 'values' => []];
            foreach ($stmt->fetchAll() as $r) {
                $trend['labels'][] = trend_label($r['grp'], $groupFormat);
                $trend['values'][] = round((float) $r['val']);
            }

            $stmt = $pdo->prepare("SELECT COALESCE(NULLIF(p.category,''), 'Other') AS name,
                                           COALESCE(SUM(oi.qty * oi.unit_price),0) AS value
                                    FROM order_items oi
                                    JOIN orders o ON o.id = oi.order_id
                                    LEFT JOIN products p ON p.id = oi.product_id
                                    WHERE o.status != 'cancelled'" . ($from ? " AND o.order_date >= :from" : "") . "
                                    GROUP BY name ORDER BY value DESC LIMIT 8");
            $stmt->execute($params);
            $breakdown = array_map(fn($r) => ['name' => $r['name'], 'value' => round((float) $r['value'])], $stmt->fetchAll());

            $stmt = $pdo->prepare("SELECT o.order_number, o.order_date, o.customer_name, o.status, o.grand_total,
                                           (SELECT COUNT(*) FROM order_items oi2 WHERE oi2.order_id = o.id) AS item_count
                                    FROM orders o WHERE $where ORDER BY o.order_date DESC, o.id DESC LIMIT 200");
            $stmt->execute($params);
            $tableRows = array_map(fn($r) => [
                'orderId'  => $r['order_number'],
                'date'     => $r['order_date'] ? date('d M Y', strtotime($r['order_date'])) : '—',
                'customer' => $r['customer_name'],
                'items'    => (int) $r['item_count'],
                'total'    => (float) $r['grand_total'],
                'status'   => ucfirst($r['status']),
            ], $stmt->fetchAll());

            json_response(['success' => true, 'data' => [
                'stats' => ['revenue' => round($revenue), 'orders' => $orderCount, 'avgOrder' => round($avgOrder), 'profit' => round($profit)],
                'trend' => $trend,
                'breakdown' => $breakdown,
                'tableRows' => $tableRows,
            ]]);
            break;

        // ============================================================
        case 'inventory':
            $row = $pdo->query("SELECT COALESCE(SUM(cost*stock),0) AS stockValue, COUNT(*) AS totalSkus,
                                        SUM(CASE WHEN stock>0 AND stock<=low_stock_threshold THEN 1 ELSE 0 END) AS lowStock,
                                        SUM(CASE WHEN stock<=0 THEN 1 ELSE 0 END) AS outOfStock
                                 FROM products")->fetch();

            $where2 = "1=1";
            $params2 = [];
            if ($from) { $where2 .= " AND movement_date >= :from"; $params2[':from'] = $from; }
            $groupExpr = trend_group_expr('movement_date', $groupFormat);
            $stmt = $pdo->prepare("SELECT $groupExpr AS grp, COALESCE(SUM(change_qty),0) AS val
                                    FROM inventory_movements WHERE $where2 GROUP BY grp ORDER BY grp");
            $stmt->execute($params2);
            $trend = ['labels' => [], 'values' => []];
            foreach ($stmt->fetchAll() as $r) {
                $trend['labels'][] = trend_label($r['grp'], $groupFormat);
                $trend['values'][] = (int) $r['val'];
            }

            $stmt = $pdo->query("SELECT COALESCE(NULLIF(category,''),'Other') AS name, COALESCE(SUM(stock),0) AS value
                                  FROM products GROUP BY name ORDER BY value DESC LIMIT 8");
            $breakdown = array_map(fn($r) => ['name' => $r['name'], 'value' => (int) $r['value']], $stmt->fetchAll());

            $stmt = $pdo->query("SELECT name, sku, category, stock, low_stock_threshold FROM products ORDER BY stock ASC LIMIT 200");
            $tableRows = array_map(function ($r) {
                $status = $r['stock'] <= 0 ? 'Out of Stock' : ($r['stock'] <= $r['low_stock_threshold'] ? 'Low Stock' : 'In Stock');
                return [
                    'product'       => $r['name'],
                    'sku'           => $r['sku'],
                    'category'      => $r['category'] ?: '—',
                    'stock'         => (int) $r['stock'],
                    'reorderLevel'  => (int) $r['low_stock_threshold'],
                    'status'        => $status,
                ];
            }, $stmt->fetchAll());

            json_response(['success' => true, 'data' => [
                'stats' => [
                    'stockValue' => round((float) $row['stockValue']),
                    'totalSkus'  => (int) $row['totalSkus'],
                    'lowStock'   => (int) $row['lowStock'],
                    'outOfStock' => (int) $row['outOfStock'],
                ],
                'trend' => $trend,
                'breakdown' => $breakdown,
                'tableRows' => $tableRows,
            ]]);
            break;

        // ============================================================
        case 'purchases':
            $where = "1=1";
            $params = [];
            if ($from) { $where .= " AND p.order_date >= :from"; $params[':from'] = $from; }

            $stmt = $pdo->prepare("SELECT COUNT(*) AS poCount, COALESCE(SUM(grand_total),0) AS totalSpend,
                                           SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending
                                    FROM purchases p WHERE $where");
            $stmt->execute($params);
            $row = $stmt->fetch();
            $totalSpend = (float) $row['totalSpend'];
            $poCount = (int) $row['poCount'];
            $avgPo = $poCount ? $totalSpend / $poCount : 0;

            $groupExpr = trend_group_expr('p.order_date', $groupFormat);
            $stmt = $pdo->prepare("SELECT $groupExpr AS grp, COALESCE(SUM(grand_total),0) AS val
                                    FROM purchases p WHERE $where GROUP BY grp ORDER BY grp");
            $stmt->execute($params);
            $trend = ['labels' => [], 'values' => []];
            foreach ($stmt->fetchAll() as $r) {
                $trend['labels'][] = trend_label($r['grp'], $groupFormat);
                $trend['values'][] = round((float) $r['val']);
            }

            $stmt = $pdo->prepare("SELECT COALESCE(s.name,'Unknown Supplier') AS name, COALESCE(SUM(p.grand_total),0) AS value
                                    FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id
                                    WHERE $where GROUP BY name ORDER BY value DESC LIMIT 8");
            $stmt->execute($params);
            $breakdown = array_map(fn($r) => ['name' => $r['name'], 'value' => round((float) $r['value'])], $stmt->fetchAll());

            $stmt = $pdo->prepare("SELECT p.po_number, p.order_date, p.status, p.grand_total,
                                           COALESCE(s.name,'Unknown Supplier') AS supplier_name,
                                           (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = p.id) AS item_count
                                    FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id
                                    WHERE $where ORDER BY p.order_date DESC, p.id DESC LIMIT 200");
            $stmt->execute($params);
            $tableRows = array_map(fn($r) => [
                'poId'     => $r['po_number'],
                'date'     => $r['order_date'] ? date('d M Y', strtotime($r['order_date'])) : '—',
                'supplier' => $r['supplier_name'],
                'items'    => (int) $r['item_count'],
                'total'    => (float) $r['grand_total'],
                'status'   => ucfirst($r['status']),
            ], $stmt->fetchAll());

            json_response(['success' => true, 'data' => [
                'stats' => ['totalSpend' => round($totalSpend), 'poCount' => $poCount, 'avgPo' => round($avgPo), 'pending' => (int) $row['pending']],
                'trend' => $trend,
                'breakdown' => $breakdown,
                'tableRows' => $tableRows,
            ]]);
            break;

        // ============================================================
        case 'customers':
            $totalCustomers = (int) $pdo->query("SELECT COUNT(*) FROM customers")->fetchColumn();

            $newParams = [];
            $newWhere = "1=1";
            if ($from) { $newWhere .= " AND created_at >= :from"; $newParams[':from'] = $from; }
            $stmt = $pdo->prepare("SELECT COUNT(*) FROM customers WHERE $newWhere");
            $stmt->execute($newParams);
            $newCustomers = (int) $stmt->fetchColumn();

            $row = $pdo->query("SELECT
                    SUM(CASE WHEN total_orders > 1 THEN 1 ELSE 0 END) AS repeaters,
                    COUNT(*) AS total,
                    AVG(total_spend) AS avgLtv
                FROM customers")->fetch();
            $repeatRate = $row['total'] > 0 ? round(($row['repeaters'] / $row['total']) * 100) : 0;
            $avgLtv = round((float) $row['avgLtv']);

            $groupExpr = trend_group_expr('created_at', $groupFormat);
            $stmt = $pdo->prepare("SELECT $groupExpr AS grp, COUNT(*) AS val FROM customers WHERE $newWhere GROUP BY grp ORDER BY grp");
            $stmt->execute($newParams);
            $trend = ['labels' => [], 'values' => []];
            foreach ($stmt->fetchAll() as $r) {
                $trend['labels'][] = trend_label($r['grp'], $groupFormat);
                $trend['values'][] = (int) $r['val'];
            }

            $stmt = $pdo->query("SELECT COALESCE(NULLIF(segment,''),'Unclassified') AS name, COUNT(*) AS value
                                  FROM customers GROUP BY name ORDER BY value DESC LIMIT 8");
            $breakdown = array_map(fn($r) => ['name' => $r['name'], 'value' => (int) $r['value']], $stmt->fetchAll());

            $stmt = $pdo->query("SELECT name, total_orders, total_spend, last_order_date, status
                                  FROM customers ORDER BY total_spend DESC LIMIT 200");
            $tableRows = array_map(fn($r) => [
                'customer'   => $r['name'],
                'orders'     => (int) $r['total_orders'],
                'totalSpent' => (float) $r['total_spend'],
                'lastOrder'  => $r['last_order_date'] ? date('d M Y', strtotime($r['last_order_date'])) : '—',
                'status'     => ucfirst($r['status']),
            ], $stmt->fetchAll());

            json_response(['success' => true, 'data' => [
                'stats' => ['totalCustomers' => $totalCustomers, 'newCustomers' => $newCustomers, 'repeatRate' => $repeatRate, 'avgLtv' => $avgLtv],
                'trend' => $trend,
                'breakdown' => $breakdown,
                'tableRows' => $tableRows,
            ]]);
            break;

        // ============================================================
        case 'employees':
            $row = $pdo->query("SELECT COUNT(*) AS total,
                                        SUM(CASE WHEN status='active' THEN 1 ELSE 0 END) AS active,
                                        COALESCE(SUM(salary),0) AS payroll
                                 FROM employees")->fetch();

            // No orders<->employee link exists in this schema, so "performance" is
            // approximated from attendance: Present/Late days as a % of all recorded days.
            $attWhere = "1=1";
            $attParams = [];
            if ($from) { $attWhere .= " AND date >= :from"; $attParams[':from'] = $from; }
            $attRow = $pdo->prepare("SELECT
                    SUM(CASE WHEN status IN ('Present','Late') THEN 1 ELSE 0 END) AS present,
                    COUNT(*) AS total
                FROM attendance WHERE $attWhere");
            $attRow->execute($attParams);
            $attTotals = $attRow->fetch();
            $avgPerformance = $attTotals['total'] > 0 ? round(($attTotals['present'] / $attTotals['total']) * 100) : 0;

            $groupExpr = trend_group_expr('join_date', $groupFormat);
            $stmt = $pdo->query("SELECT $groupExpr AS grp, COUNT(*) AS val FROM employees WHERE join_date IS NOT NULL GROUP BY grp ORDER BY grp");
            $trend = ['labels' => [], 'values' => []];
            foreach ($stmt->fetchAll() as $r) {
                $trend['labels'][] = trend_label($r['grp'], $groupFormat);
                $trend['values'][] = (int) $r['val'];
            }

            $stmt = $pdo->query("SELECT COALESCE(NULLIF(department,''),'Unassigned') AS name, COUNT(*) AS value
                                  FROM employees GROUP BY name ORDER BY value DESC LIMIT 8");
            $breakdown = array_map(fn($r) => ['name' => $r['name'], 'value' => (int) $r['value']], $stmt->fetchAll());

            $stmt = $pdo->prepare("SELECT e.id, e.name, e.department, e.designation, e.status,
                                           (SELECT COUNT(*) FROM attendance a WHERE a.employee_id = e.id AND a.status IN ('Present','Late')" . ($from ? " AND a.date >= :from1" : "") . ") AS days_present,
                                           (SELECT COUNT(*) FROM attendance a WHERE a.employee_id = e.id" . ($from ? " AND a.date >= :from2" : "") . ") AS days_total
                                    FROM employees e ORDER BY e.name ASC LIMIT 200");
            $tableParams = $from ? [':from1' => $from, ':from2' => $from] : [];
            $stmt->execute($tableParams);
            $tableRows = array_map(function ($r) {
                $perf = $r['days_total'] > 0 ? round(($r['days_present'] / $r['days_total']) * 100) : 0;
                return [
                    'employee'      => $r['name'],
                    'department'    => $r['department'] ?: '—',
                    'designation'   => $r['designation'] ?: '—',
                    'ordersHandled' => (int) $r['days_present'],   // repurposed: days present, since orders aren't linked to employees in this schema
                    'performance'   => $perf,
                    'status'        => ucfirst($r['status']),
                ];
            }, $stmt->fetchAll());

            json_response(['success' => true, 'data' => [
                'stats' => [
                    'totalEmployees'  => (int) $row['total'],
                    'activeEmployees' => (int) $row['active'],
                    'avgPerformance'  => $avgPerformance,
                    'payroll'         => round((float) $row['payroll']),
                ],
                'trend' => $trend,
                'breakdown' => $breakdown,
                'tableRows' => $tableRows,
            ]]);
            break;

        default:
            json_response(['success' => false, 'error' => 'Unknown report type'], 400);
    }
} catch (PDOException $e) {
    json_response(['success' => false, 'error' => 'Database error: ' . $e->getMessage()], 500);
}