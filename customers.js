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

// ================= CUSTOMER DATA =================
// Empty by default — ready for your real data.
// Replace with a fetch('/api/customers') call, or use loadCustomers() below
// to inject data once it's available from your backend.
let customers = [];

let nextId = 1;

/**
 * Call this once your backend data is ready to populate the page.
 * @param {Array<Object>} data - array of customer objects, e.g.:
 * [{ id, name, email, phone, segment, status, address, city, notes, image,
 *    totalOrders, totalSpend, lastOrderDate, orderHistory: [{ orderNumber, date, amount, status }] }]
 */
function loadCustomers(data){
  customers = data || [];
  nextId = customers.length ? Math.max(...customers.map(c => c.id)) + 1 : 1;
  render();
}

/**
 * Pulls the current customer list from api/customers.php and maps the
 * database's snake_case columns to the camelCase fields this file uses.
 */
async function fetchCustomers(){
  try {
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/customers.php');
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not load customers', 'error');
      return;
    }
    const mapped = result.data.map(c => ({
      id: c.id,
      name: c.name,
      email: c.email,
      phone: c.mobile,
      segment: c.segment,
      status: c.status,
      address: c.address,
      city: c.city,
      notes: c.notes,
      image: c.image,
      totalOrders: Number(c.total_orders) || 0,
      totalSpend: Number(c.total_spend) || 0,
      lastOrderDate: c.last_order_date,
      orderHistory: [],   // fetched separately if/when you build an order-history endpoint
    }));
    loadCustomers(mapped);
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
}

// ================= STATE =================
let state = {
  search: '',
  segment: 'all',
  status: 'all',
  sort: 'name-asc',
  view: 'list',
  page: 1,
  rowsPerPage: 10,
  selectedIds: new Set(),
};

// ================= DOM refs =================
const tableBody = document.getElementById('customersTableBody');
const gridView = document.getElementById('customersGridView');
const listView = document.getElementById('customersListView');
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
function segmentClass(segment){
  return 'badge-segment-' + (segment || 'regular').toLowerCase();
}

// ================= FILTER + SORT =================
function getFilteredCustomers(){
  let list = customers.filter(c => {
    const matchesSearch = !state.search ||
      c.name.toLowerCase().includes(state.search) ||
      (c.email || '').toLowerCase().includes(state.search) ||
      (c.phone || '').toLowerCase().includes(state.search);
    const matchesSegment = state.segment === 'all' || c.segment === state.segment;
    const matchesStatus = state.status === 'all' || c.status === state.status;
    return matchesSearch && matchesSegment && matchesStatus;
  });

  const [field, dir] = state.sort.split('-');
  list.sort((a, b) => {
    let av, bv;
    if(field === 'name'){ av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
    else if(field === 'orders'){ av = a.totalOrders || 0; bv = b.totalOrders || 0; }
    else if(field === 'spend'){ av = a.totalSpend || 0; bv = b.totalSpend || 0; }
    else if(field === 'recent'){ av = new Date(a.lastOrderDate || 0).getTime(); bv = new Date(b.lastOrderDate || 0).getTime(); }

    if(field === 'orders' || field === 'spend' || field === 'recent'){
      return bv - av; // always highest/most-recent first for these sorts
    }
    if(av < bv) return dir === 'asc' ? -1 : 1;
    if(av > bv) return dir === 'asc' ? 1 : -1;
    return 0;
  });

  return list;
}

// ================= RENDER =================
function render(){
  const filtered = getFilteredCustomers();

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / state.rowsPerPage));
  if(state.page > totalPages) state.page = totalPages;
  const startIdx = (state.page - 1) * state.rowsPerPage;
  const pageItems = filtered.slice(startIdx, startIdx + state.rowsPerPage);

  renderStats();
  renderTable(pageItems);
  renderGrid(pageItems);
  renderPagination(totalItems, totalPages, startIdx, pageItems.length);
  renderBulkBar();
}

function renderStats(){
  const total = customers.length;
  const active = customers.filter(c => c.status === 'active').length;
  const totalOrders = customers.reduce((sum, c) => sum + (c.totalOrders || 0), 0);
  const totalRevenue = customers.reduce((sum, c) => sum + (c.totalSpend || 0), 0);

  document.getElementById('statTotalCustomers').textContent = total;
  document.getElementById('statActiveCustomers').textContent = active;
  document.getElementById('statTotalOrders').textContent = totalOrders;
  document.getElementById('statTotalRevenue').textContent = formatCurrency(totalRevenue);
}

