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

// ================= LOG DATA =================
// Empty by default — ready for your real data.
// Replace with a fetch('/api/audit-logs') call, or use loadLogs() below
// to inject data once it's available from your backend.
// Audit logs are system-generated: there's intentionally no "Add" flow here,
// only viewing, filtering, exporting, and (for admins) deleting old entries.
let logs = [];

/**
 * Call this once your backend data is ready to populate the page.
 * @param {Array<Object>} data - array of log objects, e.g.:
 * [{ id, timestamp, userName, userEmail, userImage, action, module,
 *    description, ipAddress, userAgent, status }]
 *   action: 'Login' | 'Logout' | 'Created' | 'Updated' | 'Deleted' | 'Exported'
 *   status: 'success' | 'warning' | 'failed'
 */
function loadLogs(data){
  logs = data || [];
  render();
}

/**
 * Pulls the current audit log list from api/audit_logs.php and maps the
 * database's snake_case columns to the camelCase fields this file uses.
 */
async function fetchLogs(){
  try {
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/audit_logs.php');
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not load audit logs', 'error');
      return;
    }
    const mapped = result.data.map(l => ({
      id: l.id,
      timestamp: l.timestamp,
      userName: l.user_name,
      userEmail: l.user_email,
      userImage: null,        // not stored in the database — falls back to a generic user icon
      action: l.action,
      module: l.module,
      description: null,      // not stored separately — falls back to "<action> in <module>"
      ipAddress: l.ip_address,
      userAgent: l.user_agent,
      status: l.status,
    }));
    loadLogs(mapped);
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
}

// ================= STATE =================
let state = {
  search: '',
  module: 'all',
  action: 'all',
  status: 'all',
  range: 'all',
  sort: 'newest',
  page: 1,
  rowsPerPage: 25,
  selectedIds: new Set(),
};

// ================= DOM refs =================
const tableBody = document.getElementById('logsTableBody');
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
function formatDateTime(d){
  const date = new Date(String(d).replace(" ", "T") + "Z");
  if(isNaN(date.getTime())) return { date: '—', time: '' };
  return {
    date: date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    time: date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
  };
}
function actionBadgeClass(action){
  const key = (action || '').toLowerCase();
  return `badge-action-${key}`;
}
function actionIcon(action){
  const map = {
    Login: 'fa-right-to-bracket',
    Logout: 'fa-right-from-bracket',
    Created: 'fa-plus',
    Updated: 'fa-pen',
    Deleted: 'fa-trash',
    Exported: 'fa-download',
  };
  return map[action] || 'fa-circle-info';
}
function statusLabel(status){
  if(status === 'success') return 'Success';
  if(status === 'warning') return 'Warning';
  return 'Failed';
}
function statusBadgeClass(status){
  if(status === 'success') return 'badge-in-stock';
  if(status === 'warning') return 'badge-warning';
  return 'badge-out-of-stock';
}
function isWithinRange(timestamp, range){
  if(range === 'all') return true;
  const now = new Date();
  const date = new Date(timestamp);
  const diffDays = (now - date) / (1000 * 60 * 60 * 24);
  if(range === 'today') return date.toDateString() === now.toDateString();
  if(range === '7d') return diffDays <= 7;
  if(range === '30d') return diffDays <= 30;
  return true;
}

// ================= FILTER + SORT =================
function getFilteredLogs(){
  let list = logs.filter(log => {
    const matchesSearch = !state.search ||
      (log.userName || '').toLowerCase().includes(state.search) ||
      (log.description || '').toLowerCase().includes(state.search) ||
      (log.ipAddress || '').toLowerCase().includes(state.search);
    const matchesModule = state.module === 'all' || log.module === state.module;
    const matchesAction = state.action === 'all' || log.action === state.action;
    const matchesStatus = state.status === 'all' || log.status === state.status;
    const matchesRange = isWithinRange(log.timestamp, state.range);
    return matchesSearch && matchesModule && matchesAction && matchesStatus && matchesRange;
  });

  list.sort((a, b) => {
    const diff = new Date(a.timestamp) - new Date(b.timestamp);
    return state.sort === 'newest' ? -diff : diff;
  });

  return list;
}

