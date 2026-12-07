// ================= MOBILE SIDEBAR TOGGLE =================
const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menuToggle');
const overlay = document.getElementById('overlay');

function openSidebar(){
  sidebar.classList.add('open');
  overlay.classList.add('show');
}
function closeSidebar(){
  sidebar.classList.remove('open');
  overlay.classList.remove('show');
}
menuToggle?.addEventListener('click', openSidebar);
overlay?.addEventListener('click', closeSidebar);

// ================= DATE RANGE PICKER =================
(function(){
  const wrap = document.getElementById('dateRangeWrap');
  const btn = document.getElementById('dateRangeBtn');
  const label = document.getElementById('dateRangeLabel');
  const panel = document.getElementById('datePanel');
  const cancelBtn = document.getElementById('dateCancelBtn');
  const applyBtn = document.getElementById('dateApplyBtn');
  const selectionText = document.getElementById('datePanelSelection');
  const presetBtns = document.querySelectorAll('.preset-btn');

  if(!wrap) return;

  const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];

  function stripTime(d){ return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

  // Committed range (applied) — defaults to the last 7 days ending today
  const todayDefault = stripTime(new Date());
  const startDefault = new Date(todayDefault);
  startDefault.setDate(startDefault.getDate() - 6);

  let applied = {
    start: startDefault,
    end: todayDefault,
    allTime: false
  };

  // Pending selection while the panel is open (not yet applied)
  let pending = { start: null, end: null };

  // Which month each calendar is currently displaying
  let viewStart = new Date(applied.start.getFullYear(), applied.start.getMonth(), 1);
  let viewEnd = new Date(applied.end.getFullYear(), applied.end.getMonth(), 1);

  // Show the real default range immediately instead of a hardcoded placeholder
  label.textContent = fmtRange(applied.start, applied.end);

  function updateLabel(){
    label.textContent = applied.allTime ? 'All time' : fmtRange(applied.start, applied.end);
  }

  function toISODate(d){
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  // Public API so dashboard.js can read the current range (on initial load)
  // and get notified whenever the person applies a new one.
  window.getAppliedDateRange = () => ({
    start: applied.start,
    end: applied.end,
    startISO: toISODate(applied.start),
    endISO: toISODate(applied.end),
    allTime: applied.allTime,
  });

  function sameDay(a, b){
    return a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
  function fmt(d){
    return d.toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
  }
  function fmtRange(s, e){
    if(!s || !e) return 'Select a date range';
    const sameMonth = s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth();
    const sameYear = s.getFullYear() === e.getFullYear();
    if(sameMonth){
      return `${MONTH_NAMES[s.getMonth()].slice(0,3)} ${s.getDate()} – ${e.getDate()}, ${e.getFullYear()}`;
    } else if(sameYear){
      return `${MONTH_NAMES[s.getMonth()].slice(0,3)} ${s.getDate()} – ${MONTH_NAMES[e.getMonth()].slice(0,3)} ${e.getDate()}, ${e.getFullYear()}`;
    }
    return `${fmt(s)} – ${fmt(e)}`;
  }

  function buildCalendar(gridEl, titleEl, viewDate, which){
    titleEl.textContent = `${MONTH_NAMES[viewDate.getMonth()]} ${viewDate.getFullYear()}`;
    gridEl.innerHTML = '';

    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = stripTime(new Date());

    for(let i = 0; i < firstDay; i++){
      const empty = document.createElement('span');
      empty.className = 'cal-day empty';
      gridEl.appendChild(empty);
    }

    for(let d = 1; d <= daysInMonth; d++){
      const dateObj = new Date(year, month, d);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-day';
      cell.textContent = d;

      if(sameDay(dateObj, today)) cell.classList.add('today');

      const s = pending.start, e = pending.end;
      if(s && sameDay(dateObj, s)) cell.classList.add('range-start');
      if(e && sameDay(dateObj, e)) cell.classList.add('range-end');
      if(s && e && dateObj > s && dateObj < e) cell.classList.add('in-range');
      if(s && !e && sameDay(dateObj, s)) cell.classList.add('range-start', 'range-end');

      cell.addEventListener('click', () => handleDayClick(dateObj));
      gridEl.appendChild(cell);
    }
  }

  function handleDayClick(dateObj){
    if(!pending.start || (pending.start && pending.end)){
      // start a new selection
      pending.start = dateObj;
      pending.end = null;
    } else {
      // choosing the end date
      if(dateObj < pending.start){
        pending.end = pending.start;
        pending.start = dateObj;
      } else {
        pending.end = dateObj;
      }
    }
    renderCalendars();
    updateFooter();
  }

  function renderCalendars(){
    buildCalendar(document.getElementById('calStartGrid'), document.getElementById('calStartTitle'), viewStart, 'start');
    buildCalendar(document.getElementById('calEndGrid'), document.getElementById('calEndTitle'), viewEnd, 'end');
  }

  function updateFooter(){
    if(pending.start && pending.end){
      selectionText.textContent = fmtRange(pending.start, pending.end);
      applyBtn.disabled = false;
    } else if(pending.start){
      selectionText.textContent = `${fmt(pending.start)} – select end date`;
      applyBtn.disabled = true;
    } else {
      selectionText.textContent = 'Select a start and end date';
      applyBtn.disabled = true;
    }
  }

  function clearPresetActive(){
    presetBtns.forEach(b => b.classList.remove('active'));
  }

  function openPanel(){
    // seed pending with the currently applied range each time it opens
    pending = { start: applied.start, end: applied.end };
    viewStart = new Date(applied.start.getFullYear(), applied.start.getMonth(), 1);
    viewEnd = new Date(applied.end.getFullYear(), applied.end.getMonth(), 1);
    renderCalendars();
    updateFooter();
    clearPresetActive();
    if (applied.allTime) {
      const allBtn = document.querySelector('.preset-btn[data-preset="all"]');
      if (allBtn) allBtn.classList.add('active');
    }
    panel.classList.add('show');
    wrap.classList.add('open');
  }

  function closePanel(){
    panel.classList.remove('show');
    wrap.classList.remove('open');
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if(panel.classList.contains('show')){
      closePanel();
    } else {
      openPanel();
    }
  });

  document.addEventListener('click', (e) => {
    if(panel.classList.contains('show') && !panel.contains(e.target) && !btn.contains(e.target)){
      closePanel();
    }
  });

  document.addEventListener('keydown', (e) => {
    if(e.key === 'Escape') closePanel();
  });

  document.querySelectorAll('.cal-nav').forEach(navBtn => {
    navBtn.addEventListener('click', () => {
      const which = navBtn.dataset.cal;
      const dir = parseInt(navBtn.dataset.dir, 10);
      if(which === 'start'){
        viewStart = new Date(viewStart.getFullYear(), viewStart.getMonth() + dir, 1);
      } else {
        viewEnd = new Date(viewEnd.getFullYear(), viewEnd.getMonth() + dir, 1);
      }
      renderCalendars();
    });
  });

  cancelBtn.addEventListener('click', closePanel);

  applyBtn.addEventListener('click', () => {
    if(!pending.start || !pending.end) return;
    applied = { start: pending.start, end: pending.end, allTime: false };
    updateLabel();
    closePanel();
    if(typeof window.onDateRangeApply === 'function'){
      window.onDateRangeApply(toISODate(applied.start), toISODate(applied.end), false);
    }
  });

  presetBtns.forEach(pBtn => {
    pBtn.addEventListener('click', () => {
      // "All time" doesn't fit the two-date calendar model - apply it
      // immediately instead of waiting for the Apply button.
      if (pBtn.dataset.preset === 'all') {
        clearPresetActive();
        pBtn.classList.add('active');
        applied = { start: todayDefault, end: todayDefault, allTime: true };
        updateLabel();
        closePanel();
        if (typeof window.onDateRangeApply === 'function') {
          window.onDateRangeApply(null, null, true);
        }
        return;
      }

      clearPresetActive();
      pBtn.classList.add('active');

      const today = stripTime(new Date());
      let s, e;

      switch(pBtn.dataset.preset){
        case 'today':
          s = today; e = today;
          break;
        case '7':
          e = today; s = new Date(today); s.setDate(s.getDate() - 6);
          break;
        case '30':
          e = today; s = new Date(today); s.setDate(s.getDate() - 29);
          break;
        case 'month':
          s = new Date(today.getFullYear(), today.getMonth(), 1);
          e = today;
          break;
        case 'lastmonth':
          s = new Date(today.getFullYear(), today.getMonth() - 1, 1);
          e = new Date(today.getFullYear(), today.getMonth(), 0);
          break;
      }

      pending = { start: s, end: e };
      viewStart = new Date(s.getFullYear(), s.getMonth(), 1);
      viewEnd = new Date(e.getFullYear(), e.getMonth(), 1);
      renderCalendars();
      updateFooter();
    });
  });
})();

// ================= SALES OVERVIEW (LINE CHART) =================
const salesCtx = document.getElementById('salesChart');
if(salesCtx){
  const gradient = salesCtx.getContext('2d').createLinearGradient(0, 0, 0, 220);
  gradient.addColorStop(0, 'rgba(20, 184, 166, 0.25)');
  gradient.addColorStop(1, 'rgba(20, 184, 166, 0)');

  window.salesChartInstance = new Chart(salesCtx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        label: 'Sales',
        data: [],
        borderColor: '#14b8a6',
        backgroundColor: gradient,
        fill: true,
        tension: 0.45,
        pointRadius: 4,
        pointBackgroundColor: '#ffffff',
        pointBorderColor: '#14b8a6',
        pointBorderWidth: 2,
        pointHoverRadius: 6,
        borderWidth: 2.5,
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
          callbacks: {
            label: (ctx) => '₹' + ctx.parsed.y.toLocaleString('en-IN')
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
            callback: (val) => val === 0 ? '0' : (val/1000) + 'K'
          }
        }
      }
    }
  });
}

