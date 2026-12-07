
<?php
require_once __DIR__ . '/../includes/bootstrap.php';

$period = $_GET['period'] ?? '30d';

/** Trailing current + previous period of equal length, so any period is a fair comparison. */
function resolve_period(string $period): array {
    $days = match ($period) {
        '7d' => 7,
        'quarter' => 90,
        'year' => 365,
        default => 30, // 30d
    };
    $today = new DateTime('today');
    $currentFrom = (clone $today)->modify('-' . ($days - 1) . ' days');
    $previousTo = (clone $currentFrom)->modify('-1 day');
    $previousFrom = (clone $previousTo)->modify('-' . ($days - 1) . ' days');
    return [$currentFrom->format('Y-m-d'), $today->format('Y-m-d'), $previousFrom->format('Y-m-d'), $previousTo->format('Y-m-d'), $days];
}

/** Builds the list of chart buckets (day / week / month) covering the current period. */
function build_buckets(string $period, string $from, string $to): array {
    $granularity = $period === '7d' ? 'day' : ($period === '30d' ? 'week' : 'month');
    $buckets = []; // key => label

    if ($granularity === 'day') {
        $cursor = new DateTime($from);
        $end = new DateTime($to);
        while ($cursor <= $end) {
            $buckets[$cursor->format('Y-m-d')] = $cursor->format('d M');
            $cursor->modify('+1 day');
        }
    } elseif ($granularity === 'week') {
        $cursor = new DateTime($from);
        $end = new DateTime($to);
        $weekIndex = 0;
        while ($cursor <= $end) {
            $buckets[(string) $weekIndex] = 'Week ' . ($weekIndex + 1);
            $cursor->modify('+7 days');
            $weekIndex++;
        }
    } else { // month
        $cursor = new DateTime(date('Y-m-01', strtotime($from)));
        $end = new DateTime($to);
        while ($cursor <= $end) {
            $buckets[$cursor->format('Y-m')] = $cursor->format('M Y');
            $cursor->modify('+1 month');
        }
    }
    return [$granularity, $buckets];
}

function bucket_expr(string $col, string $granularity, string $from): string {
    if ($granularity === 'day') return "DATE($col)";
    if ($granularity === 'week') return "FLOOR(DATEDIFF($col, '$from') / 7)";
    return "DATE_FORMAT($col, '%Y-%m')";
}

/** Runs a grouped SUM query and returns values aligned to $buckets (0 for any bucket with no rows). */
function series_for_buckets(PDO $pdo, string $sql, array $params, array $buckets): array {
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $sums = [];
    foreach ($stmt->fetchAll() as $r) {
        $sums[(string) $r['grp']] = (float) $r['val'];
    }
    $out = [];
    foreach (array_keys($buckets) as $key) {
        $out[] = round($sums[$key] ?? 0);
    }
    return $out;
}

function pct_change($current, $previous) {
    if ($previous == 0) return $current == 0 ? 0 : null;
    return round((($current - $previous) / $previous) * 100, 1);
}

