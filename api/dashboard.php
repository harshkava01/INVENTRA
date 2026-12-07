<?php
require_once __DIR__ . '/../includes/bootstrap.php';

// Keep this in sync with the Orders page - same sweep, same rule.
auto_deliver_aged_orders($pdo);

/* ---------------------------------------------------------
   Date range filter (from the dashboard's date-range picker)
   Defaults to the last 7 days (today inclusive) when the
   frontend doesn't pass ?start=&end=, matching the picker's
   own default selection.
   --------------------------------------------------------- */
/* ---------------------------------------------------------
   Date range filter (from the dashboard's date-range picker)
   Defaults to the last 7 days (today inclusive) when the
   frontend doesn't pass ?start=&end=, matching the picker's
   own default selection. ?all=1 means "All time" - reuses the
   exact same range-filtered queries below by simply setting the
   start date to the earliest order ever placed.
   --------------------------------------------------------- */
$allTime = !empty($_GET['all']);

if ($allTime) {
    $earliest = $pdo->query("SELECT MIN(order_date) FROM orders")->fetchColumn();
    $start = $earliest ?: date('Y-m-d');
    $end   = date('Y-m-d');
} else {
    $defaultStart = date('Y-m-d', strtotime('-6 days'));
    $defaultEnd   = date('Y-m-d');
    $start = $_GET['start'] ?? $defaultStart;
    $end   = $_GET['end'] ?? $defaultEnd;

    // Basic sanity check - fall back to defaults if malformed
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $start)) $start = $defaultStart;
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $end))   $end   = $defaultEnd;
    if ($start > $end) { $tmp = $start; $start = $end; $end = $tmp; }
}

$rangeParams = [':start' => $start, ':end' => $end];

/* ---------------------------------------------------------
   Summary cards: revenue, orders, profit (scoped to range)
   Products / customers stay as current totals (not period-scoped).
   --------------------------------------------------------- */
$stmt = $pdo->prepare(
    "SELECT COUNT(*) AS orders, COALESCE(SUM(grand_total),0) AS revenue
     FROM orders WHERE status != 'cancelled' AND order_date BETWEEN :start AND :end"
);
$stmt->execute($rangeParams);
$row = $stmt->fetch();
$totalRevenue = (float) $row['revenue'];
$totalOrders  = (int) $row['orders'];

$totalProducts  = (int) $pdo->query("SELECT COUNT(*) FROM products")->fetchColumn();
$totalCustomers = (int) $pdo->query("SELECT COUNT(*) FROM customers")->fetchColumn();

$stmt = $pdo->prepare(
    "SELECT COALESCE(SUM((oi.unit_price - COALESCE(p.cost,0)) * oi.qty),0)
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     LEFT JOIN products p ON p.id = oi.product_id
     WHERE o.status != 'cancelled' AND o.order_date BETWEEN :start AND :end"
);
$stmt->execute($rangeParams);
$totalProfit = (float) $stmt->fetchColumn();

$summary = [
    'total_revenue'   => round($totalRevenue),
    'total_orders'    => $totalOrders,
    'total_products'  => $totalProducts,
    'total_customers' => $totalCustomers,
    'total_profit'    => round($totalProfit),
];

/* ---------------------------------------------------------
   Low stock products - always current stock, not date-scoped
   --------------------------------------------------------- */
$lowStock = $pdo->query(
    "SELECT name, sku, stock
     FROM products
     WHERE stock > 0 AND stock <= low_stock_threshold
     ORDER BY stock ASC
     LIMIT 10"
)->fetchAll();

/* ---------------------------------------------------------
   Recent orders (scoped to range)
   --------------------------------------------------------- */
$stmt = $pdo->prepare(
    "SELECT id, order_number, customer_name, grand_total, status, order_date
     FROM orders
     WHERE order_date BETWEEN :start AND :end
     ORDER BY order_date DESC, id DESC
     LIMIT 8"
);
$stmt->execute($rangeParams);
$recentOrders = $stmt->fetchAll();

/* ---------------------------------------------------------
   Top selling products (scoped to range)
   --------------------------------------------------------- */
$stmt = $pdo->prepare(
    "SELECT p.name, SUM(oi.qty) AS units_sold, SUM(oi.qty * oi.unit_price) AS revenue
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN products p ON p.id = oi.product_id
     WHERE o.status != 'cancelled' AND o.order_date BETWEEN :start AND :end
     GROUP BY p.id, p.name
     ORDER BY units_sold DESC
     LIMIT 5"
);
$stmt->execute($rangeParams);
$topProducts = $stmt->fetchAll();
foreach ($topProducts as &$tp) {
    $tp['units_sold'] = (int) $tp['units_sold'];
    $tp['revenue']    = (float) $tp['revenue'];
}
unset($tp);