// ================= SALES BY CATEGORY (DONUT CHART) =================
const categoryCtx = document.getElementById('categoryChart');
if(categoryCtx){
  window.categoryChartInstance = new Chart(categoryCtx, {
    type: 'doughnut',
    data: {
      labels: [],
      datasets: [{
        data: [],
        backgroundColor: ['#4c6ef5', '#22b8a3', '#845ef7', '#ff922b', '#5c5f66'],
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
          callbacks: {
            label: (ctx) => ctx.label + ': ' + ctx.parsed + '%'
          }
        }
      }
    }
  });
}

// ================= CHART <-> TABLE VIEW TOGGLES =================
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

setupViewToggle('salesViewToggle', document.getElementById('salesChartView'), document.getElementById('salesTableView'));
setupViewToggle('categoryViewToggle', document.getElementById('categoryChartView'), document.getElementById('categoryTableView'));

// ================= DATA HOOKS =================
// Replace the contents of these functions with real calls to your backend/API.
// Each one re-renders the relevant block once data is available.

/**
 * Populate the "Sales Overview" chart + its "all items" table view.
 * @param {{labels: string[], values: number[]}} seriesData - for the line chart
 * @param {{name: string, unitsSold: number, revenue: number}[]} items - for the table view
 */
function renderSalesOverview(seriesData, items){
  if(window.salesChartInstance && seriesData){
    window.salesChartInstance.data.labels = seriesData.labels;
    window.salesChartInstance.data.datasets[0].data = seriesData.values;
    window.salesChartInstance.update();
  }

  const tbody = document.getElementById('salesAllItemsBody');
  if(!tbody) return;
  if(!items || items.length === 0){
    tbody.innerHTML = '<tr class="empty-row"><td colspan="3">No sales data yet</td></tr>';
    return;
  }
  tbody.innerHTML = items.map(item => `
    <tr>
      <td>${item.name}</td>
      <td>${item.unitsSold.toLocaleString('en-IN')}</td>
      <td>₹${item.revenue.toLocaleString('en-IN')}</td>
    </tr>
  `).join('');
}

