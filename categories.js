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

// ================= CATEGORY DATA =================
let categories = [];

let nextId = 1;

/**
 * Call this once your backend data is ready to populate the page.
 * @param {Array<Object>} data - array of category objects, e.g.:
 * [{ id, name, slug, parentId, description, sortOrder, status, productCount, image }]
 */
function loadCategories(data){
  categories = data || [];
  nextId = categories.length ? Math.max(...categories.map(c => c.id)) + 1 : 1;
  render();
}

/**
 * Pulls the current category list from api/categories.php and maps the
 * database's snake_case columns to the camelCase fields this file uses.
 */
async function fetchCategories(){
  try {
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/categories.php');
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not load categories', 'error');
      return;
    }
    const mapped = result.data.map(c => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      parentId: c.parent_id,
      description: c.description,
      sortOrder: c.sort_order,
      status: c.status,
      productCount: c.product_count || 0,
      image: c.image,
    }));
    loadCategories(mapped);
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
}

// ================= STATE =================
let state = {
  search: '',
  level: 'all',      // all | top | sub
  status: 'all',     // all | active | inactive
  sort: 'name-asc',
  view: 'list',
  page: 1,
  rowsPerPage: 10,
  selectedIds: new Set(),
};

// ================= DOM refs =================
const tableBody = document.getElementById('categoriesTableBody');
const gridView = document.getElementById('categoriesGridView');
const listView = document.getElementById('categoriesListView');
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
function slugify(text){
  return text.toString().toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}
function getParentName(parentId){
  if(!parentId) return null;
  const parent = categories.find(c => c.id === Number(parentId));
  return parent ? parent.name : null;
}
function getCategoryDepthClass(c){
  return c.parentId ? 'is-sub' : '';
}

