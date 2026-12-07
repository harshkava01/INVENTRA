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
const API_BASE = "https://inventra-api.mahaveersinghrajput1392.workers.dev";
// ================= REPORT TYPE DEFINITIONS =================
// Add/remove report types or edit their stat cards & table columns here —
// every render function below reads from this config, so the page adapts
// automatically to whatever you define.
const REPORT_TYPES = {
  sales: {
    label: 'Sales',
    statDefs: [
      { key: 'revenue',  label: 'Total Revenue',    icon: 'fa-sack-dollar',    color: 'icon-blue',   format: 'currency' },
      { key: 'orders',   label: 'Total Orders',     icon: 'fa-receipt',       color: 'icon-purple', format: 'number' },
      { key: 'avgOrder', label: 'Avg Order Value',  icon: 'fa-chart-simple',  color: 'icon-green',  format: 'currency' },
      { key: 'profit',   label: 'Total Profit',     icon: 'fa-coins',        color: 'icon-orange', format: 'currency' },
    ],
    trendType: 'line',
    trendTitle: 'Sales Trend',
    breakdownTitle: 'Revenue by Category',
    tableTitle: 'Sales Detail',
    tableColumns: [
      { key: 'orderId',  label: 'Order ID' },
      { key: 'date',     label: 'Date' },
      { key: 'customer', label: 'Customer' },
      { key: 'items',    label: 'Items' },
      { key: 'total',    label: 'Total', format: 'currency' },
      { key: 'status',   label: 'Status', badge: true },
    ],
  },
  inventory: {
    label: 'Inventory',
    statDefs: [
      { key: 'stockValue', label: 'Total Stock Value', icon: 'fa-warehouse',    color: 'icon-blue',   format: 'currency' },
      { key: 'totalSkus',  label: 'Total SKUs',         icon: 'fa-box',         color: 'icon-purple', format: 'number' },
      { key: 'lowStock',   label: 'Low Stock Items',    icon: 'fa-triangle-exclamation', color: 'icon-orange', format: 'number' },
      { key: 'outOfStock', label: 'Out of Stock',       icon: 'fa-circle-xmark', color: 'icon-red',    format: 'number' },
    ],
    trendType: 'bar',
    trendTitle: 'Stock Movement',
    breakdownTitle: 'Stock by Category',
    tableTitle: 'Inventory Detail',
    tableColumns: [
      { key: 'product',  label: 'Product' },
      { key: 'sku',       label: 'SKU' },
      { key: 'category',  label: 'Category' },
      { key: 'stock',      label: 'Stock', format: 'number' },
      { key: 'reorderLevel', label: 'Reorder Level', format: 'number' },
      { key: 'status',    label: 'Status', badge: true },
    ],
  },
  purchases: {
    label: 'Purchases',
    statDefs: [
      { key: 'totalSpend', label: 'Total Spend',        icon: 'fa-cart-shopping', color: 'icon-blue',   format: 'currency' },
      { key: 'poCount',    label: 'Purchase Orders',    icon: 'fa-file-invoice',  color: 'icon-purple', format: 'number' },
      { key: 'avgPo',      label: 'Avg PO Value',       icon: 'fa-chart-simple',  color: 'icon-green',  format: 'currency' },
      { key: 'pending',    label: 'Pending Orders',     icon: 'fa-hourglass-half', color: 'icon-orange', format: 'number' },
    ],
    trendType: 'line',
    trendTitle: 'Purchase Trend',
    breakdownTitle: 'Spend by Supplier',
    tableTitle: 'Purchases Detail',
    tableColumns: [
      { key: 'poId',    label: 'PO ID' },
      { key: 'date',    label: 'Date' },
      { key: 'supplier', label: 'Supplier' },
      { key: 'items',   label: 'Items' },
      { key: 'total',   label: 'Total', format: 'currency' },
      { key: 'status',  label: 'Status', badge: true },
    ],
  },
  customers: {
    label: 'Customers',
    statDefs: [
      { key: 'totalCustomers', label: 'Total Customers',   icon: 'fa-users',     color: 'icon-blue',   format: 'number' },
      { key: 'newCustomers',   label: 'New Customers',     icon: 'fa-user-plus', color: 'icon-purple', format: 'number' },
      { key: 'repeatRate',     label: 'Repeat Rate',       icon: 'fa-rotate',    color: 'icon-green',  format: 'percent' },
      { key: 'avgLtv',         label: 'Avg Lifetime Value', icon: 'fa-sack-dollar', color: 'icon-orange', format: 'currency' },
    ],
    trendType: 'line',
    trendTitle: 'Customer Growth',
    breakdownTitle: 'Customers by Segment',
    tableTitle: 'Customers Detail',
    tableColumns: [
      { key: 'customer',   label: 'Customer' },
      { key: 'orders',     label: 'Orders', format: 'number' },
      { key: 'totalSpent', label: 'Total Spent', format: 'currency' },
      { key: 'lastOrder',  label: 'Last Order' },
      { key: 'status',     label: 'Status', badge: true },
    ],
  },
  employees: {
    label: 'Employees',
    statDefs: [
      { key: 'totalEmployees', label: 'Total Employees',  icon: 'fa-user-tie',  color: 'icon-blue',   format: 'number' },
      { key: 'activeEmployees', label: 'Active Employees', icon: 'fa-user-check', color: 'icon-green',  format: 'number' },
      { key: 'avgPerformance', label: 'Avg Attendance',  icon: 'fa-gauge-high', color: 'icon-purple', format: 'percent' },
      { key: 'payroll',        label: 'Monthly Payroll',  icon: 'fa-money-bill-wave', color: 'icon-orange', format: 'currency' },
    ],
    trendType: 'bar',
    trendTitle: 'Headcount Trend',
    breakdownTitle: 'Employees by Department',
    tableTitle: 'Employees Detail',
    tableColumns: [
      { key: 'employee',    label: 'Employee' },
      { key: 'department',  label: 'Department' },
      { key: 'designation', label: 'Designation' },
      { key: 'ordersHandled', label: 'Days Present', format: 'number' },
      { key: 'performance', label: 'Attendance %', format: 'percent' },
      { key: 'status',      label: 'Status', badge: true },
    ],
  },
};

