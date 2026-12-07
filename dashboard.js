// ================= DASHBOARD DATA =================
// Loads live dashboard data from Cloudflare Worker API.

const WORKER_API =
  'https://inventra-api.mahaveersinghrajput1392.workers.dev';

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

function formatCurrency(n) {
  return '₹' + Number(n || 0).toLocaleString('en-IN');
}

function formatIndianDateTime(timestamp) {
  if (!timestamp) return "";

  const date = new Date(
    timestamp.includes("T")
      ? timestamp
      : timestamp.replace(" ", "T") + "Z"
  );

  if (isNaN(date.getTime())) {
    return timestamp;
  }

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(date);
}

// =====================================================
// LOAD DASHBOARD
// =====================================================

async function loadDashboard(start, end, allTime) {

  try {

    // Get currently applied date range
    if (
      start === undefined &&
      end === undefined &&
      allTime === undefined &&
      typeof window.getAppliedDateRange === 'function'
    ) {

      const applied = window.getAppliedDateRange();

      start = applied.startISO;
      end = applied.endISO;
      allTime = applied.allTime;
    }


    // Build API URL
    let query = '';

    if (allTime) {

      query = '?all=1';

    } else if (start && end) {

      query =
        `?start=${encodeURIComponent(start)}` +
        `&end=${encodeURIComponent(end)}`;
    }


    const apiUrl =
      WORKER_API + '/dashboard.php' + query;

    console.log('Dashboard API:', apiUrl);


    // =================================================
    // FETCH API
    // =================================================

    const res = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json'
      }
    });


    console.log(
      'Dashboard API status:',
      res.status,
      res.statusText
    );


    const raw = await res.text();

    console.log(
      'Dashboard API response:',
      raw
    );


    // =================================================
    // PARSE JSON
    // =================================================

    let result;

    try {

      result = JSON.parse(raw);

    } catch (parseError) {

      console.error(
        'Dashboard API returned invalid JSON:',
        raw
      );

      return;
    }


    // =================================================
    // API ERROR
    // =================================================

    if (!res.ok || !result.success) {

      console.error(
        'Dashboard API error:',
        result.error || 'Unknown API error'
      );

      return;
    }


    // =================================================
    // GET DATA
    // =================================================

    const summary =
      result.summary || {};

    const low_stock_products =
      result.low_stock_products || [];

    const recent_orders =
      result.recent_orders || [];

    const top_selling_products =
      result.top_selling_products || [];

    const sales_by_category =
      result.sales_by_category || [];

    const sales_overview =
      result.sales_overview || [];

    const sales_items =
      result.sales_items || [];

    const recent_activities =
      result.recent_activities || [];


    console.log(
      'Dashboard data:',
      result
    );


    // =================================================
    // STAT CARDS
    // =================================================

    const revenueEl =
      document.getElementById('statTotalRevenue');

    const ordersEl =
      document.getElementById('statTotalOrders');

    const productsEl =
      document.getElementById('statTotalProducts');

    const customersEl =
      document.getElementById('statTotalCustomers');

    const profitEl =
      document.getElementById('statTotalProfit');


    if (revenueEl) {
      revenueEl.textContent =
        formatCurrency(summary.total_revenue);
    }

    if (ordersEl) {
      ordersEl.textContent =
        Number(summary.total_orders || 0).toLocaleString('en-IN');
    }

    if (productsEl) {
      productsEl.textContent =
        Number(summary.total_products || 0).toLocaleString('en-IN');
    }

    if (customersEl) {
      customersEl.textContent =
        Number(summary.total_customers || 0).toLocaleString('en-IN');
    }

    if (profitEl) {
      profitEl.textContent =
        formatCurrency(summary.total_profit);
    }


    // =================================================
    // SALES OVERVIEW
    // =================================================

    if (typeof renderSalesOverview === 'function') {

      const series = (sales_overview || []).map(item => ({
        date: item.date,
        value: Number(
          item.value ??
          item.sales ??
          0
        )
      }));


      // app.js expects:
      // { labels: [], values: [] }

      const seriesData = {

        labels: series.map(
          item => item.date
        ),

        values: series.map(
          item => item.value
        )
      };


      // Sales items table

      const items =
        (sales_items || []).map(item => ({

          name:
            item.name ||
            item.product_name ||
            item.date ||
            'Unknown',

          unitsSold:
            Number(
              item.units_sold ??
              item.items ??
              item.quantity ??
              0
            ),

          revenue:
            Number(
              item.revenue ??
              item.sales ??
              0
            )
        }));


      renderSalesOverview(
        seriesData,
        items
      );
    }


    // =================================================
    // SALES BY CATEGORY
    // =================================================

    if (typeof renderSalesByCategory === 'function') {

      const colors = [
        '#4c6ef5',
        '#7950f2',
        '#20c997',
        '#fab005',
        '#fa5252',
        '#15aabf'
      ];


      const categoryRows =
        sales_by_category || [];


      const totalCategoryRevenue =
        categoryRows.reduce(
          (sum, category) =>
            sum +
            Number(
              category.revenue ??
              category.sales ??
              0
            ),
          0
        );


      const categories =
        categoryRows.map(
          (category, index) => {

            const revenue =
              Number(
                category.revenue ??
                category.sales ??
                0
              );


            const percent =
              totalCategoryRevenue > 0
                ? Number(
                    (
                      revenue /
                      totalCategoryRevenue *
                      100
                    ).toFixed(2)
                  )
                : 0;


            return {

              name:
                category.name ||
                category.category ||
                'Uncategorized',

              percent,

              revenue,

              color:
                category.color ||
                colors[index % colors.length]
            };
          }
        );


      // IMPORTANT:
      // This call was missing before.

      renderSalesByCategory(
        categories
      );
    }


    // =================================================
    // LOW STOCK PRODUCTS
    // =================================================

    const lowStockList =
      document.getElementById(
        'lowStockList'
      );


    if (lowStockList) {

      if (
        low_stock_products.length === 0
      ) {

        lowStockList.innerHTML = `
          <li class="empty-state">
            <div class="empty-state-icon">
              <i class="fa-solid fa-box-open"></i>
            </div>
            <p>No low stock items</p>
          </li>
        `;

      } else {

        lowStockList.innerHTML =
          low_stock_products
            .map(product => `

              <li>

                <div class="low-stock-info">

                  <strong>
                    ${escapeHtml(
                      product.name || ''
                    )}
                  </strong>

                  <span>
                    ${escapeHtml(
                      product.sku || ''
                    )}
                  </span>

                </div>

                <span class="low-stock-qty">
                  ${Number(
                    product.stock || 0
                  )} left
                </span>

              </li>

            `)
            .join('');
      }
    }


    // =================================================
    // RECENT ORDERS
    // =================================================

    const recentOrdersBody =
      document.getElementById(
        'recentOrdersBody'
      );


    if (recentOrdersBody) {

      if (
        recent_orders.length === 0
      ) {

        recentOrdersBody.innerHTML = `
          <tr class="empty-row">
            <td colspan="5">
              No recent orders yet
            </td>
          </tr>
        `;

      } else {

        recentOrdersBody.innerHTML =
          recent_orders
            .map(order => `

              <tr>

                <td>
                  ${escapeHtml(
                    order.order_number ||
                    ('#' + order.id)
                  )}
                </td>

                <td>
                  ${escapeHtml(
                    order.customer_name || ''
                  )}
                </td>

                <td>
                  ${formatCurrency(
                    order.grand_total
                  )}
                </td>

                <td>
                  <span class="badge">
                    ${escapeHtml(
                      order.status || ''
                    )}
                  </span>
                </td>

                <td>
                  ${escapeHtml(
                    order.order_date || ''
                  )}
                </td>

              </tr>

            `)
            .join('');
      }
    }


    // =================================================
    // TOP SELLING PRODUCTS
    // =================================================

    const topProductsList =
      document.getElementById(
        'topProductsList'
      );


    if (topProductsList) {

      if (
        top_selling_products.length === 0
      ) {

        topProductsList.innerHTML = `
          <li class="empty-state">

            <div class="empty-state-icon">
              <i class="fa-solid fa-boxes-stacked"></i>
            </div>

            <p>No sales data yet</p>

          </li>
        `;

      } else {

        topProductsList.innerHTML =
          top_selling_products
            .map(product => `

              <li>

                <div class="top-product-info">

                  <strong>
                    ${escapeHtml(
                      product.name || ''
                    )}
                  </strong>

                  <span>
                    ${Number(
                      product.quantity_sold ??
                      product.units_sold ??
                      0
                    ).toLocaleString('en-IN')}
                    sold
                  </span>

                </div>

                <span class="top-product-revenue">

                  ${formatCurrency(
                    product.revenue
                  )}

                </span>

              </li>

            `)
            .join('');
      }
    }


    // =================================================
    // RECENT ACTIVITIES
    // =================================================

    const activityList =
      document.getElementById(
        'activityList'
      );


    if (activityList) {

      if (
        recent_activities.length === 0
      ) {

        activityList.innerHTML = `
          <li class="empty-state">

            <div class="empty-state-icon">
              <i class="fa-solid fa-clock-rotate-left"></i>
            </div>

            <p>
              No recent activity yet
            </p>

          </li>
        `;

      } else {

        activityList.innerHTML =
          recent_activities
            .map(activity => `

              <li>

                <strong>
                  ${escapeHtml(
                    activity.user_name ||
                    'System'
                  )}
                </strong>

                <span>
                  ${escapeHtml(
                    activity.action || ''
                  )}
                </span>

                <time>
                  ${escapeHtml(
                      formatIndianDateTime(activity.timestamp)
                  )}
                </time>

              </li>

            `)
            .join('');
      }
    }


    console.log(
      'Dashboard loaded successfully.'
    );

  } catch (err) {

    console.error(
      'Dashboard load failed:',
      err
    );
  }
}


