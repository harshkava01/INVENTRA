// ================= MOBILE SIDEBAR TOGGLE =================
const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menuToggle');
const overlay = document.getElementById('overlay');
menuToggle?.addEventListener('click', () => {
  sidebar.classList.add('open');
  overlay.classList.add('show');
});
overlay?.addEventListener('click', () => {
  sidebar.classList.remove('open');
  overlay.classList.remove('show');
});

// ================= KPI DEFINITIONS =================
// Add/remove KPI cards here — renderKpis() reads from this config so the
// grid adapts automatically. "format" controls how analyticsData.kpis[key].value
// gets displayed.
const KPI_DEFS = [
  { key: 'revenue',           label: 'Total Revenue',     icon: 'fa-sack-dollar',   color: 'icon-blue',   format: 'currency' },
  { key: 'profitMargin',      label: 'Profit Margin',     icon: 'fa-chart-pie',     color: 'icon-green',  format: 'percent' },
  { key: 'orders',            label: 'Total Orders',      icon: 'fa-receipt',      color: 'icon-purple', format: 'number' },
  { key: 'newCustomers',      label: 'New Customers',     icon: 'fa-user-plus',    color: 'icon-orange', format: 'number' },
  { key: 'avgOrderValue',     label: 'Avg Order Value',   icon: 'fa-chart-simple', color: 'icon-red',    format: 'currency' },
  { key: 'inventoryTurnover', label: 'Inventory Turnover', icon: 'fa-arrows-rotate', color: 'icon-blue',  format: 'ratio' },
];

const PERIOD_LABELS = {
  '7d': { current: 'the last 7 days', previous: 'the previous 7 days' },
  '30d': { current: 'the last 30 days', previous: 'the previous 30 days' },
  'quarter': { current: 'this quarter', previous: 'the last quarter' },
  'year': { current: 'this year', previous: 'last year' },
};

// ================= ANALYTICS DATA =================
// Empty by default — ready for your real data.
// Replace with a fetch('/api/analytics') call, or use loadAnalyticsData()
// below to inject data once it's available from your backend.
function emptyAnalyticsData(){
  return {
    kpis: {},               // { revenue: { value: 482000, change: 12.4 }, ... } — change is % vs previous period, signed
    performanceTrend: { labels: [], datasets: [] }, // datasets: [{ label, data, color }]
    orderStatusBreakdown: [], // [{ name, value }]
    topProducts: [],   // [{ name, subtitle, value, change }]
    topCustomers: [],  // [{ name, subtitle, value, change }]
    topEmployees: [],  // [{ name, subtitle, value, change }]
  };
}

let analyticsDataByPeriod = {
  '7d': emptyAnalyticsData(),
  '30d': emptyAnalyticsData(),
  'quarter': emptyAnalyticsData(),
  'year': emptyAnalyticsData(),
};

/**
 * Call this once your backend data is ready to populate a given period.
 * @param {string} period - one of '7d' | '30d' | 'quarter' | 'year'
 * @param {Object} data - shape matches emptyAnalyticsData()
 */
function loadAnalyticsData(period, data){
  if(!analyticsDataByPeriod[period]) return;
  analyticsDataByPeriod[period] = { ...emptyAnalyticsData(), ...data };
  if(state.period === period) render();
}

/**
 * Pulls live KPIs/trend/breakdown/leaderboards for one period from
 * api/analytics.php (computed directly from the database) and feeds it
 * into loadAnalyticsData().
 */
// ================= ANALYTICS API =================
const ANALYTICS_API =
  'https://inventra-api.mahaveersinghrajput1392.workers.dev/analytics.php';

async function fetchAnalyticsData(period){
  try {

    const res = await fetch(
      `${ANALYTICS_API}?period=${encodeURIComponent(period)}`
    );

    const result = await res.json();

    if (!result.success) {
      showToast(
        result.error || 'Could not load analytics',
        'error'
      );
      return;
    }

    loadAnalyticsData(
      period,
      result.data
    );

  } catch (err) {

    console.error(
      'Analytics API error:',
      err
    );

    showToast(
      'Could not reach the analytics server: ' +
      err.message,
      'error'
    );
  }
}
// ================= STATE =================
let state = {
  period: '30d',
};

