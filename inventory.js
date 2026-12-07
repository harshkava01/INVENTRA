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

// ================= INVENTORY DATA =================
let inventory = [];
let inventoryProducts = [];  // real products list for the Add Stock Entry dropdown

let nextId = 1;

/**
 * Call this once your backend data is ready to populate the page.
 * @param {Array<Object>} data - array of inventory record objects, e.g.:
 * [{ id, productId, productName, sku, warehouse, unit, unitCost, onHand, reserved,
 *    reorderLevel, lastUpdated, movements: [] }]
 */
function loadInventory(data){
  inventory = data || [];
  nextId = inventory.length ? Math.max(...inventory.map(r => r.id)) + 1 : 1;
  render();
}

/**
 * Pulls the current inventory list from api/inventory.php and maps the
 * database's snake_case columns to the camelCase fields this file uses.
 */
async function fetchInventory(){
  try {
    const res = await fetch(
  'https://inventra-api.mahaveersinghrajput1392.workers.dev/api/inventory.php'
);
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not load inventory', 'error');
      return;
    }
    const mapped = result.data.map(r => ({
      id: r.id,
      productId: r.product_id,
      productName: r.product_name,
      sku: r.sku,
      image: r.image,
      warehouse: r.warehouse,
      unit: r.unit,
      unitCost: r.unit_cost,
      onHand: r.stock_on_hand,
      reserved: r.reserved,
      reorderLevel: r.reorder_level,
      lastUpdated: r.last_updated,
      notes: r.notes,
      movements: [],   // loaded on demand via openHistoryModal()
    }));
    loadInventory(mapped);
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
}

/**
 * Pulls the real product catalog from api/products.php, used to populate
 * the product picker in the Add Stock Entry and Transfer modals.
 */
async function fetchInventoryProducts(){
  try {
    const res = await fetch(
  'https://inventra-api.mahaveersinghrajput1392.workers.dev/api/products.php?action=list'
);
    const result = await res.json();
    if (result.success) inventoryProducts = result.data;
  } catch (err) {
    // non-fatal — dropdown will just stay empty
  }
}

// ================= STATE =================
let state = {
  search: '',
  warehouse: 'all',
  status: 'all',
  sort: 'name-asc',
  page: 1,
  rowsPerPage: 10,
  selectedIds: new Set(),
};

// ================= DOM refs =================
const tableBody = document.getElementById('inventoryTableBody');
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
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function getAvailable(r){
  return Math.max(0, (r.onHand || 0) - (r.reserved || 0));
}
function getStockStatus(r){
  const available = getAvailable(r);
  if(available <= 0) return 'out-of-stock';
  if(available <= (r.reorderLevel || 0)) return 'low-stock';
  return 'in-stock';
}
function stockBadge(status){
  const map = {
    'in-stock': { cls: 'badge-in-stock', label: 'In Stock' },
    'low-stock': { cls: 'badge-low-stock', label: 'Low Stock' },
    'out-of-stock': { cls: 'badge-out-of-stock', label: 'Out of Stock' },
  };
  return map[status];
}

// ================= FILTER + SORT =================
function getFilteredInventory(){
  let list = inventory.filter(r => {
    const matchesSearch = !state.search ||
      r.productName.toLowerCase().includes(state.search) ||
      r.sku.toLowerCase().includes(state.search);
    const matchesWarehouse = state.warehouse === 'all' || r.warehouse === state.warehouse;
    const matchesStatus = state.status === 'all' || getStockStatus(r) === state.status;
    return matchesSearch && matchesWarehouse && matchesStatus;
  });

  const [field, dir] = state.sort.split('-');
  list.sort((a, b) => {
    let av, bv;
    if(field === 'name'){ av = a.productName.toLowerCase(); bv = b.productName.toLowerCase(); }
    else if(field === 'qty'){ av = a.onHand || 0; bv = b.onHand || 0; }
    else if(field === 'updated'){ av = new Date(a.lastUpdated || 0).getTime(); bv = new Date(b.lastUpdated || 0).getTime(); }

    if(field === 'updated'){
      return bv - av; // always most recent first
    }
    if(av < bv) return dir === 'asc' ? -1 : 1;
    if(av > bv) return dir === 'asc' ? 1 : -1;
    return 0;
  });

  return list;
}