const DONUT_COLORS = ['#4c6ef5', '#22b8a3', '#845ef7', '#ff922b', '#5c5f66', '#f06595'];

// ================= REPORT DATA =================
// Empty by default — ready for your real data.
// Replace with fetch('/api/reports/:type') calls, or use loadReportsData()
// below to inject data for a report type once it's available from your backend.
function emptyReportData(){
  return {
    stats: {},
    trend: { labels: [], values: [] },
    breakdown: [],
    tableRows: [],
  };
}

let reportsData = {
  sales: emptyReportData(),
  inventory: emptyReportData(),
  purchases: emptyReportData(),
  customers: emptyReportData(),
  employees: emptyReportData(),
};

/**
 * Call this once your backend data is ready to populate a report type.
 * @param {string} reportKey - one of 'sales' | 'inventory' | 'purchases' | 'customers' | 'employees'
 * @param {Object} data - { stats: {...}, trend: {labels, values}, breakdown: [{name,value}], tableRows: [{...}] }
 */
function loadReportsData(reportKey, data){
  if(!reportsData[reportKey]) return;
  reportsData[reportKey] = { ...emptyReportData(), ...data };
  if(state.activeReport === reportKey) render();
}

/**
 * Pulls live stats/trend/breakdown/table data for one report type from
 * api/reports.php (which computes everything directly from the database)
 * and feeds it into loadReportsData().
 */
async function fetchReportData(reportKey, range){
  try {
    const res = await fetch(`${API_BASE}/reports.php?action=data&type=${encodeURIComponent(reportKey)}&range=${encodeURIComponent(range)}`);
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || `Could not load ${reportKey} report`, 'error');
      return;
    }
    loadReportsData(reportKey, result.data);
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
}

// ================= STATE =================
let state = {
  activeReport: 'sales',
  range: '30d',
  page: 1,
  rowsPerPage: 10,
};

// ================= DOM refs =================
const reportStatsGrid = document.getElementById('reportStatsGrid');
const detailTableHead = document.getElementById('detailTableHead');
const detailTableBody = document.getElementById('detailTableBody');
const detailTableTitle = document.getElementById('detailTableTitle');
const detailRowCount = document.getElementById('detailRowCount');
const paginationInfo = document.getElementById('paginationInfo');
const paginationControls = document.getElementById('paginationControls');
const trendChartTitle = document.getElementById('trendChartTitle');
const breakdownChartTitle = document.getElementById('breakdownChartTitle');
const reportRangeNote = document.getElementById('reportRangeNote');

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
  return n.toLocaleString('en-IN');
}
function statusBadgeClass(value){
  const v = (value || '').toLowerCase();
  if(['active', 'in stock', 'completed', 'delivered', 'paid'].includes(v)) return 'badge-in-stock';
  if(['pending', 'processing', 'on-leave', 'on leave', 'low stock'].includes(v)) return 'badge-low-stock';
  if(['inactive', 'cancelled', 'out of stock', 'overdue'].includes(v)) return 'badge-out-of-stock';
  return 'badge-inactive';
}
function currentConfig(){
  return REPORT_TYPES[state.activeReport];
}
function currentData(){
  return reportsData[state.activeReport];
}
const RANGE_LABELS = {
  '7d': 'the last 7 days',
  '30d': 'the last 30 days',
  'quarter': 'this quarter',
  'year': 'this year',
  'all': 'all time',
};

