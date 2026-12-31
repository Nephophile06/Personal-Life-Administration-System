import {
  getMoneyOverview,
  saveTransaction,
  deleteTransaction,
  saveBudget,
  deleteBudget,
} from '../api.js';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  categoryMeta,
} from '../constants.js';
import {
  addDays,
  esc,
  formatDate,
  money,
  monthLabel,
  monthKey,
  monthRange,
  shiftMonth,
  todayISO,
} from '../ui/format.js';
import { icon } from '../icons.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { toast, toastError } from '../ui/toast.js';
import { onThemeChange } from '../theme.js';
import {
  loadChartJS,
  drawCategoryChart,
  drawTrendChart,
  drawBudgetChart,
  chartTheme,
  toneColor,
  budgetColor,
} from '../ui/charts.js';

const CURRENT = monthKey();
const isCurrentMonth = () => state.month === CURRENT;

let state = {
  month: CURRENT,
  overview: null,
  filter: 'all',
};
let charts = [];
let chartToken = 0;
let loadToken = 0;
let rootEl = null;
let unsubTheme = null;

const levelFor = (percent) => (percent >= 100 ? 'over' : percent >= 80 ? 'warn' : 'ok');
const toneFor = (percent) => (percent >= 100 ? 'danger' : percent >= 80 ? 'ochre' : 'sage');

/* Overview keeps expenses and income apart for the charts; the ledger wants
   one stream, newest first. */
const allTransactions = (overview = {}) =>
  [...(overview.expenses || []), ...(overview.income || [])].sort((a, b) =>
    (a.date || '') < (b.date || '') ? 1 : -1
  );

function flatCategories() {
  return EXPENSE_CATEGORIES;
}

function categoryOrder(id) {
  const index = flatCategories().findIndex((c) => c.id === id);
  return index === -1 ? 99 : index;
}

function monthParts(key) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return {
    month: d.toLocaleDateString('en-US', { month: 'long' }),
    short: d.toLocaleDateString('en-US', { month: 'short' }),
    year: String(y),
  };
}