const DONUT_COLORS = ['#4c6ef5', '#22b8a3', '#845ef7', '#ff922b', '#5c5f66', '#f06595'];
const TREND_COLORS = ['#14b8a6', '#4c6ef5', '#ff922b'];

// ================= HELPERS =================
function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}
function formatValue(value, format){
  const n = Number(value) || 0;
  if(format === 'currency') return '₹' + n.toLocaleString('en-IN');
  if(format === 'percent') return n + '%';
  if(format === 'ratio') return n + 'x';
  return n.toLocaleString('en-IN');
}
function deltaClass(change){
  if(change > 0) return 'up';
  if(change < 0) return 'down';
  return 'muted';
}
function deltaIcon(change){
  if(change > 0) return 'fa-arrow-up';
  if(change < 0) return 'fa-arrow-down';
  return 'fa-minus';
}
function deltaText(change){
  if(change === undefined || change === null) return '— vs last period';
  const sign = change > 0 ? '+' : '';
  return `${sign}${change}% vs last period`;
}
function currentData(){
  return analyticsDataByPeriod[state.period];
}

// ================= RENDER: KPI CARDS =================
function renderKpis(){
  const data = currentData();
  const grid = document.getElementById('kpiGrid');

  grid.innerHTML = KPI_DEFS.map(def => {
    const kpi = data.kpis[def.key] || {};
    const cls = deltaClass(kpi.change);
    const icon = deltaIcon(kpi.change);
    return `
      <div class="stat-card">
        <div class="stat-icon ${def.color}"><i class="fa-solid ${def.icon}"></i></div>
        <p class="stat-label">${escapeHtml(def.label)}</p>
        <h3 class="stat-value">${formatValue(kpi.value, def.format)}</h3>
        <span class="stat-delta ${cls}"><i class="fa-solid ${icon}"></i> ${deltaText(kpi.change)}</span>
      </div>
    `;
  }).join('');
}

// ================= RENDER: PERFORMANCE TREND (MULTI-LINE) =================
let performanceChartInstance = null;