/**
 * Populate the "Sales by Category" donut + legend + its data table view.
 * @param {{name: string, percent: number, revenue: number, color: string}[]} categories
 */
function renderSalesByCategory(categories){
  const donutChart = window.categoryChartInstance;
  const legend = document.getElementById('categoryLegend');
  const tbody = document.getElementById('categoryAllItemsBody');

  if(!categories || categories.length === 0){
    if(donutChart){
      donutChart.data.labels = [];
      donutChart.data.datasets[0].data = [];
      donutChart.update();
    }
    if(legend) legend.innerHTML = '<li class="empty-row-legend">No category data yet</li>';
    if(tbody) tbody.innerHTML = '<tr class="empty-row"><td colspan="3">No category data yet</td></tr>';
    return;
  }

  if(donutChart){
    donutChart.data.labels = categories.map(c => c.name);
    donutChart.data.datasets[0].data = categories.map(c => c.percent);
    donutChart.data.datasets[0].backgroundColor = categories.map(c => c.color);
    donutChart.update();
  }

  if(legend){
    legend.innerHTML = categories.map(c => `
      <li><span class="dot" style="background:${c.color}"></span>${c.name} <b>₹${c.revenue.toLocaleString('en-IN')}</b></li>
    `).join('');
  }

  if(tbody){
    tbody.innerHTML = categories.map(c => `
      <tr>
        <td>${c.name}</td>
        <td>${c.percent}%</td>
        <td>₹${c.revenue.toLocaleString('en-IN')}</td>
      </tr>
    `).join('');
  }
}

