// ================= INVOICE PDF / PRINT VIEW =================
// Reads ?id=<invoice id> from the URL, pulls that invoice (with its line
// items) plus the business's own settings (name/logo/address/GST) from the
// same API the rest of the app uses, and renders a clean, print-ready
// invoice into #invoicePaper. Opening this page and using the browser's
// native "Print" dialog with destination "Save as PDF" is how you get an
// actual .pdf file - no server-side PDF library required, and it works the
// same in every browser.

function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

const CURRENCY_SYMBOLS = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };
let currencySymbol = '₹';   // overwritten once business settings load
function formatCurrency(n){
  return currencySymbol + Number(n || 0).toLocaleString('en-IN');
}
function formatDate(d){
  if(!d) return '—';
  const date = new Date(d);
  if(isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

const STATUS_LABELS = {
  draft: 'Draft', sent: 'Sent', partial: 'Partially Paid',
  paid: 'Paid', overdue: 'Overdue', cancelled: 'Cancelled',
};

// Shown when no business name has been set yet in Settings.
const DEFAULT_BUSINESS_NAME = '𝓘𝓷𝓿𝓮𝓷𝓽𝓻𝓪';
const DEFAULT_BUSINESS_TAGLINE = 'Powering Smarter Inventory';

function getSubtotal(items){
  return items.reduce((sum, i) => sum + (i.qty || 0) * (i.unitPrice || 0), 0);
}

function isEffectivelyOverdue(inv){
  if(inv.status === 'cancelled' || inv.status === 'paid') return false;
  if(!inv.dueDate) return false;
  const due = new Date(inv.dueDate);
  const today = new Date(); today.setHours(0,0,0,0);
  return due < today && inv.balance > 0;
}

async function fetchSettings(){
  try {
    const res = await fetch('https://inventra-api.mahaveersinghrajput1392.workers.dev/settings.php?action=get');
    const result = await res.json();
    if (result.success && result.data) return result.data;
  } catch (err) {
    console.error('Could not load business settings:', err);
  }
  return {};
}

async function fetchInvoice(id){
  const res = await fetch(
    'https://inventra-api.mahaveersinghrajput1392.workers.dev/invoices.php?action=list'
  );

  const result = await res.json();

  if (!result.success) {
    throw new Error(result.error || 'Could not load invoices');
  }

  const invoice = (result.data || []).find(
    inv => Number(inv.id) === Number(id)
  );

  if (!invoice) {
    throw new Error('Invoice not found');
  }

  return invoice;
}

function renderInvoice(inv, settings){
  const items = (inv.items || []).map(i => ({
    name: i.name, sku: i.sku, qty: Number(i.qty), unitPrice: Number(i.unit_price),
  }));

  const subtotal = getSubtotal(items);
  const discount = Number(inv.discount) || 0;
  const taxPercent = Number(inv.tax_percent) || 0;
  const taxAmount = Number(inv.tax_amount) || Math.round((subtotal - discount) * taxPercent / 100 * 100) / 100;
  const grandTotal = Number(inv.grand_total) || Math.max(0, subtotal - discount + taxAmount);
  const amountPaid = Number(inv.amount_paid) || 0;
  const balance = Math.max(0, grandTotal - amountPaid);

  const overdue = isEffectivelyOverdue({ status: inv.status, dueDate: inv.due_date, balance });
  const displayStatus = overdue ? 'overdue' : inv.status;

  const businessName = settings.business_name || DEFAULT_BUSINESS_NAME;
  const showTagline = !settings.business_name;   // only when using the default brand, not a configured one
  const businessAddress = settings.business_address || '';
  const businessEmail = settings.business_email || '';
  const businessPhone = settings.business_phone || '';
  const gstNumber = settings.gst_number || '';

  document.title = `Invoice ${inv.invoice_number} — ${businessName}`;

  const itemsHtml = items.length === 0
    ? `<tr><td colspan="6" style="text-align:center; color:var(--text-faint); padding:20px;">No items on this invoice</td></tr>`
    : items.map((i, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(i.name)}${i.sku ? `<div class="inv-item-sku">${escapeHtml(i.sku)}</div>` : ''}</td>
        <td class="num">${i.qty}</td>
        <td class="num">${formatCurrency(i.unitPrice)}</td>
        <td class="num">${formatCurrency(i.qty * i.unitPrice)}</td>
      </tr>
    `).join('');

  document.getElementById('invoicePaper').innerHTML = `
    <div class="inv-header">
      <div class="inv-biz">
        <img src="logo.png" class="inv-logo" alt="" onerror="this.style.display='none'">
        <div class="inv-biz-text">
          <h1>${escapeHtml(businessName)}</h1>
          ${showTagline ? `<p class="inv-biz-tagline">${escapeHtml(DEFAULT_BUSINESS_TAGLINE)}</p>` : ''}
          ${businessAddress ? `<p>${escapeHtml(businessAddress)}</p>` : ''}
          ${businessEmail || businessPhone ? `<p>${escapeHtml(businessEmail)}${businessEmail && businessPhone ? ' · ' : ''}${escapeHtml(businessPhone)}</p>` : ''}
          ${gstNumber ? `<p>GSTIN: ${escapeHtml(gstNumber)}</p>` : ''}
        </div>
      </div>
      <div class="inv-meta">
        <h2>INVOICE</h2>
        <div class="inv-number">${escapeHtml(inv.invoice_number)}</div>
        <span class="badge-status badge-${displayStatus}">${STATUS_LABELS[displayStatus] || displayStatus}</span>
        <table class="inv-meta-table">
          <tr><td>Issue Date</td><td>${formatDate(inv.issue_date)}</td></tr>
          <tr><td>Due Date</td><td>${formatDate(inv.due_date)}</td></tr>
          ${inv.order_ref ? `<tr><td>Order Ref</td><td>${escapeHtml(inv.order_ref)}</td></tr>` : ''}
        </table>
      </div>
    </div>

    <div class="inv-parties">
      <div class="inv-bill-to">
        <label>Bill To</label>
        <p class="inv-customer-name">${escapeHtml(inv.customer_name || '—')}</p>
        ${inv.customer_email ? `<p>${escapeHtml(inv.customer_email)}</p>` : ''}
        ${inv.billing_address ? `<p>${escapeHtml(inv.billing_address)}</p>` : ''}
      </div>
    </div>

    <table class="inv-items-table">
      <thead>
        <tr>
          <th style="width:32px;">#</th>
          <th>Item</th>
          <th class="num" style="width:56px;">Qty</th>
          <th class="num" style="width:110px;">Unit Price</th>
          <th class="num" style="width:120px;">Amount</th>
        </tr>
      </thead>
      <tbody>${itemsHtml}</tbody>
    </table>

    <div class="inv-totals">
      <div class="inv-totals-row"><span>Subtotal</span><span>${formatCurrency(subtotal)}</span></div>
      ${discount ? `<div class="inv-totals-row"><span>Discount</span><span>-${formatCurrency(discount)}</span></div>` : ''}
      ${taxPercent ? `<div class="inv-totals-row"><span>Tax (${taxPercent}%)</span><span>${formatCurrency(taxAmount)}</span></div>` : ''}
      <div class="inv-totals-row grand"><span>Grand Total</span><span>${formatCurrency(grandTotal)}</span></div>
      <div class="inv-totals-row"><span>Amount Paid</span><span>${formatCurrency(amountPaid)}</span></div>
      <div class="inv-totals-row balance ${balance === 0 ? 'zero' : ''}"><span>Balance Due</span><span>${formatCurrency(balance)}</span></div>
    </div>

    ${inv.notes ? `<div class="inv-notes"><label>Notes</label><p>${escapeHtml(inv.notes)}</p></div>` : ''}

    <div class="inv-footer">
      <p>Thank you for your business!</p>
      <p class="inv-footer-meta">Generated on ${new Date().toLocaleString('en-IN')} · ${escapeHtml(businessName)}</p>
    </div>
  `;
}

async function init(){
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const paper = document.getElementById('invoicePaper');

  if (!id) {
    paper.innerHTML = `<p class="inv-error">No invoice specified.</p>`;
    return;
  }

  try {
    const [inv, settings] = await Promise.all([fetchInvoice(id), fetchSettings()]);
    currencySymbol = CURRENCY_SYMBOLS[settings.currency] || '₹';
    renderInvoice(inv, settings);
  } catch (err) {
    paper.innerHTML = `<p class="inv-error">Could not load this invoice — ${escapeHtml(err.message)}</p>`;
  }
}

document.getElementById('printBtn').addEventListener('click', () => window.print());
init();