// ================= RENDER: STAT CARDS =================
function renderStats(){
  const config = currentConfig();
  const data = currentData();

  reportStatsGrid.innerHTML = config.statDefs.map(def => `
    <div class="stat-card">
      <div class="stat-icon ${def.color}"><i class="fa-solid ${def.icon}"></i></div>
      <p class="stat-label">${escapeHtml(def.label)}</p>
      <h3 class="stat-value">${formatValue(data.stats[def.key], def.format)}</h3>
    </div>
  `).join('');
}

// ================= RENDER: TREND CHART + TABLE =================
let trendChartInstance = null;

function renderTrendChart(){
  const config = currentConfig();
  const data = currentData();

  trendChartTitle.textContent = config.trendTitle;

  const canvas = document.getElementById('trendChart');
  if(trendChartInstance){
    trendChartInstance.destroy();
    trendChartInstance = null;
  }

  if(canvas && window.Chart){
    const gradient = canvas.getContext('2d').createLinearGradient(0, 0, 0, 220);
    gradient.addColorStop(0, 'rgba(20, 184, 166, 0.25)');
    gradient.addColorStop(1, 'rgba(20, 184, 166, 0)');

    trendChartInstance = new Chart(canvas, {
      type: config.trendType,
      data: {
        labels: data.trend.labels,
        datasets: [{
          label: config.trendTitle,
          data: data.trend.values,
          borderColor: '#14b8a6',
          backgroundColor: config.trendType === 'bar' ? '#14b8a6' : gradient,
          fill: config.trendType === 'line',
          tension: 0.45,
          pointRadius: 4,
          pointBackgroundColor: '#ffffff',
          pointBorderColor: '#14b8a6',
          pointBorderWidth: 2,
          pointHoverRadius: 6,
          borderWidth: 2.5,
          borderRadius: config.trendType === 'bar' ? 6 : 0,
          maxBarThickness: 36,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1b2530',
            padding: 10,
            cornerRadius: 8,
            displayColors: false,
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
            ticks: { color: '#9aa4b0', font: { size: 11 } }
          }
        }
      }
    });
  }

  const tbody = document.getElementById('trendTableBody');
  if(data.trend.labels.length === 0){
    tbody.innerHTML = '<tr class="empty-row"><td colspan="2">No data yet</td></tr>';
    return;
  }
  tbody.innerHTML = data.trend.labels.map((label, i) => `
    <tr><td>${escapeHtml(label)}</td><td>${data.trend.values[i]?.toLocaleString('en-IN') ?? 0}</td></tr>
  `).join('');
}

// ================= RENDER: BREAKDOWN DONUT + LEGEND + TABLE =================
let breakdownChartInstance = null;

function renderBreakdownChart(){
  const config = currentConfig();
  const data = currentData();

  breakdownChartTitle.textContent = config.breakdownTitle;

  const canvas = document.getElementById('breakdownChart');
  const legend = document.getElementById('breakdownLegend');
  const tbody = document.getElementById('breakdownTableBody');

  if(breakdownChartInstance){
    breakdownChartInstance.destroy();
    breakdownChartInstance = null;
  }

  const items = data.breakdown || [];
  const total = items.reduce((sum, item) => sum + (item.value || 0), 0);
  const withColor = items.map((item, i) => ({ ...item, color: item.color || DONUT_COLORS[i % DONUT_COLORS.length] }));
  const withPercent = withColor.map(item => ({ ...item, percent: total ? Math.round((item.value / total) * 100) : 0 }));

  if(canvas && window.Chart){
    breakdownChartInstance = new Chart(canvas, {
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
          }
        }
      }
    });
  }

  if(withPercent.length === 0){
    legend.innerHTML = '<li class="empty-row-legend">No data yet</li>';
    tbody.innerHTML = '<tr class="empty-row"><td colspan="3">No data yet</td></tr>';
    return;
  }

  legend.innerHTML = withPercent.map(item => `
    <li><span class="dot" style="background:${item.color}"></span>${escapeHtml(item.name)} <b>${item.percent}%</b></li>
  `).join('');

  tbody.innerHTML = withPercent.map(item => `
    <tr><td>${escapeHtml(item.name)}</td><td>${item.percent}%</td><td>${item.value.toLocaleString('en-IN')}</td></tr>
  `).join('');
}

