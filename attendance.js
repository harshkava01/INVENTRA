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

// ================= DATA =================
let attendanceRecords = [];
let employeesList = [];   // used to populate the "Employee" dropdown in the modal

function todayStr(){
  return new Date().toISOString().slice(0, 10);
}

/**
 * Pulls the employee list from api/employees.php so the "Mark Attendance"
 * modal has a real dropdown of staff to pick from.
 */
async function fetchEmployeesForDropdown(){
  try {
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/api/employees.php');
    const result = await res.json();
    if (!result.success) return;
    employeesList = result.data.map(e => ({
      id: e.id,
      name: e.name,
      employeeCode: e.employee_code,
    }));
    populateEmployeeDropdown();
  } catch (err) {
    showToast('Could not load employee list: ' + err.message, 'error');
  }
}

function populateEmployeeDropdown(){
  const select = document.getElementById('attendanceEmployee');
  const current = select.value;
  select.innerHTML = '<option value="">Select employee...</option>' +
    employeesList.map(e => `<option value="${e.id}">${escapeHtml(e.name)}${e.employeeCode ? ' (' + escapeHtml(e.employeeCode) + ')' : ''}</option>`).join('');
  if (current) select.value = current;
}

/**
 * Pulls the current attendance list from api/attendance.php and maps the
 * database's snake_case columns to the camelCase fields this file uses.
 */
async function fetchAttendance(){
  try {
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/api/attendance.php');
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not load attendance records', 'error');
      return;
    }
    attendanceRecords = result.data.map(a => ({
      id: a.id,
      employeeId: a.employee_id,
      employeeName: a.employee_name,
      employeeCode: a.employee_code,
      date: a.date,
      checkIn: a.check_in,
      checkOut: a.check_out,
      status: a.status,
      notes: a.notes,
    }));
    render();
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
}

// ================= STATE =================
let state = {
  search: '',
  date: '',
  status: 'all',
  sort: 'date-desc',
  view: 'list',
  page: 1,
  rowsPerPage: 10,
  selectedIds: new Set(),
};