// ================= RENDER =================
function render(){
  const filtered = getFilteredLogs();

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
  const total = logs.length;
  const now = new Date();
  const actionsToday = logs.filter(l => new Date(l.timestamp).toDateString() === now.toDateString()).length;
  const failedActions = logs.filter(l => l.status === 'failed').length;
  const activeUsers = new Set(logs.map(l => l.userName).filter(Boolean)).size;

  document.getElementById('statTotalLogs').textContent = total;
  document.getElementById('statActionsToday').textContent = actionsToday;
  document.getElementById('statFailedActions').textContent = failedActions;
  document.getElementById('statActiveUsers').textContent = activeUsers;
}

function renderTable(items){
  if(items.length === 0){
    const message = logs.length === 0
      ? 'No log entries yet — activity will appear here as it happens'
      : 'No log entries match your filters';
    tableBody.innerHTML = `<tr class="table-empty"><td colspan="9">${message}</td></tr>`;
    return;
  }

  tableBody.innerHTML = items.map(log => {
    const checked = state.selectedIds.has(log.id) ? 'checked' : '';
    const { date, time } = formatDateTime(log.timestamp);
    const userThumb = log.userImage ? `<img src="${log.userImage}" alt="">` : `<i class="fa-solid fa-user"></i>`;

    return `
      <tr data-id="${log.id}">
        <td class="col-check"><input type="checkbox" class="row-checkbox" data-id="${log.id}" ${checked}></td>
        <td>
          <div class="log-timestamp"><strong>${date}</strong><span>${time}</span></div>
        </td>
        <td>
          <div class="log-user-cell">
            <div class="log-user-thumb">${userThumb}</div>
            <span class="log-user-name">${escapeHtml(log.userName || 'System')}</span>
          </div>
        </td>
        <td><span class="badge-action ${actionBadgeClass(log.action)}"><i class="fa-solid ${actionIcon(log.action)}"></i> ${escapeHtml(log.action)}</span></td>
        <td>${escapeHtml(log.module || '—')}</td>
        <td><span class="log-description" title="${escapeHtml(log.description || '')}">${escapeHtml(log.description || '—')}</span></td>
        <td><span class="log-ip">${escapeHtml(log.ipAddress || '—')}</span></td>
        <td>
          <span class="badge-status ${statusBadgeClass(log.status)}">
            ${statusLabel(log.status)}
          </span>
        </td>
        <td class="col-actions">
          <div class="row-actions">
            <button class="row-action-btn view-btn" data-id="${log.id}" title="View"><i class="fa-solid fa-eye"></i></button>
            <button class="row-action-btn danger delete-btn" data-id="${log.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  tableBody.querySelectorAll('.view-btn').forEach(btn => btn.addEventListener('click', () => openViewModal(Number(btn.dataset.id))));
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
  paginationInfo.textContent = `Showing ${from}–${to} of ${totalItems} entries`;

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
document.getElementById('logSearchInput').addEventListener('input', (e) => {
  state.search = e.target.value.trim().toLowerCase();
  state.page = 1;
  render();
});
document.getElementById('logModuleFilter').addEventListener('change', (e) => {
  state.module = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('logActionFilter').addEventListener('change', (e) => {
  state.action = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('logStatusFilter').addEventListener('change', (e) => {
  state.status = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('logRangeFilter').addEventListener('change', (e) => {
  state.range = e.target.value;
  state.page = 1;
  render();
});
document.getElementById('logSortFilter').addEventListener('change', (e) => {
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
      await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/audit_logs.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      });
    }
    showToast(`${ids.length} log entr${ids.length === 1 ? 'y' : 'ies'} deleted`, 'success');
    state.selectedIds.clear();
    await fetchLogs();
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

function exportToCsv(rows, filename){
  if(rows.length === 0){
    showToast('No data to export', 'error');
    return;
  }
  const header = ['Timestamp', 'User', 'Action', 'Module', 'Description', 'IP Address', 'Status'];
  const csvRows = [header.join(',')];
  rows.forEach(log => {
    csvRows.push([log.timestamp, log.userName, log.action, log.module, log.description, log.ipAddress, statusLabel(log.status)]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
  });
  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Export ready — check your downloads', 'success');
}

document.getElementById('bulkExportBtn').addEventListener('click', () => {
  const selected = logs.filter(l => state.selectedIds.has(l.id));
  exportToCsv(selected.length ? selected : getFilteredLogs(), 'audit-logs.csv');
});
document.getElementById('exportLogsBtn').addEventListener('click', () => {
  exportToCsv(getFilteredLogs(), 'audit-logs.csv');
});

// ================= VIEW MODAL =================
const viewModalOverlay = document.getElementById('viewModalOverlay');
const viewModalBody = document.getElementById('viewModalBody');

function openViewModal(id){
  const log = logs.find(x => x.id === id);
  if(!log) return;
  const { date, time } = formatDateTime(log.timestamp);

  viewModalBody.innerHTML = `
    <div class="log-detail-head">
      <div class="log-detail-icon"><i class="fa-solid ${actionIcon(log.action)}"></i></div>
      <div>
        <div class="log-detail-desc">${escapeHtml(log.description || `${log.action} in ${log.module}`)}</div>
        <div class="log-detail-sub">${date} at ${time}</div>
      </div>
    </div>

    <div class="view-grid">
      <div class="view-field"><label>User</label><span>${escapeHtml(log.userName || 'System')}</span></div>
      <div class="view-field"><label>Email</label><span>${escapeHtml(log.userEmail || '—')}</span></div>
      <div class="view-field"><label>Action</label><span class="badge-action ${actionBadgeClass(log.action)}">${escapeHtml(log.action)}</span></div>
      <div class="view-field"><label>Module</label><span>${escapeHtml(log.module || '—')}</span></div>
      <div class="view-field"><label>Status</label><span class="badge-status ${statusBadgeClass(log.status)}">${statusLabel(log.status)}</span></div>
      <div class="view-field"><label>IP Address</label><span class="log-ip">${escapeHtml(log.ipAddress || '—')}</span></div>
    </div>

    ${log.userAgent ? `<div class="view-notes"><strong>User Agent:</strong> ${escapeHtml(log.userAgent)}</div>` : ''}
  `;

  viewModalOverlay.classList.add('show');
}

document.getElementById('viewModalClose').addEventListener('click', () => viewModalOverlay.classList.remove('show'));
document.getElementById('viewCloseBtn').addEventListener('click', () => viewModalOverlay.classList.remove('show'));
viewModalOverlay.addEventListener('click', (e) => { if(e.target === viewModalOverlay) viewModalOverlay.classList.remove('show'); });

// ================= DELETE MODAL =================
const deleteModalOverlay = document.getElementById('deleteModalOverlay');
const deleteConfirmText = document.getElementById('deleteConfirmText');
let pendingDeleteId = null;

function openDeleteModal(id){
  const log = logs.find(x => x.id === id);
  if(!log) return;
  pendingDeleteId = id;
  deleteConfirmText.textContent = `This ${log.action.toLowerCase()} log entry will be permanently removed. This action can't be undone.`;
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
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/audit_logs.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id: pendingDeleteId }),
    });
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not delete log entry', 'error');
      return;
    }
    state.selectedIds.delete(pendingDeleteId);
    showToast('Log entry deleted', 'success');
    pendingDeleteId = null;
    deleteModalOverlay.classList.remove('show');
    await fetchLogs();   // reload the list from the database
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
fetchLogs();   // loads the real list from MySQL via api/audit_logs.php on page load