// ================= RENDER: DETAIL TABLE + PAGINATION =================
function renderDetailTable(){
  const config = currentConfig();
  const data = currentData();

  detailTableTitle.textContent = config.tableTitle;

  detailTableHead.innerHTML = `<tr>${config.tableColumns.map(col => `<th>${escapeHtml(col.label)}</th>`).join('')}</tr>`;

  const totalItems = data.tableRows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / state.rowsPerPage));
  if(state.page > totalPages) state.page = totalPages;
  const startIdx = (state.page - 1) * state.rowsPerPage;
  const pageItems = data.tableRows.slice(startIdx, startIdx + state.rowsPerPage);

  detailRowCount.textContent = `${totalItems} record${totalItems === 1 ? '' : 's'}`;

  if(pageItems.length === 0){
    detailTableBody.innerHTML = `<tr class="table-empty"><td colspan="${config.tableColumns.length}">No ${config.label.toLowerCase()} data for this range yet</td></tr>`;
  } else {
    detailTableBody.innerHTML = pageItems.map(row => `
      <tr>
        ${config.tableColumns.map(col => {
          const value = row[col.key];
          if(col.badge){
            return `<td><span class="badge-status ${statusBadgeClass(value)}">${escapeHtml(value || '—')}</span></td>`;
          }
          return `<td>${col.format ? formatValue(value, col.format) : escapeHtml(value ?? '—')}</td>`;
        }).join('')}
      </tr>
    `).join('');
  }

  renderPagination(totalItems, totalPages, startIdx, pageItems.length);
}

function renderPagination(totalItems, totalPages, startIdx, pageCount){
  const from = totalItems === 0 ? 0 : startIdx + 1;
  const to = startIdx + pageCount;
  paginationInfo.textContent = `Showing ${from}–${to} of ${totalItems} records`;

  let html = '';
  html += `<button class="page-btn" id="prevPageBtn" ${state.page === 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></button>`;

  const maxButtons = 5;
  let start = Math.max(1, state.page - Math.floor(maxButtons / 2));
  let end = Math.min(totalPages, start + maxButtons - 1);
  start = Math.max(1, end - maxButtons + 1);

  for(let i = start; i <= end; i++){
    html += `<button class="page-btn ${i === state.page ? 'active' : ''}" data-page="${i}">${i}</button>`;
  }

  html += `<button class="page-btn" id="nextPageBtn" ${state.page === totalPages ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></button>`;
  paginationControls.innerHTML = html;

  document.getElementById('prevPageBtn')?.addEventListener('click', () => { state.page--; renderDetailTable(); });
  document.getElementById('nextPageBtn')?.addEventListener('click', () => { state.page++; renderDetailTable(); });
  paginationControls.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); renderDetailTable(); });
  });
}

// ================= MASTER RENDER =================
function render(){
  renderStats();
  renderTrendChart();
  renderBreakdownChart();
  renderDetailTable();
}

// ================= TAB SWITCHING =================
document.getElementById('reportTabs').querySelectorAll('.report-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.report-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    state.activeReport = tab.dataset.report;
    state.page = 1;
    fetchReportData(state.activeReport, state.range);   // load this tab's data from the database
    render();
  });
});

// ================= DATE RANGE =================
document.getElementById('reportRangeFilter').addEventListener('change', (e) => {
  state.range = e.target.value;
  reportRangeNote.textContent = `Showing data for ${RANGE_LABELS[state.range] || 'the selected range'}`;
  state.page = 1;
  fetchReportData(state.activeReport, state.range);   // re-fetch this tab's data for the new range
  render();
});

// ================= CHART <-> TABLE TOGGLES =================
function setupViewToggle(toggleId, chartViewEl, tableViewEl){
  const toggle = document.getElementById(toggleId);
  if(!toggle) return;
  const buttons = toggle.querySelectorAll('.view-toggle-btn');
  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      buttons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if(btn.dataset.view === 'table'){
        chartViewEl.hidden = true;
        tableViewEl.hidden = false;
      } else {
        chartViewEl.hidden = false;
        tableViewEl.hidden = true;
      }
    });
  });
}
setupViewToggle('trendViewToggle', document.getElementById('trendChartView'), document.getElementById('trendTableView'));
setupViewToggle('breakdownViewToggle', document.getElementById('breakdownChartView'), document.getElementById('breakdownTableView'));

// ================= ROWS PER PAGE =================
document.getElementById('rowsPerPageSelect').addEventListener('change', (e) => {
  state.rowsPerPage = Number(e.target.value);
  state.page = 1;
  renderDetailTable();
});

// ================= EXPORT CSV =================
document.getElementById('exportReportBtn').addEventListener('click', () => {
  const config = currentConfig();
  const data = currentData();
  if(data.tableRows.length === 0){
    showToast('No data to export yet', 'error');
    return;
  }

  const header = config.tableColumns.map(col => col.label);
  const csvRows = [header.join(',')];
  data.tableRows.forEach(row => {
    csvRows.push(config.tableColumns.map(col => `"${String(row[col.key] ?? '').replace(/"/g, '""')}"`).join(','));
  });

  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.activeReport}-report.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Export ready — check your downloads', 'success');
});

// ================= TOAST =================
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
fetchReportData(state.activeReport, state.range);   // loads the active tab's data from Cloudflare Worker + D1
render();