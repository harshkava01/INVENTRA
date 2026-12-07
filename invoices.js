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

// ================= INVOICE DATA =================
// Empty by default — ready for your real data.
// Replace with a fetch('/api/invoices') call, or use loadInvoices() below
// to inject data once it's available from your backend.
let invoices = [];

let nextId = 1;
let nextInvoiceNumber = 2001;

/**
 * Call this once your backend data is ready to populate the page.
 * @param {Array<Object>} data - array of invoice objects, e.g.:
 * [{ id, invoiceNumber, customerName, customerEmail, orderRef, issueDate, dueDate,
 *    status, paymentMethod, amountPaid, billingAddress,
 *    items: [{ name, sku, qty, unitPrice }], taxPercent, discount, notes }]
 */
function loadInvoices(data){
  invoices = data || [];
  nextId = invoices.length ? Math.max(...invoices.map(i => i.id)) + 1 : 1;
  const maxInvNum = invoices.reduce((max, i) => {
    const num = parseInt(String(i.invoiceNumber).replace(/\D/g, ''), 10);
    return isNaN(num) ? max : Math.max(max, num);
  }, 2000);
  nextInvoiceNumber = maxInvNum + 1;
  render();
}

/**
 * Pulls the current invoice list (with each invoice's line items) from
 * api/invoices.php and maps the database's snake_case columns to the
 * camelCase fields this file uses.
 */
async function fetchInvoices(){
  try {
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/invoices.php?action=list');
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not load invoices', 'error');
      return;
    }
    const mapped = result.data.map(inv => ({
      id: inv.id,
      invoiceNumber: inv.invoice_number,
      orderId: inv.order_id,
      orderRef: inv.order_ref,
      customerId: inv.customer_id,
      customerName: inv.customer_name,
      customerEmail: inv.customer_email,
      issueDate: inv.issue_date,
      dueDate: inv.due_date,
      status: inv.status,
      paymentMethod: inv.payment_method,
      billingAddress: inv.billing_address,
      taxPercent: Number(inv.tax_percent),
      discount: Number(inv.discount),
      amountPaid: Number(inv.amount_paid),
      notes: inv.notes,
      items: (inv.items || []).map(i => ({
        name: i.name,
        sku: i.sku,
        qty: Number(i.qty),
        unitPrice: Number(i.unit_price),
        productId: i.product_id,
      })),
    }));
    loadInvoices(mapped);
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
}

// ================= STATE =================
let state = {
  search: '',
  status: 'all',
  sort: 'date-desc',
  page: 1,
  rowsPerPage: 10,
  selectedIds: new Set(),
};

// ================= DOM refs =================
const tableBody = document.getElementById('invoicesTableBody');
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
function getSubtotal(inv){
  return (inv.items || []).reduce((sum, item) => sum + (item.qty || 0) * (item.unitPrice || 0), 0);
}
function getTaxAmount(inv){
  return getSubtotal(inv) * ((inv.taxPercent || 0) / 100);
}
function getInvoiceTotal(inv){
  return Math.max(0, getSubtotal(inv) + getTaxAmount(inv) - (inv.discount || 0));
}
function getBalanceDue(inv){
  return Math.max(0, getInvoiceTotal(inv) - (inv.amountPaid || 0));
}
// An invoice is "effectively overdue" for stats/display when its due date has
// passed and there's still a balance owed, regardless of the stored status —
// unless it's already cancelled or explicitly marked paid.
function isEffectivelyOverdue(inv){
  if(inv.status === 'cancelled' || inv.status === 'paid') return false;
  if(!inv.dueDate) return false;
  const due = new Date(inv.dueDate);
  const today = new Date(); today.setHours(0,0,0,0);
  return due < today && getBalanceDue(inv) > 0;
}
const STATUS_LABELS = {
  draft: 'Draft', sent: 'Sent', partial: 'Partially Paid',
  paid: 'Paid', overdue: 'Overdue', cancelled: 'Cancelled',
};

/** Opens the standalone, print/PDF-ready invoice page in a new tab. That
 *  page renders the invoice fresh from the database every time it's
 *  opened, so it's always the current version — nothing needs to be
 *  "generated" ahead of time. From there, using the browser's Print
 *  dialog with destination "Save as PDF" produces an actual .pdf file. */