try {
    [$curFrom, $curTo, $prevFrom, $prevTo, ] = resolve_period($period);
    [$granularity, $buckets] = build_buckets($period, $curFrom, $curTo);

    // ---------- KPI helpers ----------
    function revenue_and_orders(PDO $pdo, string $from, string $to): array {
        $stmt = $pdo->prepare("SELECT COUNT(*) AS orders, COALESCE(SUM(grand_total),0) AS revenue
                                FROM orders WHERE order_date BETWEEN :from AND :to AND status != 'cancelled'");
        $stmt->execute([':from' => $from, ':to' => $to]);
        $r = $stmt->fetch();
        return [(float) $r['revenue'], (int) $r['orders']];
    }
    function profit_sum(PDO $pdo, string $from, string $to): float {
        $stmt = $pdo->prepare("SELECT COALESCE(SUM((oi.unit_price - COALESCE(p.cost,0)) * oi.qty),0) AS profit
                                FROM order_items oi JOIN orders o ON o.id = oi.order_id
                                LEFT JOIN products p ON p.id = oi.product_id
                                WHERE o.status != 'cancelled' AND o.order_date BETWEEN :from AND :to");
        $stmt->execute([':from' => $from, ':to' => $to]);
        return (float) $stmt->fetchColumn();
    }
    function cogs_sum(PDO $pdo, string $from, string $to): float {
        $stmt = $pdo->prepare("SELECT COALESCE(SUM(COALESCE(p.cost,0) * oi.qty),0) AS cogs
                                FROM order_items oi JOIN orders o ON o.id = oi.order_id
                                LEFT JOIN products p ON p.id = oi.product_id
                                WHERE o.status != 'cancelled' AND o.order_date BETWEEN :from AND :to");
        $stmt->execute([':from' => $from, ':to' => $to]);
        return (float) $stmt->fetchColumn();
    }
    function new_customers(PDO $pdo, string $from, string $to): int {
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM customers WHERE created_at BETWEEN :from AND :to");
        $stmt->execute([':from' => $from, ':to' => $to . ' 23:59:59']);
        return (int) $stmt->fetchColumn();
    }

    [$curRevenue, $curOrders] = revenue_and_orders($pdo, $curFrom, $curTo);
    [$prevRevenue, $prevOrders] = revenue_and_orders($pdo, $prevFrom, $prevTo);
    $curProfit = profit_sum($pdo, $curFrom, $curTo);
    $prevProfit = profit_sum($pdo, $prevFrom, $prevTo);
    $curCogs = cogs_sum($pdo, $curFrom, $curTo);
    $prevCogs = cogs_sum($pdo, $prevFrom, $prevTo);
    $curNewCustomers = new_customers($pdo, $curFrom, $curTo);
    $prevNewCustomers = new_customers($pdo, $prevFrom, $prevTo);

    $stockValue = (float) $pdo->query("SELECT COALESCE(SUM(cost*stock),0) FROM products")->fetchColumn();

    $curAvgOrder = $curOrders ? $curRevenue / $curOrders : 0;
    $prevAvgOrder = $prevOrders ? $prevRevenue / $prevOrders : 0;
    $curMargin = $curRevenue ? ($curProfit / $curRevenue) * 100 : 0;
    $prevMargin = $prevRevenue ? ($prevProfit / $prevRevenue) * 100 : 0;
    $curTurnover = $stockValue ? $curCogs / $stockValue : 0;
    $prevTurnover = $stockValue ? $prevCogs / $stockValue : 0;

    $kpis = [
        'revenue'           => ['value' => round($curRevenue), 'change' => pct_change($curRevenue, $prevRevenue)],
        'profitMargin'      => ['value' => round($curMargin, 1), 'change' => pct_change($curMargin, $prevMargin)],
        'orders'            => ['value' => $curOrders, 'change' => pct_change($curOrders, $prevOrders)],
        'newCustomers'      => ['value' => $curNewCustomers, 'change' => pct_change($curNewCustomers, $prevNewCustomers)],
        'avgOrderValue'     => ['value' => round($curAvgOrder), 'change' => pct_change($curAvgOrder, $prevAvgOrder)],
        'inventoryTurnover' => ['value' => round($curTurnover, 2), 'change' => pct_change($curTurnover, $prevTurnover)],
    ];

    // ---------- Performance trend (Revenue / Profit / Purchases, aligned to the same buckets) ----------
    $revExpr = bucket_expr('order_date', $granularity, $curFrom);
    $revenueSeries = series_for_buckets(
        $pdo,
        "SELECT $revExpr AS grp, COALESCE(SUM(grand_total),0) AS val FROM orders
         WHERE order_date BETWEEN :from AND :to AND status != 'cancelled' GROUP BY grp",
        [':from' => $curFrom, ':to' => $curTo],
        $buckets
    );

    $profitExpr = bucket_expr('o.order_date', $granularity, $curFrom);
    $profitSeries = series_for_buckets(
        $pdo,
        "SELECT $profitExpr AS grp, COALESCE(SUM((oi.unit_price - COALESCE(p.cost,0)) * oi.qty),0) AS val
         FROM order_items oi JOIN orders o ON o.id = oi.order_id LEFT JOIN products p ON p.id = oi.product_id
         WHERE o.status != 'cancelled' AND o.order_date BETWEEN :from AND :to GROUP BY grp",
        [':from' => $curFrom, ':to' => $curTo],
        $buckets
    );

    $purchExpr = bucket_expr('order_date', $granularity, $curFrom);
    $purchaseSeries = series_for_buckets(
        $pdo,
        "SELECT $purchExpr AS grp, COALESCE(SUM(grand_total),0) AS val FROM purchases
         WHERE order_date BETWEEN :from AND :to GROUP BY grp",
        [':from' => $curFrom, ':to' => $curTo],
        $buckets
    );

    $performanceTrend = [
        'labels' => array_values($buckets),
        'datasets' => [
            ['label' => 'Revenue',   'data' => $revenueSeries,  'color' => '#14b8a6'],
            ['label' => 'Profit',    'data' => $profitSeries,   'color' => '#4c6ef5'],
            ['label' => 'Purchases', 'data' => $purchaseSeries, 'color' => '#ff922b'],
        ],
    ];

    // ---------- Order status breakdown ----------
    $stmt = $pdo->prepare("SELECT status AS name, COUNT(*) AS value FROM orders
                            WHERE order_date BETWEEN :from AND :to GROUP BY status ORDER BY value DESC");
    $stmt->execute([':from' => $curFrom, ':to' => $curTo]);
    $orderStatusBreakdown = array_map(fn($r) => ['name' => ucfirst($r['name']), 'value' => (int) $r['value']], $stmt->fetchAll());

    // ---------- Top 5 products by revenue ----------
    $stmt = $pdo->prepare("SELECT COALESCE(p.name, oi.name) AS name, SUM(oi.qty) AS units, SUM(oi.qty * oi.unit_price) AS revenue
                            FROM order_items oi JOIN orders o ON o.id = oi.order_id LEFT JOIN products p ON p.id = oi.product_id
                            WHERE o.status != 'cancelled' AND o.order_date BETWEEN :from AND :to
                            GROUP BY name ORDER BY revenue DESC LIMIT 5");
    $stmt->execute([':from' => $curFrom, ':to' => $curTo]);
    $topProducts = array_map(fn($r) => [
        'name' => $r['name'], 'subtitle' => (int) $r['units'] . ' units sold', 'value' => round((float) $r['revenue']), 'change' => null,
    ], $stmt->fetchAll());

    // ---------- Top 5 customers by revenue ----------
    $stmt = $pdo->prepare("SELECT customer_name AS name, COUNT(*) AS order_count, SUM(grand_total) AS spend
                            FROM orders WHERE status != 'cancelled' AND order_date BETWEEN :from AND :to AND customer_name IS NOT NULL AND customer_name != ''
                            GROUP BY customer_name ORDER BY spend DESC LIMIT 5");
    $stmt->execute([':from' => $curFrom, ':to' => $curTo]);
    $topCustomers = array_map(fn($r) => [
        'name' => $r['name'], 'subtitle' => (int) $r['order_count'] . ' orders', 'value' => round((float) $r['spend']), 'change' => null,
    ], $stmt->fetchAll());

    // ---------- Top 5 employees by attendance rate ----------
    // The schema doesn't link orders to specific employees, so this ranks by
    // attendance % in the period (days Present/Late out of recorded days) instead of sales.
    $stmt = $pdo->prepare("SELECT e.name, e.department,
                                   SUM(CASE WHEN a.status IN ('Present','Late') THEN 1 ELSE 0 END) AS present_days,
                                   COUNT(a.id) AS total_days
                            FROM employees e JOIN attendance a ON a.employee_id = e.id
                            WHERE a.date BETWEEN :from AND :to
                            GROUP BY e.id, e.name, e.department
                            HAVING total_days > 0
                            ORDER BY (SUM(CASE WHEN a.status IN ('Present','Late') THEN 1 ELSE 0 END) / COUNT(a.id)) DESC,
                                     COUNT(a.id) DESC
                            LIMIT 5");
    $stmt->execute([':from' => $curFrom, ':to' => $curTo]);
    $topEmployees = array_map(function ($r) {
        $rate = $r['total_days'] > 0 ? round(($r['present_days'] / $r['total_days']) * 100) : 0;
        return ['name' => $r['name'], 'subtitle' => $r['department'] ?: '—', 'value' => $rate, 'change' => null];
    }, $stmt->fetchAll());

    json_response(['success' => true, 'data' => [
        'kpis' => $kpis,
        'performanceTrend' => $performanceTrend,
        'orderStatusBreakdown' => $orderStatusBreakdown,
        'topProducts' => $topProducts,
        'topCustomers' => $topCustomers,
        'topEmployees' => $topEmployees,
    ]]);
} catch (PDOException $e) {
    json_response(['success' => false, 'error' => 'Database error: ' . $e->getMessage()], 500);
}
