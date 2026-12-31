import {
  getBills,
  getPayments,
  saveBill,
  deleteBill,
  markBillPaid,
  advanceDue,
} from '../api.js';
import { BILL_KINDS, FREQUENCIES, billKind } from '../constants.js';
import {
  addDays,
  esc,
  formatDate,
  money,
  relativeDue,
  todayISO,
} from '../ui/format.js';
import { icon } from '../icons.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { toast, toastError } from '../ui/toast.js';

const FREQ_LABEL = Object.fromEntries(FREQUENCIES.map((f) => [f.id, f.label]));

const monthlyEquivalent = (bill) => {
  const amount = Number(bill.amount) || 0;
  if (bill.frequency === 'weekly') return (amount * 52) / 12;
  if (bill.frequency === 'quarterly') return amount / 3;
  if (bill.frequency === 'yearly') return amount / 12;
  return amount;
};

const sum = (list) => list.reduce((total, item) => total + (Number(item.amount) || 0), 0);

const freqPhrase = (frequency) =>
  ({
    weekly: 'Every week',
    monthly: 'Once a month',
    quarterly: 'Every three months',
    yearly: 'Once a year',
  }[frequency] || FREQ_LABEL[frequency] || 'Recurring');

const nextDueAfter = (bill, paidDate) => {
  let date = bill.nextDue || paidDate;
  let guard = 0;
  do {
    date = advanceDue(date, bill.frequency);
    guard += 1;
  } while (date <= paidDate && guard < 36);
  return date;
};