export default async function moneyPage(root, ctx) {
  rootEl = root;
  state = { month: monthKey(), overview: null, filter: 'all' };
  charts = [];

  root.innerHTML = `<div class="page money-page">
    <div class="page-loading" aria-busy="true">
      <div class="skeleton page-loading__head"></div>
      <div class="skeleton page-loading__ledger"></div>
      <div class="skeleton page-loading__chart"></div>
      <span class="sr-only">Loading this month</span>
    </div>
  </div>`;

  unsubTheme = onThemeChange(() => {
    if (state.overview) drawCharts();
  });

  async function loadMonth() {
    const token = ++loadToken;
    root.setAttribute('aria-busy', 'true');
    try {
      const overview = await getMoneyOverview(state.month);
      if (token !== loadToken) return;
      state.overview = overview;
      paint();
      drawCharts();
      ctx.refreshBadges();
    } catch (err) {
      console.error(err);
      root.innerHTML = `<div class="page"><div class="card card--pad-lg">
        <h2 style="margin:0 0 8px">Expenses &amp; budgets didn’t load.</h2>
        <p class="muted small">The local ledger could not be read. Nothing has been lost — try reloading.</p>
        <button class="btn btn--primary" type="button" style="margin-top:16px" data-reload>Reload the page</button>
      </div></div>`;
      root.querySelector('[data-reload]')?.addEventListener('click', () => window.location.reload());
    } finally {
      root.setAttribute('aria-busy', 'false');
    }
  }

  function topBar(parts) {
    return `<h1 class="sr-only">Expenses &amp; budgets</h1>
    <header class="money-topbar">
      <p class="money-topbar__sub">Monthly spending, income, and category limits in one clear ledger.</p>
      <div class="money-topbar__actions">
        ${isCurrentMonth() ? '' : '<button class="btn btn--soft btn--sm money-reset" type="button" data-action="this-month">This month</button>'}
        <div class="money-stepper" role="group" aria-label="Choose a month">
          <button class="money-stepper__btn" type="button" data-action="prev-month" aria-label="Previous month">${icon('chevron-left', 16)}</button>
          <span class="money-stepper__label" aria-live="polite">${parts.month} ${parts.year}</span>
          <button class="money-stepper__btn" type="button" data-action="next-month" aria-label="Next month" ${isCurrentMonth() ? 'disabled' : ''}>${icon('chevron-right', 16)}</button>
        </div>
        <button class="btn btn--secondary money-add-income" type="button" data-action="add-income">${icon('arrow-down', 15)} Add income</button>
        <button class="btn btn--primary" type="button" data-action="add-expense">${icon('plus', 16)} Add expense</button>
      </div>
    </header>`;
  }

  function overviewSplit(overview) {
    const { totals, rows = [], income = [], expenses = [] } = overview;
    const net = totals.net;
    const over = rows.filter((r) => r.percent >= 100);
    const near = rows.filter((r) => r.percent >= 80 && r.percent < 100);
    const healthy = rows.filter((r) => r.percent < 80);
    const canAddBudget = EXPENSE_CATEGORIES.some((c) => !rows.some((r) => r.category === c.id));
    const label = monthLabel(state.month);

    const netTone = net < 0 ? 'danger' : net > 0 ? 'sage' : 'neutral';
    const netPill =
      net > 0
        ? `+${money(net, { cents: false })} net`
        : net < 0
          ? `−${money(Math.abs(net), { cents: false })} net`
          : 'Net $0';

    const flowBase = Math.max(totals.income, totals.spent, 1);
    const spentShare = totals.spent ? Math.min(100, Math.round((totals.spent / flowBase) * 100)) : 0;
    const flowCaption =
      totals.income > 0
        ? `${Math.round((totals.spent / totals.income) * 100)}% of monthly income spent`
        : totals.spent > 0
          ? 'Log income to compare inflow against spending'
          : 'No inflow or outflow recorded yet this month';

    const pulseLevel = over.length ? 'over' : near.length ? 'warn' : 'ok';
    const pulseStatus = !rows.length
      ? 'No limits set'
      : over.length
        ? `${over.length} over limit`
        : near.length
          ? `${near.length} near 80%`
          : 'On track';

    return `<section class="money-overview" aria-label="Monthly financial summary">
      <div class="card money-cashflow">
        <div class="money-cashflow__head">
          <span class="money-card-tag">${esc(label)} cashflow</span>
          <span class="money-net-pill" data-tone="${netTone}">${netPill}</span>
        </div>
        <div class="money-cashflow__main">
          <div class="money-cashflow__primary">
            <span class="money-stat-caption">Total spent</span>
            <strong class="money-cashflow__spent">${money(totals.spent, { cents: false })}</strong>
            <span class="money-stat-sub">${expenses.length} expense${expenses.length === 1 ? '' : 's'} logged</span>
          </div>
          <div class="money-cashflow__side">
            <div class="money-cashflow__mini">
              <span class="money-stat-caption"><span class="pill-dot pill-dot--sage"></span>Income</span>
              <strong class="money-cashflow__num">${money(totals.income, { cents: false })}</strong>
              <span class="money-stat-sub">${income.length} deposit${income.length === 1 ? '' : 's'}</span>
            </div>
            <div class="money-cashflow__mini">
              <span class="money-stat-caption"><span class="pill-dot pill-dot--${net < 0 ? 'danger' : 'accent'}"></span>Balance</span>
              <strong class="money-cashflow__num">${net < 0 ? '−' : ''}${money(Math.abs(net), { cents: false })}</strong>
              <span class="money-stat-sub">${net < 0 ? 'above income' : 'after spending'}</span>
            </div>
          </div>
        </div>
        <div class="money-cashflow__meter">
          <div class="money-flow-track${totals.income > 0 ? ' has-income' : ''}" aria-hidden="true">
            <span class="money-flow-fill${net < 0 ? ' is-over' : ''}" style="width:${spentShare}%"></span>
          </div>
          <span class="money-flow-note">${flowCaption}</span>
        </div>
      </div>

      <div class="card money-pulse">
        <div class="money-pulse__head">
          <span class="money-card-tag">Budget pulse</span>
          <span class="money-pulse__badge" data-level="${rows.length ? pulseLevel : 'none'}">${pulseStatus}</span>
        </div>
        ${
          rows.length
            ? `<div class="money-pulse__body">
                <div class="money-pulse__numbers">
                  <strong class="money-pulse__big">${totals.percent}%<span> used</span></strong>
                  <span class="money-pulse__ratio">${money(totals.spent, { cents: false })} of ${money(totals.budget, { cents: false })}</span>
                </div>
                <div class="money-pulse__track" role="progressbar" aria-label="Total monthly budget used"
                  aria-valuenow="${Math.min(999, totals.percent)}" aria-valuemin="0" aria-valuemax="100">
                  <span class="money-pulse__fill" data-level="${pulseLevel}" style="width:${Math.min(100, totals.percent)}%"></span>
                </div>
                <div class="money-pulse__foot">
                  <span class="money-pulse__counts">${healthy.length} healthy · ${near.length} near 80% · ${over.length} over</span>
                  ${
                    canAddBudget
                      ? `<button class="btn btn--sm btn--soft" type="button" data-action="add-budget">${icon('plus', 13)} Limit</button>`
                      : ''
                  }
                </div>
              </div>`
            : `<div class="money-pulse__empty">
                <strong class="money-pulse__empty-title">No monthly limits yet</strong>
                <p class="money-pulse__empty-sub">Set category caps for groceries, dining, or recurring spends to track live pacing here.</p>
                <div class="money-pulse__track" aria-hidden="true"></div>
                <div class="money-pulse__foot">
                  <span class="money-pulse__counts">0 categories tracked</span>
                  <button class="btn btn--sm btn--secondary" type="button" data-action="add-budget">${icon('plus', 14)} Set budget</button>
                </div>
              </div>`
        }
      </div>
    </section>`;
  }

  function categoryData(overview) {
    const entries = Object.entries(overview.spentByCategory || {})
      .map(([id, value]) => {
        const cat = categoryMeta(id);
        return {
          id,
          label: cat.label,
          tone: cat.tone,
          value: Math.round(Number(value) * 100) / 100,
        };
      })
      .filter((e) => e.value > 0)
      .sort((a, b) => b.value - a.value);
    if (entries.length <= 7) return entries;
    const head = entries.slice(0, 6);
    const rest = entries.slice(6).reduce((sum, e) => sum + e.value, 0);
    head.push({ id: 'other-mixed', label: 'Everything else', tone: 'muted', value: Math.round(rest * 100) / 100 });
    return head;
  }

  function trendData(overview) {
    const { days, start } = monthRange(state.month);
    const byDay = new Map();
    for (let i = 1; i <= days; i += 1) {
      const key = `${state.month}-${String(i).padStart(2, '0')}`;
      byDay.set(key, 0);
    }
    (overview.expenses || []).forEach((t) => {
      if (byDay.has(t.date)) byDay.set(t.date, byDay.get(t.date) + Number(t.amount || 0));
    });
    const dates = [...byDay.keys()];
    const values = [...byDay.values()].map((v) => Math.round(v * 100) / 100);
    const today = todayISO();
    const todayIndex = dates.findIndex((d) => d === today);
    const peakIndex = values.reduce((best, v, i) => (v > values[best] ? i : best), 0);
    return {
      labels: dates.map((d) => String(Number(d.slice(-2)))),
      dates,
      start,
      values,
      todayIndex: state.month === CURRENT ? todayIndex : -1,
      peak: values[peakIndex] > 0 ? { date: dates[peakIndex], value: values[peakIndex] } : null,
    };
  }

  function chartCardCategory(overview, data) {
    const total = data.reduce((sum, d) => sum + d.value, 0);
    return `<section class="card chart-card">
      <div class="card-head">
        <div>
          <h2>Spending by category</h2>
          <p class="card-head__sub">Category breakdown for ${monthLabel(state.month)}</p>
        </div>
        <span class="chart-total">${money(total, { cents: false })}</span>
      </div>
      ${
        total
          ? `<div class="chart-donut">
              <div class="chart-box" style="--chart-h:184px">
                <canvas data-chart="category" aria-hidden="true"></canvas>
                <div class="chart-fallback" hidden>${icon('chart', 18)} Charts need a connection the first time.</div>
              </div>
              <div class="donut-center" aria-hidden="true">
                <span>spent</span>
                <strong>${money(total, { cents: false })}</strong>
              </div>
            </div>
            <ul class="chart-legend" aria-label="Spending by category">
              ${data
                .map(
                  (d) => `<li>
                    <span class="legend-dot tone--${d.tone}" aria-hidden="true"></span>
                    <span class="legend-label">${esc(d.label)}</span>
                    <span class="legend-value">${money(d.value, { cents: false })}</span>
                  </li>`
                )
                .join('')}
            </ul>`
          : `<div class="chart-empty">
              <span class="money-empty-icon" aria-hidden="true">${icon('chart', 20)}</span>
              <p>No expenses recorded for ${monthLabel(state.month)} yet.</p>
            </div>`
      }
    </section>`;
  }

  function chartCardTrend(trend) {
    const total = trend.values.reduce((s, v) => s + v, 0);
    return `<section class="card chart-card chart-card--wide">
      <div class="card-head">
        <div>
          <h2>Daily spending</h2>
          <p class="card-head__sub">Day-by-day expenses across ${monthLabel(state.month)}</p>
        </div>
        <span class="chart-total">${money(total, { cents: false })}</span>
      </div>
      ${
        total > 0
          ? `<div class="chart-box" data-loading style="--chart-h:184px">
              <canvas data-chart="trend" aria-hidden="true"></canvas>
              <div class="chart-fallback" hidden>${icon('chart', 18)} Charts need a connection the first time.</div>
            </div>
            ${trend.peak ? `<p class="chart-foot">Highest day: ${formatDate(trend.peak.date, 'medium')} · ${money(trend.peak.value)}</p>` : ''}`
          : `<div class="chart-empty">
              <span class="money-empty-icon" aria-hidden="true">${icon('calendar', 20)}</span>
              <p>Daily bars appear here once you log an expense this month.</p>
            </div>`
      }
    </section>`;
  }

  function budgetRows(overview) {
    return overview.rows.slice().sort((a, b) => categoryOrder(a.category) - categoryOrder(b.category));
  }

  function budgetCard(overview) {
    const rows = budgetRows(overview);
    const canAdd = EXPENSE_CATEGORIES.some((c) => !rows.some((r) => r.category === c.id));
    return `<section class="card budgets-card" aria-labelledby="budgets-title">
      <div class="card-head">
        <div>
          <h2 id="budgets-title">Monthly budgets</h2>
          <p class="card-head__sub">Category limits for ${monthLabel(state.month)}</p>
        </div>
        ${
          canAdd
            ? `<button class="btn btn--sm btn--secondary" type="button" data-action="add-budget">
                ${icon('plus', 14)} Set budget
              </button>`
            : '<span class="tiny muted">All categories set</span>'
        }
      </div>
      ${
        rows.length
          ? `<ul class="budget-list">
              ${rows
                .map((row) => {
                  const level = levelFor(row.percent);
                  const tone = toneFor(row.percent);
                  return `<li class="budget-row" data-category="${row.category}">
                    <div class="budget-row__top">
                      <span class="budget-cat">
                        <span class="legend-dot tone--${categoryMeta(row.category).tone}" aria-hidden="true"></span>
                        ${esc(row.label)}
                      </span>
                      <span class="budget-amount">${money(row.spent, { cents: false })} <span>of ${money(row.limit, { cents: false })}</span></span>
                    </div>
                    <div class="bar" role="progressbar" aria-label="${esc(row.label)} budget used"
                      aria-valuenow="${Math.min(999, row.percent)}" aria-valuemin="0" aria-valuemax="100">
                      <div class="bar__fill" data-level="${level === 'ok' ? '' : level}" style="--p:${Math.min(100, row.percent)}"></div>
                    </div>
                    <div class="budget-row__foot">
                      <span class="budget-row__left ${level === 'over' ? 'is-over' : ''}">${
                        row.remaining >= 0 ? `${money(row.remaining)} left` : `${money(Math.abs(row.remaining))} over`
                      }</span>
                      <span class="tag tag--${tone}">${row.percent > 999 ? '999%+' : `${row.percent}%`}</span>
                      <button class="icon-btn budget-edit" type="button" data-action="edit-budget"
                        data-category="${row.category}" aria-label="Edit ${esc(row.label)} budget">
                        ${icon('edit', 14)}
                      </button>
                    </div>
                  </li>`;
                })
                .join('')}
            </ul>`
          : `<div class="budgets-empty">
              <span class="money-empty-icon" aria-hidden="true">${icon('target', 20)}</span>
              <p>No category limits set for ${monthLabel(state.month)} yet.</p>
              <button class="btn btn--sm btn--secondary" type="button" data-action="add-budget">${icon('plus', 14)} Set first budget</button>
            </div>`
      }
    </section>`;
  }

  function budgetChartCard(overview) {
    const rows = budgetRows(overview);
    if (!rows.length) return '';
    return `<section class="card chart-card chart-card--rail">
      <div class="card-head">
        <div>
          <h2>Budget vs actual</h2>
          <p class="card-head__sub">Planned limit vs spent</p>
        </div>
        <div class="chart-key" aria-hidden="true">
          <span><i class="legend-dot tone--muted"></i>Budget</span>
          <span><i class="legend-dot tone--accent"></i>Spent</span>
        </div>
      </div>
      <div class="chart-box" data-loading style="--chart-h:${Math.max(190, rows.length * 30)}px">
        <canvas data-chart="budget" aria-hidden="true"></canvas>
        <div class="chart-fallback" hidden>${icon('chart', 18)} Charts need a connection the first time.</div>
      </div>
    </section>`;
  }

  function transactionRow(t) {
    const cat = categoryMeta(t.category);
    const income = t.type === 'income';
    return `<li class="tx-row" data-id="${t.id}" data-type="${t.type}">
      <span class="tx-icon tone--${cat.tone}" aria-hidden="true">${icon(cat.icon, 17)}</span>
      <div class="tx-body">
        <p class="tx-note">${esc(t.note || cat.label)}</p>
        <p class="tx-meta">${cat.label}${t.billId ? ' · Bill payment' : ''}</p>
      </div>
      <span class="tx-amount ${income ? 'is-income' : ''}">${income ? '+' : '−'}${money(t.amount)}</span>
      <details class="row-menu">
        <summary class="icon-btn tx-more" aria-label="More options for ${esc(t.note || cat.label)}">${icon('more', 17)}</summary>
        <div class="menu menu--right">
          <button type="button" data-action="edit-tx">${icon('edit', 15)} Edit</button>
          <button type="button" class="menu__danger" data-action="delete-tx">${icon('trash', 15)} Delete</button>
        </div>
      </details>
    </li>`;
  }

  function transactionGroups(overview) {
    const all = allTransactions(overview);
    const items = all.filter(
      (t) => state.filter === 'all' || t.type === state.filter
    );
    if (!items.length) {
      return `<div class="tx-empty">
        <span class="money-empty-icon" aria-hidden="true">${icon('receipt', 20)}</span>
        <p>${
          all.length
            ? `No ${state.filter === 'income' ? 'income' : 'expenses'} recorded in ${monthLabel(state.month)}.`
            : `No transactions recorded for ${monthLabel(state.month)} yet.`
        }</p>
        ${
          all.length
            ? ''
            : `<div class="tx-empty__actions">
                <button class="btn btn--sm btn--secondary" type="button" data-action="add-income">${icon('arrow-down', 14)} Add income</button>
                <button class="btn btn--sm btn--primary" type="button" data-action="add-expense">${icon('plus', 14)} Add expense</button>
              </div>`
        }
      </div>`;
    }
    const byDate = new Map();
    items.forEach((t) => {
      if (!byDate.has(t.date)) byDate.set(t.date, []);
      byDate.get(t.date).push(t);
    });
    return [...byDate.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([date, list]) => {
        const net = list.reduce((sum, t) => sum + (t.type === 'income' ? Number(t.amount) : -Number(t.amount)), 0);
        return `<div class="tx-day">
          <div class="tx-day__head">
            <h3>${date === todayISO() ? `Today · ${formatDate(date, 'medium')}` : formatDate(date, 'long-year')}</h3>
            <span class="tx-day__sum ${net > 0 ? 'is-income' : ''}">${net > 0 ? '+' : net < 0 ? '−' : ''}${money(Math.abs(net))}</span>
          </div>
          <ul class="tx-list">${list.map(transactionRow).join('')}</ul>
        </div>`;
      })
      .join('');
  }

  function transactionCard(overview) {
    const all = allTransactions(overview);
    const counts = {
      all: all.length,
      expense: all.filter((t) => t.type === 'expense').length,
      income: all.filter((t) => t.type === 'income').length,
    };
    return `<section class="card tx-card" data-tx-card aria-labelledby="tx-title">
      <div class="card-head tx-card__head">
        <div>
          <h2 id="tx-title">Transactions</h2>
          <p class="card-head__sub">All entries for ${monthLabel(state.month)}</p>
        </div>
        <div class="segmented" role="group" aria-label="Filter transactions">
          <button type="button" data-filter="all" aria-pressed="${state.filter === 'all'}">All <span class="seg-count">${counts.all}</span></button>
          <button type="button" data-filter="expense" aria-pressed="${state.filter === 'expense'}">Expenses <span class="seg-count">${counts.expense}</span></button>
          <button type="button" data-filter="income" aria-pressed="${state.filter === 'income'}">Income <span class="seg-count">${counts.income}</span></button>
        </div>
      </div>
      <div class="tx-groups">${transactionGroups(overview)}</div>
    </section>`;
  }

  function sideColumn(overview) {
    return `<aside class="money-side" aria-label="Monthly budgets">
      ${budgetCard(overview)}
      ${budgetChartCard(overview)}
    </aside>`;
  }

  function paint() {
    const overview = state.overview;
    if (!overview) return;
    const parts = monthParts(state.month);
    const hasBudgets = budgetRows(overview).length > 0;
    root.innerHTML = `<div class="page money-page">
      ${topBar(parts)}
      <div class="money-stack">
        ${overviewSplit(overview)}
        <div class="money-charts">
          ${chartCardCategory(overview, categoryData(overview))}
          ${chartCardTrend(trendData(overview))}
        </div>
        <div class="money-layout${hasBudgets ? '' : ' money-layout--equal'}">
          ${transactionCard(overview)}
          ${sideColumn(overview)}
        </div>
      </div>
    </div>`;
    root.querySelector('[data-action="next-month"]')?.toggleAttribute(
      'disabled',
      isCurrentMonth()
    );
  }

  function refreshTxCard() {
    const card = root.querySelector('[data-tx-card]');
    if (!card || !state.overview) return;
    card.outerHTML = transactionCard(state.overview);
  }

  function destroyCharts() {
    charts.forEach((chart) => {
      try {
        chart.destroy();
      } catch {
        /* already gone */
      }
    });
    charts = [];
  }

  async function drawCharts() {
    const overview = state.overview;
    if (!overview) return;
    const token = ++chartToken;
    destroyCharts();
    const period = state.month;
    try {
      await loadChartJS();
      if (token !== chartToken || state.month !== period || state.overview !== overview) return;
      root.querySelectorAll('.chart-box[data-loading]').forEach((el) => el.removeAttribute('data-loading'));
      const categoryCanvas = root.querySelector('[data-chart="category"]');
      const trendCanvas = root.querySelector('[data-chart="trend"]');
      const budgetCanvas = root.querySelector('[data-chart="budget"]');
      const theme = chartTheme();
      if (categoryCanvas) {
        const data = categoryData(overview).map((d) => ({ ...d, color: toneColor(d.tone, theme) }));
        charts.push(drawCategoryChart(categoryCanvas, data));
      }
      if (trendCanvas) {
        const trend = trendData(overview);
        charts.push(
          drawTrendChart(trendCanvas, {
            days: trend.labels,
            dates: trend.dates,
            values: trend.values,
            todayIndex: trend.todayIndex,
          })
        );
      }
      if (budgetCanvas) {
        charts.push(drawBudgetChart(budgetCanvas, budgetRows(overview)));
      }
    } catch {
      /* Charts are an enhancement. The numbers above and beside them stay. */
      root.querySelectorAll('.chart-box[data-loading]').forEach((el) => el.removeAttribute('data-loading'));
      root.querySelectorAll('.chart-fallback').forEach((el) => {
        el.hidden = false;
        el.previousElementSibling?.setAttribute('hidden', '');
      });
      root.querySelectorAll('.chart-donut .donut-center').forEach((el) => {
        el.hidden = true;
      });
    }
  }

  async function changeMonth(nextMonth) {
    if (nextMonth > CURRENT) return;
    if (nextMonth === state.month) return;
    closeMenus();
    state.month = nextMonth;
    state.filter = 'all';
    await loadMonth();
  }

  function closeMenus() {
    root.querySelectorAll('details[open]').forEach((d) => d.removeAttribute('open'));
  }

  function categoryOptions(type, selected) {
    const list = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    return list
      .map(
        (c) =>
          `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${c.label}</option>`
      )
      .join('');
  }

  function openTxEditor(tx = null, type = 'expense') {
    const isEdit = Boolean(tx);
    let kind = tx?.type || type;
    const sheet = openSheet({
      eyebrow: '',
      title: isEdit ? 'Edit entry' : kind === 'income' ? 'Add income' : 'Add expense',
      subtitle: isEdit
        ? 'Update amount, date, or category.'
        : 'Record an expense or deposit in your local ledger.',
      body: `<form id="tx-form" novalidate>
        <div class="segmented tx-type" role="group" aria-label="Transaction type">
          <button type="button" data-tx-type="expense" aria-pressed="${kind === 'expense'}">Expense</button>
          <button type="button" data-tx-type="income" aria-pressed="${kind === 'income'}">Income</button>
        </div>
        <div class="field-row" style="margin-top:14px">
          <div class="field">
            <label for="tx-amount">Amount</label>
            <div class="input-group">
              <input class="input" id="tx-amount" name="amount" type="number" inputmode="decimal"
                min="0.01" step="0.01" required value="${tx ? Number(tx.amount).toFixed(2) : ''}" placeholder="0.00">
              <span class="input-group__suffix">USD</span>
            </div>
          </div>
          <div class="field">
            <label for="tx-date">Date</label>
            <input class="input" id="tx-date" name="date" type="date" required value="${tx?.date || todayISO()}" max="${todayISO()}">
          </div>
        </div>
        <div class="field" style="margin-top:14px">
          <label for="tx-category">Category</label>
          <div class="select-wrap">
            <select class="select" id="tx-category" name="category">
              ${categoryOptions(kind, tx?.category)}
            </select>
            ${icon('chevron-down', 15)}
          </div>
        </div>
        <div class="field" style="margin-top:14px">
          <label for="tx-note">Note <span class="field__hint" style="font-weight:400">(optional)</span></label>
          <input class="input" id="tx-note" name="note" maxlength="90"
            value="${esc(tx?.note || '')}" placeholder="e.g. Coffee at the library" autocomplete="off">
        </div>
      </form>`,
      footer: `
        ${isEdit ? `<button class="btn btn--danger" type="button" data-delete>${icon('trash', 15)} Delete</button>` : ''}
        <button class="btn btn--ghost" type="button" data-cancel>Cancel</button>
        <button class="btn btn--primary" type="button" data-save>${isEdit ? 'Save changes' : 'Add entry'}</button>`,
      initialFocus: '#tx-amount',
    });

    const form = sheet.dialog.querySelector('#tx-form');
    const catSelect = sheet.dialog.querySelector('#tx-category');
    const typeButtons = [...sheet.dialog.querySelectorAll('[data-tx-type]')];

    const setType = (next) => {
      kind = next;
      typeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.txType === next)));
      catSelect.innerHTML = categoryOptions(next, null);
      const titleEl = sheet.dialog.querySelector('#sheet-title');
      if (titleEl) titleEl.textContent = next === 'income' ? 'Add income' : 'Add expense';
    };
    typeButtons.forEach((b) =>
      b.addEventListener('click', () => {
        if (!isEdit) setType(b.dataset.txType);
      })
    );
    if (isEdit) typeButtons.forEach((b) => b.toggleAttribute('disabled', true));

    sheet.dialog.querySelector('[data-cancel]').addEventListener('click', sheet.close);
    sheet.dialog.querySelector('[data-save]').addEventListener('click', () => form.requestSubmit());
    sheet.dialog.querySelector('[data-delete]')?.addEventListener('click', async () => {
      sheet.close();
      const ok = await confirmSheet({
        title: 'Delete this entry?',
        message: 'The amount comes out of this month’s totals. Nothing else changes.',
        confirmLabel: 'Delete entry',
      });
      if (!ok) return;
      await deleteTransaction(tx.id);
      toast('Entry removed');
      await loadMonth();
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const amount = Number(data.get('amount'));
      if (!Number.isFinite(amount) || amount <= 0) {
        toastError('Add an amount greater than zero');
        sheet.dialog.querySelector('#tx-amount').focus();
        return;
      }
      try {
        const saved = await saveTransaction({
          id: tx?.id,
          type: kind,
          category: String(data.get('category') || (kind === 'income' ? 'other-income' : 'other')),
          amount,
          date: String(data.get('date') || todayISO()),
          note: String(data.get('note') || '').trim(),
          billId: tx?.billId || null,
        });
        /* Back-dating an entry should not make it vanish from view. */
        const savedMonth = (saved.date || '').slice(0, 7);
        if (savedMonth && savedMonth !== state.month && savedMonth <= CURRENT) {
          state.month = savedMonth;
          state.filter = 'all';
        }
        sheet.close();
        toast(isEdit ? 'Entry updated' : kind === 'income' ? 'Income added' : 'Expense added');
        await loadMonth();
      } catch (err) {
        console.error(err);
        toastError('That entry could not be saved');
      }
    });
  }

  function openBudgetEditor(category = '') {
    const overview = state.overview;
    if (!overview) return;
    const existing = overview.rows.find((r) => r.category === category);
    const used = new Set(overview.rows.map((r) => r.category));
    const options = EXPENSE_CATEGORIES.filter((c) => !used.has(c.id) || c.id === category);
    if (!options.length) {
      toast('Every category already has a budget this month', { type: 'info' });
      return;
    }
    const chosen = category || options[0].id;
    const sheet = openSheet({
      eyebrow: '',
      title: existing ? `Edit ${existing.label} budget` : 'Set category budget',
      subtitle: `Monthly limit for ${monthLabel(state.month)}.`,
      body: `<form id="budget-form" novalidate>
        <div class="field">
          <label for="budget-category">Category</label>
          <div class="select-wrap">
            <select class="select" id="budget-category" name="category" ${existing ? 'disabled' : ''}>
              ${options
                .map(
                  (c) => `<option value="${c.id}" ${c.id === chosen ? 'selected' : ''}>${c.label}</option>`
                )
                .join('')}
            </select>
            ${icon('chevron-down', 15)}
          </div>
        </div>
        <div class="field" style="margin-top:14px">
          <label for="budget-limit">Monthly limit</label>
          <div class="input-group">
            <input class="input" id="budget-limit" name="limit" type="number" inputmode="decimal"
              min="1" step="1" required value="${existing ? Math.round(existing.limit) : ''}" placeholder="0">
            <span class="input-group__suffix">USD</span>
          </div>
          ${
            existing
              ? `<p class="field__hint">Spent so far: ${money(existing.spent)} · ${existing.percent}% of the current limit.</p>`
              : ''
          }
        </div>
      </form>`,
      footer: `
        ${existing ? `<button class="btn btn--danger" type="button" data-delete>${icon('trash', 15)} Remove</button>` : ''}
        <button class="btn btn--ghost" type="button" data-cancel>Cancel</button>
        <button class="btn btn--primary" type="button" data-save>${existing ? 'Save limit' : 'Set budget'}</button>`,
      initialFocus: '#budget-limit',
    });

    const form = sheet.dialog.querySelector('#budget-form');
    sheet.dialog.querySelector('[data-cancel]').addEventListener('click', sheet.close);
    sheet.dialog.querySelector('[data-save]').addEventListener('click', () => form.requestSubmit());
    sheet.dialog.querySelector('[data-delete]')?.addEventListener('click', async () => {
      sheet.close();
      const ok = await confirmSheet({
        title: 'Remove this budget?',
        message: `${existing.label} will stop tracking against a limit for ${monthLabel(state.month)}. Spending stays recorded.`,
        confirmLabel: 'Remove budget',
      });
      if (!ok) return;
      await deleteBudget(existing.id);
      toast('Budget removed');
      await loadMonth();
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const limit = Number(data.get('limit'));
      if (!Number.isFinite(limit) || limit <= 0) {
        toastError('Set a limit above zero');
        sheet.dialog.querySelector('#budget-limit').focus();
        return;
      }
      const cat = existing ? existing.category : String(data.get('category'));
      try {
        await saveBudget({ month: state.month, category: cat, limit });
        sheet.close();
        toast(existing ? 'Budget updated' : 'Budget set');
        await loadMonth();
      } catch (err) {
        console.error(err);
        toastError('That budget could not be saved');
      }
    });
  }

  async function onClick(event) {
    const filter = event.target.closest('[data-filter]');
    if (filter) {
      state.filter = filter.dataset.filter;
      refreshTxCard();
      return;
    }
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    if (!['add-expense', 'add-income'].includes(action)) closeMenus();

    if (action === 'prev-month') return changeMonth(shiftMonth(state.month, -1));
    if (action === 'next-month') return changeMonth(shiftMonth(state.month, 1));
    if (action === 'this-month') return changeMonth(CURRENT);
    if (action === 'add-expense') return openTxEditor(null, 'expense');
    if (action === 'add-income') return openTxEditor(null, 'income');
    if (action === 'add-budget') return openBudgetEditor();
    if (action === 'edit-budget') return openBudgetEditor(actionEl.dataset.category);

    const row = actionEl.closest('[data-id]');
    const tx = row && state.overview
      ? allTransactions(state.overview).find((t) => t.id === row.dataset.id)
      : null;
    if (!tx) return;
    if (action === 'edit-tx') openTxEditor(tx);
    else if (action === 'delete-tx') {
      const ok = await confirmSheet({
        title: 'Delete this entry?',
        message: 'The amount comes out of this month’s totals. Nothing else changes.',
        confirmLabel: 'Delete entry',
      });
      if (!ok) return;
      await deleteTransaction(tx.id);
      toast('Entry removed');
      await loadMonth();
    }
  }

  root.addEventListener('click', onClick);
  await loadMonth();

  return {
    destroy() {
      root.removeEventListener('click', onClick);
      unsubTheme?.();
      unsubTheme = null;
      loadToken += 1;
      chartToken += 1;
      destroyCharts();
    },
  };
}
