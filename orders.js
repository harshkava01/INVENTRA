// ================= PRODUCT API =================
const PRODUCTS_API =
  'https://inventra-api.mahaveersinghrajput1392.workers.dev/api/products.php';

let orderProducts = [];

async function loadOrderProducts() {
  try {
    const res = await fetch(`${PRODUCTS_API}?action=list`);
    const result = await res.json();

    if (!result.success) {
      showToast(result.error || 'Could not load products', 'error');
      return;
    }

    orderProducts = (result.data || []).map(p => ({
      id: Number(p.id),
      name: p.name || '',
      sku: p.sku || '',
      price: Number(p.price) || 0,
      stock: Number(p.stock) || 0,
      unit: p.unit || ''
    }));

  } catch (err) {
    showToast('Could not load products: ' + err.message, 'error');
  }
}

// ================= CUSTOMER API =================
const CUSTOMERS_API =
  'https://inventra-api.mahaveersinghrajput1392.workers.dev/api/customers.php';

let orderCustomers = [];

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

// ================= ORDER DATA =================
// Empty by default — ready for your real data.
// Replace with a fetch('/api/orders') call, or use loadOrders() below
// to inject data once it's available from your backend.
let orders = [];

let nextId = 1;
let nextOrderNumber = 5001;

/**
 * Call this once your backend data is ready to populate the page.
 * @param {Array<Object>} data - array of order objects, e.g.:
 * [{ id, orderNumber, customerName, customerPhone, orderDate, expectedDate,
 *    status, paymentStatus, paymentMethod, channel, shippingAddress,
 *    items: [{ name, sku, qty, unitPrice }], notes }]
 */
function loadOrders(data){
  orders = data || [];
  nextId = orders.length ? Math.max(...orders.map(o => o.id)) + 1 : 1;
  const maxOrderNum = orders.reduce((max, o) => {
    const num = parseInt(String(o.orderNumber).replace(/\D/g, ''), 10);
    return isNaN(num) ? max : Math.max(max, num);
  }, 5000);
  nextOrderNumber = maxOrderNum + 1;
  render();
}

/**
 * Pulls the current order list (with each order's line items) from
 * api/orders.php and maps the database's snake_case columns to the
 * camelCase fields this file uses.
 */
async function fetchOrders(){
  try {
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/orders.php?action=list');
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not load orders', 'error');
      return;
    }
    const mapped = result.data.map(o => ({
      id: o.id,
      orderNumber: o.order_number,
      customerId: o.customer_id,
      customerName: o.customer_name,
      customerPhone: o.customer_phone,
      orderDate: o.order_date,
      expectedDate: o.expected_date,
      channel: o.channel,
      status: o.status,
      paymentStatus: o.payment_status,
      paymentMethod: o.payment_method,
      shippingAddress: o.shipping_address,
      notes: o.notes,
        grandTotal: Number(o.grand_total) || 0,
itemCount: Number(o.item_count) || 0,
items: (o.items || []).map(i => ({
        name: i.name,
        sku: i.sku,
        qty: Number(i.qty),
        unitPrice: Number(i.unit_price),
        productId: i.product_id,
      })),
    }));
    loadOrders(mapped);
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
}

// ================= STATE =================
let state = {
  search: '',
  status: 'all',
  payment: 'all',
  sort: 'date-desc',
  page: 1,
  rowsPerPage: 10,
  selectedIds: new Set(),
};

// ================= DOM refs =================
const tableBody = document.getElementById('ordersTableBody');
const selectAllCheckbox = document.getElementById('selectAllCheckbox');
const bulkBar = document.getElementById('bulkBar');
const bulkCount = document.getElementById('bulkCount');
const paginationInfo = document.getElementById('paginationInfo');
const paginationControls = document.getElementById('paginationControls');

