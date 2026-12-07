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

// ================= EMPLOYEE DATA =================
// Empty by default — ready for your real data.
// Replace with a fetch('/api/employees') call, or use loadEmployees() below
// to inject data once it's available from your backend.
let employees = [];

let nextId = 1;

/**
 * Call this once your backend data is ready to populate the page.
 * @param {Array<Object>} data - array of employee objects, e.g.:
 * [{ id, name, email, phone, employeeCode, department, designation, status,
 *    joinDate, salary, address, city, notes, image }]
 */
function loadEmployees(data){
  employees = data || [];
  nextId = employees.length ? Math.max(...employees.map(e => e.id)) + 1 : 1;
  render();
}

const EMPLOYEE_API ='https://inventra-api.mahaveersinghrajput1392.workers.dev/employees.php';
/**
 * Pulls the current employee list from api/employees.php and maps the
 * database's snake_case columns to the camelCase fields this file uses.
 */
async function fetchEmployees(){
  try {
    const res = await fetch(`${EMPLOYEE_API}?action=list`);
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not load employees', 'error');
      return;
    }
    const mapped = result.data.map(e => ({
      id: e.id,
      name: e.name,
      email: e.email,
      phone: e.phone,
      employeeCode: e.employee_code,
      department: e.department,
      designation: e.designation,
      joinDate: e.join_date,
      salary: Number(e.salary) || 0,
      address: e.address,
      city: e.city,
      status: e.status,
      notes: e.notes,
      image: e.image,
    }));
    loadEmployees(mapped);
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
}

// ================= STATE =================
let state = {
  search: '',
  department: 'all',
  status: 'all',
  sort: 'name-asc',
  view: 'list',
  page: 1,
  rowsPerPage: 10,
  selectedIds: new Set(),
};

// ================= DOM refs =================
const tableBody = document.getElementById('employeesTableBody');
const gridView = document.getElementById('employeesGridView');
const listView = document.getElementById('employeesListView');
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
function departmentClass(department){
  const known = ['sales','inventory','warehouse','finance','hr','it','management'];
  const slug = (department || '').toLowerCase().replace(/\s+/g, '-');
  if(slug === 'customer-support') return 'badge-dept-customer-support';
  return known.includes(slug) ? `badge-dept-${slug}` : 'badge-dept-other';
}
function statusLabel(status){
  if(status === 'active') return 'Active';
  if(status === 'on-leave') return 'On Leave';
  return 'Inactive';
}
function statusBadgeClass(status){
  if(status === 'active') return 'badge-in-stock';
  if(status === 'on-leave') return 'badge-on-leave';
  return 'badge-inactive';
}