function renderPerformanceChart(){
  const data = currentData();
  const canvas = document.getElementById('performanceChart');
  if(performanceChartInstance){
    performanceChartInstance.destroy();
    performanceChartInstance = null;
  }
  if(!canvas || !window.Chart) return;

  const datasets = (data.performanceTrend.datasets || []).map((ds, i) => ({
    label: ds.label,
    data: ds.data,
    borderColor: ds.color || TREND_COLORS[i % TREND_COLORS.length],
    backgroundColor: 'transparent',
    tension: 0.45,
    pointRadius: 3,
    pointBackgroundColor: '#ffffff',
    pointBorderColor: ds.color || TREND_COLORS[i % TREND_COLORS.length],
    pointBorderWidth: 2,
    pointHoverRadius: 5,
    borderWidth: 2.5,
  }));

  performanceChartInstance = new Chart(canvas, {
    type: 'line',
    data: {
      labels: data.performanceTrend.labels,
      datasets,
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'top',
          align: 'end',
          labels: {
            usePointStyle: true,
            pointStyle: 'circle',
            boxWidth: 7,
            boxHeight: 7,
            color: '#5b6572',
            font: { size: 11.5, family: 'Inter', weight: '600' },
            padding: 16,
          }
        },
        tooltip: {
          backgroundColor: '#1b2530',
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ₹${ctx.parsed.y.toLocaleString('en-IN')}`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#9aa4b0', font: { size: 11 } }
        },
        y: {
          grid: { color: '#f0f2f4' },
          border: { display: false },
          ticks: {
            color: '#9aa4b0',
            font: { size: 11 },
            callback: (val) => val === 0 ? '0' : (val / 1000) + 'K'
          }
        }
      }
    }
  });
}

// ================= RENDER: ORDER STATUS DONUT =================
let orderStatusChartInstance = null;

function renderOrderStatusChart(){
  const data = currentData();
  const canvas = document.getElementById('orderStatusChart');
  const legend = document.getElementById('orderStatusLegend');

  if(orderStatusChartInstance){
    orderStatusChartInstance.destroy();
    orderStatusChartInstance = null;
  }

  const items = data.orderStatusBreakdown || [];
  const total = items.reduce((sum, item) => sum + (item.value || 0), 0);
  const withColor = items.map((item, i) => ({ ...item, color: item.color || DONUT_COLORS[i % DONUT_COLORS.length] }));
  const withPercent = withColor.map(item => ({ ...item, percent: total ? Math.round((item.value / total) * 100) : 0 }));

  if(canvas && window.Chart){
    orderStatusChartInstance = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: withPercent.map(i => i.name),
        datasets: [{
          data: withPercent.map(i => i.value),
          backgroundColor: withPercent.map(i => i.color),
          borderWidth: 0,
          hoverOffset: 6,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1b2530',
            padding: 10,
            cornerRadius: 8,
            callbacks: { label: (ctx) => `${ctx.label}: ${ctx.parsed}` }
          }
        }
      }
    });
  }

  if(withPercent.length === 0){
    legend.innerHTML = '<li class="empty-row-legend">No data yet</li>';
    return;
  }
  legend.innerHTML = withPercent.map(item => `
    <li><span class="dot" style="background:${item.color}"></span>${escapeHtml(item.name)} <b>${item.percent}%</b></li>
  `).join('');
}

// ================= RENDER: LEADERBOARDS =================
function renderLeaderboard(containerId, items, emptyIcon, emptyText, valueFormat){
  const container = document.getElementById(containerId);
  if(!items || items.length === 0){
    container.innerHTML = `
      <li class="empty-state">
        <div class="empty-state-icon"><i class="fa-solid ${emptyIcon}"></i></div>
        <p>${emptyText}</p>
      </li>
    `;
    return;
  }

  container.innerHTML = items.slice(0, 5).map((item, i) => {
    const thumb = item.image ? `<img src="${item.image}" alt="">` : `<i class="fa-solid ${item.icon || emptyIcon}"></i>`;
    const cls = deltaClass(item.change);
    const changeText = item.change === undefined || item.change === null
      ? '—'
      : `${item.change > 0 ? '+' : ''}${item.change}%`;

    return `
      <li>
        <span class="lb-rank">${i + 1}</span>
        <div class="lb-thumb">${thumb}</div>
        <div class="lb-info">
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.subtitle || '')}</span>
        </div>
        <div class="lb-value">
          <strong>${formatValue(item.value, valueFormat)}</strong>
          <small class="${cls}">${changeText}</small>
        </div>
      </li>
    `;
  }).join('');
}

// ================= MASTER RENDER =================
function render(){
  renderKpis();
  renderPerformanceChart();
  renderOrderStatusChart();

  const data = currentData();
  renderLeaderboard('topProductsList', data.topProducts, 'fa-box-open', 'No product data yet', 'currency');
  renderLeaderboard('topCustomersList', data.topCustomers, 'fa-user', 'No customer data yet', 'currency');
  renderLeaderboard('topEmployeesList', data.topEmployees, 'fa-user-tie', 'No employee data yet', 'percent');
}

// ================= PERIOD FILTER =================
document.getElementById('analyticsPeriodFilter').addEventListener('change', (e) => {
  state.period = e.target.value;
  const labels = PERIOD_LABELS[state.period];
  document.getElementById('analyticsCompareNote').textContent =
    labels ? `Compared with ${labels.previous}` : 'Compared with the previous period';
  fetchAnalyticsData(state.period);   // re-fetch this period's data from the database
  render();
});

// ================= TOAST (kept for consistency with other pages) =================
let toastTimeout;
function showToast(message, type = 'success'){
  const toast = document.getElementById('toast');
  const icon = type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation';
  toast.innerHTML = `<i class="fa-solid ${icon}"></i> ${escapeHtml(message)}`;
  toast.className = `toast show ${type === 'error' ? 'error' : ''}`;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.classList.remove('show'); }, 2800);
}

// ================= INIT =================
fetchAnalyticsData(state.period);   // loads the default period's data from MySQL on page load
render();