export default async function bills(root, ctx) {
  let state = { bills: [], filter: 'all' };
  let generation = 0;

  root.innerHTML = `<div class="page bills-page">
    <div class="page-loading" aria-busy="true">
      <div class="skeleton page-loading__head"></div>
      <div class="skeleton page-loading__ledger"></div>
      <div class="skeleton page-loading__row"></div>
      <div class="skeleton page-loading__row"></div>
      <div class="skeleton page-loading__row"></div>
      <span class="sr-only">Loading your bills</span>
    </div>
  </div>`;

  try {
    state.bills = await getBills();
  } catch (err) {
    console.error(err);
    root.innerHTML = `<div class="page"><div class="card card--pad-lg">
      <h2 style="margin:0 0 8px">Bills didn’t load.</h2>
      <p class="muted small">The local database could not be read. Nothing has been lost — try reloading this page.</p>
      <button class="btn btn--primary" type="button" style="margin-top:16px" data-retry>Reload the page</button>
    </div></div>`;
    root.querySelector('[data-retry]')?.addEventListener('click', () => window.location.reload());
    return {};
  }

  const findBill = (id) => state.bills.find((b) => b.id === id);

  function summary() {
    const today = todayISO();
    const weekEnd = addDays(today, 7);
    const overdue = state.bills.filter((b) => b.nextDue < today);
    const week = state.bills.filter((b) => b.nextDue >= today && b.nextDue <= weekEnd);
    const later = state.bills.filter((b) => b.nextDue > weekEnd);
    const monthNorm = state.bills.reduce((total, b) => total + monthlyEquivalent(b), 0);
    const month = today.slice(0, 7);
    const monthName = formatDate(`${month}-01`, 'month-short');
    const monthPayments = state.bills.flatMap((b) =>
      (b.payments || []).filter((p) => (p.date || '').startsWith(month))
    );
    const paidThisMonth = monthPayments.reduce((total, p) => total + Number(p.amount || 0), 0);
    const paidCountThisMonth = monthPayments.length;
    return {
      today,
      overdue,
      week,
      later,
      monthNorm,
      monthName,
      paidThisMonth,
      paidCountThisMonth,
      overdueTotal: sum(overdue),
      weekTotal: sum(week),
    };
  }

  function topBar() {
    return `<h1 class="sr-only">Bills</h1>
    <header class="bills-topbar">
      <p class="bills-topbar__sub">Recurring bills, subscriptions, and due dates — mark paid to log the expense and roll forward.</p>
      <div class="bills-topbar__actions">
        <a class="btn btn--secondary" href="#/money">${icon('chart', 15)} Expenses</a>
        <button class="btn btn--primary" type="button" data-action="add-bill">${icon('plus', 16)} Add bill</button>
      </div>
    </header>`;
  }

  function kpiCards(s) {
    const hasOverdue = s.overdue.length > 0;
    return `<section class="bills-kpis" aria-label="Bills overview">
      <div class="card bills-kpi${hasOverdue ? ' bills-kpi--alert' : ''}">
        <span class="bills-kpi__icon" data-tone="${hasOverdue ? 'danger' : 'sage'}" aria-hidden="true">${icon(hasOverdue ? 'clock' : 'check-circle', 20)}</span>
        <div class="bills-kpi__body">
          <span class="bills-kpi__label">Overdue</span>
          <strong class="bills-kpi__value">${money(s.overdueTotal, { cents: false })}</strong>
          <span class="bills-kpi__note">${hasOverdue ? `${s.overdue.length} bill${s.overdue.length === 1 ? '' : 's'} past due` : 'All bills on schedule'}</span>
        </div>
      </div>
      <div class="card bills-kpi">
        <span class="bills-kpi__icon" data-tone="ochre" aria-hidden="true">${icon('calendar', 20)}</span>
        <div class="bills-kpi__body">
          <span class="bills-kpi__label">Due in 7 days</span>
          <strong class="bills-kpi__value">${money(s.weekTotal, { cents: false })}</strong>
          <span class="bills-kpi__note">${s.week.length} upcoming this week</span>
        </div>
      </div>
      <div class="card bills-kpi">
        <span class="bills-kpi__icon" data-tone="accent" aria-hidden="true">${icon('repeat', 20)}</span>
        <div class="bills-kpi__body">
          <span class="bills-kpi__label">Monthly average</span>
          <strong class="bills-kpi__value">${money(s.monthNorm, { cents: false })}</strong>
          <span class="bills-kpi__note">~${money(s.monthNorm * 12, { cents: false })} per year</span>
        </div>
      </div>
      <div class="card bills-kpi">
        <span class="bills-kpi__icon" data-tone="sage" aria-hidden="true">${icon('receipt', 20)}</span>
        <div class="bills-kpi__body">
          <span class="bills-kpi__label">Paid in ${esc(s.monthName)}</span>
          <strong class="bills-kpi__value">${money(s.paidThisMonth, { cents: false })}</strong>
          <span class="bills-kpi__note">${s.paidCountThisMonth} payment${s.paidCountThisMonth === 1 ? '' : 's'} recorded</span>
        </div>
      </div>
    </section>`;
  }

  function billRow(bill, today) {
    const meta = billKind(bill.kind);
    const due = relativeDue(bill.nextDue, today);
    const last = (bill.payments || [])[0];
    const shortCycle = { weekly: '/wk', monthly: '/mo', quarterly: '/qtr', yearly: '/yr' }[bill.frequency] || '';
    return `<li class="bill-row" data-id="${bill.id}" data-tone="${due.tone}">
      <span class="bill-icon tone--${meta.tone}" aria-hidden="true">${icon(bill.icon || meta.icon, 20)}</span>
      <div class="bill-body">
        <div class="bill-name-row">
          <h3>${esc(bill.name)}</h3>
          ${due.tone === 'overdue' ? '<span class="tag tag--danger">Overdue</span>' : due.tone === 'today' ? '<span class="tag tag--ochre">Due today</span>' : ''}
        </div>
        <p class="bill-meta">
          <span>${freqPhrase(bill.frequency)}</span>
          <span aria-hidden="true">·</span>
          <span>${last ? `Last paid ${formatDate(last.date, 'medium')}` : 'No payments yet'}</span>
          <span aria-hidden="true">·</span>
          <span>${Number(bill.remindDaysBefore ?? 3) === 0 ? 'Remind on due date' : `Remind ${Number(bill.remindDaysBefore ?? 3)}d before`}</span>
        </p>
        ${bill.notes ? `<p class="bill-note">${esc(bill.notes)}</p>` : ''}
      </div>
      <div class="bill-money">
        <strong>${money(bill.amount)}<small>${shortCycle}</small></strong>
        <span class="bill-due" data-tone="${due.tone}">${due.label} · ${formatDate(bill.nextDue, 'medium')}</span>
      </div>
      <div class="bill-actions">
        <button class="btn btn--sm btn--secondary bill-pay" type="button" data-action="pay"
          aria-label="Mark ${esc(bill.name)} paid">
          ${icon('check', 14)}<span class="bill-pay__text">Mark paid</span>
        </button>
        <details class="row-menu">
          <summary class="icon-btn bill-more" aria-label="More options for ${esc(bill.name)}">${icon('more', 17)}</summary>
          <div class="menu menu--right">
            <button type="button" data-action="history">${icon('clock', 15)} Payment history</button>
            <button type="button" data-action="edit">${icon('edit', 15)} Edit bill</button>
            <button type="button" class="menu__danger" data-action="delete">${icon('trash', 15)} Delete</button>
          </div>
        </details>
      </div>
    </li>`;
  }

  function billsBoard(s) {
    if (!state.bills.length) {
      return `<div class="card empty">
        <h3>No recurring bills yet</h3>
        <p>Add rent, utilities, or subscriptions to track due dates and payment history.</p>
        <button class="btn btn--primary" type="button" data-action="add-bill">${icon('plus', 15)} Add first bill</button>
      </div>`;
    }
    const sections = [
      { id: 'overdue', title: 'Overdue', list: s.overdue },
      { id: 'soon', title: 'Next 7 days', list: s.week },
      { id: 'later', title: 'Upcoming later', list: s.later },
    ];
    const visible =
      state.filter === 'all'
        ? sections.filter((sec) => sec.list.length)
        : sections.filter((sec) => sec.id === state.filter && sec.list.length);
    const emptyMsg = {
      overdue: 'No overdue bills — everything is on schedule.',
      soon: 'No bills due in the next seven days.',
      later: 'No bills scheduled beyond the next seven days.',
    }[state.filter] || 'No bills match this filter.';

    return `<section class="card bills-board" aria-label="Recurring bills">
      <div class="bills-board__head">
        <div class="segmented" role="group" aria-label="Filter bills">
          <button type="button" data-bill-filter="all" aria-pressed="${state.filter === 'all'}">All <span class="seg-count">${state.bills.length}</span></button>
          <button type="button" data-bill-filter="overdue" aria-pressed="${state.filter === 'overdue'}">Overdue <span class="seg-count">${s.overdue.length}</span></button>
          <button type="button" data-bill-filter="soon" aria-pressed="${state.filter === 'soon'}">Next 7 days <span class="seg-count">${s.week.length}</span></button>
          <button type="button" data-bill-filter="later" aria-pressed="${state.filter === 'later'}">Later <span class="seg-count">${s.later.length}</span></button>
        </div>
        <span class="bills-board__summary">${state.bills.length} recurring · ${money(s.monthNorm, { cents: false })}/mo avg</span>
      </div>
      ${
        visible.length
          ? visible
              .map(
                (sec) => `<div class="bill-section" aria-labelledby="bill-group-${sec.id}">
                  <div class="bill-section__head">
                    <h2 id="bill-group-${sec.id}">${sec.title} · ${sec.list.length}</h2>
                    <span>${money(sum(sec.list))} total</span>
                  </div>
                  <ul class="bill-list">${sec.list.map((b) => billRow(b, s.today)).join('')}</ul>
                </div>`
              )
              .join('')
          : `<div class="bills-filter-empty">
              ${icon(state.filter === 'overdue' ? 'check-circle' : 'calendar', 22)}
              <p>${emptyMsg}</p>
            </div>`
      }
    </section>`;
  }

  function paint() {
    const s = summary();
    root.innerHTML = `<div class="page bills-page">
      ${topBar()}
      <div class="bills-stack">
        ${kpiCards(s)}
        ${billsBoard(s)}
      </div>
    </div>`;
  }

  async function refresh() {
    const token = ++generation;
    const next = await getBills();
    if (token !== generation) return;
    state.bills = next;
    paint();
    ctx.refreshBadges();
  }

  function closeMenus() {
    root.querySelectorAll('details[open]').forEach((d) => d.removeAttribute('open'));
  }

  function openEditor(bill = null) {
    const isEdit = Boolean(bill);
    const kind = bill?.kind || 'custom';
    const defaultLead = Math.min(30, Math.max(0, Number(ctx.getProfile()?.remindDaysBefore ?? 3)));
    const lead = Math.min(30, Math.max(0, Number(bill?.remindDaysBefore ?? defaultLead)));
    const sheet = openSheet({
      eyebrow: '',
      title: isEdit ? 'Edit bill' : 'Add bill',
      subtitle: isEdit
        ? 'Update amount, billing cycle, or reminder lead time.'
        : 'Set the amount, billing cycle, and next due date.',
      body: `<form id="bill-form" novalidate>
        <div class="field">
          <label for="bill-name">Name</label>
          <input class="input" id="bill-name" name="name" required maxlength="60"
            value="${esc(bill?.name || '')}" placeholder="e.g. Internet" autocomplete="off">
        </div>
        <div class="field-row" style="margin-top:14px">
          <div class="field">
            <label for="bill-kind">Kind</label>
            <div class="select-wrap">
              <select class="select" id="bill-kind" name="kind">
                ${BILL_KINDS.map(
                  (k) => `<option value="${k.id}" ${k.id === kind ? 'selected' : ''}>${k.label}</option>`
                ).join('')}
              </select>
              ${icon('chevron-down', 15)}
            </div>
          </div>
          <div class="field">
            <label for="bill-amount">Amount</label>
            <div class="input-group">
              <input class="input" id="bill-amount" name="amount" type="number" inputmode="decimal"
                min="0" step="0.01" required value="${bill ? Number(bill.amount).toFixed(2) : ''}" placeholder="0.00">
              <span class="input-group__suffix">USD</span>
            </div>
          </div>
        </div>
        <div class="field-row" style="margin-top:14px">
          <div class="field">
            <label for="bill-frequency">How often</label>
            <div class="select-wrap">
              <select class="select" id="bill-frequency" name="frequency">
                ${FREQUENCIES.map(
                  (f) => `<option value="${f.id}" ${f.id === (bill?.frequency || 'monthly') ? 'selected' : ''}>${f.label}</option>`
                ).join('')}
              </select>
              ${icon('chevron-down', 15)}
            </div>
          </div>
          <div class="field">
            <label for="bill-due">Next due</label>
            <input class="input" id="bill-due" name="nextDue" type="date" required value="${bill?.nextDue || todayISO()}">
          </div>
        </div>
        <div class="field" style="margin-top:14px">
          <label for="bill-remind">Remind me <span class="field__hint" style="font-weight:400">(before it lands)</span></label>
          <div class="input-group">
            <input class="input" id="bill-remind" name="remindDaysBefore" type="number" inputmode="numeric"
              min="0" max="30" step="1" value="${lead}">
            <span class="input-group__suffix">days before</span>
          </div>
          <p class="field__hint">Zero means a nudge on the due date. The default lives in Settings.</p>
        </div>
        <div class="field" style="margin-top:14px">
          <label for="bill-notes">Notes <span class="field__hint" style="font-weight:400">(optional)</span></label>
          <textarea class="textarea" id="bill-notes" name="notes" rows="2" maxlength="240"
            placeholder="Where it goes, who to ask, the reference number…">${esc(bill?.notes || '')}</textarea>
        </div>
      </form>`,
      footer: `
        ${isEdit ? `<button class="btn btn--danger" type="button" data-delete>${icon('trash', 15)} Delete</button>` : ''}
        <button class="btn btn--ghost" type="button" data-cancel>Cancel</button>
        <button class="btn btn--primary" type="button" data-save>${isEdit ? 'Save changes' : 'Add the bill'}</button>`,
      initialFocus: '#bill-name',
    });

    const form = sheet.dialog.querySelector('#bill-form');
    const kindSelect = sheet.dialog.querySelector('#bill-kind');
    kindSelect.addEventListener('change', () => {
      if (isEdit || sheet.dialog.querySelector('#bill-name').value.trim()) return;
      const meta = billKind(kindSelect.value);
      if (meta.id !== 'custom') sheet.dialog.querySelector('#bill-name').value = meta.label;
    });

    sheet.dialog.querySelector('[data-cancel]').addEventListener('click', sheet.close);
    sheet.dialog.querySelector('[data-save]').addEventListener('click', () => form.requestSubmit());
    sheet.dialog.querySelector('[data-delete]')?.addEventListener('click', async () => {
      sheet.close();
      const ok = await confirmSheet({
        title: 'Delete this bill?',
        message: `“${esc(bill.name)}” and its payment history will be removed. Expenses already recorded stay in your ledger.`,
        confirmLabel: 'Delete bill',
      });
      if (!ok) return;
      await deleteBill(bill.id);
      toast('Bill removed');
      await refresh();
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const name = String(data.get('name') || '').trim();
      const amount = Number(data.get('amount'));
      if (!name) {
        toastError('Give the bill a name first');
        sheet.dialog.querySelector('#bill-name').focus();
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        toastError('Add an amount greater than zero');
        sheet.dialog.querySelector('#bill-amount').focus();
        return;
      }
      const meta = billKind(String(data.get('kind')));
      const rawRemind = String(data.get('remindDaysBefore') ?? '').trim();
      try {
        await saveBill({
          id: bill?.id,
          name,
          kind: meta.id,
          icon: meta.icon,
          category: meta.category,
          amount,
          frequency: String(data.get('frequency') || 'monthly'),
          nextDue: String(data.get('nextDue') || todayISO()),
          remindDaysBefore: rawRemind === '' ? defaultLead : Math.min(30, Math.max(0, Number(rawRemind) || 0)),
          notes: String(data.get('notes') || '').trim(),
          payments: bill?.payments || [],
        });
        sheet.close();
        toast(isEdit ? `${name} updated` : `${name} added. Puffy will keep the date.`);
        await refresh();
      } catch (err) {
        console.error(err);
        toastError('That bill could not be saved');
      }
    });
  }

  function openPayment(bill) {
    const paidDefault = todayISO();
    const sheet = openSheet({
      eyebrow: '',
      title: `Record payment · ${esc(bill.name)}`,
      subtitle: `${money(bill.amount)} · Due ${formatDate(bill.nextDue, 'medium')}`,
      body: `<form id="pay-form">
        <div class="field">
          <label for="pay-date">Date paid</label>
          <input class="input" id="pay-date" name="paidDate" type="date" required
            value="${paidDefault}" max="${paidDefault}">
        </div>
        <div class="pay-note">
          ${icon('info', 16)}
          <p>This records an expense in <strong>${esc(billKind(bill.kind).label)}</strong> and moves the next due date to <strong data-next-due>${formatDate(nextDueAfter(bill, paidDefault), 'medium')}</strong>.</p>
        </div>
      </form>`,
      footer: `<button class="btn btn--ghost" type="button" data-cancel>Not yet</button>
        <button class="btn btn--primary" type="button" data-save>${icon('check', 15)} Record payment</button>`,
      initialFocus: '#pay-date',
    });
    const form = sheet.dialog.querySelector('#pay-form');
    const dateInput = sheet.dialog.querySelector('#pay-date');
    dateInput.addEventListener('change', () => {
      const next = nextDueAfter(bill, dateInput.value || paidDefault);
      sheet.dialog.querySelector('[data-next-due]').textContent = formatDate(next, 'medium');
    });
    sheet.dialog.querySelector('[data-cancel]').addEventListener('click', sheet.close);
    sheet.dialog.querySelector('[data-save]').addEventListener('click', () => form.requestSubmit());
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        const result = await markBillPaid(bill.id, dateInput.value || todayISO());
        sheet.close();
        toast(`${bill.name} paid. Next due ${formatDate(result.bill.nextDue, 'medium')}.`);
        await refresh();
      } catch (err) {
        console.error(err);
        toastError('The payment could not be recorded');
      }
    });
  }

  async function openHistory(bill) {
    const payments = await getPayments(bill.id);
    const sheet = openSheet({
      eyebrow: '',
      title: `${esc(bill.name)} · Payment history`,
      subtitle: `${payments.length} payment${payments.length === 1 ? '' : 's'} · Next due ${formatDate(bill.nextDue, 'medium')}`,
      body: payments.length
        ? `<ul class="pay-history">
            ${payments
              .map(
                (p) => `<li>
                  <span class="pay-history__date">${formatDate(p.date, 'long-year')}</span>
                  <span class="pay-history__amount">${money(p.amount)}</span>
                </li>`
              )
              .join('')}
          </ul>`
        : `<div class="mini-empty">
            ${icon('clock', 22)}
            <p>No payments recorded yet. The first one will show up here.</p>
          </div>`,
      footer: `<button class="btn btn--ghost" type="button" data-cancel>Close</button>
        <button class="btn btn--primary" type="button" data-pay>${icon('check', 15)} Mark paid</button>`,
    });
    sheet.dialog.querySelector('[data-cancel]').addEventListener('click', sheet.close);
    sheet.dialog.querySelector('[data-pay]').addEventListener('click', () => {
      sheet.close();
      openPayment(findBill(bill.id) || bill);
    });
  }

  async function onClick(event) {
    const filterBtn = event.target.closest('[data-bill-filter]');
    if (filterBtn) {
      state.filter = filterBtn.dataset.billFilter;
      paint();
      return;
    }
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    const row = actionEl.closest('[data-id]');
    const bill = row ? findBill(row.dataset.id) : null;
    if (action !== 'add-bill') closeMenus();
    if (action === 'add-bill') {
      openEditor();
      return;
    }
    if (!bill) return;
    if (action === 'pay') openPayment(bill);
    else if (action === 'edit') openEditor(bill);
    else if (action === 'history') openHistory(bill);
    else if (action === 'delete') {
      const ok = await confirmSheet({
        title: 'Delete this bill?',
        message: `“${esc(bill.name)}” and its payment history will be removed. Expenses already recorded stay in your ledger.`,
        confirmLabel: 'Delete bill',
      });
      if (!ok) return;
      await deleteBill(bill.id);
      toast('Bill removed');
      await refresh();
    }
  }

  root.addEventListener('click', onClick);
  paint();

  return {
    destroy() {
      root.removeEventListener('click', onClick);
    },
  };
}
