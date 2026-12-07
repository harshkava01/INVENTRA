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

// ================= FAQ DATA =================
// A small starter set so the page isn't empty on first load — replace or
// extend via loadFaqs() once you have real content from your backend/CMS.
let faqs = [
  {
    id: 1, category: 'Getting Started',
    question: 'How do I add my first product?',
    answer: 'Go to Products from the sidebar and click "Add Product". Fill in the name, SKU, category, price, and stock quantity, then save. The product will immediately appear in your catalog and inventory.',
  },
  {
    id: 2, category: 'Getting Started',
    question: 'Can I import products in bulk?',
    answer: 'Bulk import isn\'t available in this version yet. For now, products are added one at a time from the Products page. This is a good candidate for a future update.',
  },
  {
    id: 3, category: 'Products & Inventory',
    question: 'How does low stock get flagged?',
    answer: 'Each product is compared against the default low-stock threshold set in Settings → General, or its own reorder level if one is set. When stock falls at or below that number, it shows up on the Dashboard and Inventory page as low stock.',
  },
  {
    id: 4, category: 'Products & Inventory',
    question: 'What\'s the difference between Products and Inventory?',
    answer: 'Products manages your catalog — names, prices, categories, and descriptions. Inventory tracks the stock levels and movement for those same products across locations.',
  },
  {
    id: 5, category: 'Orders & Sales',
    question: 'How do I process a return?',
    answer: 'Open the Returns page and click "Add Return". Select the original order, choose the items being returned, and pick a reason and refund method. Once saved, the return will be reflected in your reports.',
  },
  {
    id: 6, category: 'Orders & Sales',
    question: 'Where can I see my daily sales?',
    answer: 'The Dashboard shows a live snapshot, while the Reports page lets you filter sales by a custom date range and export the results as a CSV.',
  },
  {
    id: 7, category: 'Employees & Roles',
    question: 'How do I control what an employee can access?',
    answer: 'Go to Roles & Permissions, create or edit a role, and toggle exactly which modules that role can view, add, edit, or delete. Then assign that role to the employee from the Employees page.',
  },
  {
    id: 8, category: 'Employees & Roles',
    question: 'Can I delete the Admin role?',
    answer: 'No — system roles like Admin are protected from deletion so you can\'t accidentally lock yourself out. You can still create as many custom roles as you need.',
  },
  {
    id: 9, category: 'Account & Security',
    question: 'How do I change my password?',
    answer: 'Go to Settings → Security, enter your current password and a new one, then click "Update Password". We recommend also enabling two-factor authentication on the same page.',
  },
  {
    id: 10, category: 'Account & Security',
    question: 'Is my data backed up?',
    answer: 'This demo version stores data in memory only, so nothing persists between sessions unless you\'ve connected it to a backend. Once connected to a real database, backup behavior depends on your hosting provider.',
  },
];

/**
 * Call this to replace the FAQ list with content from your backend/CMS.
 * @param {Array<{id:number, category:string, question:string, answer:string}>} data
 */
function loadFaqs(data){
  faqs = data || [];
  renderFaqs();
}

// ================= TICKET DATA =================
// Empty by default — ready for your real data.
// Replace with a fetch('/api/support-tickets') call, or use loadTickets()
// below to inject data once it's available from your backend.
let tickets = [];
let nextTicketId = 1;

/**
 * Call this once your backend data is ready to populate the tickets table.
 * @param {Array<Object>} data - array of ticket objects, e.g.:
 * [{ id, ticketCode, subject, category, priority, status, message, createdDate }]
 */
function loadTickets(data){
  tickets = data || [];
  nextTicketId = tickets.length ? Math.max(...tickets.map(t => t.id)) + 1 : 1;
  renderTickets();
}

/**
 * Pulls the current ticket list from api/support_tickets.php and maps the
 * database's snake_case columns to the camelCase fields this file uses.
 */
async function fetchTickets(){
  try {
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/support_tickets.php?action=list');
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not load tickets', 'error');
      return;
    }
    const mapped = result.data.map(t => ({
      id: t.id,
      ticketCode: t.ticket_code,
      subject: t.subject,
      category: t.category,
      priority: t.priority,
      status: t.status,
      message: t.message,
      createdDate: t.created_at,
    }));
    loadTickets(mapped);
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
}

// ================= STATE =================
let faqState = { search: '', category: 'all' };
let ticketState = { search: '', status: 'all', sort: 'newest' };