// ================= FILTER + SORT =================
function getFilteredEmployees(){
  let list = employees.filter(e => {
    const matchesSearch = !state.search ||
      e.name.toLowerCase().includes(state.search) ||
      (e.email || '').toLowerCase().includes(state.search) ||
      (e.phone || '').toLowerCase().includes(state.search) ||
      (e.employeeCode || '').toLowerCase().includes(state.search);
    const matchesDept = state.department === 'all' || e.department === state.department;
    const matchesStatus = state.status === 'all' || e.status === state.status;
    return matchesSearch && matchesDept && matchesStatus;
  });

  const [field, dir] = state.sort.split('-');
  list.sort((a, b) => {
    let av, bv;
    if(field === 'name'){ av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
    else if(field === 'dept'){ av = (a.department || '').toLowerCase(); bv = (b.department || '').toLowerCase(); }
    else if(field === 'salary'){ av = a.salary || 0; bv = b.salary || 0; }
    else if(field === 'join'){ av = new Date(a.joinDate || 0).getTime(); bv = new Date(b.joinDate || 0).getTime(); }

    if(field === 'salary' || field === 'join'){
      return bv - av; // highest / most-recent first
    }
    if(av < bv) return dir === 'asc' ? -1 : 1;
    if(av > bv) return dir === 'asc' ? 1 : -1;
    return 0;
  });

  return list;
}

// ================= RENDER =================
function render(){
  const filtered = getFilteredEmployees();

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
  const total = employees.length;
  const active = employees.filter(e => e.status === 'active').length;
  const departments = new Set(employees.map(e => e.department).filter(Boolean)).size;
  const payroll = employees.reduce((sum, e) => sum + (e.salary || 0), 0);

  document.getElementById('statTotalEmployees').textContent = total;
  document.getElementById('statActiveEmployees').textContent = active;
  document.getElementById('statDepartments').textContent = departments;
  document.getElementById('statPayroll').textContent = formatCurrency(payroll);
}

function renderTable(items){
  if(items.length === 0){
    const message = employees.length === 0
      ? 'No employees yet — click "Add Employee" to create your first one'
      : 'No employees match your filters';
    tableBody.innerHTML = `<tr class="table-empty"><td colspan="9">${message}</td></tr>`;
    return;
  }

  tableBody.innerHTML = items.map(e => {
    const checked = state.selectedIds.has(e.id) ? 'checked' : '';
    const thumb = e.image ? `<img src="${e.image}" alt="">` : `<i class="fa-solid fa-user"></i>`;

    return `
      <tr data-id="${e.id}">
        <td class="col-check"><input type="checkbox" class="row-checkbox" data-id="${e.id}" ${checked}></td>
        <td>
          <div class="customer-cell">
            <div class="customer-thumb">${thumb}</div>
            <div class="customer-cell-info">
              <strong>${escapeHtml(e.name)}</strong>
              <span>${escapeHtml(e.email || '')}</span>
            </div>
          </div>
        </td>
        <td>${escapeHtml(e.employeeCode || '—')}</td>
        <td><span class="badge-dept ${departmentClass(e.department)}">${escapeHtml(e.department || 'Other')}</span></td>
        <td><span class="designation-text">${escapeHtml(e.designation || '—')}</span></td>
        <td>${escapeHtml(e.phone || '—')}</td>
        <td><span class="join-date">${formatDate(e.joinDate)}</span></td>
        <td>
          <span class="badge-status ${statusBadgeClass(e.status)}">
            ${statusLabel(e.status)}
          </span>
        </td>
        <td class="col-actions">
          <div class="row-actions">
            <button class="row-action-btn view-btn" data-id="${e.id}" title="View"><i class="fa-solid fa-eye"></i></button>
            <button class="row-action-btn edit-btn" data-id="${e.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${e.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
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
    const message = employees.length === 0
      ? 'No employees yet — click "Add Employee" to create your first one'
      : 'No employees match your filters';
    gridView.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
      <div class="empty-state-icon"><i class="fa-solid fa-user-tie"></i></div>
      <p>${message}</p>
    </div>`;
    return;
  }

  gridView.innerHTML = items.map(e => {
    const thumb = e.image ? `<img src="${e.image}" alt="">` : `<i class="fa-solid fa-user"></i>`;

    return `
      <div class="employee-card" data-id="${e.id}">
        <div class="employee-card-top">
          <div class="employee-card-thumb">${thumb}</div>
          <span class="badge-status ${statusBadgeClass(e.status)}">
            ${statusLabel(e.status)}
          </span>
        </div>
        <div>
          <div class="employee-card-name">${escapeHtml(e.name)}</div>
          <div class="employee-card-role">${escapeHtml(e.designation || 'No designation')} · <span class="badge-dept ${departmentClass(e.department)}">${escapeHtml(e.department || 'Other')}</span></div>
        </div>
        <div class="employee-card-footer">
          <span class="product-count-pill">${escapeHtml(e.employeeCode || '—')}</span>
          <div class="employee-card-actions">
            <button class="row-action-btn view-btn" data-id="${e.id}" title="View"><i class="fa-solid fa-eye"></i></button>
            <button class="row-action-btn edit-btn" data-id="${e.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${e.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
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
  paginationInfo.textContent = `Showing ${from}–${to} of ${totalItems} employees`;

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
document.getElementById('employeeSearchInput').addEventListener('input', (e) => {
  state.search = e.target.value.trim().toLowerCase();
  state.page = 1;
  render();
});
document.getElementById('employeeDepartmentFilter').addEventListener('change', (e) => {
  state.department = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('employeeStatusFilter').addEventListener('change', (e) => {
  state.status = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('employeeSortFilter').addEventListener('change', (e) => {
  state.sort = e.target.value;
  render();
});
document.getElementById('rowsPerPageSelect').addEventListener('change', (e) => {
  state.rowsPerPage = Number(e.target.value);
  state.page = 1;
  render();
});

document.getElementById('employeeViewToggle').querySelectorAll('.view-toggle-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#employeeViewToggle .view-toggle-btn').forEach(b => b.classList.remove('active'));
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
    for(const id of ids){
      await fetch(EMPLOYEE_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      });
    }
    showToast(`${ids.length} employee(s) deleted`, 'success');
    state.selectedIds.clear();
    await fetchEmployees();
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

document.getElementById('bulkExportBtn').addEventListener('click', () => {
  const selected = employees.filter(e => state.selectedIds.has(e.id));
  const rows = selected.length ? selected : getFilteredEmployees();
  const header = ['Name', 'Employee ID', 'Email', 'Phone', 'Department', 'Designation', 'Join Date', 'Salary', 'Status'];
  const csvRows = [header.join(',')];
  rows.forEach(e => {
    csvRows.push([e.name, e.employeeCode, e.email, e.phone, e.department, e.designation, formatDate(e.joinDate), e.salary, statusLabel(e.status)]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
  });
  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'employees.csv';
  a.click();
  URL.revokeObjectURL(url);
  showToast('Export ready — check your downloads', 'success');
});

// ================= ADD / EDIT MODAL =================
const employeeModalOverlay = document.getElementById('employeeModalOverlay');
const employeeModalTitle = document.getElementById('employeeModalTitle');
const employeeForm = document.getElementById('employeeForm');
const employeeImagePreview = document.getElementById('employeeImagePreview');
const employeeImagePlaceholder = document.getElementById('employeeImagePlaceholder');
let currentImageData = '';

// ---- password helpers ----
const pwInput = document.getElementById('employeePassword');
const pwConfirmInput = document.getElementById('employeeConfirmPassword');

// isEdit = true -> password optional (blank keeps the current one)
function setPasswordMode(isEdit){
  pwInput.value = '';
  pwConfirmInput.value = '';
  pwInput.classList.remove('invalid');
  pwConfirmInput.classList.remove('invalid');
  document.getElementById('pwReq').hidden = isEdit;
  document.getElementById('pwConfirmReq').hidden = isEdit;
  document.getElementById('pwHint').hidden = !isEdit;
  // reset show/hide toggles
  document.querySelectorAll('.pw-toggle').forEach(btn => {
    document.getElementById(btn.dataset.target).type = 'password';
    btn.querySelector('i').className = 'fa-solid fa-eye-slash';
  });
}

document.querySelectorAll('.pw-toggle').forEach(btn => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.querySelector('i').className = show ? 'fa-solid fa-eye' : 'fa-solid fa-eye-slash';
  });
});

function openAddModal(){
  employeeModalTitle.textContent = 'Add New Employee';
  employeeForm.reset();
  document.getElementById('employeeId').value = '';
  setPasswordMode(false);
  currentImageData = '';
  employeeImagePreview.hidden = true;
  employeeImagePreview.src = '';
  employeeImagePlaceholder.hidden = false;
  employeeModalOverlay.classList.add('show');
}

function openEditModal(id){
  const e = employees.find(x => x.id === id);
  if(!e) return;
  employeeModalTitle.textContent = 'Edit Employee';
  document.getElementById('employeeId').value = e.id;
  document.getElementById('employeeName').value = e.name;
  document.getElementById('employeeEmail').value = e.email || '';
  document.getElementById('employeeCode').value = e.employeeCode || '';
  document.getElementById('employeePhone').value = e.phone || '';
  document.getElementById('employeeStatus').value = e.status || 'active';
  document.getElementById('employeeDepartment').value = e.department || 'Sales';
  document.getElementById('employeeDesignation').value = e.designation || '';
  document.getElementById('employeeJoinDate').value = e.joinDate || '';
  document.getElementById('employeeSalary').value = e.salary || '';
  document.getElementById('employeeAddress').value = e.address || '';
  document.getElementById('employeeCity').value = e.city || '';
  document.getElementById('employeeNotes').value = e.notes || '';
  setPasswordMode(true);

  currentImageData = e.image || '';
  if(e.image){
    employeeImagePreview.src = e.image;
    employeeImagePreview.hidden = false;
    employeeImagePlaceholder.hidden = true;
  } else {
    employeeImagePreview.hidden = true;
    employeeImagePlaceholder.hidden = false;
  }

  employeeModalOverlay.classList.add('show');
}

function closeEmployeeModal(){
  employeeModalOverlay.classList.remove('show');
}

document.getElementById('addEmployeeBtn').addEventListener('click', openAddModal);
document.getElementById('employeeModalClose').addEventListener('click', closeEmployeeModal);
document.getElementById('employeeCancelBtn').addEventListener('click', closeEmployeeModal);
employeeModalOverlay.addEventListener('click', (e) => { if(e.target === employeeModalOverlay) closeEmployeeModal(); });

document.getElementById('employeeImageInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    currentImageData = ev.target.result;
    employeeImagePreview.src = currentImageData;
    employeeImagePreview.hidden = false;
    employeeImagePlaceholder.hidden = true;
  };
  reader.readAsDataURL(file);
});

document.getElementById('employeeSaveBtn').addEventListener('click', async () => {
  const name = document.getElementById('employeeName').value.trim();
  const email = document.getElementById('employeeEmail').value.trim();
  const employeeCode = document.getElementById('employeeCode').value.trim();
  const phone = document.getElementById('employeePhone').value.trim();

  if(!name || !email || !employeeCode || !phone){
    showToast('Please fill in all required fields', 'error');
    return;
  }

  const idValue = document.getElementById('employeeId').value;

  // Prevent duplicate employee IDs
  const duplicate = employees.find(e => e.employeeCode.toLowerCase() === employeeCode.toLowerCase() && String(e.id) !== idValue);
  if(duplicate){
    showToast('That Employee ID is already in use', 'error');
    return;
  }

  // ---- password validation ----
  const password = pwInput.value;
  const confirmPassword = pwConfirmInput.value;
  const isEditing = !!idValue;
  pwInput.classList.remove('invalid');
  pwConfirmInput.classList.remove('invalid');

  if(!isEditing && !password){
    pwInput.classList.add('invalid');
    showToast('Please enter a password', 'error');
    return;
  }
  if(password || confirmPassword){
    if(password.length < 6){
      pwInput.classList.add('invalid');
      showToast('Password must be at least 6 characters', 'error');
      return;
    }
    if(password !== confirmPassword){
      pwConfirmInput.classList.add('invalid');
      showToast('Passwords do not match', 'error');
      return;
    }
  }

  const employeeData = {
    name,
    email,
    employee_code: employeeCode,
    phone,
    status: document.getElementById('employeeStatus').value,
    department: document.getElementById('employeeDepartment').value,
    designation: document.getElementById('employeeDesignation').value.trim(),
    join_date: document.getElementById('employeeJoinDate').value,
    salary: Number(document.getElementById('employeeSalary').value) || 0,
    address: document.getElementById('employeeAddress').value.trim(),
    city: document.getElementById('employeeCity').value.trim(),
    notes: document.getElementById('employeeNotes').value.trim(),
    image: currentImageData,
  };
  // Send the password only when one was typed (required on create, optional on edit)
  if(password){
    employeeData.password = password;
  }

  try {
    if(idValue){
      employeeData.action = 'update';
      employeeData.id = Number(idValue);
    } else {
      employeeData.action = 'create';
    }

    const res = await fetch(EMPLOYEE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(employeeData),
    });
    const result = await res.json();

    if(!result.success){
      showToast(result.error || 'Something went wrong', 'error');
      return;
    }

    showToast(idValue ? 'Employee updated successfully' : 'Employee added successfully', 'success');
    closeEmployeeModal();
    await fetchEmployees();   // reload the list from the database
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
  const e = employees.find(x => x.id === id);
  if(!e) return;
  currentViewId = id;
  viewModalTitle.textContent = e.name;

  viewModalBody.innerHTML = `
    <div class="view-contact-block">
      <div class="contact-row"><i class="fa-solid fa-envelope"></i> ${escapeHtml(e.email || '—')}</div>
      <div class="contact-row"><i class="fa-solid fa-phone"></i> ${escapeHtml(e.phone || '—')}</div>
      <div class="contact-row"><i class="fa-solid fa-location-dot"></i> ${escapeHtml([e.address, e.city].filter(Boolean).join(', ') || 'No address set')}</div>
    </div>

    <div class="view-grid">
      <div class="view-field"><label>Employee ID</label><span>${escapeHtml(e.employeeCode || '—')}</span></div>
      <div class="view-field"><label>Department</label><span class="badge-dept ${departmentClass(e.department)}">${escapeHtml(e.department || 'Other')}</span></div>
      <div class="view-field"><label>Designation</label><span>${escapeHtml(e.designation || '—')}</span></div>
      <div class="view-field"><label>Status</label><span class="badge-status ${statusBadgeClass(e.status)}">${statusLabel(e.status)}</span></div>
      <div class="view-field"><label>Join Date</label><span>${formatDate(e.joinDate)}</span></div>
      <div class="view-field"><label>Monthly Salary</label><span>${formatCurrency(e.salary)}</span></div>
    </div>

    ${e.notes ? `<div class="view-notes"><strong>Notes:</strong> ${escapeHtml(e.notes)}</div>` : ''}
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
  const e = employees.find(x => x.id === id);
  if(!e) return;
  pendingDeleteId = id;
  deleteConfirmText.textContent = `"${e.name}" will be permanently removed. This action can't be undone.`;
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
    const res = await fetch(EMPLOYEE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id: pendingDeleteId }),
    });
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not delete employee', 'error');
      return;
    }
    state.selectedIds.delete(pendingDeleteId);
    showToast('Employee deleted', 'success');
    pendingDeleteId = null;
    deleteModalOverlay.classList.remove('show');
    await fetchEmployees();   // reload the list from the database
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
fetchEmployees();   // loads the real list from the database on page load