/**
 * Populate the stat cards (Total Revenue, Orders, Products, Customers, Profit).
 * @param {{revenue:number, orders:number, products:number, customers:number, profit:number,
 *           deltas:{revenue:number, orders:number, products:number, customers:number, profit:number}}} stats
 */
function renderStatCards(stats){
  const cards = document.querySelectorAll('.stat-card');
  const map = ['revenue', 'orders', 'products', 'customers', 'profit'];
  const currency = { revenue: true, orders: false, products: false, customers: false, profit: true };

  cards.forEach((card, i) => {
    const key = map[i];
    const valueEl = card.querySelector('.stat-value');
    const deltaEl = card.querySelector('.stat-delta');
    if(!stats || stats[key] === undefined){
      valueEl.textContent = currency[key] ? '₹0' : '0';
      deltaEl.textContent = '— vs last week';
      deltaEl.className = 'stat-delta muted';
      return;
    }
    const val = stats[key];
    valueEl.textContent = currency[key] ? '₹' + val.toLocaleString('en-IN') : val.toLocaleString('en-IN');
    const delta = stats.deltas ? stats.deltas[key] : undefined;
    if(delta === undefined){
      deltaEl.textContent = '— vs last week';
      deltaEl.className = 'stat-delta muted';
    } else {
      const up = delta >= 0;
      deltaEl.className = 'stat-delta ' + (up ? 'up' : 'down');
      deltaEl.innerHTML = `<i class="fa-solid fa-arrow-${up ? 'up' : 'down'}"></i> ${Math.abs(delta)}% vs last week`;
    }
  });
}

// Example of how you'd call these once your backend data is ready:
// renderStatCards({ revenue: 2845230, orders: 1246, products: 2356, customers: 18265, profit: 845120,
//   deltas: { revenue: 12.5, orders: 8.2, products: 5.4, customers: 10.1, profit: 15.3 } });
//
// renderSalesOverview(
//   { labels: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], values: [22000,24000,42000,20000,22000,44000,20000] },
//   [{ name: 'iPhone 15', unitsSold: 120, revenue: 840000 }]
// );
//
// renderSalesByCategory([
//   { name: 'Electronics', percent: 32, revenue: 912200, color: '#4c6ef5' }
// ]);