function openInvoicePdf(id){
  window.open(`invoice-view.html?id=${id}`, '_blank');
}

// ================= FILTER + SORT =================
function getFilteredInvoices(){
  let list = invoices.filter(i => {
    const matchesSearch = !state.search ||
      i.invoiceNumber.toLowerCase().includes(state.search) ||
      i.customerName.toLowerCase().includes(state.search);
    const effectiveStatus = isEffectivelyOverdue(i) ? 'overdue' : i.status;
    const matchesStatus = state.status === 'all' || effectiveStatus === state.status;
    return matchesSearch && matchesStatus;
  });

  const [field, dir] = state.sort.split('-');
  list.sort((a, b) => {
    let av, bv;
    if(field === 'date'){ av = new Date(a.issueDate || 0).getTime(); bv = new Date(b.issueDate || 0).getTime(); }
    else if(field === 'due'){ av = new Date(a.dueDate || 0).getTime(); bv = new Date(b.dueDate || 0).getTime(); }
    else if(field === 'amount'){ av = getInvoiceTotal(a); bv = getInvoiceTotal(b); }
    if(av < bv) return dir === 'asc' ? -1 : 1;
    if(av > bv) return dir === 'asc' ? 1 : -1;
    return 0;
  });

  return list;
}

// ================= RENDER =================
function render(){
  const filtered = getFilteredInvoices();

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
  const total = invoices.length;
  const paid = invoices.filter(i => i.status === 'paid').length;
  const overdue = invoices.filter(i => isEffectivelyOverdue(i)).length;
  const outstanding = invoices
    .filter(i => i.status !== 'cancelled')
    .reduce((sum, i) => sum + getBalanceDue(i), 0);

  document.getElementById('statTotalInvoices').textContent = total;
  document.getElementById('statPaidInvoices').textContent = paid;
  document.getElementById('statOverdueInvoices').textContent = overdue;
  document.getElementById('statOutstanding').textContent = formatCurrency(outstanding);
}