function renderTable(items){
  if(items.length === 0){
    const message = customers.length === 0
      ? 'No customers yet — click "Add Customer" to create your first one'
      : 'No customers match your filters';
    tableBody.innerHTML = `<tr class="table-empty"><td colspan="9">${message}</td></tr>`;
    return;
  }

  tableBody.innerHTML = items.map(c => {
    const checked = state.selectedIds.has(c.id) ? 'checked' : '';
    const thumb = c.image ? `<img src="${c.image}" alt="">` : `<i class="fa-solid fa-user"></i>`;

    return `
      <tr data-id="${c.id}">
        <td class="col-check"><input type="checkbox" class="row-checkbox" data-id="${c.id}" ${checked}></td>
        <td>
          <div class="customer-cell">
            <div class="customer-thumb">${thumb}</div>
            <div class="customer-cell-info">
              <strong>${escapeHtml(c.name)}</strong>
              <span>${escapeHtml(c.email || '')}</span>
            </div>
          </div>
        </td>
        <td>${escapeHtml(c.phone || '—')}</td>
        <td><span class="badge-segment ${segmentClass(c.segment)}">${escapeHtml(c.segment || 'Regular')}</span></td>
        <td>${c.totalOrders || 0}</td>
        <td>${formatCurrency(c.totalSpend)}</td>
        <td><span class="last-order-date">${formatDate(c.lastOrderDate)}</span></td>
        <td>
          <span class="badge-status ${c.status === 'active' ? 'badge-in-stock' : 'badge-inactive'}">
            ${c.status === 'active' ? 'Active' : 'Inactive'}
          </span>
        </td>
        <td class="col-actions">
          <div class="row-actions">
            <button class="row-action-btn view-btn" data-id="${c.id}" title="View"><i class="fa-solid fa-eye"></i></button>
            <button class="row-action-btn edit-btn" data-id="${c.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${c.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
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

function renderGrid(items){
  if(items.length === 0){
    const message = customers.length === 0
      ? 'No customers yet — click "Add Customer" to create your first one'
      : 'No customers match your filters';
    gridView.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
      <div class="empty-state-icon"><i class="fa-solid fa-users"></i></div>
      <p>${message}</p>
    </div>`;
    return;
  }

  gridView.innerHTML = items.map(c => {
    const thumb = c.image ? `<img src="${c.image}" alt="">` : `<i class="fa-solid fa-user"></i>`;

    return `
      <div class="customer-card" data-id="${c.id}">
        <div class="customer-card-top">
          <div class="customer-card-thumb">${thumb}</div>
          <span class="badge-status ${c.status === 'active' ? 'badge-in-stock' : 'badge-inactive'}">
            ${c.status === 'active' ? 'Active' : 'Inactive'}
          </span>
        </div>
        <div>
          <div class="customer-card-name">${escapeHtml(c.name)}</div>
          <div class="customer-card-contact">${escapeHtml(c.phone || 'No phone')} · <span class="badge-segment ${segmentClass(c.segment)}">${escapeHtml(c.segment || 'Regular')}</span></div>
        </div>
        <div class="customer-card-footer">
          <span class="product-count-pill">${c.totalOrders || 0} orders</span>
          <div class="customer-card-actions">
            <button class="row-action-btn view-btn" data-id="${c.id}" title="View"><i class="fa-solid fa-eye"></i></button>
            <button class="row-action-btn edit-btn" data-id="${c.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${c.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  gridView.querySelectorAll('.view-btn').forEach(btn => btn.addEventListener('click', () => openViewModal(Number(btn.dataset.id))));
  gridView.querySelectorAll('.edit-btn').forEach(btn => btn.addEventListener('click', () => openEditModal(Number(btn.dataset.id))));
  gridView.querySelectorAll('.delete-btn').forEach(btn => btn.addEventListener('click', () => openDeleteModal(Number(btn.dataset.id))));
}

function renderPagination(totalItems, totalPages, startIdx, pageCount){
  const from = totalItems === 0 ? 0 : startIdx + 1;
  const to = startIdx + pageCount;
  paginationInfo.textContent = `Showing ${from}–${to} of ${totalItems} customers`;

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

// ================= FILTER / SORT / VIEW EVENTS =================
document.getElementById('customerSearchInput').addEventListener('input', (e) => {
  state.search = e.target.value.trim().toLowerCase();
  state.page = 1;
  render();
});
document.getElementById('customerSegmentFilter').addEventListener('change', (e) => {
  state.segment = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('customerStatusFilter').addEventListener('change', (e) => {
  state.status = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('customerSortFilter').addEventListener('change', (e) => {
  state.sort = e.target.value;
  render();
});
document.getElementById('rowsPerPageSelect').addEventListener('change', (e) => {
  state.rowsPerPage = Number(e.target.value);
  state.page = 1;
  render();
});

document.getElementById('customerViewToggle').querySelectorAll('.view-toggle-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#customerViewToggle .view-toggle-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.view = btn.dataset.view;
    if(state.view === 'grid'){
      listView.hidden = true;
      gridView.hidden = false;
    } else {
      listView.hidden = false;
      gridView.hidden = true;
    }
  });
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

document.getElementById('bulkDeleteBtn').addEventListener('click', () => {
  if(state.selectedIds.size === 0) return;
  customers = customers.filter(c => !state.selectedIds.has(c.id));
  showToast(`${state.selectedIds.size} customer(s) deleted`, 'success');
  state.selectedIds.clear();
  render();
});

document.getElementById('bulkExportBtn').addEventListener('click', () => {
  const selected = customers.filter(c => state.selectedIds.has(c.id));
  const rows = selected.length ? selected : getFilteredCustomers();
  const header = ['Name', 'Email', 'Phone', 'Segment', 'Orders', 'Total Spend', 'Last Order', 'Status'];
  const csvRows = [header.join(',')];
  rows.forEach(c => {
    csvRows.push([c.name, c.email, c.phone, c.segment, c.totalOrders, c.totalSpend, formatDate(c.lastOrderDate), c.status]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
  });
  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'customers.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast('Export ready — check your downloads', 'success');
});

// ================= ADD / EDIT MODAL =================
const customerModalOverlay = document.getElementById('customerModalOverlay');
const customerModalTitle = document.getElementById('customerModalTitle');
const customerForm = document.getElementById('customerForm');
const customerImagePreview = document.getElementById('customerImagePreview');
const customerImagePlaceholder = document.getElementById('customerImagePlaceholder');
let currentImageData = '';

function openAddModal(){
  customerModalTitle.textContent = 'Add New Customer';
  customerForm.reset();
  document.getElementById('customerId').value = '';
    document.getElementById('customerStatus').value = 'active';
	document.getElementById('customerSegment').value = 'New';
  currentImageData = '';
  customerImagePreview.hidden = true;
  customerImagePreview.src = '';
  customerImagePlaceholder.hidden = false;
  customerModalOverlay.classList.add('show');
}

function openEditModal(id){
  const c = customers.find(x => x.id === id);
  if(!c) return;
  customerModalTitle.textContent = 'Edit Customer';
  document.getElementById('customerId').value = c.id;
  document.getElementById('customerName').value = c.name;
  document.getElementById('customerEmail').value = c.email || '';
  document.getElementById('customerPhone').value = c.phone || '';
  document.getElementById('customerSegment').value = c.segment || 'New';
  document.getElementById('customerStatus').value = String(c.status || 'active').toLowerCase();
  document.getElementById('customerAddress').value = c.address || '';
  document.getElementById('customerCity').value = c.city || '';
  document.getElementById('customerNotes').value = c.notes || '';

  currentImageData = c.image || '';
  if(c.image){
    customerImagePreview.src = c.image;
    customerImagePreview.hidden = false;
    customerImagePlaceholder.hidden = true;
  } else {
    customerImagePreview.hidden = true;
    customerImagePlaceholder.hidden = false;
  }

  customerModalOverlay.classList.add('show');
}

function closeCustomerModal(){
  customerModalOverlay.classList.remove('show');
}

document.getElementById('addCustomerBtn').addEventListener('click', openAddModal);
document.getElementById('customerModalClose').addEventListener('click', closeCustomerModal);
document.getElementById('customerCancelBtn').addEventListener('click', closeCustomerModal);
customerModalOverlay.addEventListener('click', (e) => { if(e.target === customerModalOverlay) closeCustomerModal(); });

document.getElementById('customerImageInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    currentImageData = ev.target.result;
    customerImagePreview.src = currentImageData;
    customerImagePreview.hidden = false;
    customerImagePlaceholder.hidden = true;
  };
  reader.readAsDataURL(file);
});

document.getElementById('customerSaveBtn').addEventListener('click', async () => {
  const name = document.getElementById('customerName').value.trim();
  const email = document.getElementById('customerEmail').value.trim();
  const phone = document.getElementById('customerPhone').value.trim();

  if(!name || !email || !phone){
    showToast('Please fill in all required fields', 'error');
    return;
  }

  const idValue = document.getElementById('customerId').value;
  const customerData = {
    name,
    email,
    mobile: phone,
    segment: document.getElementById('customerSegment').value,
    status: document.getElementById('customerStatus').value,
    address: document.getElementById('customerAddress').value.trim(),
    city: document.getElementById('customerCity').value.trim(),
    notes: document.getElementById('customerNotes').value.trim(),
    image: currentImageData,
};
  try {
    if (idValue) {
      customerData.action = 'update';
      customerData.id = Number(idValue);
    } else {
      customerData.action = 'create';
    }

    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/customers.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(customerData),
    });
    const result = await res.json();

    if (!result.success) {
      showToast(result.error || 'Something went wrong', 'error');
      return;
    }

    showToast(idValue ? 'Customer updated successfully' : 'Customer added successfully', 'success');
    closeCustomerModal();
    await fetchCustomers();   // reload the list from the database
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

// ================= VIEW MODAL =================
const viewModalOverlay = document.getElementById('viewModalOverlay');
const viewModalTitle = document.getElementById('viewModalTitle');
const viewModalBody = document.getElementById('viewModalBody');
let currentViewId = null;

function openViewModal(id){
  const c = customers.find(x => x.id === id);
  if(!c) return;
  currentViewId = id;
  viewModalTitle.textContent = c.name;

  const history = c.orderHistory || [];
  const historyHtml = history.length === 0
    ? `<tr><td colspan="4" style="text-align:center; color:var(--text-faint); padding:16px;">No order history yet</td></tr>`
    : history.map(h => `
      <tr>
        <td>${escapeHtml(h.orderNumber)}</td>
        <td>${formatDate(h.date)}</td>
        <td>${formatCurrency(h.amount)}</td>
        <td>${escapeHtml(h.status || '—')}</td>
      </tr>
    `).join('');

  viewModalBody.innerHTML = `
    <div class="view-contact-block">
      <div class="contact-row"><i class="fa-solid fa-envelope"></i> ${escapeHtml(c.email || '—')}</div>
      <div class="contact-row"><i class="fa-solid fa-phone"></i> ${escapeHtml(c.phone || '—')}</div>
      <div class="contact-row"><i class="fa-solid fa-location-dot"></i> ${escapeHtml([c.address, c.city].filter(Boolean).join(', ') || 'No address set')}</div>
    </div>

    <div class="view-grid">
      <div class="view-field"><label>Segment</label><span class="badge-segment ${segmentClass(c.segment)}">${escapeHtml(c.segment || 'Regular')}</span></div>
      <div class="view-field"><label>Status</label><span class="badge-status ${c.status === 'active' ? 'badge-in-stock' : 'badge-inactive'}">${c.status === 'active' ? 'Active' : 'Inactive'}</span></div>
      <div class="view-field"><label>Total Orders</label><span>${c.totalOrders || 0}</span></div>
      <div class="view-field"><label>Total Spend</label><span>${formatCurrency(c.totalSpend)}</span></div>
      <div class="view-field"><label>Last Order</label><span>${formatDate(c.lastOrderDate)}</span></div>
      <div class="view-field"><label>Customer Since</label><span>${formatDate(c.createdAt) !== '—' ? formatDate(c.createdAt) : '—'}</span></div>
    </div>

    <table class="view-items-table">
      <thead><tr><th>Order #</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
      <tbody>${historyHtml}</tbody>
    </table>

    ${c.notes ? `<div class="view-notes"><strong>Notes:</strong> ${escapeHtml(c.notes)}</div>` : ''}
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
  const c = customers.find(x => x.id === id);
  if(!c) return;
  pendingDeleteId = id;
  deleteConfirmText.textContent = `"${c.name}" will be permanently removed. This action can't be undone.`;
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
    const res = await fetch('api/customers.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id: pendingDeleteId }),
    });
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not delete customer', 'error');
      return;
    }
    state.selectedIds.delete(pendingDeleteId);
    showToast('Customer deleted', 'success');
    pendingDeleteId = null;
    deleteModalOverlay.classList.remove('show');
    await fetchCustomers();   // reload the list from the database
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
fetchCustomers();   // loads the real list from MySQL via api/customers.php on page load