// ================= HELPERS =================
function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}
function formatCurrency(n){
  return '₹' + Number(n || 0).toLocaleString('en-IN');
}
function formatDate(d){
  if(!d) return '—';
  const date = new Date(d);
  if(isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function getOrderTotal(o){
  if (o.grandTotal !== undefined && o.grandTotal !== null) {
    return Number(o.grandTotal) || 0;
  }

  return (o.items || []).reduce(
    (sum, item) => sum + (item.qty || 0) * (item.unitPrice || 0),
    0
  );
}
function getItemCount(o){
  if (o.itemCount !== undefined && o.itemCount !== null) {
    return Number(o.itemCount) || 0;
  }

  return (o.items || []).reduce(
    (sum, item) => sum + Number(item.qty || item.quantity || 0),
    0
  );
}
const STATUS_LABELS = {
  pending: 'Pending', processing: 'Processing', shipped: 'Shipped',
  delivered: 'Delivered', completed: 'Completed',
};
const PAYMENT_LABELS = {
  unpaid: 'Unpaid', partial: 'Partially Paid', paid: 'Paid', refunded: 'Refunded',
};
const PAYMENT_METHOD_LABELS = {
  cod: 'Cash on Delivery', card: 'Card', upi: 'UPI', bank: 'Bank Transfer', wallet: 'Wallet',
};
const CHANNEL_LABELS = {
  'in-store': 'In-Store', online: 'Online', phone: 'Phone', marketplace: 'Marketplace',
};
// Ordered progression used to build the tracker in the view modal
const TRACKER_STEPS = [
  { key: 'pending', label: 'Placed', icon: 'fa-cart-shopping' },
  { key: 'processing', label: 'Processing', icon: 'fa-box-open' },
  { key: 'shipped', label: 'Shipped', icon: 'fa-truck' },
  { key: 'delivered', label: 'Delivered', icon: 'fa-circle-check' },
  { key: 'completed', label: 'Completed', icon: 'fa-circle-check' },
];

// ================= FILTER + SORT =================
function getFilteredOrders(){
  let list = orders.filter(o => {
    const matchesSearch = !state.search ||
      o.orderNumber.toLowerCase().includes(state.search) ||
      o.customerName.toLowerCase().includes(state.search);
    const matchesStatus = state.status === 'all' || o.status === state.status;
    const matchesPayment = state.payment === 'all' || o.paymentStatus === state.payment;
    return matchesSearch && matchesStatus && matchesPayment;
  });

  const [field, dir] = state.sort.split('-');
  list.sort((a, b) => {
    let av, bv;
    if(field === 'date'){ av = new Date(a.orderDate || 0).getTime(); bv = new Date(b.orderDate || 0).getTime(); }
    else if(field === 'amount'){ av = getOrderTotal(a); bv = getOrderTotal(b); }
    if(av < bv) return dir === 'asc' ? -1 : 1;
    if(av > bv) return dir === 'asc' ? 1 : -1;
    return 0;
  });

  return list;
}

// ================= RENDER =================
function render(){
  const filtered = getFilteredOrders();

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / state.rowsPerPage));
  if(state.page > totalPages) state.page = totalPages;
  const startIdx = (state.page - 1) * state.rowsPerPage;
  const pageItems = filtered.slice(startIdx, startIdx + state.rowsPerPage);

  renderStats();
  renderTable(pageItems);
  renderPagination(totalItems, totalPages, startIdx, pageItems.length);
  renderBulkBar();
}

function renderStats(){
  const total = orders.length;
  const pending = orders.filter(o => ['pending', 'processing', 'shipped'].includes(o.status)).length;
  const delivered = orders.filter(o => o.status === 'delivered').length;
  const totalRevenue = orders
    .filter(o => o.status !== 'completed')
    .reduce((sum, o) => sum + getOrderTotal(o), 0);

  document.getElementById('statTotalOrders').textContent = total;
  document.getElementById('statPendingOrders').textContent = pending;
  document.getElementById('statDeliveredOrders').textContent = delivered;
  document.getElementById('statTotalRevenue').textContent = formatCurrency(totalRevenue);
}