// ================= DOM refs =================
const tableBody = document.getElementById('attendanceTableBody');
const gridView = document.getElementById('attendanceGridView');
const listView = document.getElementById('attendanceListView');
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
function statusBadgeClass(status){
  switch(status){
    case 'Present': return 'badge-present';
    case 'Late': return 'badge-late';
    case 'Half Day': return 'badge-half-day';
    case 'Absent': return 'badge-absent';
    case 'On Leave': return 'badge-on-leave';
    default: return 'badge-present';
  }
}
function formatTime(t){
  if(!t) return '—';
  const [h, m] = t.split(':');
  const hour = Number(h);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = ((hour + 11) % 12) + 1;
  return `${hour12}:${m} ${suffix}`;
}
function formatDate(d){
  if(!d) return '—';
  const date = new Date(d + 'T00:00:00');
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// ================= FILTER + SORT =================
function getFilteredRecords(){
  let list = attendanceRecords.filter(r => {
    const matchesSearch = !state.search ||
      (r.employeeName || '').toLowerCase().includes(state.search) ||
      (r.employeeCode || '').toLowerCase().includes(state.search);
    const matchesDate = !state.date || r.date === state.date;
    const matchesStatus = state.status === 'all' || r.status === state.status;
    return matchesSearch && matchesDate && matchesStatus;
  });

  const [field, dir] = state.sort.split('-');
  list.sort((a, b) => {
    let av, bv;
    if(field === 'name'){ av = (a.employeeName || '').toLowerCase(); bv = (b.employeeName || '').toLowerCase(); }
    else { av = a.date || ''; bv = b.date || ''; }

    if(av < bv) return dir === 'asc' ? -1 : 1;
    if(av > bv) return dir === 'asc' ? 1 : -1;
    return 0;
  });

  return list;
}

// ================= RENDER =================
function render(){
  const filtered = getFilteredRecords();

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
  const today = todayStr();
  const todayRecords = attendanceRecords.filter(r => r.date === today);

  document.getElementById('statTotalRecords').textContent = attendanceRecords.length;
  document.getElementById('statPresentToday').textContent = todayRecords.filter(r => r.status === 'Present').length;
  document.getElementById('statLateToday').textContent = todayRecords.filter(r => r.status === 'Late').length;
  document.getElementById('statAbsentToday').textContent = todayRecords.filter(r => r.status === 'Absent').length;
}

function renderTable(items){
  if(items.length === 0){
    const message = attendanceRecords.length === 0
      ? 'No attendance records yet — click "Mark Attendance" to add one'
      : 'No records match your filters';
    tableBody.innerHTML = `<tr class="table-empty"><td colspan="7">${message}</td></tr>`;
    return;
  }

  tableBody.innerHTML = items.map(r => {
    const checked = state.selectedIds.has(r.id) ? 'checked' : '';

    return `
      <tr data-id="${r.id}">
        <td class="col-check"><input type="checkbox" class="row-checkbox" data-id="${r.id}" ${checked}></td>
        <td>
          <div class="attendance-cell">
            <div class="attendance-icon"><i class="fa-solid fa-user"></i></div>
            <div class="attendance-cell-info">
              <strong>${escapeHtml(r.employeeName)}</strong>
              <span>${escapeHtml(r.employeeCode || '')}</span>
            </div>
          </div>
        </td>
        <td>${formatDate(r.date)}</td>
        <td>${formatTime(r.checkIn)}</td>
        <td>${formatTime(r.checkOut)}</td>
        <td><span class="badge-status ${statusBadgeClass(r.status)}">${escapeHtml(r.status)}</span></td>
        <td class="col-actions">
          <div class="row-actions">
            <button class="row-action-btn view-btn" data-id="${r.id}" title="View"><i class="fa-solid fa-eye"></i></button>
            <button class="row-action-btn edit-btn" data-id="${r.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${r.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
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
    const message = attendanceRecords.length === 0
      ? 'No attendance records yet — click "Mark Attendance" to add one'
      : 'No records match your filters';
    gridView.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
      <div class="empty-state-icon"><i class="fa-solid fa-user-clock"></i></div>
      <p>${message}</p>
    </div>`;
    return;
  }

  gridView.innerHTML = items.map(r => `
    <div class="attendance-card" data-id="${r.id}">
      <div class="attendance-card-top">
        <span class="attendance-card-name">${escapeHtml(r.employeeName)}</span>
        <span class="badge-status ${statusBadgeClass(r.status)}">${escapeHtml(r.status)}</span>
      </div>
      <div class="attendance-card-meta">${formatDate(r.date)} · In ${formatTime(r.checkIn)} · Out ${formatTime(r.checkOut)}</div>
      <div class="attendance-card-footer">
        <span class="attendance-card-meta">${escapeHtml(r.employeeCode || '')}</span>
        <div class="role-card-actions">
          <button class="row-action-btn view-btn" data-id="${r.id}" title="View"><i class="fa-solid fa-eye"></i></button>
          <button class="row-action-btn edit-btn" data-id="${r.id}" title="Edit"><i class="fa-solid fa-pen"></i></button>
          <button class="row-action-btn danger delete-btn" data-id="${r.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
    </div>
  `).join('');

  gridView.querySelectorAll('.view-btn').forEach(btn => btn.addEventListener('click', () => openViewModal(Number(btn.dataset.id))));
  gridView.querySelectorAll('.edit-btn').forEach(btn => btn.addEventListener('click', () => openEditModal(Number(btn.dataset.id))));
  gridView.querySelectorAll('.delete-btn').forEach(btn => btn.addEventListener('click', () => openDeleteModal(Number(btn.dataset.id))));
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

// ================= FILTER / SORT / VIEW EVENTS =================
document.getElementById('attendanceSearchInput').addEventListener('input', (e) => {
  state.search = e.target.value.trim().toLowerCase();
  state.page = 1;
  render();
});
document.getElementById('attendanceDateFilter').addEventListener('change', (e) => {
  state.date = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('attendanceStatusFilter').addEventListener('change', (e) => {
  state.status = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('attendanceSortFilter').addEventListener('change', (e) => {
  state.sort = e.target.value;
  render();
});
document.getElementById('rowsPerPageSelect').addEventListener('change', (e) => {
  state.rowsPerPage = Number(e.target.value);
  state.page = 1;
  render();
});

document.getElementById('attendanceViewToggle').querySelectorAll('.view-toggle-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#attendanceViewToggle .view-toggle-btn').forEach(b => b.classList.remove('active'));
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
      await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/api/attendance.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      });
    }
    showToast(`${ids.length} record(s) deleted`, 'success');
    state.selectedIds.clear();
    await fetchAttendance();
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

// ================= ADD / EDIT MODAL =================
const attendanceModalOverlay = document.getElementById('attendanceModalOverlay');
const attendanceModalTitle = document.getElementById('attendanceModalTitle');
const attendanceForm = document.getElementById('attendanceForm');

// ---- Auto check-in/out time + auto status rules ----
const HALF_DAY_CUTOFF = '09:30';   // check-in after this time => Half Day
const ABSENT_CUTOFF = '20:00';     // no check-in by this time (today) => Absent

/** Returns the device's current time as "HH:MM" (24-hour), for the time inputs. */
function getDeviceTimeHHMM(){
  const now = new Date();
  return String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
}

/**
 * Works out what the status *should* be, based on check-in time:
 *  - checked in at/before 9:30 AM  -> Present
 *  - checked in after 9:30 AM      -> Half Day
 *  - not checked in yet AND it's already past 8:00 PM today -> Absent
 *  - otherwise (e.g. still early, or a past/future date) -> no suggestion
 */
function computeAutoStatus(checkInTime, dateStr){
  if(checkInTime){
    return checkInTime <= HALF_DAY_CUTOFF ? 'Present' : 'Half Day';
  }
  if(dateStr === todayStr() && getDeviceTimeHHMM() >= ABSENT_CUTOFF){
    return 'Absent';
  }
  return null;
}

/**
 * Re-checks the auto status rule against the current form values.
 * @param {boolean} forceApply - if true, overwrites the Status dropdown with
 *   the suggestion. If false, only updates the small hint text next to the
 *   label (used when opening an existing record, so we don't silently
 *   overwrite a status someone set manually).
 */
function applyAutoStatus(forceApply){
  const checkIn = document.getElementById('attendanceCheckIn').value;
  const date = document.getElementById('attendanceDate').value;
  const suggestion = computeAutoStatus(checkIn, date);
  const hint = document.getElementById('autoStatusHint');

  if(suggestion){
    hint.textContent = `(auto: ${suggestion})`;
    hint.classList.add('active');
    if(forceApply) document.getElementById('attendanceStatus').value = suggestion;
  } else {
    hint.textContent = '';
    hint.classList.remove('active');
  }
}

document.getElementById('checkInNowBtn').addEventListener('click', () => {
  document.getElementById('attendanceCheckIn').value = getDeviceTimeHHMM();
  applyAutoStatus(true);
});
document.getElementById('checkOutNowBtn').addEventListener('click', () => {
  document.getElementById('attendanceCheckOut').value = getDeviceTimeHHMM();
});
document.getElementById('attendanceCheckIn').addEventListener('input', () => applyAutoStatus(true));
document.getElementById('attendanceDate').addEventListener('change', () => applyAutoStatus(true));

function openAddModal(){
  attendanceModalTitle.textContent = 'Mark Attendance';
  attendanceForm.reset();
  document.getElementById('attendanceId').value = '';
  document.getElementById('attendanceDate').value = todayStr();
  document.getElementById('attendanceStatus').value = 'Present';
  applyAutoStatus(true);   // catches the "past 8 PM, no check-in yet" case for a brand new record
  attendanceModalOverlay.classList.add('show');
}

function openEditModal(id){
  const r = attendanceRecords.find(x => x.id === id);
  if(!r) return;
  attendanceModalTitle.textContent = 'Edit Attendance';
  document.getElementById('attendanceId').value = r.id;
  document.getElementById('attendanceEmployee').value = r.employeeId;
  document.getElementById('attendanceDate').value = r.date;
  document.getElementById('attendanceCheckIn').value = r.checkIn || '';
  document.getElementById('attendanceCheckOut').value = r.checkOut || '';
  document.getElementById('attendanceStatus').value = r.status || 'Present';
  document.getElementById('attendanceNotes').value = r.notes || '';
  applyAutoStatus(false);   // just show the hint here — don't overwrite an already-saved status

  attendanceModalOverlay.classList.add('show');
}

function closeAttendanceModal(){
  attendanceModalOverlay.classList.remove('show');
}

document.getElementById('addAttendanceBtn').addEventListener('click', openAddModal);
document.getElementById('attendanceModalClose').addEventListener('click', closeAttendanceModal);
document.getElementById('attendanceCancelBtn').addEventListener('click', closeAttendanceModal);
attendanceModalOverlay.addEventListener('click', (e) => { if(e.target === attendanceModalOverlay) closeAttendanceModal(); });

document.getElementById('attendanceSaveBtn').addEventListener('click', async () => {
  const employeeSelect = document.getElementById('attendanceEmployee');
  const employeeId = employeeSelect.value;
  const date = document.getElementById('attendanceDate').value;

  if(!employeeId){
    showToast('Please select an employee', 'error');
    return;
  }
  if(!date){
    showToast('Please pick a date', 'error');
    return;
  }

  const employee = employeesList.find(e => String(e.id) === String(employeeId));
  const idValue = document.getElementById('attendanceId').value;

  const recordData = {
    employee_id: Number(employeeId),
    employee_name: employee ? employee.name : '',
    employee_code: employee ? employee.employeeCode : '',
    date,
    check_in: document.getElementById('attendanceCheckIn').value || null,
    check_out: document.getElementById('attendanceCheckOut').value || null,
    status: document.getElementById('attendanceStatus').value,
    notes: document.getElementById('attendanceNotes').value.trim(),
  };

  try {
    if(idValue){
      recordData.action = 'update';
      recordData.id = Number(idValue);
    } else {
      recordData.action = 'create';
    }

    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/api/attendance.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(recordData),
    });
    const result = await res.json();

    if(!result.success){
      showToast(result.error || 'Something went wrong', 'error');
      return;
    }

    showToast(idValue ? 'Attendance updated successfully' : 'Attendance marked successfully', 'success');
    closeAttendanceModal();
    await fetchAttendance();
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
  const r = attendanceRecords.find(x => x.id === id);
  if(!r) return;
  currentViewId = id;
  viewModalTitle.textContent = r.employeeName;

  viewModalBody.innerHTML = `
    <div class="view-grid">
      <div class="view-field"><label>Employee Code</label><span>${escapeHtml(r.employeeCode || '—')}</span></div>
      <div class="view-field"><label>Date</label><span>${formatDate(r.date)}</span></div>
      <div class="view-field"><label>Check In</label><span>${formatTime(r.checkIn)}</span></div>
      <div class="view-field"><label>Check Out</label><span>${formatTime(r.checkOut)}</span></div>
      <div class="view-field"><label>Status</label><span class="badge-status ${statusBadgeClass(r.status)}">${escapeHtml(r.status)}</span></div>
    </div>
    ${r.notes ? `<div class="view-notes"><strong>Notes:</strong> ${escapeHtml(r.notes)}</div>` : ''}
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
  const r = attendanceRecords.find(x => x.id === id);
  if(!r) return;
  pendingDeleteId = id;
  deleteConfirmText.textContent = `The attendance record for "${r.employeeName}" on ${formatDate(r.date)} will be permanently removed. This action can't be undone.`;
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
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/api/attendance.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id: pendingDeleteId }),
    });
    const result = await res.json();
    if(!result.success){
      showToast(result.error || 'Could not delete record', 'error');
      return;
    }
    state.selectedIds.delete(pendingDeleteId);
    showToast('Attendance record deleted', 'success');
    pendingDeleteId = null;
    deleteModalOverlay.classList.remove('show');
    await fetchAttendance();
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
fetchEmployeesForDropdown();
fetchAttendance();   // loads the real list from MySQL via api/attendance.php on page load