// ================= GLOBAL SEARCH (topbar) =================
(function(){
  const input = document.getElementById('globalSearchInput');
  const resultsBox = document.getElementById('globalSearchResults');
  if(!input || !resultsBox) return;

  function escapeHtml(str){
    const div = document.createElement('div');
    div.textContent = str ?? '';
    return div.innerHTML;
  }

  function showEmpty(message){
    resultsBox.innerHTML = `<div class="search-results-empty">${escapeHtml(message)}</div>`;
    resultsBox.hidden = false;
  }

  function renderResults(groups){
    const nonEmpty = groups.filter(g => g.items.length > 0);
    if(nonEmpty.length === 0){
      showEmpty('No matches found');
      return;
    }
    resultsBox.innerHTML = nonEmpty.map(g => `
      <div class="search-results-group-label">${escapeHtml(g.label)}</div>
      ${g.items.map(item => `
        <a class="search-result-item" href="${item.href}">
          <i class="fa-solid ${g.icon}"></i>
          <div class="search-result-main">
            <strong>${escapeHtml(item.title)}</strong>
            <span>${escapeHtml(item.subtitle)}</span>
          </div>
        </a>
      `).join('')}
    `).join('');
    resultsBox.hidden = false;
  }

  async function fetchJSON(url){
    try {
      const res = await fetch(url);
      const data = await res.json();
      return data && data.success ? (data.data || []) : [];
    } catch (err) {
      console.error('Global search request failed:', url, err);
      return [];
    }
  }

  let debounceTimer = null;
  let requestToken = 0;

  input.addEventListener('input', () => {
    const query = input.value.trim();
    clearTimeout(debounceTimer);

    if(query.length < 2){
      resultsBox.hidden = true;
      resultsBox.innerHTML = '';
      return;
    }

    debounceTimer = setTimeout(() => runSearch(query), 300);
  });

  async function runSearch(query){
    const myToken = ++requestToken;
    showEmpty('Searching...');

    const q = query.toLowerCase();
   const [products, orders, customers] = await Promise.all([
  fetchJSON('https://inventra-api.mahaveersinghrajput1392.workers.dev/api/products.php?action=list'),
  fetchJSON('https://inventra-api.mahaveersinghrajput1392.workers.dev/api/orders.php?action=list'),
  fetchJSON('https://inventra-api.mahaveersinghrajput1392.workers.dev/api/customers.php?action=list'),
]);

    if(myToken !== requestToken) return; // a newer search has started, drop this result

    const matchedProducts = products.filter(p =>
      (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q)
    ).slice(0, 5).map(p => ({
      title: p.name,
      subtitle: p.sku ? `SKU: ${p.sku}` : 'Product',
      href: `products.html?q=${encodeURIComponent(p.name || '')}`
    }));

    const matchedOrders = orders.filter(o =>
      (o.order_number || '').toLowerCase().includes(q) || (o.customer_name || '').toLowerCase().includes(q)
    ).slice(0, 5).map(o => ({
      title: o.order_number || ('#' + o.id),
      subtitle: o.customer_name || 'Order',
      href: `orders.html?q=${encodeURIComponent(o.order_number || '')}`
    }));

    const matchedCustomers = customers.filter(c =>
      (c.name || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q)
    ).slice(0, 5).map(c => ({
      title: c.name,
      subtitle: c.email || c.mobile || 'Customer',
      href: `customers.html?q=${encodeURIComponent(c.name || '')}`
    }));

    renderResults([
      { label: 'Products', icon: 'fa-box', items: matchedProducts },
      { label: 'Orders', icon: 'fa-receipt', items: matchedOrders },
      { label: 'Customers', icon: 'fa-users', items: matchedCustomers },
    ]);
  }

  document.addEventListener('click', (e) => {
    if(!resultsBox.contains(e.target) && e.target !== input){
      resultsBox.hidden = true;
    }
  });

  input.addEventListener('focus', () => {
    if(resultsBox.innerHTML.trim() && input.value.trim().length >= 2){
      resultsBox.hidden = false;
    }
  });

  document.addEventListener('keydown', (e) => {
    if(e.key === 'Escape') resultsBox.hidden = true;
  });
})();