function renderTable(items){
  if(items.length === 0){
    const message = orders.length === 0
      ? 'No orders yet — click "New Order" to create your first one'
      : 'No orders match your filters';
    tableBody.innerHTML = `<tr class="table-empty"><td colspan="9">${message}</td></tr>`;
    return;
  }

  tableBody.innerHTML = items.map(o => {
    const checked = state.selectedIds.has(o.id) ? 'checked' : '';
    const total = getOrderTotal(o);
    const itemCount = getItemCount(o);

    return `
      <tr data-id="${o.id}">
        <td class="col-check"><input type="checkbox" class="row-checkbox" data-id="${o.id}" ${checked}></td>
        <td><span class="order-number">${escapeHtml(o.orderNumber)}</span></td>
        <td>
          <div class="customer-cell">
            <strong>${escapeHtml(o.customerName)}</strong>
            <span>${escapeHtml(o.customerPhone || '—')}</span>
          </div>
        </td>
        <td><span class="order-date">${formatDate(o.orderDate)}</span></td>
        <td><span class="order-items-count">${itemCount} unit${itemCount === 1 ? '' : 's'}</span></td>
        <td><span class="order-amount">${formatCurrency(total)}</span></td>
        <td><span class="badge-status badge-${o.status}">${STATUS_LABELS[o.status] || o.status}</span></td>
        <td><span class="badge-status badge-${o.paymentStatus === 'partial' ? 'payment-partial' : o.paymentStatus}">${PAYMENT_LABELS[o.paymentStatus] || o.paymentStatus}</span></td>
        <td class="col-actions">
          <div class="row-actions">
            <button class="row-action-btn view-btn" data-id="${o.id}" title="View"><i class="fa-solid fa-eye"></i></button>
            <button class="row-action-btn edit-btn" data-id="${o.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${o.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  tableBody.querySelectorAll('.view-btn').forEach(btn => btn.addEventListener('click', () => openViewModal(Number(btn.dataset.id))));
  tableBody.querySelectorAll('.edit-btn').forEach(btn => btn.addEventListener('click', () => openEditModal(Number(btn.dataset.id))));
  tableBody.querySelectorAll('.delete-btn').forEach(btn => btn.addEventListener('click', () => openDeleteModal(Number(btn.dataset.id))));
  tableBody.querySelectorAll('.row-checkbox').forEach(cb => cb.addEventListener('change', () => {
    const id = Number(cb.dataset.id);
    if(cb.checked) state.selectedIds.add(id); else state.selectedIds.delete(id);
    renderBulkBar();
    updateSelectAllState();
  }));

  updateSelectAllState();
}

function renderPagination(totalItems, totalPages, startIdx, pageCount){
  const from = totalItems === 0 ? 0 : startIdx + 1;
  const to = startIdx + pageCount;
  paginationInfo.textContent = `Showing ${from}–${to} of ${totalItems} orders`;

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

  document.getElementById('prevPageBtn')?.addEventListener('click', () => { state.page--; render(); });
  document.getElementById('nextPageBtn')?.addEventListener('click', () => { state.page++; render(); });
  paginationControls.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => { state.page = Number(btn.dataset.page); render(); });
  });
}

function renderBulkBar(){
  const count = state.selectedIds.size;
  bulkBar.hidden = count === 0;
  bulkCount.textContent = `${count} selected`;
}

function updateSelectAllState(){
  const rowCheckboxes = tableBody.querySelectorAll('.row-checkbox');
  const allChecked = rowCheckboxes.length > 0 && Array.from(rowCheckboxes).every(cb => cb.checked);
  selectAllCheckbox.checked = allChecked;
}

// ================= FILTER / SORT EVENTS =================
document.getElementById('orderSearchInput').addEventListener('input', (e) => {
  state.search = e.target.value.trim().toLowerCase();
  state.page = 1;
  render();
});
document.getElementById('orderStatusFilter').addEventListener('change', (e) => {
  state.status = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('orderPaymentFilter').addEventListener('change', (e) => {
  state.payment = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('orderSortFilter').addEventListener('change', (e) => {
  state.sort = e.target.value;
  render();
});
document.getElementById('rowsPerPageSelect').addEventListener('change', (e) => {
  state.rowsPerPage = Number(e.target.value);
  state.page = 1;
  render();
});

selectAllCheckbox.addEventListener('change', () => {
  const rowCheckboxes = tableBody.querySelectorAll('.row-checkbox');
  rowCheckboxes.forEach(cb => {
    cb.checked = selectAllCheckbox.checked;
    const id = Number(cb.dataset.id);
    if(cb.checked) state.selectedIds.add(id); else state.selectedIds.delete(id);
  });
  renderBulkBar();
});

document.getElementById('bulkDeleteBtn').addEventListener('click', async () => {
  if(state.selectedIds.size === 0) return;
  const ids = [...state.selectedIds];
  try {
    for(const id of ids){
      await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/orders.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      });
    }
    showToast(`${ids.length} order(s) deleted`, 'success');
    state.selectedIds.clear();
    await fetchOrders();
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

document.getElementById('bulkExportBtn').addEventListener('click', () => {
  const selected = orders.filter(o => state.selectedIds.has(o.id));
  const rows = selected.length ? selected : getFilteredOrders();
  const header = ['Order Number', 'Customer', 'Phone', 'Order Date', 'Items', 'Total', 'Status', 'Payment'];
  const csvRows = [header.join(',')];
  rows.forEach(o => {
    csvRows.push([o.orderNumber, o.customerName, o.customerPhone, formatDate(o.orderDate), getItemCount(o), getOrderTotal(o), STATUS_LABELS[o.status], PAYMENT_LABELS[o.paymentStatus]]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
  });
  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'orders.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast('Export ready — check your downloads', 'success');
});

// ================= LINE ITEMS BUILDER =================

const lineItemsBody = document.getElementById('lineItemsBody');
let lineItems = [];



async function loadOrderProducts() {
  try {
    const res = await fetch(`${PRODUCTS_API}?action=list`);
    const result = await res.json();

    if (!result.success) {
      console.error('Product API error:', result);
      return;
    }

    orderProducts = result.data || [];

  } catch (err) {
    console.error('Product loading error:', err);
  }
}

async function loadOrderCustomers() {
  try {
    const res = await fetch(`${CUSTOMERS_API}?action=list`);
    const result = await res.json();
    if (!result.success) {
      console.error('Customer API error:', result);
      return;
    }
    orderCustomers = result.data || [];
    const datalist = document.getElementById('orderCustomerList');
    if (datalist) {
      datalist.innerHTML = orderCustomers.map(customer => {
        const name = customer.name || customer.customer_name || 'Unnamed Customer';
        return `<option value="${escapeHtml(name)}"></option>`;
      }).join('');
    }
  } catch (err) {
    console.error('Customer loading error:', err);
  }
}

// Finds a saved customer whose name exactly matches the given text
// (case-insensitive) — used to tell "picked from the list" apart from
// "typed a brand-new name" without changing the input's value.
function findOrderCustomerByName(name){
  const target = (name || '').trim().toLowerCase();
  if (!target) return null;
  return orderCustomers.find(c => {
    const cName = (c.name || c.customer_name || '').trim().toLowerCase();
    return cName === target;
  }) || null;
}

// Creates a brand-new customer record (used when someone types a name
// that isn't in the saved list yet) and returns the new customer's id.
// The orders table requires a non-null customer_id, so a typed-in name
// must become a real customer row before the order can be saved.
async function createOrderCustomer(name, phone){
  const res = await fetch(`${CUSTOMERS_API}?action=list`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'create',
      name,
      customer_name: name,
      // Sent under every common key name since it's unconfirmed which
      // one customers.php's "create" action actually validates on.
      phone,
      customer_phone: phone,
      mobile: phone,
      mobile_number: phone,
      customer_mobile: phone,
      contact: phone,
      contact_number: phone,
    }),
  });
  const result = await res.json();
  if (!result.success) {
    throw new Error(result.error || 'Could not save this customer');
  }
  const newId = Number(
    result.id ?? result.data?.id ?? result.customer_id
  ) || null;
  if (!newId) {
    throw new Error('Customer was saved but no id was returned');
  }
  // Keep the in-memory list in sync so this name resolves instantly
  // if it's picked again later in this session.
  orderCustomers.push({ id: newId, name, phone });
  return newId;
}

// Whenever the customer name field changes — either because the user
// picked an option from the dropdown or typed their own — check if it
// matches a known customer. If it does, auto-fill their id + phone
// (existing customer). If not, clear the id so the order is saved with
// just the typed name (new / one-off customer).
document.getElementById('orderCustomerName')?.addEventListener('input', (e) => {
  const customer = findOrderCustomerByName(e.target.value);
  const idField = document.getElementById('orderCustomerId');
  const phoneField = document.getElementById('orderCustomerPhone');
  if (idField) idField.value = customer ? customer.id : '';
  if (customer && phoneField && !phoneField.value) {
    phoneField.value = customer.phone || customer.customer_phone || '';
  }
});

function renderLineItems() {

  if (lineItems.length === 0) {
    lineItemsBody.innerHTML =
      `<tr class="line-items-empty">
        <td colspan="6">No items added yet</td>
      </tr>`;

    updateGrandTotal();
    return;
  }

  lineItemsBody.innerHTML = lineItems.map((item, idx) => {

    const options = orderProducts.map(p => `
      <option value="${p.id}"
        ${Number(item.productId) === Number(p.id) ? 'selected' : ''}>
        ${escapeHtml(p.name || '')}
      </option>
    `).join('');

    return `
      <tr data-idx="${idx}">

        <td>
          <select class="li-product">
            <option value="">Select product</option>
            ${options}
          </select>
        </td>

        <td>
          <input
            type="text"
            class="li-sku"
            value="${escapeHtml(item.sku || '')}"
            readonly>
        </td>

        <td>
          <input
            type="number"
            class="li-qty"
            min="1"
            value="${item.qty || 1}">
        </td>

        <td>
          <input
            type="number"
            class="li-price"
            min="0"
            step="0.01"
            value="${item.unitPrice || 0}">
        </td>

        <td>
          <span class="line-item-subtotal">
            ${formatCurrency(
              (item.qty || 0) * (item.unitPrice || 0)
            )}
          </span>
        </td>

        <td>
          <button
            type="button"
            class="remove-line-btn"
            data-idx="${idx}">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </td>

      </tr>
    `;
  }).join('');

  // Product select
  lineItemsBody.querySelectorAll('.li-product').forEach((select, idx) => {

    select.addEventListener('change', () => {

      const product = orderProducts.find(
        p => Number(p.id) === Number(select.value)
      );

      if (!product) return;

      lineItems[idx].productId = Number(product.id);
      lineItems[idx].name = product.name || '';
      lineItems[idx].sku = product.sku || '';
      lineItems[idx].unitPrice = Number(product.price) || 0;

      renderLineItems();
    });
  });

  // Quantity
  lineItemsBody.querySelectorAll('.li-qty').forEach((input, idx) => {

    input.addEventListener('input', () => {

      lineItems[idx].qty =
        parseInt(input.value, 10) || 0;

      updateGrandTotal();

      const subtotal =
        lineItems[idx].qty *
        lineItems[idx].unitPrice;

      input.closest('tr')
        .querySelector('.line-item-subtotal')
        .textContent = formatCurrency(subtotal);
    });
  });

  // Price
  lineItemsBody.querySelectorAll('.li-price').forEach((input, idx) => {

    input.addEventListener('input', () => {

      lineItems[idx].unitPrice =
        parseFloat(input.value) || 0;

      updateGrandTotal();

      const subtotal =
        lineItems[idx].qty *
        lineItems[idx].unitPrice;

      input.closest('tr')
        .querySelector('.line-item-subtotal')
        .textContent = formatCurrency(subtotal);
    });
  });

  // Remove
  lineItemsBody.querySelectorAll('.remove-line-btn').forEach(btn => {

    btn.addEventListener('click', () => {

      lineItems.splice(
        Number(btn.dataset.idx),
        1
      );

      renderLineItems();
    });
  });

  updateGrandTotal();
}

function updateGrandTotal() {

  const total = lineItems.reduce(
    (sum, item) =>
      sum + (item.qty || 0) * (item.unitPrice || 0),
    0
  );

  document.getElementById('grandTotalDisplay')
    .textContent = formatCurrency(total);
}


// ================= ADD ITEM BUTTON =================

document.getElementById('addLineItemBtn').addEventListener('click', () => {

  lineItems.push({
    productId: null,
    name: '',
    sku: '',
    qty: 1,
    unitPrice: 0
  });

  renderLineItems();
});

// ================= ADD / EDIT ORDER MODAL =================
const orderModalOverlay = document.getElementById('orderModalOverlay');
const orderModalTitle = document.getElementById('orderModalTitle');
const orderForm = document.getElementById('orderForm');

        async function openAddModal(){

          orderModalTitle.textContent = 'New Order';
          orderForm.reset();

          document.getElementById('orderId').value = '';
          document.getElementById('orderNumber').value = `ORD-${nextOrderNumber}`;
          document.getElementById('orderDate').value =
            new Date().toISOString().split('T')[0];

          lineItems = [];

          // Product & customer lists background me load hogi
          loadOrderProducts();
          loadOrderCustomers();

          renderLineItems();

          orderModalOverlay.classList.add('show');
        }

async function openEditModal(id){
  const o = orders.find(x => x.id === id);
  if(!o) return;
  orderModalTitle.textContent = 'Edit Order';
  document.getElementById('orderId').value = o.id;
  document.getElementById('orderNumber').value = o.orderNumber;
  document.getElementById('orderCustomerPhone').value = o.customerPhone || '';
  document.getElementById('orderStatus').value = o.status;
  document.getElementById('orderDate').value = o.orderDate ? o.orderDate.split('T')[0] : '';
  document.getElementById('orderExpectedDate').value = o.expectedDate ? o.expectedDate.split('T')[0] : '';
  document.getElementById('orderPaymentStatus').value = o.paymentStatus;
  document.getElementById('orderPaymentMethod').value = o.paymentMethod || 'cod';
  document.getElementById('orderChannel').value = o.channel || 'in-store';
  document.getElementById('orderShippingAddress').value = o.shippingAddress || '';
  document.getElementById('orderNotes').value = o.notes || '';
  lineItems = (o.items || []).map(i => ({ ...i }));
  await loadOrderProducts();    // make sure the dropdown reflects the latest catalog
  await loadOrderCustomers();   // populate the customer suggestions list
  document.getElementById('orderCustomerName').value = o.customerName || '';
  document.getElementById('orderCustomerId').value = o.customerId || '';
  renderLineItems();
  orderModalOverlay.classList.add('show');
}

function closeOrderModal(){
  orderModalOverlay.classList.remove('show');
}

document.getElementById('addOrderBtn').addEventListener('click', openAddModal);
document.getElementById('orderModalClose').addEventListener('click', closeOrderModal);
document.getElementById('orderCancelBtn').addEventListener('click', closeOrderModal);
orderModalOverlay.addEventListener('click', (e) => { if(e.target === orderModalOverlay) closeOrderModal(); });

document.getElementById('orderSaveBtn').addEventListener('click', async () => {
  const customerNameField = document.getElementById('orderCustomerName');
  const customerName = customerNameField.value.trim();
  const orderDate = document.getElementById('orderDate').value;

  if(!customerName || !orderDate){
    showToast('Please fill in all required fields', 'error');
    return;
  }

  const validItems = lineItems.filter(i => i.productId && i.name.trim() !== '');

  const idValue = document.getElementById('orderId').value;
  const customerPhone = document.getElementById('orderCustomerPhone').value.trim();

  // orders.customer_id is NOT NULL in the database, so if the typed name
  // didn't match a saved customer, create one now and use the new id.
  let customerId = Number(document.getElementById('orderCustomerId').value) || null;
  if (!customerId) {
    try {
      customerId = await createOrderCustomer(customerName, customerPhone);
      document.getElementById('orderCustomerId').value = customerId;
    } catch (err) {
      showToast(err.message, 'error');
      return;
    }
  }
const currentUser = JSON.parse(
  localStorage.getItem('srSession') || 'null'
);
  const orderData = {
      user_id: currentUser?.id || null,
	user_name: currentUser?.name || '',
user_email: currentUser?.email || '',
    order_number: document.getElementById('orderNumber').value,
    customer_name: customerName,
    customer_id: customerId,
    customer_phone: customerPhone,
    status: document.getElementById('orderStatus').value,
    order_date: orderDate,
    expected_date: document.getElementById('orderExpectedDate').value || null,
    payment_status: document.getElementById('orderPaymentStatus').value,
    payment_method: document.getElementById('orderPaymentMethod').value,
    channel: document.getElementById('orderChannel').value,
    shipping_address: document.getElementById('orderShippingAddress').value.trim(),
    notes: document.getElementById('orderNotes').value.trim(),
    items: validItems.map(i => ({
      product_id: i.productId,
      name: i.name,
      sku: i.sku,
      qty: i.qty,
      unit_price: i.unitPrice,
    })),
  };

  try {
    if(idValue){
      orderData.action = 'update';
      orderData.id = Number(idValue);
    } else {
      orderData.action = 'create';
    }

    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/orders.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderData),
    });
    const result = await res.json();

    if (!result.success) {
      showToast(result.error || 'Something went wrong', 'error');
      return;
    }

    if (idValue) {
      showToast('Order updated', 'success');
    } else if (result.invoice_number) {
      showToast(`Order created — invoice ${result.invoice_number} generated`, 'success');
    } else {
      showToast('Order created', 'success');
    }
    closeOrderModal();
    await fetchOrders();   // reload the list from the database
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

// ================= VIEW (READ-ONLY DETAIL) MODAL =================
const viewModalOverlay = document.getElementById('viewModalOverlay');
const viewModalTitle = document.getElementById('viewModalTitle');
const viewModalBody = document.getElementById('viewModalBody');
let currentViewId = null;

function buildTrackerHtml(status){
  if(status === 'completed'){
    return `
      <div class="order-tracker completed">
        <div class="order-tracker-step done">
          <div class="order-tracker-dot"><i class="fa-solid fa-xmark"></i></div>
          <div class="order-tracker-label">Completed</div>
        </div>
      </div>
    `;
  }

  const currentIdx = TRACKER_STEPS.findIndex(s => s.key === status);

  return `
    <div class="order-tracker">
      ${TRACKER_STEPS.map((step, idx) => {
        let cls = '';
        if(idx < currentIdx) cls = 'done';
        else if(idx === currentIdx) cls = 'current';
        const icon = idx < currentIdx ? 'fa-check' : step.icon;
        return `
          <div class="order-tracker-step ${cls}">
            <div class="order-tracker-dot"><i class="fa-solid ${icon}"></i></div>
            <div class="order-tracker-label">${step.label}</div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function openViewModal(id){
  const o = orders.find(x => x.id === id);
  if(!o) return;
  currentViewId = id;
  viewModalTitle.textContent = `Order — ${o.orderNumber}`;

  const items = o.items || [];
  const total = getOrderTotal(o);

  const itemsHtml = items.length === 0
    ? `<tr><td colspan="4" style="text-align:center; color:var(--text-faint); padding:16px;">No items on this order</td></tr>`
    : items.map(i => `
      <tr>
        <td>${escapeHtml(i.name)}</td>
        <td class="mono">${escapeHtml(i.sku || '—')}</td>
        <td>${i.qty}</td>
        <td>${formatCurrency(i.qty * i.unitPrice)}</td>
      </tr>
    `).join('');

  viewModalBody.innerHTML = `
    ${buildTrackerHtml(o.status)}

    <div class="view-grid">
      <div class="view-field"><label>Customer</label><span>${escapeHtml(o.customerName)}</span></div>
      <div class="view-field"><label>Phone</label><span>${escapeHtml(o.customerPhone || '—')}</span></div>
      <div class="view-field"><label>Order Date</label><span>${formatDate(o.orderDate)}</span></div>
      <div class="view-field"><label>Expected Delivery</label><span>${formatDate(o.expectedDate)}</span></div>
      <div class="view-field"><label>Channel</label><span>${CHANNEL_LABELS[o.channel] || '—'}</span></div>
      <div class="view-field"><label>Payment Method</label><span>${PAYMENT_METHOD_LABELS[o.paymentMethod] || '—'}</span></div>
      <div class="view-field"><label>Status</label><span class="badge-status badge-${o.status}">${STATUS_LABELS[o.status]}</span></div>
      <div class="view-field"><label>Payment Status</label><span class="badge-status badge-${o.paymentStatus === 'partial' ? 'payment-partial' : o.paymentStatus}">${PAYMENT_LABELS[o.paymentStatus]}</span></div>
      <div class="view-field"><label>Total Items</label><span>${getItemCount(o)}</span></div>
    </div>

    ${o.shippingAddress ? `
      <div class="view-shipping-block">
        <label>Shipping Address</label>
        <p>${escapeHtml(o.shippingAddress)}</p>
      </div>
    ` : ''}

    <table class="view-items-table">
      <thead>
        <tr><th>Product</th><th>SKU</th><th>Qty</th><th>Subtotal</th></tr>
      </thead>
      <tbody>${itemsHtml}</tbody>
    </table>

    <div class="view-total-row">
      <span>Grand Total</span>
      <strong>${formatCurrency(total)}</strong>
    </div>

    ${o.notes ? `<div class="view-notes"><strong>Notes:</strong> ${escapeHtml(o.notes)}</div>` : ''}
  `;

  viewModalOverlay.classList.add('show');
}

document.getElementById('viewModalClose').addEventListener('click', () => viewModalOverlay.classList.remove('show'));
document.getElementById('viewCloseBtn').addEventListener('click', () => viewModalOverlay.classList.remove('show'));
viewModalOverlay.addEventListener('click', (e) => { if(e.target === viewModalOverlay) viewModalOverlay.classList.remove('show'); });
document.getElementById('viewEditBtn').addEventListener('click', () => {
  viewModalOverlay.classList.remove('show');
  if(currentViewId !== null) openEditModal(currentViewId);
});

// ================= DELETE MODAL =================
const deleteModalOverlay = document.getElementById('deleteModalOverlay');
const deleteConfirmText = document.getElementById('deleteConfirmText');
let pendingDeleteId = null;

function openDeleteModal(id){
  const o = orders.find(x => x.id === id);
  if(!o) return;
  pendingDeleteId = id;
  deleteConfirmText.textContent = `"${o.orderNumber}" (${o.customerName}) will be permanently deleted. This action can't be undone.`;
  deleteModalOverlay.classList.add('show');
}

document.getElementById('deleteCancelBtn').addEventListener('click', () => {
  pendingDeleteId = null;
  deleteModalOverlay.classList.remove('show');
});
deleteModalOverlay.addEventListener('click', (e) => {
  if(e.target === deleteModalOverlay){
    pendingDeleteId = null;
    deleteModalOverlay.classList.remove('show');
  }
});
document.getElementById('deleteConfirmBtn').addEventListener('click', async () => {
  if(pendingDeleteId === null) return;
  try {
  const currentUser = JSON.parse(
    localStorage.getItem('srSession') || 'null'
  );
  const res = await fetch(
  'https://inventra-api.mahaveersinghrajput1392.workers.dev/orders.php',
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
   body: JSON.stringify({
  action: 'delete',
  id: pendingDeleteId,
  user_id: currentUser?.id || null,
  user_name: currentUser?.name || '',
  user_email: currentUser?.email || ''
}),
  }
);
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not delete order', 'error');
      return;
    }
    state.selectedIds.delete(pendingDeleteId);
    showToast('Order deleted', 'success');
    pendingDeleteId = null;
    deleteModalOverlay.classList.remove('show');
    await fetchOrders();   // reload the list from the database
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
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
fetchOrders();   // loads the real order list from Cloudflare D1 via Worker API

// Example of how you'd call this once your backend data is ready:
// loadOrders([
//   {
//     id: 1, orderNumber: 'ORD-5001', customerName: 'Priya Sharma', customerPhone: '+91 98765 43210',
//     orderDate: '2026-07-20', expectedDate: '2026-07-24', status: 'shipped',
//     paymentStatus: 'paid', paymentMethod: 'upi', channel: 'online',
//     shippingAddress: '221B, MG Road, Ahmedabad, Gujarat 380001',
//     items: [{ name: 'Wireless Earbuds', sku: 'WE-1023', qty: 2, unitPrice: 1999 }],
//     notes: 'Gift wrap requested',
//   }
// ]);