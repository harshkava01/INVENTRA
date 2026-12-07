// ================= API CONFIG =================
const API_BASE = 'https://inventra-api.mahaveersinghrajput1392.workers.dev/api/products.php';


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

// ================= PRODUCT DATA =================
// Empty by default — ready for your real data.
// Replace with a fetch('/api/products') call, or use loadProducts() below
// to inject data once it's available from your backend.
let products = [];

let nextId = 1;

/**
 * Pulls the real category list from api/categories.php and populates both
 * the "Category" filter dropdown and the Add/Edit Product form's Category
 * dropdown, so newly-added categories show up here automatically.
 */
async function fetchCategoriesForDropdowns(){
  try {
    const res = await fetch(
      'https://inventra-api.mahaveersinghrajput1392.workers.dev/api/categories.php'
    );

    if (!res.ok) {
      throw new Error(`Categories API returned HTTP ${res.status}`);
    }

    const result = await res.json();
    if (!result.success) return;

    const activeCategories = result.data.filter(c => c.status === 'active' || !c.status);
    const names = activeCategories.map(c => c.name).sort((a, b) => a.localeCompare(b));

    const filterSelect = document.getElementById('categoryFilter');
    const currentFilterValue = filterSelect.value;
    filterSelect.innerHTML = '<option value="all">All Categories</option>' +
      names.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
    if (names.includes(currentFilterValue) || currentFilterValue === 'all') filterSelect.value = currentFilterValue;

    const formSelect = document.getElementById('productCategory');
    const currentFormValue = formSelect.value;
    formSelect.innerHTML = '<option value="">Select category...</option>' +
      names.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
    if (names.includes(currentFormValue)) formSelect.value = currentFormValue;
  } catch (err) {
    showToast('Could not load categories: ' + err.message, 'error');
  }
}

/**
 * Call this once your backend data is ready to populate the page.
 * @param {Array<Object>} data - array of product objects, e.g.:
 * [{ id, name, sku, category, price, cost, stock, lowStockThreshold,
 *    unit, supplier, status, barcode, description, image }]
 */
function loadProducts(data){
  products = data || [];
  nextId = products.length ? Math.max(...products.map(p => p.id)) + 1 : 1;
  render();
}

/**
 * Pulls the current product list from api/products.php and maps the
 * database's snake_case columns to the camelCase fields this file uses.
 */
async function fetchProducts(){
  try {
    const res = await fetch(`${API_BASE}?action=list`);
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not load products', 'error');
      return;
    }
    const mapped = result.data.map(p => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category,
      supplier: p.supplier,
      unit: p.unit,
      price: Number(p.price) || 0,
      cost: Number(p.cost) || 0,
      stock: Number(p.stock) || 0,
      lowStockThreshold: p.low_stock_threshold,
      status: p.status,
      barcode: p.barcode,
      description: p.description,
      image: p.image,
    }));
    loadProducts(mapped);
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
}

// ================= STATE =================
let state = {
  search: '',
  category: 'all',
  status: 'all',
  sort: 'name-asc',
  view: 'list',
  page: 1,
  rowsPerPage: 10,
  selectedIds: new Set(),
};

// ================= DOM refs =================
const tableBody = document.getElementById('productsTableBody');
const gridView = document.getElementById('productsGridView');
const listView = document.getElementById('productsListView');
const selectAllCheckbox = document.getElementById('selectAllCheckbox');
const bulkBar = document.getElementById('bulkBar');
const bulkCount = document.getElementById('bulkCount');
const paginationInfo = document.getElementById('paginationInfo');
const paginationControls = document.getElementById('paginationControls');