/* ---------------------------------------------------------
   Sales by category (scoped to range)
   --------------------------------------------------------- */
$stmt = $pdo->prepare(
    "SELECT COALESCE(NULLIF(p.category,''), 'Other') AS name,
            COALESCE(SUM(oi.qty * oi.unit_price),0) AS revenue
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     LEFT JOIN products p ON p.id = oi.product_id
     WHERE o.status != 'cancelled' AND o.order_date BETWEEN :start AND :end
     GROUP BY name
     ORDER BY revenue DESC
     LIMIT 8"
);
$stmt->execute($rangeParams);
$categoryRows = $stmt->fetchAll();

$categoryTotal = array_sum(array_column($categoryRows, 'revenue'));
$palette = ['#4c6ef5', '#22b8a3', '#845ef7', '#ff922b', '#5c5f66', '#f06595', '#20c997', '#fab005'];
$salesByCategory = [];
foreach ($categoryRows as $i => $r) {
    $revenue = (float) $r['revenue'];
    $salesByCategory[] = [
        'name'    => $r['name'],
        'revenue' => round($revenue),
        'percent' => $categoryTotal > 0 ? round(($revenue / $categoryTotal) * 100) : 0,
        'color'   => $palette[$i % count($palette)],
    ];
}

/* ---------------------------------------------------------
   Sales overview: revenue trend across the selected range.
   Grouped by day when the range is <= 31 days, otherwise by
   month (so a year-long range doesn't render 365 x-axis labels).
   --------------------------------------------------------- */
$startDate = new DateTime($start);
$endDate   = new DateTime($end);
$dayCount  = (int) $startDate->diff($endDate)->days + 1;
$groupByMonth = $dayCount > 31;

if ($groupByMonth) {
    $stmt = $pdo->prepare(
        "SELECT DATE_FORMAT(order_date, '%Y-%m') AS period, COALESCE(SUM(grand_total),0) AS revenue
         FROM orders
         WHERE status != 'cancelled' AND order_date BETWEEN :start AND :end
         GROUP BY period"
    );
} else {
    $stmt = $pdo->prepare(
        "SELECT DATE(order_date) AS period, COALESCE(SUM(grand_total),0) AS revenue
         FROM orders
         WHERE status != 'cancelled' AND order_date BETWEEN :start AND :end
         GROUP BY period"
    );
}
$stmt->execute($rangeParams);

$byPeriod = [];
foreach ($stmt->fetchAll() as $r) $byPeriod[$r['period']] = (float) $r['revenue'];

$labels = [];
$values = [];

if ($groupByMonth) {
    $cursor = new DateTime($startDate->format('Y-m-01'));
    $endMonth = new DateTime($endDate->format('Y-m-01'));
    while ($cursor <= $endMonth) {
        $key = $cursor->format('Y-m');
        $labels[] = $cursor->format('M Y');
        $values[] = round($byPeriod[$key] ?? 0);
        $cursor->modify('+1 month');
    }
} else {
    $cursor = clone $startDate;
    while ($cursor <= $endDate) {
        $key = $cursor->format('Y-m-d');
        $labels[] = $cursor->format('D');
        $values[] = round($byPeriod[$key] ?? 0);
        $cursor->modify('+1 day');
    }
}
$salesOverview = ['labels' => $labels, 'values' => $values];

/* ---------------------------------------------------------
   Sales overview table view: top items by revenue (scoped to range)
   --------------------------------------------------------- */
$stmt = $pdo->prepare(
    "SELECT p.name, SUM(oi.qty) AS units_sold, SUM(oi.qty * oi.unit_price) AS revenue
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     JOIN products p ON p.id = oi.product_id
     WHERE o.status != 'cancelled' AND o.order_date BETWEEN :start AND :end
     GROUP BY p.id, p.name
     ORDER BY revenue DESC
     LIMIT 10"
);
$stmt->execute($rangeParams);
$salesItems = $stmt->fetchAll();
foreach ($salesItems as &$si) {
    $si['units_sold'] = (int) $si['units_sold'];
    $si['revenue']    = (float) $si['revenue'];
}
unset($si);

/* ---------------------------------------------------------
   Recent activities - always current, not date-scoped
   --------------------------------------------------------- */
$recentActivities = $pdo->query(
    "SELECT user_name, action, timestamp
     FROM audit_logs
     ORDER BY timestamp DESC
     LIMIT 10"
)->fetchAll();

json_response([
    'success' => true,
    'range' => ['start' => $start, 'end' => $end, 'all_time' => $allTime],
    'summary' => $summary,
    'low_stock_products' => $lowStock,
    'recent_orders' => $recentOrders,
    'top_selling_products' => $topProducts,
    'sales_by_category' => $salesByCategory,
    'sales_overview' => $salesOverview,
    'sales_items' => $salesItems,
    'recent_activities' => $recentActivities,
]);