// ================= RENDER =================
function render(){
  const filtered = getFilteredInventory();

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
  const totalValue = inventory.reduce((sum, r) => sum + (r.onHand || 0) * (r.unitCost || 0), 0);
  const totalUnits = inventory.reduce((sum, r) => sum + (r.onHand || 0), 0);
  const lowStock = inventory.filter(r => getStockStatus(r) === 'low-stock').length;
  const outOfStock = inventory.filter(r => getStockStatus(r) === 'out-of-stock').length;

  document.getElementById('statStockValue').textContent = formatCurrency(totalValue);
  document.getElementById('statTotalUnits').textContent = totalUnits.toLocaleString('en-IN');
  document.getElementById('statLowStockCount').textContent = lowStock;
  document.getElementById('statOutOfStockCount').textContent = outOfStock;
}

function renderTable(items){
  if(items.length === 0){
    const message = inventory.length === 0
      ? 'No inventory records yet — click "Add Stock Entry" to create your first one'
      : 'No records match your filters';
    tableBody.innerHTML = `<tr class="table-empty"><td colspan="10">${message}</td></tr>`;
    return;
  }

  tableBody.innerHTML = items.map(r => {
    const checked = state.selectedIds.has(r.id) ? 'checked' : '';
    const status = getStockStatus(r);
    const badge = stockBadge(status);
    const available = getAvailable(r);
    const availableClass = status === 'out-of-stock' ? 'out' : status === 'low-stock' ? 'low' : '';

    return `
      <tr data-id="${r.id}">
        <td class="col-check"><input type="checkbox" class="row-checkbox" data-id="${r.id}" ${checked}></td>
        <td>
          <div class="product-cell">
            <div class="product-thumb">
  ${r.image
    ? `<img src="${r.image}" alt="${escapeHtml(r.productName)}">`
    : `<i class="fa-solid fa-box"></i>`
  }
</div>
            <div class="product-cell-info">
              <strong>${escapeHtml(r.productName)}</strong>
              <span>${escapeHtml(r.sku)}</span>
            </div>
          </div>
        </td>
        <td><span class="warehouse-tag"><i class="fa-solid fa-location-dot"></i>${escapeHtml(r.warehouse)}</span></td>
        <td><span class="stock-on-hand">${r.onHand || 0} ${escapeHtml(r.unit || 'pcs')}</span></td>
        <td><span class="stock-reserved">${r.reserved || 0}</span></td>
        <td><span class="stock-available ${availableClass}">${available}</span></td>
        <td><span class="reorder-level">${r.reorderLevel || 0}</span></td>
        <td><span class="badge-status ${badge.cls}">${badge.label}</span></td>
        <td><span class="last-updated">${formatDate(r.lastUpdated)}</span></td>
        <td class="col-actions">
          <div class="row-actions">
            <button class="row-action-btn adjust-btn" data-id="${r.id}" title="Adjust Stock"><i class="fa-solid fa-sliders"></i></button>
            <button class="row-action-btn history-btn" data-id="${r.id}" title="Movement History"><i class="fa-solid fa-clock-rotate-left"></i></button>
            <button class="row-action-btn edit-btn" data-id="${r.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${r.id}" title="Remove"><i class="fa-solid fa-trash"></i></button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  tableBody.querySelectorAll('.adjust-btn').forEach(btn => btn.addEventListener('click', () => openAdjustModal(Number(btn.dataset.id))));
  tableBody.querySelectorAll('.history-btn').forEach(btn => btn.addEventListener('click', () => openHistoryModal(Number(btn.dataset.id))));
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


function populateStockProductSelect(){
  const select = document.getElementById('stockProductSelect');
  select.innerHTML = '<option value="">Select a product...</option>' +
    inventoryProducts.map(p => `<option value="${p.id}">${escapeHtml(p.name)} (${escapeHtml(p.sku)})</option>`).join('');
}

// ================= FILTER / SORT EVENTS =================
document.getElementById('inventorySearchInput').addEventListener('input', (e) => {
  state.search = e.target.value.trim().toLowerCase();
  state.page = 1;
  render();
});
document.getElementById('warehouseFilter').addEventListener('change', (e) => {
  state.warehouse = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('inventoryStatusFilter').addEventListener('change', (e) => {
  state.status = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('inventorySortFilter').addEventListener('change', (e) => {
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

  const currentUser = JSON.parse(
    localStorage.getItem('srSession') || 'null'
  );

  try {
    await Promise.all(ids.map(id => fetch('api/inventory.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete',
        id,
        user_id: currentUser?.id || null,
        user_name: currentUser?.name || '',
        user_email: currentUser?.email || ''
      }),
    })));
    showToast(`${ids.length} record(s) removed`, 'success');
    state.selectedIds.clear();
    await fetchInventory();   // reload the list from the database
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

document.getElementById('bulkExportBtn').addEventListener('click', () => {
  const selected = inventory.filter(r => state.selectedIds.has(r.id));
  const rows = selected.length ? selected : getFilteredInventory();
  const header = ['Product', 'SKU', 'Warehouse', 'On Hand', 'Reserved', 'Available', 'Reorder Level', 'Last Updated'];
  const csvRows = [header.join(',')];
  rows.forEach(r => {
    csvRows.push([r.productName, r.sku, r.warehouse, r.onHand, r.reserved, getAvailable(r), r.reorderLevel, formatDate(r.lastUpdated)]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
  });
  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'inventory.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast('Export ready — check your downloads', 'success');
});

// ================= ADD / EDIT STOCK ENTRY MODAL =================
const stockModalOverlay = document.getElementById('stockModalOverlay');
const stockModalTitle = document.getElementById('stockModalTitle');
const stockForm = document.getElementById('stockForm');

function openAddStockModal(){
  stockModalTitle.textContent = 'Add Stock Entry';
  stockForm.reset();
  document.getElementById('stockRecordId').value = '';
  populateStockProductSelect();
  stockModalOverlay.classList.add('show');
}

function openEditModal(id){
  const r = inventory.find(x => x.id === id);
  if(!r) return;
  stockModalTitle.textContent = 'Edit Stock Entry';
  populateStockProductSelect();
  document.getElementById('stockRecordId').value = r.id;
  document.getElementById('stockProductSelect').value = r.productId;
  document.getElementById('stockWarehouse').value = r.warehouse;
  document.getElementById('stockUnitCost').value = r.unitCost || 0;
  document.getElementById('stockUnit').value = r.unit || 'pcs';
  document.getElementById('stockOnHand').value = r.onHand || 0;
  document.getElementById('stockReserved').value = r.reserved || 0;
  document.getElementById('stockReorderLevel').value = r.reorderLevel || 0;
  document.getElementById('stockNotes').value = r.notes || '';
  stockModalOverlay.classList.add('show');
}

function closeStockModal(){
  stockModalOverlay.classList.remove('show');
}

document.getElementById('addStockBtn').addEventListener('click', openAddStockModal);
document.getElementById('stockModalClose').addEventListener('click', closeStockModal);
document.getElementById('stockCancelBtn').addEventListener('click', closeStockModal);
stockModalOverlay.addEventListener('click', (e) => { if(e.target === stockModalOverlay) closeStockModal(); });

document.getElementById('stockSaveBtn').addEventListener('click', async () => {

  const productId = document.getElementById('stockProductSelect').value;
  const onHand = parseInt(
    document.getElementById('stockOnHand').value,
    10
  );

  if (!productId || isNaN(onHand)) {
    showToast('Please fill in all required fields', 'error');
    return;
  }

 const idValue =
  document.getElementById('stockRecordId').value;

const currentUser = JSON.parse(
  localStorage.getItem('srSession') || 'null'
);

const recordData = {
  user_id: currentUser?.id || null,
  user_name: currentUser?.name || '',
  user_email: currentUser?.email || '',

  product_id: Number(productId),
    warehouse:
      document.getElementById('stockWarehouse').value,

    unit_cost:
      parseFloat(
        document.getElementById('stockUnitCost').value
      ) || 0,

    unit:
      document.getElementById('stockUnit').value,

    stock_on_hand: onHand,

    reserved:
      parseInt(
        document.getElementById('stockReserved').value,
        10
      ) || 0,

    reorder_level:
      parseInt(
        document.getElementById('stockReorderLevel').value,
        10
      ) || 0,

    notes:
      document.getElementById('stockNotes').value.trim()
  };

  if (idValue) {
    recordData.action = 'update';
    recordData.id = Number(idValue);
  } else {
    recordData.action = 'create';
  }

  try {

    const res = await fetch(
      'https://inventra-api.mahaveersinghrajput1392.workers.dev/inventory.php',
      {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json'
        },

        body: JSON.stringify(recordData)
      }
    );

    const result = await res.json();

    if (!result.success) {
      showToast(
        result.error || 'Something went wrong',
        'error'
      );
      return;
    }

    showToast(
      idValue
        ? 'Stock entry updated'
        : 'Stock entry added',
      'success'
    );

    closeStockModal();

    await fetchInventory();

  } catch (err) {

    console.error(err);

    showToast(
      'Could not reach the server: ' + err.message,
      'error'
    );
  }

});

// ================= ADJUST STOCK MODAL =================
const adjustModalOverlay = document.getElementById('adjustModalOverlay');
const adjustProductLabel = document.getElementById('adjustProductLabel');
let currentAdjustType = 'in';

function openAdjustModal(id){
  const r = inventory.find(x => x.id === id);
  if(!r) return;
  document.getElementById('adjustRecordId').value = id;
  adjustProductLabel.textContent = `${r.productName} · ${r.sku} · ${r.warehouse}`;
  document.getElementById('adjustQuantity').value = '';
  document.getElementById('adjustReason').value = 'Purchase';
  document.getElementById('adjustNotes').value = '';
  currentAdjustType = 'in';
  document.querySelectorAll('#adjustTypeSegmented .segmented-btn').forEach(b => b.classList.remove('active'));
  document.querySelector('#adjustTypeSegmented [data-type="in"]').classList.add('active');
  adjustModalOverlay.classList.add('show');
}

document.getElementById('adjustModalClose').addEventListener('click', () => adjustModalOverlay.classList.remove('show'));
document.getElementById('adjustCancelBtn').addEventListener('click', () => adjustModalOverlay.classList.remove('show'));
adjustModalOverlay.addEventListener('click', (e) => { if(e.target === adjustModalOverlay) adjustModalOverlay.classList.remove('show'); });

document.querySelectorAll('#adjustTypeSegmented .segmented-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#adjustTypeSegmented .segmented-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentAdjustType = btn.dataset.type;
  });
});

document.getElementById('adjustSaveBtn').addEventListener('click', async () => {

  const id = Number(
    document.getElementById('adjustRecordId').value
  );

  const r = inventory.find(x => x.id === id);

  if (!r) return;

  const qty = parseInt(
    document.getElementById('adjustQuantity').value,
    10
  );

  if (isNaN(qty) || qty < 0) {
    showToast('Please enter a valid quantity', 'error');
    return;
  }

  const reason =
    document.getElementById('adjustReason').value;

  const notes =
    document.getElementById('adjustNotes').value.trim();


  // =========================
  // CALCULATE NEW STOCK
  // =========================

  let newStock;

  if (currentAdjustType === 'set') {

    // Set exact stock quantity
    newStock = qty;

  } else if (currentAdjustType === 'in') {

    // Add stock
    newStock = (r.onHand || 0) + qty;

  } else {

    // Remove stock
    newStock = (r.onHand || 0) - qty;

  }


  // Stock cannot be negative
  if (newStock < 0) {
    showToast(
      'Stock cannot be negative',
      'error'
    );
    return;
  }
const currentUser = JSON.parse(
  localStorage.getItem('srSession') || 'null'
);

  try {

    const res = await fetch(
      'https://inventra-api.mahaveersinghrajput1392.workers.dev/inventory.php',
      {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json'
        },


body: JSON.stringify({
  action: 'adjust',
  product_id: Number(r.productId),
  new_stock: newStock,
  warehouse: r.warehouse,
  reason: reason,
  notes: notes,

  user_id: currentUser?.id || null,
  user_name: currentUser?.name || '',
  user_email: currentUser?.email || ''
})
        
      }
    );


    const result = await res.json();


    if (!result.success) {

      showToast(
        result.error || 'Could not adjust stock',
        'error'
      );

      return;
    }


    showToast(
      'Stock adjusted successfully',
      'success'
    );


    adjustModalOverlay.classList.remove('show');


    // Reload inventory from D1
    await fetchInventory();


  } catch (err) {

    console.error(err);

    showToast(
      'Could not reach the server: ' + err.message,
      'error'
    );

  }

});


// ================= MOVEMENT HISTORY MODAL =================
const historyModalOverlay = document.getElementById('historyModalOverlay');
const historyModalTitle = document.getElementById('historyModalTitle');
const historyTableBody = document.getElementById('historyTableBody');

async function openHistoryModal(id){
  const r = inventory.find(x => x.id === id);
  if(!r) return;
  historyModalTitle.textContent = `Movement History — ${r.productName}`;
  historyTableBody.innerHTML = `<tr class="table-empty"><td colspan="5">Loading...</td></tr>`;
  historyModalOverlay.classList.add('show');

  try {
    const res = await fetch(`https://inventra-api.mahaveersinghrajput1392.workers.dev/inventory.php?action=history&id=${id}`);
    const result = await res.json();
    const movements = result.success ? result.data : [];

    if(movements.length === 0){
      historyTableBody.innerHTML = `<tr class="table-empty"><td colspan="5">No movement history yet</td></tr>`;
    } else {
      historyTableBody.innerHTML = movements.map(m => `
        <tr>
          <td>${formatDate(m.movement_date)}</td>
          <td>${escapeHtml(m.type)}</td>
          <td>${m.change_qty >= 0 ? '+' : ''}${m.change_qty}</td>
          <td>${escapeHtml(m.reason || '—')}</td>
          <td>${escapeHtml(m.notes || '—')}</td>
        </tr>
      `).join('');
    }
  } catch (err) {
    historyTableBody.innerHTML = `<tr class="table-empty"><td colspan="5">Could not load history</td></tr>`;
  }
}

document.getElementById('historyModalClose').addEventListener('click', () => historyModalOverlay.classList.remove('show'));
document.getElementById('historyCloseBtn').addEventListener('click', () => historyModalOverlay.classList.remove('show'));
historyModalOverlay.addEventListener('click', (e) => { if(e.target === historyModalOverlay) historyModalOverlay.classList.remove('show'); });

// ================= DELETE MODAL =================
const deleteModalOverlay = document.getElementById('deleteModalOverlay');
const deleteConfirmText = document.getElementById('deleteConfirmText');
let pendingDeleteId = null;

function openDeleteModal(id){
  const r = inventory.find(x => x.id === id);
  if(!r) return;
  pendingDeleteId = id;
  deleteConfirmText.textContent = `"${r.productName}" at ${r.warehouse} will be permanently removed. This action can't be undone.`;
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
  const currentUser = JSON.parse(
  localStorage.getItem('srSession') || 'null'
);
    try {
   const res = await fetch(
  'https://inventra-api.mahaveersinghrajput1392.workers.dev/inventory.php',
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  

body: JSON.stringify({
  action: 'delete',
  id: pendingDeleteId,
  user_id: currentUser?.id || null,
  user_name: currentUser?.name || '',
  user_email: currentUser?.email || ''
})
  }
);
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not remove inventory record', 'error');
      return;
    }
    state.selectedIds.delete(pendingDeleteId);
    showToast('Inventory record removed', 'success');
    pendingDeleteId = null;
    deleteModalOverlay.classList.remove('show');
    await fetchInventory();   // reload the list from the database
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
fetchInventoryProducts();   // loads real products for the Add Stock dropdown
fetchInventory();           // loads the real list from MySQL via api/inventory.php on page load

// Refresh inventory stock every 3 seconds
// setInterval(() => {
  // fetchInventory();
// }, 30000);