// ================= HELPERS =================
function getStockStatus(p){
  if(p.stock <= 0) return 'out-of-stock';
  if(p.stock <= p.lowStockThreshold) return 'low-stock';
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
function formatCurrency(n){
  return '₹' + Number(n || 0).toLocaleString('en-IN');
}
function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

// ================= FILTER + SORT =================
function getFilteredProducts(){
  let list = products.filter(p => {
    const matchesSearch = !state.search ||
      p.name.toLowerCase().includes(state.search) ||
      p.sku.toLowerCase().includes(state.search);
    const matchesCategory = state.category === 'all' || p.category === state.category;
    const matchesStatus = state.status === 'all' || getStockStatus(p) === state.status;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const [field, dir] = state.sort.split('-');
  list.sort((a, b) => {
    let av, bv;
    if(field === 'name'){ av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
    else if(field === 'price'){ av = a.price; bv = b.price; }
    else if(field === 'stock'){ av = a.stock; bv = b.stock; }
    if(av < bv) return dir === 'asc' ? -1 : 1;
    if(av > bv) return dir === 'asc' ? 1 : -1;
    return 0;
  });

  return list;
}

// ================= RENDER =================
function render(){
  const filtered = getFilteredProducts();

  // pagination slice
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
  const total = products.length;
  const inStock = products.filter(p => getStockStatus(p) === 'in-stock').length;
  const lowStock = products.filter(p => getStockStatus(p) === 'low-stock').length;
  const outOfStock = products.filter(p => getStockStatus(p) === 'out-of-stock').length;

  document.getElementById('statTotalProducts').textContent = total;
  document.getElementById('statInStock').textContent = inStock;
  document.getElementById('statLowStock').textContent = lowStock;
  document.getElementById('statOutOfStock').textContent = outOfStock;
}

function renderTable(items){
  if(items.length === 0){
    const message = products.length === 0
      ? 'No products yet — click "Add Product" to create your first one'
      : 'No products match your filters';
    tableBody.innerHTML = `<tr class="table-empty"><td colspan="8">${message}</td></tr>`;
    return;
  }

  tableBody.innerHTML = items.map(p => {
    const status = getStockStatus(p);
    const badge = stockBadge(status);
    const checked = state.selectedIds.has(p.id) ? 'checked' : '';
    const stockClass = status === 'out-of-stock' ? 'out' : status === 'low-stock' ? 'low' : '';
    const thumb = p.image
      ? `<img src="${p.image}" alt="">`
      : `<i class="fa-solid fa-box"></i>`;

    return `
      <tr data-id="${p.id}">
        <td class="col-check"><input type="checkbox" class="row-checkbox" data-id="${p.id}" ${checked}></td>
        <td>
          <div class="product-cell">
            <div class="product-thumb">${thumb}</div>
            <div class="product-cell-info">
              <strong>${escapeHtml(p.name)}</strong>
              <span>${escapeHtml(p.category)}</span>
            </div>
          </div>
        </td>
        <td class="mono">${escapeHtml(p.sku)}</td>
        <td>${escapeHtml(p.category)}</td>
        <td>${formatCurrency(p.price)}</td>
        <td><span class="stock-value ${stockClass}">${p.stock} ${escapeHtml(p.unit)}</span></td>
        <td>
          <span class="badge-status ${p.status === 'inactive' ? 'badge-inactive' : badge.cls}">
            ${p.status === 'inactive' ? 'Inactive' : badge.label}
          </span>
        </td>
        <td class="col-actions">
          <div class="row-actions">
            <button class="row-action-btn edit-btn" data-id="${p.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${p.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  // wire row actions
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
    const message = products.length === 0
      ? 'No products yet — click "Add Product" to create your first one'
      : 'No products match your filters';
    gridView.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
      <div class="empty-state-icon"><i class="fa-solid fa-box-open"></i></div>
      <p>${message}</p>
    </div>`;
    return;
  }

  gridView.innerHTML = items.map(p => {
    const status = getStockStatus(p);
    const badge = stockBadge(status);
    const thumb = p.image
      ? `<img src="${p.image}" alt="">`
      : `<i class="fa-solid fa-box"></i>`;

    return `
      <div class="product-card" data-id="${p.id}">
        <div class="product-card-top">
          <div class="product-card-thumb">${thumb}</div>
          <span class="badge-status ${p.status === 'inactive' ? 'badge-inactive' : badge.cls}">
            ${p.status === 'inactive' ? 'Inactive' : badge.label}
          </span>
        </div>
        <div>
          <div class="product-card-name">${escapeHtml(p.name)}</div>
          <div class="product-card-sku">${escapeHtml(p.sku)}</div>
          <div class="product-card-category">${escapeHtml(p.category)} · ${p.stock} ${escapeHtml(p.unit)} in stock</div>
        </div>
        <div class="product-card-footer">
          <span class="product-card-price">${formatCurrency(p.price)}</span>
          <div class="product-card-actions">
            <button class="row-action-btn edit-btn" data-id="${p.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${p.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  gridView.querySelectorAll('.edit-btn').forEach(btn => btn.addEventListener('click', () => openEditModal(Number(btn.dataset.id))));
  gridView.querySelectorAll('.delete-btn').forEach(btn => btn.addEventListener('click', () => openDeleteModal(Number(btn.dataset.id))));
}

function renderPagination(totalItems, totalPages, startIdx, pageCount){
  const from = totalItems === 0 ? 0 : startIdx + 1;
  const to = startIdx + pageCount;
  paginationInfo.textContent = `Showing ${from}–${to} of ${totalItems} products`;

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
document.getElementById('productSearchInput').addEventListener('input', (e) => {
  state.search = e.target.value.trim().toLowerCase();
  state.page = 1;
  render();
});
document.getElementById('categoryFilter').addEventListener('change', (e) => {
  state.category = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('statusFilter').addEventListener('change', (e) => {
  state.status = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('sortFilter').addEventListener('change', (e) => {
  state.sort = e.target.value;
  render();
});
document.getElementById('rowsPerPageSelect').addEventListener('change', (e) => {
  state.rowsPerPage = Number(e.target.value);
  state.page = 1;
  render();
});

document.getElementById('productViewToggle').querySelectorAll('.view-toggle-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#productViewToggle .view-toggle-btn').forEach(b => b.classList.remove('active'));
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
  products = products.filter(p => !state.selectedIds.has(p.id));
  showToast(`${state.selectedIds.size} product(s) deleted`, 'success');
  state.selectedIds.clear();
  render();
});

document.getElementById('bulkExportBtn').addEventListener('click', () => {
  const selected = products.filter(p => state.selectedIds.has(p.id));
  const rows = selected.length ? selected : getFilteredProducts();
  const header = ['Name', 'SKU', 'Category', 'Price', 'Cost', 'Stock', 'Unit', 'Supplier', 'Status'];
  const csvRows = [header.join(',')];
  rows.forEach(p => {
    csvRows.push([p.name, p.sku, p.category, p.price, p.cost, p.stock, p.unit, p.supplier, p.status]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
  });
  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'products.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast('Export ready — check your downloads', 'success');
});

// ================= ADD / EDIT MODAL =================
const productModalOverlay = document.getElementById('productModalOverlay');
const productModalTitle = document.getElementById('productModalTitle');
const productForm = document.getElementById('productForm');
const imagePreview = document.getElementById('imagePreview');
const imageUploadPlaceholder = document.getElementById('imageUploadPlaceholder');
let currentImageData = '';

async function openAddModal(){
  productModalTitle.textContent = 'Add New Product';
  productForm.reset();
  document.getElementById('productId').value = '';
  currentImageData = '';
  imagePreview.hidden = true;
  imagePreview.src = '';
  imageUploadPlaceholder.hidden = false;
  await fetchCategoriesForDropdowns();   // make sure any newly-added category shows up
  productModalOverlay.classList.add('show');
}

async function openEditModal(id){
  const p = products.find(x => x.id === id);
  if(!p) return;
  productModalTitle.textContent = 'Edit Product';
  await fetchCategoriesForDropdowns();   // make sure any newly-added category shows up
  document.getElementById('productId').value = p.id;
  document.getElementById('productName').value = p.name;
  document.getElementById('productSku').value = p.sku;
  document.getElementById('productCategory').value = p.category;
  document.getElementById('productSupplier').value = p.supplier || '';
  document.getElementById('productUnit').value = p.unit;
  document.getElementById('productPrice').value = p.price;
  document.getElementById('productCost').value = p.cost;
  document.getElementById('productStock').value = p.stock;
  document.getElementById('productLowStockThreshold').value = p.lowStockThreshold;
  document.getElementById('productStatus').value = p.status;
  document.getElementById('productBarcode').value = p.barcode || '';
  document.getElementById('productDescription').value = p.description || '';

  currentImageData = p.image || '';
  if(p.image){
    imagePreview.src = p.image;
    imagePreview.hidden = false;
    imageUploadPlaceholder.hidden = true;
  } else {
    imagePreview.hidden = true;
    imageUploadPlaceholder.hidden = false;
  }

  productModalOverlay.classList.add('show');
}

function closeProductModal(){
  productModalOverlay.classList.remove('show');
}

document.getElementById('addProductBtn').addEventListener('click', openAddModal);
document.getElementById('productModalClose').addEventListener('click', closeProductModal);
document.getElementById('productCancelBtn').addEventListener('click', closeProductModal);
productModalOverlay.addEventListener('click', (e) => {
  if(e.target === productModalOverlay) closeProductModal();
});

document.getElementById('productImageInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    currentImageData = ev.target.result;
    imagePreview.src = currentImageData;
    imagePreview.hidden = false;
    imageUploadPlaceholder.hidden = true;
  };
  reader.readAsDataURL(file);
});

document.getElementById('productSaveBtn').addEventListener('click', async () => {
  const name = document.getElementById('productName').value.trim();
  const sku = document.getElementById('productSku').value.trim();
  const price = parseFloat(document.getElementById('productPrice').value);
  const stock = parseInt(document.getElementById('productStock').value, 10);

  if(!name || !sku || isNaN(price) || isNaN(stock)){
    showToast('Please fill in all required fields', 'error');
    return;
  }

 const idValue = document.getElementById('productId').value;

const currentUser = JSON.parse(
  localStorage.getItem('srSession') || 'null'
);

const productData = {
  user_id: currentUser?.id || null,
  user_name: currentUser?.name || '',
  user_email: currentUser?.email || '',
  name,
  sku,
    category: document.getElementById('productCategory').value,
    supplier: document.getElementById('productSupplier').value.trim(),
    unit: document.getElementById('productUnit').value,
    price,
    cost: parseFloat(document.getElementById('productCost').value) || 0,
    stock,
    low_stock_threshold: parseInt(document.getElementById('productLowStockThreshold').value, 10) || 10,
    status: document.getElementById('productStatus').value,
    barcode: document.getElementById('productBarcode').value.trim(),
    description: document.getElementById('productDescription').value.trim(),
    image: currentImageData,
  };

  try {
    if (idValue) {
      productData.action = 'update';
      productData.id = Number(idValue);
    } else {
      productData.action = 'create';
    }

    const res = await fetch(API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(productData),
    });
    const result = await res.json();

    if (!result.success) {
      showToast(result.error || 'Something went wrong', 'error');
      return;
    }

    showToast(idValue ? 'Product updated successfully' : 'Product added successfully', 'success');
    closeProductModal();
    await fetchProducts();   // reload the list from the database
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

// ================= DELETE MODAL =================
const deleteModalOverlay = document.getElementById('deleteModalOverlay');
const deleteConfirmText = document.getElementById('deleteConfirmText');
let pendingDeleteId = null;

function openDeleteModal(id){
  const p = products.find(x => x.id === id);
  if(!p) return;
  pendingDeleteId = id;
  deleteConfirmText.textContent = `"${p.name}" will be permanently removed from your catalog. This action can't be undone.`;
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

const res = await fetch(API_BASE, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    action: 'delete',
    id: pendingDeleteId,
    user_id: currentUser?.id || null,
    user_name: currentUser?.name || '',
    user_email: currentUser?.email || ''
  })
});
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not delete product', 'error');
      return;
    }
    state.selectedIds.delete(pendingDeleteId);
    showToast('Product deleted', 'success');
    pendingDeleteId = null;
    deleteModalOverlay.classList.remove('show');
    await fetchProducts();   // reload the list from the database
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
fetchCategoriesForDropdowns();   // populate Category filter + form dropdown from the categories table
fetchProducts();   // loads the real list from MySQL via api/products.php on page load


// Refresh product stock every 3 seconds
// setInterval(() => {
  // fetchProducts();
// }, 30000);