// ================= HELPERS =================
function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}
function formatDate(d){
  const date = new Date(d);
  if(isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function priorityLabel(p){
  return { low: 'Low', medium: 'Medium', high: 'High', urgent: 'Urgent' }[p] || 'Medium';
}
function statusLabel(status){
  return {
    'open': 'Open',
    'in-progress': 'In Progress',
    'resolved': 'Resolved',
    'closed': 'Closed',
  }[status] || 'Open';
}
function statusBadgeClass(status){
  return `badge-${status}`;
}

// ================= RENDER: FAQ ACCORDION =================
function renderFaqs(){
  const faqList = document.getElementById('faqList');
  const filtered = faqs.filter(faq => {
    const matchesSearch = !faqState.search ||
      faq.question.toLowerCase().includes(faqState.search) ||
      faq.answer.toLowerCase().includes(faqState.search);
    const matchesCategory = faqState.category === 'all' || faq.category === faqState.category;
    return matchesSearch && matchesCategory;
  });

  if(filtered.length === 0){
    faqList.innerHTML = `<div class="empty-state">
      <div class="empty-state-icon"><i class="fa-solid fa-circle-question"></i></div>
      <p>No FAQs match your search</p>
    </div>`;
    return;
  }

  faqList.innerHTML = filtered.map(faq => `
    <div class="faq-item" data-id="${faq.id}">
      <div class="faq-question">
        <span><span class="faq-category-tag">${escapeHtml(faq.category)}</span>${escapeHtml(faq.question)}</span>
        <i class="fa-solid fa-chevron-down faq-chevron"></i>
      </div>
      <div class="faq-answer">
        <div class="faq-answer-inner">${escapeHtml(faq.answer)}</div>
      </div>
    </div>
  `).join('');

  faqList.querySelectorAll('.faq-item').forEach(item => {
    item.querySelector('.faq-question').addEventListener('click', () => {
      item.classList.toggle('open');
    });
  });
}

document.getElementById('faqSearchInput').addEventListener('input', (e) => {
  faqState.search = e.target.value.trim().toLowerCase();
  renderFaqs();
});
document.getElementById('faqCategoryChips').querySelectorAll('.faq-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.faq-chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    faqState.category = chip.dataset.category;
    renderFaqs();
  });
});

// ================= RENDER: TICKETS TABLE =================
const ticketsTableBody = document.getElementById('ticketsTableBody');

function getFilteredTickets(){
  let list = tickets.filter(t => {
    const matchesSearch = !ticketState.search ||
      t.subject.toLowerCase().includes(ticketState.search) ||
      t.ticketCode.toLowerCase().includes(ticketState.search);
    const matchesStatus = ticketState.status === 'all' || t.status === ticketState.status;
    return matchesSearch && matchesStatus;
  });
  list.sort((a, b) => {
    const diff = new Date(a.createdDate) - new Date(b.createdDate);
    return ticketState.sort === 'newest' ? -diff : diff;
  });
  return list;
}

function renderTickets(){
  const filtered = getFilteredTickets();

  if(filtered.length === 0){
    const message = tickets.length === 0
      ? 'No tickets yet — click "New Ticket" if you need help with something'
      : 'No tickets match your filters';
    ticketsTableBody.innerHTML = `<tr class="table-empty"><td colspan="7">${message}</td></tr>`;
    return;
  }

  ticketsTableBody.innerHTML = filtered.map(t => `
    <tr data-id="${t.id}">
      <td><strong>${escapeHtml(t.ticketCode)}</strong></td>
      <td>${escapeHtml(t.subject)}</td>
      <td>${escapeHtml(t.category)}</td>
      <td><span class="badge-priority badge-priority-${t.priority}">${priorityLabel(t.priority)}</span></td>
      <td><span class="badge-status ${statusBadgeClass(t.status)}">${statusLabel(t.status)}</span></td>
      <td>${formatDate(t.createdDate)}</td>
      <td class="col-actions">
        <div class="row-actions">
          <button class="row-action-btn view-btn" data-id="${t.id}" title="View"><i class="fa-solid fa-eye"></i></button>
          <button class="row-action-btn danger delete-btn" data-id="${t.id}" title="Delete"><i class="fa-solid fa-trash"></i></button>
        </div>
      </td>
    </tr>
  `).join('');

  ticketsTableBody.querySelectorAll('.view-btn').forEach(btn => btn.addEventListener('click', () => openViewModal(Number(btn.dataset.id))));
  ticketsTableBody.querySelectorAll('.delete-btn').forEach(btn => btn.addEventListener('click', () => openDeleteModal(Number(btn.dataset.id))));
}

document.getElementById('ticketSearchInput').addEventListener('input', (e) => {
  ticketState.search = e.target.value.trim().toLowerCase();
  renderTickets();
});
document.getElementById('ticketStatusFilter').addEventListener('change', (e) => {
  ticketState.status = e.target.value;
  renderTickets();
});
document.getElementById('ticketSortFilter').addEventListener('change', (e) => {
  ticketState.sort = e.target.value;
  renderTickets();
});