function renderTable(items){
  if(items.length === 0){
    const message = invoices.length === 0
      ? 'No invoices yet — click "New Invoice" to create your first one'
      : 'No invoices match your filters';
    tableBody.innerHTML = `<tr class="table-empty"><td colspan="9">${message}</td></tr>`;
    return;
  }

  tableBody.innerHTML = items.map(inv => {
    const checked = state.selectedIds.has(inv.id) ? 'checked' : '';
    const total = getInvoiceTotal(inv);
    const balance = getBalanceDue(inv);
    const overdue = isEffectivelyOverdue(inv);
    const displayStatus = overdue ? 'overdue' : inv.status;

    return `
      <tr data-id="${inv.id}">
        <td class="col-check"><input type="checkbox" class="row-checkbox" data-id="${inv.id}" ${checked}></td>
        <td><span class="invoice-number">${escapeHtml(inv.invoiceNumber)}</span></td>
        <td>
          <div class="customer-cell-info">
            <strong>${escapeHtml(inv.customerName)}</strong>
            <span>${escapeHtml(inv.customerEmail || '—')}</span>
          </div>
        </td>
        <td><span class="invoice-date">${formatDate(inv.issueDate)}</span></td>
        <td><span class="invoice-date ${overdue ? 'overdue' : ''}">${formatDate(inv.dueDate)}</span></td>
        <td><span class="invoice-amount">${formatCurrency(total)}</span></td>
        <td><span class="invoice-balance ${balance === 0 ? 'zero' : ''}">${formatCurrency(balance)}</span></td>
        <td><span class="badge-status badge-${displayStatus}">${STATUS_LABELS[displayStatus] || displayStatus}</span></td>
        <td class="col-actions">
          <div class="row-actions">
            <button class="row-action-btn pdf-btn" data-id="${inv.id}" title="View / Download PDF"><i class="fa-solid fa-file-pdf"></i></button>
            <button class="row-action-btn view-btn" data-id="${inv.id}" title="View"><i class="fa-solid fa-eye"></i></button>
            <button class="row-action-btn edit-btn" data-id="${inv.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${inv.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  tableBody.querySelectorAll('.pdf-btn').forEach(btn => btn.addEventListener('click', () => openInvoicePdf(Number(btn.dataset.id))));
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
  paginationInfo.textContent = `Showing ${from}–${to} of ${totalItems} invoices`;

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
document.getElementById('invoiceSearchInput').addEventListener('input', (e) => {
  state.search = e.target.value.trim().toLowerCase();
  state.page = 1;
  render();
});
document.getElementById('invoiceStatusFilter').addEventListener('change', (e) => {
  state.status = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('invoiceSortFilter').addEventListener('change', (e) => {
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
      await fetch('api/invoices.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      });
    }
    showToast(`${ids.length} invoice(s) deleted`, 'success');
    state.selectedIds.clear();
    await fetchInvoices();
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

document.getElementById('bulkExportBtn').addEventListener('click', () => {
  const selected = invoices.filter(i => state.selectedIds.has(i.id));
  const rows = selected.length ? selected : getFilteredInvoices();
  const header = ['Invoice Number', 'Customer', 'Issue Date', 'Due Date', 'Total', 'Balance Due', 'Status'];
  const csvRows = [header.join(',')];
  rows.forEach(inv => {
    const displayStatus = isEffectivelyOverdue(inv) ? 'overdue' : inv.status;
    csvRows.push([inv.invoiceNumber, inv.customerName, formatDate(inv.issueDate), formatDate(inv.dueDate), getInvoiceTotal(inv), getBalanceDue(inv), STATUS_LABELS[displayStatus]]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
  });
  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'invoices.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast('Export ready — check your downloads', 'success');
});

// ================= LINE ITEMS BUILDER (Add/Edit modal) =================
const lineItemsBody = document.getElementById('lineItemsBody');
let lineItems = [];

function renderLineItems(){
  if(lineItems.length === 0){
    lineItemsBody.innerHTML = `<tr class="line-items-empty"><td colspan="6">No items added yet</td></tr>`;
    updateSummary();
    return;
  }

  lineItemsBody.innerHTML = lineItems.map((item, idx) => `
    <tr data-idx="${idx}">
      <td><input type="text" class="li-name" value="${escapeHtml(item.name)}" placeholder="Product name"></td>
      <td><input type="text" class="li-sku" value="${escapeHtml(item.sku)}" placeholder="SKU"></td>
      <td><input type="number" class="li-qty" min="0" step="1" value="${item.qty}"></td>
      <td><input type="number" class="li-price" min="0" step="0.01" value="${item.unitPrice}"></td>
      <td><span class="line-item-subtotal">${formatCurrency((item.qty || 0) * (item.unitPrice || 0))}</span></td>
      <td><button type="button" class="remove-line-btn" data-idx="${idx}"><i class="fa-solid fa-xmark"></i></button></td>
    </tr>
  `).join('');

  lineItemsBody.querySelectorAll('.li-name').forEach((el, idx) => el.addEventListener('input', () => { lineItems[idx].name = el.value; }));
  lineItemsBody.querySelectorAll('.li-sku').forEach((el, idx) => el.addEventListener('input', () => { lineItems[idx].sku = el.value; }));
  lineItemsBody.querySelectorAll('.li-qty').forEach((el, idx) => el.addEventListener('input', () => {
    lineItems[idx].qty = parseInt(el.value, 10) || 0;
    renderLineItems();
  }));
  lineItemsBody.querySelectorAll('.li-price').forEach((el, idx) => el.addEventListener('input', () => {
    lineItems[idx].unitPrice = parseFloat(el.value) || 0;
    renderLineItems();
  }));
  lineItemsBody.querySelectorAll('.remove-line-btn').forEach(btn => btn.addEventListener('click', () => {
    lineItems.splice(Number(btn.dataset.idx), 1);
    renderLineItems();
  }));

  updateSummary();
}

function updateSummary(){
  const subtotal = lineItems.reduce((sum, item) => sum + (item.qty || 0) * (item.unitPrice || 0), 0);
  const taxPercent = parseFloat(document.getElementById('invoiceTaxPercent').value) || 0;
  const discount = parseFloat(document.getElementById('invoiceDiscount').value) || 0;
  const taxAmount = subtotal * (taxPercent / 100);
  const grandTotal = Math.max(0, subtotal + taxAmount - discount);
  const amountPaid = parseFloat(document.getElementById('invoiceAmountPaid').value) || 0;
  const balanceDue = Math.max(0, grandTotal - amountPaid);

  document.getElementById('subtotalDisplay').textContent = formatCurrency(subtotal);
  document.getElementById('taxAmountDisplay').textContent = formatCurrency(taxAmount);
  document.getElementById('grandTotalDisplay').textContent = formatCurrency(grandTotal);
  document.getElementById('balanceDueDisplay').textContent = formatCurrency(balanceDue);
}

document.getElementById('addLineItemBtn').addEventListener('click', () => {
  lineItems.push({ name: '', sku: '', qty: 1, unitPrice: 0 });
  renderLineItems();
});
document.getElementById('invoiceTaxPercent').addEventListener('input', updateSummary);
document.getElementById('invoiceDiscount').addEventListener('input', updateSummary);
document.getElementById('invoiceAmountPaid').addEventListener('input', updateSummary);

// ================= ADD / EDIT INVOICE MODAL =================
const invoiceModalOverlay = document.getElementById('invoiceModalOverlay');
const invoiceModalTitle = document.getElementById('invoiceModalTitle');
const invoiceForm = document.getElementById('invoiceForm');

function openAddModal(){
  invoiceModalTitle.textContent = 'New Invoice';
  invoiceForm.reset();
  document.getElementById('invoiceId').value = '';
  document.getElementById('invoiceNumber').value = `INV-${nextInvoiceNumber}`;
  const today = new Date();
  const due = new Date(today); due.setDate(due.getDate() + 7);
  document.getElementById('invoiceIssueDate').value = today.toISOString().split('T')[0];
  document.getElementById('invoiceDueDate').value = due.toISOString().split('T')[0];
  document.getElementById('invoiceTaxPercent').value = 0;
  document.getElementById('invoiceDiscount').value = 0;
  document.getElementById('invoiceAmountPaid').value = 0;
  lineItems = [];
  renderLineItems();
  invoiceModalOverlay.classList.add('show');
}

function openEditModal(id){
  const inv = invoices.find(x => x.id === id);
  if(!inv) return;
  invoiceModalTitle.textContent = 'Edit Invoice';
  document.getElementById('invoiceId').value = inv.id;
  document.getElementById('invoiceNumber').value = inv.invoiceNumber;
  document.getElementById('invoiceCustomerName').value = inv.customerName;
  document.getElementById('invoiceCustomerEmail').value = inv.customerEmail || '';
  document.getElementById('invoiceOrderRef').value = inv.orderRef || '';
  document.getElementById('invoiceIssueDate').value = inv.issueDate ? inv.issueDate.split('T')[0] : '';
  document.getElementById('invoiceDueDate').value = inv.dueDate ? inv.dueDate.split('T')[0] : '';
  document.getElementById('invoiceStatus').value = inv.status;
  document.getElementById('invoicePaymentMethod').value = inv.paymentMethod || 'cod';
  document.getElementById('invoiceAmountPaid').value = inv.amountPaid || 0;
  document.getElementById('invoiceBillingAddress').value = inv.billingAddress || '';
  document.getElementById('invoiceTaxPercent').value = inv.taxPercent || 0;
  document.getElementById('invoiceDiscount').value = inv.discount || 0;
  document.getElementById('invoiceNotes').value = inv.notes || '';
  lineItems = (inv.items || []).map(i => ({ ...i }));
  renderLineItems();
  invoiceModalOverlay.classList.add('show');
}

function closeInvoiceModal(){
  invoiceModalOverlay.classList.remove('show');
}

document.getElementById('addInvoiceBtn').addEventListener('click', openAddModal);
document.getElementById('invoiceModalClose').addEventListener('click', closeInvoiceModal);
document.getElementById('invoiceCancelBtn').addEventListener('click', closeInvoiceModal);
invoiceModalOverlay.addEventListener('click', (e) => { if(e.target === invoiceModalOverlay) closeInvoiceModal(); });

document.getElementById('invoiceSaveBtn').addEventListener('click', async () => {
  const customerName = document.getElementById('invoiceCustomerName').value.trim();
  const issueDate = document.getElementById('invoiceIssueDate').value;
  const dueDate = document.getElementById('invoiceDueDate').value;

  if(!customerName || !issueDate || !dueDate){
    showToast('Please fill in all required fields', 'error');
    return;
  }

  const validItems = lineItems.filter(i => i.name.trim() !== '');

 const idValue = document.getElementById('invoiceId').value;

const currentUser = JSON.parse(
  localStorage.getItem('srSession') || 'null'
);

const invoiceData = {
  user_id: currentUser?.id || null,
  user_name: currentUser?.name || '',
  user_email: currentUser?.email || '',

  invoice_number: document.getElementById('invoiceNumber').value,
    customer_name: customerName,
    customer_email: document.getElementById('invoiceCustomerEmail').value.trim(),
    order_ref: document.getElementById('invoiceOrderRef').value.trim(),
    issue_date: issueDate,
    due_date: dueDate,
    status: document.getElementById('invoiceStatus').value,
    payment_method: document.getElementById('invoicePaymentMethod').value,
    amount_paid: parseFloat(document.getElementById('invoiceAmountPaid').value) || 0,
    billing_address: document.getElementById('invoiceBillingAddress').value.trim(),
    tax_percent: parseFloat(document.getElementById('invoiceTaxPercent').value) || 0,
    discount: parseFloat(document.getElementById('invoiceDiscount').value) || 0,
    notes: document.getElementById('invoiceNotes').value.trim(),
    items: validItems.map(i => ({
      name: i.name,
      sku: i.sku,
      qty: i.qty,
      unit_price: i.unitPrice,
    })),
  };

  try {
    if(idValue){
      invoiceData.action = 'update';
      invoiceData.id = Number(idValue);
    } else {
      invoiceData.action = 'create';
    }

    const res = await fetch(
  'https://inventra-api.mahaveersinghrajput1392.workers.dev/invoices.php',
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(invoiceData),
  }
);
    const result = await res.json();

    if (!result.success) {
      showToast(result.error || 'Something went wrong', 'error');
      return;
    }

    showToast(idValue ? 'Invoice updated' : 'Invoice created — PDF ready in the Invoices tab', 'success');
    closeInvoiceModal();
    await fetchInvoices();   // reload the list from the database
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

// ================= VIEW (READ-ONLY DETAIL) MODAL =================
const viewModalOverlay = document.getElementById('viewModalOverlay');
const viewModalTitle = document.getElementById('viewModalTitle');
const viewModalBody = document.getElementById('viewModalBody');
let currentViewId = null;

function openViewModal(id){
  const inv = invoices.find(x => x.id === id);
  if(!inv) return;
  currentViewId = id;
  viewModalTitle.textContent = `Invoice — ${inv.invoiceNumber}`;

  const items = inv.items || [];
  const subtotal = getSubtotal(inv);
  const taxAmount = getTaxAmount(inv);
  const total = getInvoiceTotal(inv);
  const balance = getBalanceDue(inv);
  const overdue = isEffectivelyOverdue(inv);
  const displayStatus = overdue ? 'overdue' : inv.status;

  const itemsHtml = items.length === 0
    ? `<tr><td colspan="4" style="text-align:center; color:var(--text-faint); padding:16px;">No items on this invoice</td></tr>`
    : items.map(i => `
      <tr>
        <td>${escapeHtml(i.name)}</td>
        <td class="mono">${escapeHtml(i.sku || '—')}</td>
        <td>${i.qty}</td>
        <td>${formatCurrency(i.qty * i.unitPrice)}</td>
      </tr>
    `).join('');

  viewModalBody.innerHTML = `
    <div class="view-grid">
      <div class="view-field"><label>Customer</label><span>${escapeHtml(inv.customerName)}</span></div>
      <div class="view-field"><label>Email</label><span>${escapeHtml(inv.customerEmail || '—')}</span></div>
      <div class="view-field"><label>Issue Date</label><span>${formatDate(inv.issueDate)}</span></div>
      <div class="view-field"><label>Due Date</label><span>${formatDate(inv.dueDate)}</span></div>
      <div class="view-field"><label>Linked Order</label><span>${escapeHtml(inv.orderRef || '—')}</span></div>
      <div class="view-field"><label>Status</label><span class="badge-status badge-${displayStatus}">${STATUS_LABELS[displayStatus]}</span></div>
    </div>

    ${inv.billingAddress ? `
      <div class="view-billing-block">
        <label>Billing Address</label>
        <p>${escapeHtml(inv.billingAddress)}</p>
      </div>
    ` : ''}

    <table class="view-items-table">
      <thead>
        <tr><th>Product</th><th>SKU</th><th>Qty</th><th>Subtotal</th></tr>
      </thead>
      <tbody>${itemsHtml}</tbody>
    </table>

    <div class="view-invoice-summary">
      <div class="view-invoice-summary-row"><span>Subtotal</span><span>${formatCurrency(subtotal)}</span></div>
      <div class="view-invoice-summary-row"><span>Tax (${inv.taxPercent || 0}%)</span><span>${formatCurrency(taxAmount)}</span></div>
      <div class="view-invoice-summary-row"><span>Discount</span><span>-${formatCurrency(inv.discount || 0)}</span></div>
      <div class="view-invoice-summary-row total"><span>Grand Total</span><span>${formatCurrency(total)}</span></div>
      <div class="view-invoice-summary-row"><span>Amount Paid</span><span>${formatCurrency(inv.amountPaid || 0)}</span></div>
      <div class="view-invoice-summary-row balance"><span>Balance Due</span><span>${formatCurrency(balance)}</span></div>
    </div>

    ${inv.notes ? `<div class="view-notes"><strong>Notes:</strong> ${escapeHtml(inv.notes)}</div>` : ''}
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
document.getElementById('viewPrintBtn').addEventListener('click', () => {
  // Opens the dedicated print/PDF-ready invoice page instead of printing
  // this whole app page (sidebar, topbar, etc.) - see openInvoicePdf() above.
  if (currentViewId !== null) openInvoicePdf(currentViewId);
});

// ================= DELETE MODAL =================
const deleteModalOverlay = document.getElementById('deleteModalOverlay');
const deleteConfirmText = document.getElementById('deleteConfirmText');
let pendingDeleteId = null;

function openDeleteModal(id){
  const inv = invoices.find(x => x.id === id);
  if(!inv) return;
  pendingDeleteId = id;
  deleteConfirmText.textContent = `"${inv.invoiceNumber}" (${inv.customerName}) will be permanently deleted. This action can't be undone.`;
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
    const res = await fetch(
  'https://inventra-api.mahaveersinghrajput1392.workers.dev/invoices.php',
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'delete',
      id: pendingDeleteId
    		}),
  		}
	);
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not delete invoice', 'error');
      return;
    }
    state.selectedIds.delete(pendingDeleteId);
    showToast('Invoice deleted', 'success');
    pendingDeleteId = null;
    deleteModalOverlay.classList.remove('show');
    await fetchInvoices();   // reload the list from the database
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
fetchInvoices();   // loads the real list from MySQL via api/invoices.php on page load

// Example of how you'd call this once your backend data is ready:
// loadInvoices([
//   {
//     id: 1, invoiceNumber: 'INV-2001', customerName: 'Priya Sharma', customerEmail: 'priya@email.com',
//     orderRef: 'ORD-5001', issueDate: '2026-07-20', dueDate: '2026-07-27', status: 'sent',
//     paymentMethod: 'upi', amountPaid: 0, billingAddress: '221B, MG Road, Ahmedabad, Gujarat 380001',
//     items: [{ name: 'Wireless Earbuds', sku: 'WE-1023', qty: 2, unitPrice: 1999 }],
//     taxPercent: 18, discount: 100, notes: 'Payment due within 7 days',
//   }
// ]);