// =====================================================
// DATE RANGE CONNECTION
// =====================================================

window.loadDashboard =
  loadDashboard;


window.onDateRangeApply =
  (
    startISO,
    endISO,
    allTime
  ) => {

    loadDashboard(
      startISO,
      endISO,
      allTime
    );
  };

// =====================================================
// SALES OVERVIEW RANGE FILTER
// =====================================================

function getTodayISO() {

  const today = new Date();

  const year = today.getFullYear();
  const month = String(
    today.getMonth() + 1
  ).padStart(2, '0');

  const day = String(
    today.getDate()
  ).padStart(2, '0');

  return `${year}-${month}-${day}`;
}


function getRangeStart(range) {

  const today = new Date();

  if (range === 'week') {

    const day =
      today.getDay();

    const diff =
      day === 0 ? 6 : day - 1;

    today.setDate(
      today.getDate() - diff
    );

  } else if (range === 'month') {

    today.setDate(1);

  } else if (range === 'year') {

    today.setMonth(0, 1);

  }

  const year =
    today.getFullYear();

  const month =
    String(
      today.getMonth() + 1
    ).padStart(2, '0');

  const day =
    String(
      today.getDate()
    ).padStart(2, '0');

  return `${year}-${month}-${day}`;
}


function getRangeEnd() {
  return getTodayISO();
}


const salesOverviewRange =
  document.getElementById(
    'salesOverviewRange'
  );


if (salesOverviewRange) {

  salesOverviewRange.addEventListener(
    'change',
    function () {

      const selectedRange =
        this.value;

      let start;

      if (
        selectedRange === 'This Week'
      ) {

        start =
          getRangeStart('week');

      } else if (
        selectedRange === 'This Month'
      ) {

        start =
          getRangeStart('month');

      } else if (
        selectedRange === 'This Year'
      ) {

        start =
          getRangeStart('year');

      }

      const end =
        getRangeEnd();

      console.log(
        'Sales Overview range:',
        start,
        end
      );

      loadDashboard(
        start,
        end,
        false
      );

    }
  );

}

// =====================================================
// INITIAL LOAD
// =====================================================

loadDashboard();