// ================= FILTER + SORT =================
function getFilteredCategories(){
  let list = categories.filter(c => {
    const matchesSearch = !state.search || c.name.toLowerCase().includes(state.search);
    const matchesLevel = state.level === 'all'
      || (state.level === 'top' && !c.parentId)
      || (state.level === 'sub' && !!c.parentId);
    const matchesStatus = state.status === 'all' || c.status === state.status;
    return matchesSearch && matchesLevel && matchesStatus;
  });

  const [field, dir] = state.sort.split('-');
  list.sort((a, b) => {
    let av, bv;
    if(field === 'name'){ av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
    else if(field === 'products'){ av = a.productCount || 0; bv = b.productCount || 0; }
    if(av < bv) return dir === 'asc' ? -1 : 1;
    if(av > bv) return dir === 'asc' ? 1 : -1;
    return 0;
  });

  return list;
}

// ================= RENDER =================
function render(){
  const filtered = getFilteredCategories();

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
  populateParentSelect();
}

function renderStats(){
  const total = categories.length;
  const active = categories.filter(c => c.status === 'active').length;
  const subcategories = categories.filter(c => !!c.parentId).length;
  const taggedProducts = categories.reduce((sum, c) => sum + (c.productCount || 0), 0);

  document.getElementById('statTotalCategories').textContent = total;
  document.getElementById('statActiveCategories').textContent = active;
  document.getElementById('statSubcategories').textContent = subcategories;
  document.getElementById('statTaggedProducts').textContent = taggedProducts;
}

function renderTable(items){
  if(items.length === 0){
    const message = categories.length === 0
      ? 'No categories yet — click "Add Category" to create your first one'
      : 'No categories match your filters';
    tableBody.innerHTML = `<tr class="table-empty"><td colspan="7">${message}</td></tr>`;
    return;
  }

  tableBody.innerHTML = items.map(c => {
    const checked = state.selectedIds.has(c.id) ? 'checked' : '';
    const parentName = getParentName(c.parentId);
    const thumb = c.image ? `<img src="${c.image}" alt="">` : `<i class="fa-solid fa-layer-group"></i>`;

    return `
      <tr data-id="${c.id}">
        <td class="col-check"><input type="checkbox" class="row-checkbox" data-id="${c.id}" ${checked}></td>
        <td>
          <div class="category-cell ${getCategoryDepthClass(c)}">
            <div class="category-thumb">${thumb}</div>
            <div class="category-cell-info">
              <strong>${escapeHtml(c.name)}</strong>
              <span>${escapeHtml(c.description || '')}</span>
            </div>
          </div>
        </td>
        <td><span class="parent-tag ${parentName ? '' : 'none'}">${parentName ? escapeHtml(parentName) : 'Top-level'}</span></td>
        <td class="mono">${escapeHtml(c.slug)}</td>
        <td><span class="product-count-pill">${c.productCount || 0}</span></td>
        <td>
          <span class="badge-status ${c.status === 'active' ? 'badge-in-stock' : 'badge-inactive'}">
            ${c.status === 'active' ? 'Active' : 'Inactive'}
          </span>
        </td>
        <td class="col-actions">
          <div class="row-actions">
            <button class="row-action-btn edit-btn" data-id="${c.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${c.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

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
    const message = categories.length === 0
      ? 'No categories yet — click "Add Category" to create your first one'
      : 'No categories match your filters';
    gridView.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
      <div class="empty-state-icon"><i class="fa-solid fa-layer-group"></i></div>
      <p>${message}</p>
    </div>`;
    return;
  }

  gridView.innerHTML = items.map(c => {
    const parentName = getParentName(c.parentId);
    const thumb = c.image ? `<img src="${c.image}" alt="">` : `<i class="fa-solid fa-layer-group"></i>`;

    return `
      <div class="category-card" data-id="${c.id}">
        <div class="category-card-top">
          <div class="category-card-thumb">${thumb}</div>
          <span class="badge-status ${c.status === 'active' ? 'badge-in-stock' : 'badge-inactive'}">
            ${c.status === 'active' ? 'Active' : 'Inactive'}
          </span>
        </div>
        <div>
          <div class="category-card-name">${escapeHtml(c.name)}</div>
          <div class="category-card-parent">${parentName ? 'Sub-category of ' + escapeHtml(parentName) : 'Top-level category'}</div>
        </div>
        <div class="category-card-footer">
          <span class="product-count-pill">${c.productCount || 0} products</span>
          <div class="category-card-actions">
            <button class="row-action-btn edit-btn" data-id="${c.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${c.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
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
  paginationInfo.textContent = `Showing ${from}–${to} of ${totalItems} categories`;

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

function populateParentSelect(){
  const select = document.getElementById('categoryParent');
  const currentEditId = Number(document.getElementById('categoryId').value) || null;
  const currentValue = select.value;

  const options = categories
    .filter(c => !c.parentId) // only top-level categories can be parents
    .filter(c => c.id !== currentEditId) // a category can't be its own parent
    .map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`)
    .join('');

  select.innerHTML = `<option value="">None (top-level category)</option>${options}`;
  select.value = currentValue;
}

// ================= FILTER / SORT / VIEW EVENTS =================
document.getElementById('categorySearchInput').addEventListener('input', (e) => {
  state.search = e.target.value.trim().toLowerCase();
  state.page = 1;
  render();
});
document.getElementById('parentFilter').addEventListener('change', (e) => {
  state.level = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('categoryStatusFilter').addEventListener('change', (e) => {
  state.status = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('categorySortFilter').addEventListener('change', (e) => {
  state.sort = e.target.value;
  render();
});
document.getElementById('rowsPerPageSelect').addEventListener('change', (e) => {
  state.rowsPerPage = Number(e.target.value);
  state.page = 1;
  render();
});

document.getElementById('categoryViewToggle').querySelectorAll('.view-toggle-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#categoryViewToggle .view-toggle-btn').forEach(b => b.classList.remove('active'));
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

document.getElementById('bulkDeleteBtn').addEventListener('click', async () => {
  if(state.selectedIds.size === 0) return;
  const ids = [...state.selectedIds];
  try {
    await Promise.all(ids.map(id => fetch('api/categories.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id }),
    })));
    showToast(`${ids.length} categor${ids.length === 1 ? 'y' : 'ies'} deleted`, 'success');
    state.selectedIds.clear();
    await fetchCategories();   // reload the list from the database
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

// ================= ADD / EDIT MODAL =================
const categoryModalOverlay = document.getElementById('categoryModalOverlay');
const categoryModalTitle = document.getElementById('categoryModalTitle');
const categoryForm = document.getElementById('categoryForm');
const categoryImagePreview = document.getElementById('categoryImagePreview');
const categoryImagePlaceholder = document.getElementById('categoryImagePlaceholder');
let currentImageData = '';
let slugManuallyEdited = false;

function openAddModal(){
  categoryModalTitle.textContent = 'Add New Category';
  categoryForm.reset();
  document.getElementById('categoryId').value = '';
  currentImageData = '';
  slugManuallyEdited = false;
  categoryImagePreview.hidden = true;
  categoryImagePreview.src = '';
  categoryImagePlaceholder.hidden = false;
  populateParentSelect();
  categoryModalOverlay.classList.add('show');
}

function openEditModal(id){
  const c = categories.find(x => x.id === id);
  if(!c) return;
  categoryModalTitle.textContent = 'Edit Category';
  document.getElementById('categoryId').value = c.id;
  document.getElementById('categoryName').value = c.name;
  document.getElementById('categorySlug').value = c.slug;
  document.getElementById('categoryDescription').value = c.description || '';
  document.getElementById('categoryStatus').value = c.status;
  document.getElementById('categorySortOrder').value = c.sortOrder || 0;
  slugManuallyEdited = true;

  currentImageData = c.image || '';
  if(c.image){
    categoryImagePreview.src = c.image;
    categoryImagePreview.hidden = false;
    categoryImagePlaceholder.hidden = true;
  } else {
    categoryImagePreview.hidden = true;
    categoryImagePlaceholder.hidden = false;
  }

  populateParentSelect();
  document.getElementById('categoryParent').value = c.parentId || '';

  categoryModalOverlay.classList.add('show');
}

function closeCategoryModal(){
  categoryModalOverlay.classList.remove('show');
}

document.getElementById('addCategoryBtn').addEventListener('click', openAddModal);
document.getElementById('categoryModalClose').addEventListener('click', closeCategoryModal);
document.getElementById('categoryCancelBtn').addEventListener('click', closeCategoryModal);
categoryModalOverlay.addEventListener('click', (e) => {
  if(e.target === categoryModalOverlay) closeCategoryModal();
});

document.getElementById('categoryName').addEventListener('input', (e) => {
  if(!slugManuallyEdited){
    document.getElementById('categorySlug').value = slugify(e.target.value);
  }
});
document.getElementById('categorySlug').addEventListener('input', () => {
  slugManuallyEdited = true;
});

document.getElementById('categoryImageInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    currentImageData = ev.target.result;
    categoryImagePreview.src = currentImageData;
    categoryImagePreview.hidden = false;
    categoryImagePlaceholder.hidden = true;
  };
  reader.readAsDataURL(file);
});

document.getElementById('categorySaveBtn').addEventListener('click', async () => {
  const name = document.getElementById('categoryName').value.trim();
  let slug = document.getElementById('categorySlug').value.trim();

  if(!name){
    showToast('Please enter a category name', 'error');
    return;
  }
  if(!slug) slug = slugify(name);

  const idValue = document.getElementById('categoryId').value;
  const parentValue = document.getElementById('categoryParent').value;

  const categoryData = {
    name,
    slug,
    parent_id: parentValue ? Number(parentValue) : null,
    description: document.getElementById('categoryDescription').value.trim(),
    status: document.getElementById('categoryStatus').value,
    sort_order: parseInt(document.getElementById('categorySortOrder').value, 10) || 0,
    image: currentImageData,
  };

  try {
    if (idValue) {
      categoryData.action = 'update';
      categoryData.id = Number(idValue);
    } else {
      categoryData.action = 'create';
    }

    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/categories.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(categoryData),
    });
    const result = await res.json();

    if (!result.success) {
      showToast(result.error || 'Something went wrong', 'error');
      return;
    }

    showToast(idValue ? 'Category updated successfully' : 'Category added successfully', 'success');
    closeCategoryModal();
    await fetchCategories();   // reload the list from the database
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

// ================= DELETE MODAL =================
const deleteModalOverlay = document.getElementById('deleteModalOverlay');
const deleteConfirmText = document.getElementById('deleteConfirmText');
let pendingDeleteId = null;

function openDeleteModal(id){
  const c = categories.find(x => x.id === id);
  if(!c) return;
  pendingDeleteId = id;
  const hasChildren = categories.some(child => child.parentId === id);
  const extra = hasChildren ? ' Its subcategories will need to be reassigned too.' : '';
  deleteConfirmText.textContent = `"${c.name}" will be permanently removed.${extra} This action can't be undone.`;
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
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/categories.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id: pendingDeleteId }),
    });
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not delete category', 'error');
      return;
    }
    state.selectedIds.delete(pendingDeleteId);
    showToast('Category deleted', 'success');
    pendingDeleteId = null;
    deleteModalOverlay.classList.remove('show');
    await fetchCategories();   // reload the list from the database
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
fetchCategories();   // loads the real list from MySQL via api/categories.php on page load