import { icon } from '../icons.js';
import { emptyState } from '../ui/widgets.js';
import { pip } from '../mascot.js';
import { toast } from '../ui/toast.js';
import { categoryMeta, priorityMeta } from '../constants.js';
import {
  esc,
  todayISO,
  addDays,
  formatDate,
  minutesLabel,
  money,
  timeFromMinutes,
  timeToMinutes,
} from '../ui/format.js';
import {
  getPlan,
  getOrCreatePlan,
  generatePlan,
  acceptPlan,
  rejectPlan,
  updatePlanBlocks,
  getProfile,
  getTasks,
  getBills,
  getCheckin,
} from '../api.js';
import { PLANNER_CONFIG } from '../planner.js';

const DEFAULT_WEIGHTS = { ...PLANNER_CONFIG.weights };

let rootEl = null;

const state = {
  date: todayISO(),
  plan: null,
  profile: {},
  tasks: [],
  bills: [],
  checkin: null,
  weights: { ...DEFAULT_WEIGHTS },
  loading: false,
  busy: false,
};

const clock24 = (mins) => {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

function prettyClock(value) {
  const label = timeFromMinutes(timeToMinutes(value));
  const match = label.match(/^(\d{1,2}:\d{2})(am|pm)$/);
  return match ? { time: match[1], suffix: match[2] } : { time: label, suffix: '' };
}

const statusMeta = {
  proposed: {
    label: 'Draft',
    tone: 'ochre',
    sub: 'Time-blocked around your deadlines and working hours — drag or reorder any block.',
  },
  accepted: {
    label: 'Accepted',
    tone: 'sage',
    sub: 'Accepted schedule for the day — move any block and times adjust automatically.',
  },
  rejected: {
    label: 'Set aside',
    tone: 'danger',
    sub: 'This draft was set aside. Generate a fresh schedule whenever you want one.',
  },
};

function taskFor(block) {
  return state.tasks.find((t) => t.id === block.taskId) || null;
}

function billFor(block) {
  return state.bills.find((b) => b.id === block.billId) || null;
}

/* ------------------------------------------------------------------ head */

function topBarMarkup() {
  const status = state.plan?.status;
  const meta = statusMeta[status] || {
    label: state.loading ? 'Loading' : 'No plan',
    tone: 'muted',
    sub: state.loading ? 'Building the day’s schedule…' : 'No schedule saved for this date yet.',
  };
  const lowMood = state.checkin && Number(state.checkin.mood) <= 2;
  const isToday = state.date === todayISO();
  const stepperLabel = isToday
    ? `Today · ${formatDate(state.date, 'short')}`
    : formatDate(state.date, 'medium');

  return `<div class="planner-topbar__meta">
      <div class="planner-topbar__title-row">
        <h2 class="planner-topbar__date">${formatDate(state.date, 'long-year')}</h2>
        <span class="tag tag--${meta.tone}" data-plan-status>${meta.label}</span>
        ${lowMood ? `<span class="tag tag--sage">${icon('leaf', 11)} Lighter pace</span>` : ''}
      </div>
      <p class="planner-topbar__sub" data-plan-sub>${meta.sub}</p>
    </div>
    <div class="planner-topbar__controls">
      ${isToday ? '' : '<button class="btn btn--soft btn--sm planner-today-btn" type="button" data-day-today>Today</button>'}
      <div class="planner-stepper" role="group" aria-label="Choose a day">
        <button class="planner-stepper__btn" type="button" data-day="-1" aria-label="Previous day" ${state.loading ? 'disabled' : ''}>
          ${icon('chevron-left', 16)}
        </button>
        <span class="planner-stepper__label">${stepperLabel}</span>
        <button class="planner-stepper__btn" type="button" data-day="1" aria-label="Next day" ${state.loading ? 'disabled' : ''}>
          ${icon('chevron-right', 16)}
        </button>
      </div>
    </div>`;
}

function ribbonMarkup() {
  if (state.loading) {
    return `<div class="skeleton planner-ribbon-skeleton" aria-hidden="true"></div>`;
  }
  if (!state.plan || state.plan.status === 'rejected') return '';
  const stats = state.plan.stats || {};
  const blocks = state.plan.blocks || [];
  const start = prettyClock(state.profile.workStart || '09:00');
  const end = prettyClock(state.profile.workEnd || '17:30');
  const taskMins = blocks.filter((b) => b.kind === 'task').reduce((s, b) => s + (Number(b.minutes) || 0), 0);
  const billMins = blocks.filter((b) => b.kind === 'bill').reduce((s, b) => s + (Number(b.minutes) || 0), 0);
  const breakMins = blocks.filter((b) => b.kind === 'break').reduce((s, b) => s + (Number(b.minutes) || 0), 0);
  const availMins = Math.max(Number(stats.availableMinutes) || 480, taskMins + billMins + breakMins, 1);
  const openMins = Math.max(0, availMins - taskMins - billMins - breakMins);
  const taskPct = (taskMins / availMins) * 100;
  const billPct = (billMins / availMins) * 100;
  const breakPct = (breakMins / availMins) * 100;
  const unplanned = stats.unplannedTaskIds?.length || 0;

  return `<section class="card planner-ribbon" aria-label="Day capacity and actions">
    <div class="planner-ribbon__head">
      <div class="planner-ribbon__summary">
        <strong class="planner-ribbon__focus">${minutesLabel(stats.focusMinutes || taskMins + billMins)} focused</strong>
        <span class="planner-ribbon__window">within ${start.time}${start.suffix} – ${end.time}${end.suffix} (${minutesLabel(availMins)} window)</span>
      </div>
      <div class="planner-ribbon__actions">
        <button class="btn btn--secondary btn--sm" type="button" data-regenerate ${state.busy ? 'disabled' : ''}>
          ${icon('refresh', 14)} Regenerate
        </button>
        ${
          state.plan.status === 'proposed'
            ? `<button class="btn btn--soft btn--sm" type="button" data-reject>Set aside</button>
               <button class="btn btn--primary btn--sm" type="button" data-accept>${icon('check', 15)} Accept plan</button>`
            : ''
        }
      </div>
    </div>
    <div class="planner-alloc-track" aria-hidden="true">
      ${taskMins ? `<span class="planner-alloc-seg planner-alloc-seg--task" style="width:${taskPct.toFixed(2)}%"></span>` : ''}
      ${billMins ? `<span class="planner-alloc-seg planner-alloc-seg--bill" style="width:${billPct.toFixed(2)}%"></span>` : ''}
      ${breakMins ? `<span class="planner-alloc-seg planner-alloc-seg--break" style="width:${breakPct.toFixed(2)}%"></span>` : ''}
    </div>
    <div class="planner-alloc-legend">
      <div class="planner-alloc-legend__items">
        <span><i class="legend-dot tone--accent"></i>Tasks <strong>${minutesLabel(taskMins)}</strong> (${stats.taskBlocks || 0})</span>
        ${stats.billBlocks ? `<span><i class="legend-dot tone--ochre"></i>Bills <strong>${minutesLabel(billMins)}</strong> (${stats.billBlocks})</span>` : ''}
        <span><i class="legend-dot tone--sage"></i>Breaks <strong>${minutesLabel(breakMins)}</strong> (${stats.breakBlocks || 0})</span>
        <span><i class="legend-dot tone--muted"></i>Open buffer <strong>${minutesLabel(openMins)}</strong></span>
      </div>
      ${unplanned ? `<span class="planner-alloc-queue">${unplanned} task${unplanned === 1 ? '' : 's'} queued</span>` : ''}
    </div>
  </section>`;
}

function cardBarMarkup() {
  const blocks = state.plan?.blocks || [];
  if (state.loading || !state.plan || state.plan.status === 'rejected' || !blocks.length) return '';
  const workCount = blocks.filter((b) => b.kind !== 'break').length;
  return `<div class="plan-card__bar">
    <div class="plan-card__bar-left">
      <h3 class="plan-card__heading">Schedule</h3>
      <span class="habits-pill">${workCount} block${workCount === 1 ? '' : 's'}</span>
    </div>
    <span class="plan-card__hint">${icon('grip', 14)} Drag or use arrows to reorder</span>
  </div>`;
}

/* ----------------------------------------------------------------- blocks */

function blockMarkup(block) {
  const start = prettyClock(block.startTime);
  const end = prettyClock(block.endTime);
  if (block.kind === 'break') {
    return `<li class="plan-block plan-block--break" data-kind="break">
      <span class="plan-block__time"><strong>${start.time}</strong><span>${start.suffix}</span></span>
      <span class="plan-block__rail"><span class="plan-block__dot">${icon('coffee', 13)}</span></span>
      <div class="plan-break-bar">
        <span class="plan-break-bar__title">${esc(block.title)}</span>
        <span class="plan-break-bar__dur">${minutesLabel(block.minutes)}</span>
      </div>
    </li>`;
  }

  const task = taskFor(block);
  const bill = billFor(block);
  const cat = task ? categoryMeta(task.category) : null;
  const pri = task ? priorityMeta(task.priority) : null;
  const subs = task?.subtasks || [];
  const doneSubs = subs.filter((s) => s.done).length;
  const glyph = bill ? 'receipt' : cat?.icon || 'tasks';
  const title = block.title;
  const hasScore = block.kind === 'task' && block.score != null && Number(block.score) > 0;
  const pct = (value) => `${Math.round((Number(value) || 0) * 100)}%`;

  return `<li class="plan-block" data-block="${esc(block.id)}" data-kind="${block.kind}" draggable="true">
    <span class="plan-block__time"><strong>${start.time}</strong><span>${start.suffix}</span></span>
    <span class="plan-block__rail"><span class="plan-block__dot tone--${bill ? 'ochre' : cat?.tone || 'accent'}">${icon(glyph, 14)}</span></span>
    <article class="plan-block__card">
      <div class="plan-block__top">
        <h3>${esc(title)}</h3>
        <span class="plan-block__dur">${start.time}${start.suffix} – ${end.time}${end.suffix} · ${minutesLabel(block.minutes)}</span>
      </div>
      <p class="plan-block__reason">${esc(block.reason)}</p>
      <div class="plan-block__bottom">
        <div class="plan-block__meta">
          <span class="tag tag--${bill ? 'ochre' : cat?.tone || 'accent'}">${esc(bill ? 'Bill' : cat?.label || 'Task')}</span>
          ${pri && pri.id === 'high' && !bill ? `<span class="status status--due">${icon('flag', 12)} High</span>` : ''}
          ${bill ? `<span class="status">${money(bill.amount)}</span>` : ''}
          ${hasScore ? `<span class="status plan-block__score" title="Priority score ${Number(block.score).toFixed(2)} — urgency ${pct(block.urgency)}, importance ${pct(block.importance)}, fit ${pct(block.effort)}">${icon('sparkles', 12)} ${Number(block.score).toFixed(2)}</span>` : ''}
          ${subs.length ? `<span class="status">${icon('tasks', 12)} ${doneSubs}/${subs.length} steps</span>` : ''}
        </div>
        <div class="plan-block__tools">
          <button class="icon-btn" type="button" data-block-up aria-label="Move ${esc(title)} earlier">${icon('chevron-up', 14)}</button>
          <button class="icon-btn" type="button" data-block-down aria-label="Move ${esc(title)} later">${icon('chevron-down', 14)}</button>
          ${block.taskId ? `<a class="plan-block__link" href="#/tasks">Task ${icon('arrow-up-right', 12)}</a>` : block.billId ? `<a class="plan-block__link" href="#/bills">Bill ${icon('arrow-up-right', 12)}</a>` : ''}
          <span class="plan-block__grip" aria-hidden="true">${icon('grip', 15)}</span>
        </div>
      </div>
    </article>
  </li>`;
}

function bodyMarkup() {
  if (state.loading) {
    return `<div class="plan-loading" aria-hidden="true">
      ${Array.from({ length: 5 }, () => '<div class="skeleton plan-skeleton"></div>').join('')}
    </div>`;
  }
  if (!state.plan) {
    return `<div class="plan-empty">
      ${pip({ mood: 'thinking', size: 78 })}
      <h3>No schedule for this day</h3>
      <p>${state.date === todayISO()
        ? 'Draft a schedule to place your highest-priority tasks and due bills into your working window.'
        : 'This day is still open. Switch back to today, or draft a schedule for this date.'}</p>
      <div class="plan-empty__actions">
        <button class="btn btn--primary" type="button" data-generate>${icon('sparkles', 16)} Draft schedule</button>
        ${state.date !== todayISO() ? `<button class="btn btn--secondary" type="button" data-day-today>Back to today</button>` : ''}
      </div>
    </div>`;
  }
  if (state.plan.status === 'rejected') {
    return `<div class="plan-empty">
      ${pip({ mood: 'sleepy', size: 78 })}
      <h3>Schedule set aside</h3>
      <p>No plan is locked for this day. Draft a new schedule whenever you want one.</p>
      <div class="plan-empty__actions">
        <button class="btn btn--primary" type="button" data-generate>${icon('sparkles', 16)} Draft new schedule</button>
        <a class="btn btn--secondary" href="#/tasks">Open tasks</a>
      </div>
    </div>`;
  }

  const blocks = state.plan.blocks || [];
  if (!blocks.length) {
    return emptyState({
      title: 'The hours are clear.',
      text: 'There is nothing urgent enough to place. Add a task, or leave the space open.',
      action: `<a class="btn btn--secondary" href="#/tasks">${icon('tasks', 16)} Open tasks</a>`,
    });
  }

  return `<ol class="plan-timeline" data-timeline aria-label="Plan timeline">
    ${blocks.map(blockMarkup).join('')}
  </ol>`;
}

/* ------------------------------------------------------------------- rail */

function weightRow(id, label, note, value) {
  return `<div class="weight-row">
    <div class="weight-row__top">
      <label for="weight-${id}">${label}</label>
      <output data-weight-out="${id}">${Math.round(value * 100)}%</output>
    </div>
    <input class="range" id="weight-${id}" type="range" min="0" max="100" step="5"
      value="${Math.round(value * 100)}" data-weight="${id}" />
    <span class="weight-row__hint">${note}</span>
  </div>`;
}

function railMarkup() {
  const stats = state.plan?.stats;
  const unplanned = (stats?.unplannedTaskIds || [])
    .map((id) => state.tasks.find((t) => t.id === id))
    .filter(Boolean);

  return `<section class="card planner-side-card planner-weights">
      <h2 class="planner-side__title">Priority weights</h2>
      <p class="planner-side__sub">Tune how tasks are ranked, then regenerate the schedule.</p>
      ${weightRow('urgency', 'Urgency', 'Deadline proximity and overdue items.', state.weights.urgency)}
      ${weightRow('importance', 'Importance', 'Your task priority level (High, Medium, Low).', state.weights.importance)}
      ${weightRow('effort', 'Effort', 'Favours shorter tasks when hours are tight.', state.weights.effort)}
      <div class="weight-actions">
        <button class="btn btn--secondary btn--sm" type="button" data-apply-weights ${state.busy ? 'disabled' : ''}>
          ${icon('refresh', 14)} Apply &amp; regenerate
        </button>
        <button class="btn btn--ghost btn--sm" type="button" data-weight-reset>Reset</button>
      </div>
    </section>

    <section class="card planner-side-card">
      <div class="planner-side__head">
        <h2 class="planner-side__title">Unscheduled tasks</h2>
        <span class="habits-pill">${unplanned.length}</span>
      </div>
      <p class="planner-side__sub">Open tasks outside today’s time window.</p>
      ${unplanned.length
        ? `<ul class="unplanned">${unplanned
            .slice(0, 6)
            .map(
              (t) => `<li>
                <span>${esc(t.title)}</span>
                <small>${minutesLabel(t.estimate)}</small>
              </li>`
            )
            .join('')}</ul>
          ${unplanned.length > 6 ? `<p class="planner-side__more">+ ${unplanned.length - 6} more on task list</p>` : ''}
          <div class="planner-side__foot">
            <a class="review-side__link" href="#/tasks">Open all tasks ${icon('arrow-right', 14)}</a>
          </div>`
        : `<p class="planner-side__empty">${state.plan ? 'Every open task within reach fits into today’s window.' : 'Generate a schedule to see which tasks fit today.'}</p>`}
    </section>`;
}

/* ------------------------------------------------------------------ paint */

function paint() {
  const root = rootEl;
  if (!root?.isConnected || !root.querySelector('.planner-page')) return;
  root.querySelector('[data-planner-top]').innerHTML = topBarMarkup();
  root.querySelector('[data-planner-ribbon]').innerHTML = ribbonMarkup();
  root.querySelector('[data-plan-bar]').innerHTML = cardBarMarkup();
  root.querySelector('[data-plan-body]').innerHTML = bodyMarkup();
  root.querySelector('[data-planner-rail]').innerHTML = railMarkup();
}

async function loadDay(date, { generate = false } = {}) {
  state.date = date;
  state.loading = true;
  state.plan = null;
  paint();
  try {
    const [profile, tasks, bills, checkin] = await Promise.all([
      getProfile(),
      getTasks({ includeDone: false }),
      getBills(),
      getCheckin(date),
    ]);
    state.profile = profile || {};
    state.tasks = tasks;
    state.bills = bills;
    state.checkin = checkin;
    if (profile?.plannerWeights) {
      state.weights = {
        urgency: Number(profile.plannerWeights.urgency ?? DEFAULT_WEIGHTS.urgency),
        importance: Number(profile.plannerWeights.importance ?? DEFAULT_WEIGHTS.importance),
        effort: Number(profile.plannerWeights.effort ?? DEFAULT_WEIGHTS.effort),
      };
    }
    const plan =
      generate || date === todayISO() ? await getOrCreatePlan(date) : await getPlan(date);
    state.plan = plan || null;
  } catch (err) {
    console.error(err);
    toast('Could not read the day. Try again.', { type: 'error' });
    state.plan = null;
  } finally {
    state.loading = false;
    paint();
  }
}

async function regenerate(weights = null) {
  state.busy = true;
  paint();
  try {
    const plan = await generatePlan(state.date, { weights: weights || state.weights });
    state.plan = plan;
    state.tasks = await getTasks({ includeDone: false });
    toast('A fresh plan. Same day, new shape.', { type: 'success' });
  } catch (err) {
    console.error(err);
    toast('The plan would not draw. Try once more.', { type: 'error' });
  } finally {
    state.busy = false;
    paint();
  }
}

function reflow(blocks) {
  if (!blocks.length) return blocks;
  let cursor = timeToMinutes(blocks[0].startTime || state.profile.workStart || '09:00');
  return blocks.map((block) => {
    const minutes =
      Number(block.minutes) ||
      Math.max(5, timeToMinutes(block.endTime) - timeToMinutes(block.startTime));
    const start = cursor;
    const end = start + minutes;
    cursor = end;
    const startTime = clock24(start);
    const endTime = clock24(end);
    return {
      ...block,
      minutes,
      startTime,
      endTime,
      start: `${state.date}T${startTime}`,
      end: `${state.date}T${endTime}`,
    };
  });
}

async function reorderPlan(sourceId, targetId) {
  if (!state.plan || sourceId === targetId) return;
  const blocks = state.plan.blocks.slice();
  const from = blocks.findIndex((b) => b.id === sourceId);
  const to = blocks.findIndex((b) => b.id === targetId);
  if (from < 0 || to < 0) return;
  const [moved] = blocks.splice(from, 1);
  const targetNow = blocks.findIndex((b) => b.id === targetId);
  blocks.splice(from < to ? targetNow + 1 : targetNow, 0, moved);
  const next = reflow(blocks);
  try {
    state.plan = await updatePlanBlocks(state.date, next);
    paint();
    toast('Moved. The times shifted to follow.', { type: 'info' });
  } catch (err) {
    console.error(err);
    toast('Could not move that block.', { type: 'error' });
  }
}

function stepBlock(blockId, direction) {
  if (!state.plan) return;
  const work = state.plan.blocks.filter((b) => b.kind !== 'break');
  const index = work.findIndex((b) => b.id === blockId);
  const neighbor = work[index + direction];
  if (!neighbor) return;
  reorderPlan(blockId, neighbor.id);
}

/* -------------------------------------------------------------------- page */

export default async function planner(root) {
  rootEl = root;
  root.innerHTML = `
    <section class="page planner-page">
      <h1 class="sr-only">Daily planner</h1>
      <header class="planner-topbar" data-planner-top></header>
      <div class="planner-stack">
        <div data-planner-ribbon></div>
        <div class="planner-layout">
          <section class="card plan-card" aria-label="Daily schedule">
            <div data-plan-bar></div>
            <div class="plan-body" data-plan-body>
              <div class="plan-loading" aria-hidden="true">
                ${Array.from({ length: 5 }, () => '<div class="skeleton plan-skeleton"></div>').join('')}
              </div>
            </div>
          </section>
          <aside class="planner-rail" data-planner-rail aria-label="Planner controls"></aside>
        </div>
      </div>
    </section>
  `;

  await loadDay(todayISO());

  root.addEventListener('click', async (e) => {
    if (e.target.closest('[data-day-today]')) {
      e.preventDefault();
      loadDay(todayISO());
      return;
    }

    const dayBtn = e.target.closest('[data-day]');
    if (dayBtn) {
      dayBtn.disabled = true;
      await loadDay(addDays(state.date, Number(dayBtn.dataset.day)));
      return;
    }

    if (e.target.closest('[data-generate]')) {
      regenerate();
      return;
    }

    if (e.target.closest('[data-regenerate]')) {
      regenerate();
      return;
    }

    if (e.target.closest('[data-apply-weights]')) {
      const weights = { ...state.weights };
      regenerate(weights);
      return;
    }

    if (e.target.closest('[data-weight-reset]')) {
      state.weights = { ...DEFAULT_WEIGHTS };
      paint();
      toast('Weights reset to Puffy’s defaults.', { type: 'info' });
      return;
    }

    if (e.target.closest('[data-accept]')) {
      if (!state.plan) return;
      try {
        state.plan = await acceptPlan(state.date, state.plan.blocks);
        paint();
        toast('Plan accepted. The day has a shape.', { type: 'success' });
      } catch (err) {
        console.error(err);
        toast('Could not accept the plan.', { type: 'error' });
      }
      return;
    }

    if (e.target.closest('[data-reject]')) {
      if (!state.plan) return;
      try {
        state.plan = await rejectPlan(state.date);
        paint();
        toast('Set aside. No plan is a valid plan.', { type: 'info' });
      } catch (err) {
        console.error(err);
        toast('Could not set the plan aside.', { type: 'error' });
      }
      return;
    }

    const up = e.target.closest('[data-block-up]');
    if (up) {
      const host = up.closest('.plan-block');
      stepBlock(host.dataset.block, -1);
      return;
    }
    const down = e.target.closest('[data-block-down]');
    if (down) {
      const host = down.closest('.plan-block');
      stepBlock(host.dataset.block, 1);
    }
  });

  root.addEventListener('input', (e) => {
    const range = e.target.closest('[data-weight]');
    if (!range) return;
    const key = range.dataset.weight;
    const value = Number(range.value) / 100;
    state.weights = { ...state.weights, [key]: value };
    const out = root.querySelector(`[data-weight-out="${key}"]`);
    if (out) out.textContent = `${range.value}%`;
  });

  /* ---- drag reorder ------------------------------------------------------ */
  let dragId = null;
  const timelineHost = root.querySelector('[data-plan-body]');
  timelineHost.addEventListener('dragstart', (e) => {
    const block = e.target.closest('.plan-block[data-block]');
    if (!block) return;
    dragId = block.dataset.block;
    block.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
  });
  timelineHost.addEventListener('dragover', (e) => {
    if (!dragId) return;
    const block = e.target.closest('.plan-block[data-block]');
    if (!block || block.dataset.block === dragId) return;
    e.preventDefault();
    timelineHost.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
    block.classList.add('is-drop-target');
  });
  timelineHost.addEventListener('drop', (e) => {
    if (!dragId) return;
    const block = e.target.closest('.plan-block[data-block]');
    e.preventDefault();
    timelineHost.querySelectorAll('.is-dragging, .is-drop-target').forEach((el) => {
      el.classList.remove('is-dragging', 'is-drop-target');
    });
    const source = dragId;
    dragId = null;
    if (block) reorderPlan(source, block.dataset.block);
  });
  timelineHost.addEventListener('dragend', () => {
    dragId = null;
    timelineHost.querySelectorAll('.is-dragging, .is-drop-target').forEach((el) => {
      el.classList.remove('is-dragging', 'is-drop-target');
    });
  });

  return {};
}