// ================= NEW TICKET MODAL =================
const ticketModalOverlay = document.getElementById('ticketModalOverlay');
const ticketForm = document.getElementById('ticketForm');

function openTicketModal(){
  ticketForm.reset();
  ticketModalOverlay.classList.add('show');
}
function closeTicketModal(){
  ticketModalOverlay.classList.remove('show');
}

document.getElementById('newTicketBtn').addEventListener('click', openTicketModal);
document.getElementById('openTicketModalBtn').addEventListener('click', openTicketModal);
document.getElementById('ticketModalClose').addEventListener('click', closeTicketModal);
document.getElementById('ticketCancelBtn').addEventListener('click', closeTicketModal);
ticketModalOverlay.addEventListener('click', (e) => { if(e.target === ticketModalOverlay) closeTicketModal(); });

document.getElementById('ticketSubmitBtn').addEventListener('click', async () => {
  const subject = document.getElementById('ticketSubject').value.trim();
  const message = document.getElementById('ticketMessage').value.trim();

  if(!subject || !message){
    showToast('Please fill in the subject and message', 'error');
    return;
  }

  const ticketData = {
    action: 'create',
    subject,
    category: document.getElementById('ticketCategory').value,
    priority: document.getElementById('ticketPriority').value,
    message,
  };

  try {
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/support_tickets.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ticketData),
    });
    const result = await res.json();

    if (!result.success) {
      showToast(result.error || 'Something went wrong', 'error');
      return;
    }

    closeTicketModal();
    await fetchTickets();   // reload the list from the database
    showToast('Ticket submitted — our team will get back to you soon', 'success');
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

// ================= VIEW MODAL =================
const viewModalOverlay = document.getElementById('viewModalOverlay');
const viewModalTitle = document.getElementById('viewModalTitle');
const viewModalBody = document.getElementById('viewModalBody');
const markResolvedBtn = document.getElementById('markResolvedBtn');
let currentViewId = null;

function openViewModal(id){
  const t = tickets.find(x => x.id === id);
  if(!t) return;
  currentViewId = id;
  viewModalTitle.textContent = `${t.ticketCode} — ${t.subject}`;

  viewModalBody.innerHTML = `
    <div class="view-grid">
      <div class="view-field"><label>Category</label><span>${escapeHtml(t.category)}</span></div>
      <div class="view-field"><label>Priority</label><span class="badge-priority badge-priority-${t.priority}">${priorityLabel(t.priority)}</span></div>
      <div class="view-field"><label>Status</label><span class="badge-status ${statusBadgeClass(t.status)}">${statusLabel(t.status)}</span></div>
      <div class="view-field"><label>Created</label><span>${formatDate(t.createdDate)}</span></div>
    </div>
    <div class="view-notes"><strong>Message:</strong> ${escapeHtml(t.message)}</div>
  `;

  markResolvedBtn.hidden = t.status === 'resolved' || t.status === 'closed';
  viewModalOverlay.classList.add('show');
}

document.getElementById('viewModalClose').addEventListener('click', () => viewModalOverlay.classList.remove('show'));
document.getElementById('viewCloseBtn').addEventListener('click', () => viewModalOverlay.classList.remove('show'));
viewModalOverlay.addEventListener('click', (e) => { if(e.target === viewModalOverlay) viewModalOverlay.classList.remove('show'); });

markResolvedBtn.addEventListener('click', async () => {
  if(currentViewId === null) return;
  const t = tickets.find(x => x.id === currentViewId);
  if(!t) return;

  try {
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/support_tickets.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update', id: t.id, status: 'resolved' }),
    });
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not update ticket', 'error');
      return;
    }
    showToast(`${t.ticketCode} marked as resolved`, 'success');
    viewModalOverlay.classList.remove('show');
    await fetchTickets();   // reload the list from the database
  } catch (err) {
    showToast('Could not reach the server: ' + err.message, 'error');
  }
});

// ================= DELETE MODAL =================
const deleteModalOverlay = document.getElementById('deleteModalOverlay');
const deleteConfirmText = document.getElementById('deleteConfirmText');
let pendingDeleteId = null;

function openDeleteModal(id){
  const t = tickets.find(x => x.id === id);
  if(!t) return;
  pendingDeleteId = id;
  deleteConfirmText.textContent = `"${t.ticketCode} — ${t.subject}" will be permanently removed. This action can't be undone.`;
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
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/support_tickets.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id: pendingDeleteId }),
    });
    const result = await res.json();
    if (!result.success) {
      showToast(result.error || 'Could not delete ticket', 'error');
      return;
    }
    showToast('Ticket deleted', 'success');
    pendingDeleteId = null;
    deleteModalOverlay.classList.remove('show');
    await fetchTickets();   // reload the list from the database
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
renderFaqs();
fetchTickets();   // loads the real ticket list from MySQL via api/support_tickets.php on page load