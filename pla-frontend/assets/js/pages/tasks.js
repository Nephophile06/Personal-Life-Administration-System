import { icon } from '../icons.js';
import { bar, emptyState } from '../ui/widgets.js';
import { emptyTasks } from '../illustrations.js';
import { openSheet, confirmSheet } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import {
  TASK_CATEGORIES,
  PRIORITIES,
  categoryMeta,
  priorityMeta,
} from '../constants.js';
import {
  esc,
  todayISO,
  addDays,
  diffDays,
  relativeDue,
  relativeTime,
  minutesLabel,
  formatDate,
  timeToMinutes,
} from '../ui/format.js';
import {
  getTasks,
  getProfile,
  saveTask,
  deleteTask,
  toggleTask,
  reorderTasks,
} from '../api.js';
import { scoreTask } from '../planner.js';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'today', label: 'Due today' },
  { id: 'done', label: 'Completed' },
];

const SORTS = [
  { id: 'puffy', label: 'Priority score' },
  { id: 'manual', label: 'My order' },
  { id: 'due', label: 'Deadline' },
  { id: 'priority', label: 'Priority' },
  { id: 'estimate', label: 'Quickest' },
];

const state = {
  tasks: [],
  filter: 'all',
  category: 'all',
  sort: 'manual',
  availableMinutes: 480,
  expanded: new Set(),
  dragging: null,
  pressedAt: 0,
};

let rootEl = null;
let listHost = null;
let swipe = null;

const today = () => todayISO();

const decorate = (task, ref = today()) => {
  const rel = relativeDue(task.due, ref);
  const scored = scoreTask(
    { ...task, due: task.due || null },
    { date: ref, availableMinutes: state.availableMinutes }
  );
  return {
    ...task,
    rel,
    cat: categoryMeta(task.category),
    pri: priorityMeta(task.priority),
    subs: task.subtasks || [],
    doneSubs: (task.subtasks || []).filter((s) => s.done).length,
    overdue: !task.done && Boolean(task.due) && diffDays(ref, task.due) < 0,
    dueToday: !task.done && task.due === ref,
    score: scored.score,
    urgency: scored.urgency,
    importance: scored.importance,
    effort: scored.effort,
  };
};

/* ------------------------------------------------------------------ stats */

function stats(tasks = state.tasks.map((t) => decorate(t))) {
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  return {
    open: tasks.filter((t) => !t.done).length,
    overdue: tasks.filter((t) => t.overdue).length,
    dueToday: tasks.filter((t) => t.dueToday).length,
    doneTotal: tasks.filter((t) => t.done).length,
    doneWeek: tasks.filter(
      (t) => t.done && t.completedAt && new Date(t.completedAt) >= weekAgo
    ).length,
    doneToday: tasks.filter((t) => t.done && (t.completedAt || '').startsWith(today())).length,
    openMinutes: tasks
      .filter((t) => !t.done)
      .reduce((sum, t) => sum + (Number(t.estimate) || 30), 0),
  };
}

/* ------------------------------------------------------------------ markup */

function filtersMarkup() {
  return `<div class="task-tabs" role="group" aria-label="Filter tasks">
    ${FILTERS.map(
      (f) => `<button type="button" class="task-tab" data-filter="${f.id}" aria-pressed="${f.id === state.filter}">
        <span class="task-tab__label">${f.label}</span>
        <span class="task-tab__count" data-count="${f.id}">0</span>
      </button>`
    ).join('')}
  </div>`;
}

function catsMarkup(decorated = state.tasks.map((t) => decorate(t))) {
  let pool = decorated.filter((t) => !t.done);
  if (state.filter === 'overdue') {
    pool = decorated.filter((t) => t.overdue);
  } else if (state.filter === 'today') {
    pool = decorated.filter((t) => t.dueToday);
  } else if (state.filter === 'done') {
    pool = decorated.filter((t) => t.done);
  }

  const counts = {};
  pool.forEach((t) => {
    counts[t.category] = (counts[t.category] || 0) + 1;
  });
  const allCount = pool.length;

  return `<div class="tasks-areas__head">
    <span class="tasks-areas__title">Areas</span>
    ${
      state.category !== 'all'
        ? `<button type="button" class="tasks-areas__clear" data-cat="all">Reset</button>`
        : ''
    }
  </div>
  <div class="tasks-areas__list" role="group" aria-label="Task areas">
    <button type="button" class="area-label" data-cat="all" aria-pressed="${state.category === 'all'}">
      <span class="area-label__name">All areas</span>
      <span class="area-label__count${allCount === 0 ? ' is-zero' : ''}">${allCount}</span>
    </button>
    ${TASK_CATEGORIES.map((c) => {
      const n = counts[c.id] || 0;
      return `<button type="button" class="area-label" data-cat="${c.id}" aria-pressed="${state.category === c.id}">
        <span class="area-label__name">${c.label}</span>
        <span class="area-label__count${n === 0 ? ' is-zero' : ''}">${n}</span>
      </button>`;
    }).join('')}
  </div>`;
}

function taskRowMarkup(task, index, length) {
  const expanded = state.expanded.has(task.id);
  const history = task.history || [];
  const hasDetail = !task.done || Boolean(task.notes) || task.subs.length > 0 || history.length > 0;
  const canDrag = state.sort === 'manual' && !task.done;
  const subLine = task.subs.length
    ? `${task.doneSubs}/${task.subs.length} steps`
    : '';
  const pctOf = (value) => `${Math.round((Number(value) || 0) * 100)}%`;
  const dueLabel = !task.due
    ? 'No deadline'
    : task.rel.tone === 'later'
      ? `Due ${formatDate(task.due, 'medium')}`
      : `${task.rel.label} · ${formatDate(task.due, 'medium')}`;

  return `<li class="task-row ${task.done ? 'is-done' : ''} ${task.overdue ? 'is-overdue' : ''}"
      data-id="${task.id}" ${canDrag ? 'draggable="true"' : ''}>
    <span class="task-grip" ${canDrag ? '' : 'hidden'} aria-hidden="true">${icon('grip', 16)}</span>
    <button class="task-check" type="button" role="checkbox" aria-checked="${task.done}"
      data-check aria-label="${task.done ? 'Mark not done' : 'Mark done'}: ${esc(task.title)}">
      ${task.done ? icon('check', 13) : ''}
    </button>
    <div class="task-body">
      <div class="task-main-line">
        <div class="task-title-wrap">
          <button type="button" class="task-title" data-edit>${esc(task.title)}</button>
          ${task.priority === 'high' && !task.done ? `<span class="task-flag">${icon('flag', 12)} High</span>` : ''}
        </div>
        <div class="task-meta">
          <span class="task-due" data-tone="${task.due ? task.rel.tone : 'none'}">${icon('calendar', 13)} ${dueLabel}</span>
          <span class="task-est">${icon('clock', 13)} ${minutesLabel(task.estimate)}</span>
          ${task.done && task.completedAt ? `<span class="task-done-at">Done ${relativeDone(task.completedAt)}</span>` : ''}
        </div>
      </div>
      ${hasDetail ? `<button type="button" class="task-expand" data-expand aria-expanded="${expanded}">
        ${icon(expanded ? 'chevron-up' : 'chevron-down', 13)}
        ${subLine || 'Details'}
        ${task.notes && task.subs.length ? '<span class="task-expand__dot" aria-hidden="true">·</span> note' : ''}
      </button>` : ''}
      <div class="task-extra" ${expanded ? '' : 'hidden'}>
        ${task.notes ? `<p class="task-notes">${esc(task.notes)}</p>` : ''}
        ${task.subs.length ? `<ul class="subtasks">${task.subs
          .map(
            (s) => `<li>
              <button type="button" class="subtask-check" data-subtask="${s.id}" aria-pressed="${s.done}" aria-label="${s.done ? 'Uncheck' : 'Check'} ${esc(s.title)}">
                ${icon(s.done ? 'check' : 'plus', 11)}
              </button>
              <span class="${s.done ? 'is-done' : ''}">${esc(s.title)}</span>
            </li>`
          )
          .join('')}</ul>` : ''}
        ${
          task.done
            ? ''
            : `<div class="task-score-panel">
                <div class="task-score-panel__head">
                  <span class="task-score-panel__value">${task.score.toFixed(2)}</span>
                  <span>
                    <strong>Priority score</strong>
                    <small>Ranked by deadline urgency, priority, and duration fit.</small>
                  </span>
                </div>
                <div class="task-score-grid">
                  <span class="task-score-grid__label">Urgency</span>
                  ${bar(task.urgency * 100, { thin: true, label: 'Urgency' })}
                  <strong>${pctOf(task.urgency)}</strong>
                  <span class="task-score-grid__label">Importance</span>
                  ${bar(task.importance * 100, { thin: true, label: 'Importance' })}
                  <strong>${pctOf(task.importance)}</strong>
                  <span class="task-score-grid__label">Time fit</span>
                  ${bar(task.effort * 100, { thin: true, label: 'Time fit' })}
                  <strong>${pctOf(task.effort)}</strong>
                </div>
              </div>`
        }
        ${
          history.length
            ? `<div class="task-history">
                <span class="task-history__head">${icon('clock', 12)} Activity</span>
                <ul>
                  ${history
                    .slice(0, 4)
                    .map(
                      (entry) => `<li>
                        <span>${esc(entry.text || entry.type || 'Updated')}</span>
                        <time datetime="${esc(entry.ts || '')}">${entry.ts ? relativeTime(entry.ts) : ''}</time>
                      </li>`
                    )
                    .join('')}
                </ul>
                ${history.length > 4 ? `<p class="tiny muted">+ ${history.length - 4} earlier change${history.length - 4 === 1 ? '' : 's'}</p>` : ''}
              </div>`
            : ''
        }
        <button type="button" class="btn btn--secondary task-edit-btn" data-edit>${icon('edit', 14)} Edit task</button>
      </div>
    </div>
    <details class="row-menu">
      <summary class="icon-btn task-more" aria-label="Actions for ${esc(task.title)}">${icon('more', 18)}</summary>
      <div class="menu menu--right">
        <button type="button" data-act="edit">${icon('edit', 15)} Edit</button>
        <button type="button" data-act="up" ${index === 0 ? 'disabled' : ''}>${icon('chevron-up', 15)} Move up</button>
        <button type="button" data-act="down" ${index === length - 1 ? 'disabled' : ''}>${icon('chevron-down', 15)} Move down</button>
        <hr />
        <button type="button" class="menu__danger" data-act="delete">${icon('trash', 15)} Delete</button>
      </div>
    </details>
  </li>`;
}

function relativeDone(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'recently';
  const days = diffDays(today(), iso.slice(0, 10));
  if (days === 0) return 'today';
  if (days === -1) return 'yesterday';
  if (days > -7) return `${-days} days ago`;
  return formatDate(iso.slice(0, 10), 'medium');
}

function visibleTasks(decorated = state.tasks.map((t) => decorate(t))) {
  let list = decorated.slice();
  if (state.category !== 'all') list = list.filter((t) => t.category === state.category);

  if (state.filter === 'today') list = list.filter((t) => t.dueToday);
  else if (state.filter === 'overdue') list = list.filter((t) => t.overdue);
  else if (state.filter === 'done') list = list.filter((t) => t.done);

  const cmp = {
    puffy: (a, b) =>
      b.score - a.score ||
      (a.due || '9999').localeCompare(b.due || '9999') ||
      (a.order ?? 0) - (b.order ?? 0),
    due: (a, b) => (a.due || '9999').localeCompare(b.due || '9999'),
    priority: (a, b) => b.pri.rank - a.pri.rank || (a.due || '9999').localeCompare(b.due || '9999'),
    estimate: (a, b) => (a.estimate || 0) - (b.estimate || 0),
    manual: (a, b) => (a.order ?? 0) - (b.order ?? 0),
  }[state.sort];

  list.sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return cmp(a, b);
  });
  return list;
}

function groupFor(filtered) {
  if (state.filter !== 'all') {
    const title = FILTERS.find((f) => f.id === state.filter)?.label || 'Tasks';
    return [{ id: state.filter, title, items: filtered, fold: false }];
  }
  const work = filtered.filter((t) => !t.done);
  const done = filtered.filter((t) => t.done);
  if (state.sort === 'puffy') {
    return [
      { id: 'puffy', title: 'Ranked by priority score', items: work },
      { id: 'done', title: 'Completed', items: done, fold: true },
    ].filter((g) => g.items.length);
  }
  return [
    { id: 'overdue', title: 'Overdue', items: work.filter((t) => t.overdue), urgent: true },
    { id: 'today', title: 'Due today', items: work.filter((t) => t.dueToday) },
    { id: 'week', title: 'Next 7 days', items: work.filter((t) => t.due && diffDays(today(), t.due) > 0 && diffDays(today(), t.due) <= 7) },
    { id: 'later', title: 'Upcoming later', items: work.filter((t) => t.due && diffDays(today(), t.due) > 7) },
    { id: 'someday', title: 'No deadline', items: work.filter((t) => !t.due) },
    { id: 'done', title: 'Completed', items: done, fold: true },
  ].filter((g) => g.items.length);
}

function listMarkup() {
  if (!state.tasks.length) {
    return emptyState({
      illustration: emptyTasks(),
      title: 'No tasks yet',
      text: 'Add your first task above or use New task for deadlines and subtasks.',
      action: `<button class="btn btn--primary" type="button" data-new>${icon('plus', 16)} New task</button>`,
    });
  }

  const decorated = state.tasks.map((t) => decorate(t));
  const filtered = visibleTasks(decorated);
  if (!filtered.length) {
    const copy = {
      today: 'Nothing due today.',
      overdue: 'No overdue tasks — everything is on schedule.',
      done: 'No completed tasks yet.',
      all: 'No tasks match the selected filters.',
    }[state.filter];
    return emptyState({
      illustration: emptyTasks(),
      title: 'No matching tasks',
      text: copy,
      action: `<button class="btn btn--secondary" type="button" data-reset-filters>Reset filters</button>`,
    });
  }

  const groups = groupFor(filtered);
  return groups
    .map((group) => {
      const estTotal = group.items.reduce((sum, t) => sum + (Number(t.estimate) || 0), 0);
      const rightNote = group.fold ? 'Completed items' : `${minutesLabel(estTotal)} est.`;
      const rows = group.items
        .map((task, i) => taskRowMarkup(task, i, group.items.length))
        .join('');
      if (group.fold) {
        return `<details class="task-group task-group--done">
          <summary class="task-group__head">
            ${icon('chevron-right', 14)}
            <h2>${group.title}</h2>
            <span class="task-group__count">${group.items.length}</span>
            <span class="task-group__note">${rightNote}</span>
          </summary>
          <ul class="task-list">${rows}</ul>
        </details>`;
      }
      return `<section class="task-group ${group.urgent ? 'task-group--urgent' : ''}">
        <div class="task-group__head">
          <h2>${group.title}</h2>
          <span class="task-group__count">${group.items.length}</span>
          <span class="task-group__note">${rightNote}</span>
        </div>
        <ul class="task-list">${rows}</ul>
      </section>`;
    })
    .join('');
}

function paint() {
  if (!rootEl) return;
  const decorated = state.tasks.map((t) => decorate(t));
  const scoped = state.category === 'all'
    ? decorated
    : decorated.filter((t) => t.category === state.category);
  const s = stats(scoped);
  const counts = {
    all: scoped.length,
    overdue: s.overdue,
    today: s.dueToday,
    done: s.doneTotal,
  };
  const workloadEl = rootEl.querySelector('[data-workload]');
  if (workloadEl) {
    const areaPrefix =
      state.category !== 'all' ? `${categoryMeta(state.category).label} · ` : '';
    workloadEl.textContent = s.open
      ? `${areaPrefix}${s.open} open · ${minutesLabel(s.openMinutes)}`
      : `${areaPrefix}All tasks cleared`;
  }
  rootEl.querySelectorAll('[data-count]').forEach((el) => {
    const id = el.dataset.count;
    el.textContent = counts[id] ?? 0;
    if (id === 'overdue') el.classList.toggle('is-alert', s.overdue > 0);
  });
  rootEl.querySelectorAll('.task-tab[data-filter]').forEach((el) => {
    el.setAttribute('aria-pressed', el.dataset.filter === state.filter);
  });
  rootEl.querySelector('[data-cats]').innerHTML = catsMarkup(decorated);
  rootEl.querySelector('[data-list]').innerHTML = listMarkup();
  const quickInput = rootEl.querySelector('[data-quick-add] input');
  const quickCat = rootEl.querySelector('[data-quick-cat]');
  if (quickCat && state.category !== 'all' && !quickInput?.value.trim()) {
    quickCat.value = state.category;
  }
}

async function reload() {
  state.tasks = await getTasks();
  paint();
}

/* ------------------------------------------------------------------ editor */

function openEditor(task = null) {
  const editing = Boolean(task);
  const subs = (task?.subtasks || []).map((s) => ({ ...s }));
  let priority = task?.priority || 'medium';

  const subRow = (item = {}) => `<div class="sub-edit" data-done="${Boolean(item.done)}">
    <span class="sub-edit__dot" aria-hidden="true"></span>
    <input class="input" type="text" value="${esc(item.title || '')}" placeholder="One small step" aria-label="Subtask" />
    <button type="button" class="icon-btn" data-sub-remove aria-label="Remove subtask">${icon('close', 14)}</button>
  </div>`;

  const sheet = openSheet({
    eyebrow: '',
    title: editing ? 'Edit task' : 'New task',
    subtitle: editing
      ? 'Update details, deadline, or steps.'
      : 'Add a title and optional deadline, area, or steps.',
    body: `
      <form class="task-form" data-task-form novalidate>
        <div class="field">
          <label for="task-title">Task</label>
          <input class="input" id="task-title" name="title" type="text" required autocomplete="off"
            placeholder="e.g. Email the landlord" value="${esc(task?.title || '')}" />
          <p class="field__error" data-error hidden></p>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="task-category">Area</label>
            <div class="select-wrap">
              <select class="select" id="task-category" name="category">
                ${TASK_CATEGORIES.map(
                  (c) => `<option value="${c.id}" ${task?.category === c.id ? 'selected' : ''}>${c.label}</option>`
                ).join('')}
              </select>
              ${icon('chevron-down', 15)}
            </div>
          </div>
          <div class="field">
            <label for="task-due">Deadline</label>
            <input class="input" id="task-due" name="due" type="date" value="${task?.due || ''}" />
          </div>
        </div>
        <div class="quick-row" data-due-quick-row>
          <button type="button" class="chip" data-due-quick="${today()}">Today</button>
          <button type="button" class="chip" data-due-quick="${addDays(today(), 1)}">Tomorrow</button>
          <button type="button" class="chip" data-due-quick="${addDays(today(), 7)}">In a week</button>
          <button type="button" class="chip" data-due-quick="">No date</button>
        </div>
        <div class="field">
          <span class="field__label" id="priority-label">Priority</span>
          <div class="priority-pick" data-priority-pick role="group" aria-labelledby="priority-label">
            ${PRIORITIES.map(
              (p) => `<button type="button" class="chip" data-priority="${p.id}" aria-pressed="${p.id === priority}">
                <span class="pill-dot" data-tone="${p.id}" aria-hidden="true"></span>${p.label}
              </button>`
            ).join('')}
          </div>
          <p class="field__hint">Higher priority ranks earlier in the daily planner.</p>
        </div>
        <div class="field">
          <label for="task-estimate">How long?</label>
          <div class="input-group">
            <input class="input" id="task-estimate" name="estimate" type="number" inputmode="numeric"
              min="5" max="480" step="5" value="${Number(task?.estimate) || 30}" />
            <span class="input-group__suffix">minutes</span>
          </div>
          <div class="quick-row">
            ${[15, 30, 45, 60, 90].map(
              (m) => `<button type="button" class="chip" data-est="${m}">${minutesLabel(m)}</button>`
            ).join('')}
          </div>
        </div>
        <div class="field">
          <label for="task-notes">Notes <span class="muted">(optional)</span></label>
          <textarea class="textarea" id="task-notes" name="notes" rows="3"
            placeholder="Context, links, the thing you will forget…">${esc(task?.notes || '')}</textarea>
        </div>
        <div class="field">
          <span class="field__label">Small steps <span class="muted">(optional)</span></span>
          <div class="sub-edit-list" data-subs>${subs.map(subRow).join('')}</div>
          <button type="button" class="linkish" data-add-sub>${icon('plus', 14)} Add a step</button>
        </div>
      </form>
    `,
    footer: `
      ${editing ? `<button class="btn btn--danger" type="button" data-delete>${icon('trash', 15)} Delete</button>` : ''}
      <span class="grow"></span>
      <button class="btn btn--ghost" type="button" data-cancel>Cancel</button>
      <button class="btn btn--primary" type="button" data-save>${editing ? 'Save changes' : 'Add task'}</button>
    `,
  });

  const form = sheet.body.querySelector('[data-task-form]');
  const titleInput = form.querySelector('[name="title"]');
  const dueInput = form.querySelector('[name="due"]');
  const estimateInput = form.querySelector('[name="estimate"]');
  const error = form.querySelector('[data-error]');
  const subsHost = form.querySelector('[data-subs]');

  // The submit button lives in the footer, outside the form.
  const saveBtn = sheet.footer.querySelector('[data-save]');
  saveBtn.addEventListener('click', () => form.requestSubmit());

  sheet.footer.querySelector('[data-cancel]')?.addEventListener('click', sheet.close);

  form.querySelectorAll('[data-priority]').forEach((btn) => {
    btn.addEventListener('click', () => {
      priority = btn.dataset.priority;
      form.querySelectorAll('[data-priority]').forEach((b) => {
        b.setAttribute('aria-pressed', b === btn);
      });
    });
  });

  form.querySelectorAll('[data-due-quick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dueInput.value = btn.dataset.dueQuick;
    });
  });

  form.querySelectorAll('[data-est]').forEach((btn) => {
    btn.addEventListener('click', () => {
      estimateInput.value = btn.dataset.est;
    });
  });

  form.querySelector('[data-add-sub]').addEventListener('click', () => {
    subsHost.insertAdjacentHTML('beforeend', subRow());
    subsHost.lastElementChild.querySelector('input')?.focus();
  });

  subsHost.addEventListener('click', (e) => {
    const remove = e.target.closest('[data-sub-remove]');
    if (remove) {
      remove.closest('.sub-edit').remove();
      return;
    }
    const dot = e.target.closest('.sub-edit__dot');
    if (dot) {
      const row = dot.closest('.sub-edit');
      row.dataset.done = row.dataset.done === 'true' ? 'false' : 'true';
      row.classList.toggle('is-done', row.dataset.done === 'true');
    }
  });

  sheet.footer.querySelector('[data-delete]')?.addEventListener('click', async () => {
    const yes = await confirmSheet({
      title: 'Delete this task?',
      message: `“${esc(task.title)}” will leave the list. This cannot be undone.`,
      confirmLabel: 'Delete task',
    });
    if (!yes) return;
    await deleteTask(task.id);
    sheet.close();
    toast('Task deleted.', { type: 'info' });
    await reload();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    if (!title) {
      error.hidden = false;
      error.textContent = 'Give it a few words — “call Mum” is enough.';
      titleInput.focus();
      return;
    }
    error.hidden = true;
    saveBtn.disabled = true;

    const subtasks = [...subsHost.querySelectorAll('.sub-edit')]
      .map((row) => {
        const value = row.querySelector('input').value.trim();
        if (!value) return null;
        return { title: value, done: row.dataset.done === 'true' };
      })
      .filter(Boolean);

    try {
      await saveTask({
        ...(task || {}),
        title,
        notes: form.querySelector('[name="notes"]').value.trim(),
        category: form.querySelector('[name="category"]').value,
        priority,
        due: dueInput.value || null,
        estimate: Math.max(5, Math.min(480, Number(estimateInput.value) || 30)),
        subtasks,
        done: Boolean(task?.done),
      });
      sheet.close();
      toast(editing ? 'Task updated.' : 'Added to the list.', { type: 'success' });
      await reload();
    } catch (err) {
      saveBtn.disabled = false;
      error.hidden = false;
      error.textContent = 'That did not save. Try once more.';
      console.error(err);
    }
  });
}

/* ------------------------------------------------------------------ actions */

async function complete(id) {
  const row = listHost.querySelector(`.task-row[data-id="${id}"]`);
  if (row) row.classList.add('is-completing');
  await new Promise((resolve) => setTimeout(resolve, 180));
  try {
    const updated = await toggleTask(id);
    state.expanded.delete(id);
    await reload();
    toast(updated.done ? 'Done. One less thing.' : 'Back on the list.', {
      type: updated.done ? 'success' : 'info',
    });
  } catch (err) {
    console.error(err);
    toast('Could not update that task.', { type: 'error' });
  }
}

async function toggleSubtask(taskId, subId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  const subtasks = (task.subtasks || []).map((s) =>
    s.id === subId ? { ...s, done: !s.done } : s
  );
  await saveTask({ ...task, subtasks });
  state.expanded.add(taskId);
  await reload();
}

async function moveTask(id, direction) {
  const index = state.tasks.findIndex((t) => t.id === id);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= state.tasks.length) return;
  const copy = state.tasks.slice();
  [copy[index], copy[next]] = [copy[next], copy[index]];
  await reorderTasks(copy.map((t) => t.id));
  state.tasks = copy;
  state.sort = 'manual';
  const sortSelect = rootEl.querySelector('[data-sort]');
  if (sortSelect) sortSelect.value = 'manual';
  paint();
}

async function reorderAround(draggedId, targetId) {
  if (!draggedId || !targetId || draggedId === targetId) return;
  const copy = state.tasks.slice();
  const from = copy.findIndex((t) => t.id === draggedId);
  if (from < 0) return;
  const [moved] = copy.splice(from, 1);
  const to = copy.findIndex((t) => t.id === targetId);
  copy.splice(to < 0 ? copy.length : to, 0, moved);
  state.tasks = copy;
  paint();
  await reorderTasks(copy.map((t) => t.id));
  toast('Order saved.', { type: 'info' });
}

async function removeTask(task) {
  const yes = await confirmSheet({
    title: 'Delete this task?',
    message: `“${esc(task.title)}” will leave the list. This cannot be undone.`,
    confirmLabel: 'Delete task',
  });
  if (!yes) return;
  await deleteTask(task.id);
  toast('Task deleted.', { type: 'info' });
  await reload();
}

/* -------------------------------------------------------------------- page */

export default async function tasks(root) {
  rootEl = root;
  root.innerHTML = `
    <section class="page tasks-page">
      <h1 class="sr-only">Tasks</h1>
      <header class="tasks-topbar">
        <p class="tasks-topbar__sub">Capture tasks, filter by area, and focus on what needs attention first.</p>
        <div class="tasks-topbar__actions">
          <a class="btn btn--secondary" href="#/planner">${icon('calendar', 15)} Plan the day</a>
          <button class="btn btn--primary" type="button" data-new>${icon('plus', 16)} New task</button>
        </div>
      </header>

      <div class="tasks-stack">
        <section class="card tasks-command" aria-label="Quick capture">
          <form class="quick-add" data-quick-add autocomplete="off">
            <span class="quick-add__icon" aria-hidden="true">${icon('plus', 18)}</span>
            <input class="quick-add__input" type="text" name="title" aria-label="Quick add a task"
              placeholder="Quick-add a task and press Enter…" />
            <div class="quick-add__controls">
              <div class="select-wrap quick-add__select">
                <select class="select select--sm" name="category" data-quick-cat aria-label="Task area">
                  ${TASK_CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === 'personal' ? 'selected' : ''}>${c.label}</option>`).join('')}
                </select>
                ${icon('chevron-down', 13)}
              </div>
              <div class="select-wrap quick-add__select">
                <select class="select select--sm" name="duePreset" data-quick-due aria-label="Due date">
                  <option value="">No deadline</option>
                  <option value="today">Due today</option>
                  <option value="tomorrow">Tomorrow</option>
                  <option value="week">In 7 days</option>
                </select>
                ${icon('chevron-down', 13)}
              </div>
              <button class="btn btn--primary quick-add__submit" type="submit">Add task</button>
            </div>
          </form>
        </section>

        <div class="tasks-workspace">
          <section class="card tasks-board" aria-label="Task list">
            <div class="tasks-board__head">
              ${filtersMarkup()}
              <div class="tasks-board__tools">
                <span class="tasks-board__workload" data-workload></span>
                <label class="sort-wrap tasks-sort">
                  ${icon('filter', 14)}
                  <span class="sr-only">Sort tasks</span>
                  <select class="select select--sm" data-sort>
                    ${SORTS.map((s) => `<option value="${s.id}" ${s.id === state.sort ? 'selected' : ''}>${s.label}</option>`).join('')}
                  </select>
                  ${icon('chevron-down', 13)}
                </label>
              </div>
            </div>
            <div class="tasks-board__list" data-list>
              <div class="task-loading" aria-hidden="true">
                ${Array.from({ length: 4 }, () => '<div class="skeleton task-skeleton"></div>').join('')}
              </div>
            </div>
            <p class="swipe-hint">${icon('arrow-left', 13)} Swipe a task left to mark it complete.</p>
          </section>
          <aside class="tasks-areas" data-cats aria-label="Filter by area"></aside>
        </div>
      </div>
    </section>
  `;

  listHost = root.querySelector('[data-list]');

  try {
    const [tasks, profile] = await Promise.all([
      getTasks(),
      getProfile().catch(() => null),
    ]);
    state.tasks = tasks;
    if (profile?.workStart && profile?.workEnd) {
      state.availableMinutes = Math.max(
        60,
        timeToMinutes(profile.workEnd) - timeToMinutes(profile.workStart)
      );
    }
  } catch (err) {
    console.error(err);
    listHost.innerHTML = `<div class="card"><h2>That page didn’t load.</h2><p class="muted">Your tasks are safe on this device. Reload to try again.</p></div>`;
    return {};
  }

  paint();

  root.addEventListener('click', async (e) => {
    const newBtn = e.target.closest('[data-new]');
    if (newBtn) {
      openEditor();
      return;
    }

    if (e.target.closest('[data-reset-filters]')) {
      state.filter = 'all';
      state.category = 'all';
      paint();
      return;
    }

    const filter = e.target.closest('[data-filter]');
    if (filter) {
      state.filter = filter.dataset.filter;
      paint();
      return;
    }

    const cat = e.target.closest('[data-cat]');
    if (cat) {
      state.category = cat.dataset.cat;
      paint();
      return;
    }

    const row = e.target.closest('.task-row');
    if (!row) {
      root.querySelectorAll('.row-menu[open]').forEach((d) => d.removeAttribute('open'));
      return;
    }
    const id = row.dataset.id;
    const task = state.tasks.find((t) => t.id === id);

    if (e.target.closest('[data-check]')) {
      if (Date.now() - state.pressedAt < 450) return;
      complete(id);
      return;
    }

    if (e.target.closest('[data-expand]')) {
      if (state.expanded.has(id)) state.expanded.delete(id);
      else state.expanded.add(id);
      paint();
      return;
    }

    const sub = e.target.closest('[data-subtask]');
    if (sub) {
      toggleSubtask(id, sub.dataset.subtask);
      return;
    }

    const act = e.target.closest('[data-act]');
    if (act) {
      row.querySelector('.row-menu')?.removeAttribute('open');
      const what = act.dataset.act;
      if (what === 'edit') openEditor(task);
      else if (what === 'delete') removeTask(task);
      else if (what === 'up') moveTask(id, -1);
      else if (what === 'down') moveTask(id, 1);
      return;
    }

    if (e.target.closest('[data-edit]')) {
      if (Date.now() - state.pressedAt < 450) return;
      openEditor(task);
    }
  });

  root.querySelector('[data-quick-add]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const input = form.querySelector('input[name="title"]');
    const title = input.value.trim();
    if (!title) {
      input.focus();
      return;
    }
    const categoryEl = form.querySelector('[data-quick-cat]');
    const dueEl = form.querySelector('[data-quick-due]');
    const preset = dueEl?.value || '';
    const due =
      preset === 'today'
        ? today()
        : preset === 'tomorrow'
          ? addDays(today(), 1)
          : preset === 'week'
            ? addDays(today(), 7)
            : state.filter === 'today'
              ? today()
              : null;
    input.value = '';
    if (dueEl) dueEl.value = '';
    try {
      await saveTask({
        title,
        category: categoryEl?.value || (state.category !== 'all' ? state.category : 'personal'),
        priority: 'medium',
        due,
        estimate: 30,
      });
      state.filter = 'all';
      await reload();
      toast(`“${title.length > 32 ? `${title.slice(0, 32)}…` : title}” added.`, { type: 'success' });
      input.focus();
    } catch (err) {
      console.error(err);
      toast('Could not add that task.', { type: 'error' });
    }
  });

  root.querySelector('[data-sort]').addEventListener('change', (e) => {
    state.sort = e.target.value;
    paint();
  });

  /* ---- drag reorder ------------------------------------------------------ */
  let dragId = null;
  listHost.addEventListener('dragstart', (e) => {
    const row = e.target.closest('.task-row');
    if (!row || row.getAttribute('draggable') !== 'true' || state.sort !== 'manual') {
      e.preventDefault();
      return;
    }
    dragId = row.dataset.id;
    state.dragging = dragId;
    row.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
  });
  listHost.addEventListener('dragover', (e) => {
    if (!dragId) return;
    const row = e.target.closest('.task-row');
    if (!row || row.dataset.id === dragId) return;
    e.preventDefault();
    listHost.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
    row.classList.add('is-drop-target');
  });
  listHost.addEventListener('drop', (e) => {
    if (!dragId) return;
    const row = e.target.closest('.task-row');
    e.preventDefault();
    listHost.querySelectorAll('.is-dragging, .is-drop-target').forEach((el) => {
      el.classList.remove('is-dragging', 'is-drop-target');
    });
    const target = row?.dataset.id;
    const source = dragId;
    dragId = null;
    state.dragging = null;
    if (target) reorderAround(source, target);
  });
  listHost.addEventListener('dragend', () => {
    dragId = null;
    state.dragging = null;
    listHost.querySelectorAll('.is-dragging, .is-drop-target').forEach((el) => {
      el.classList.remove('is-dragging', 'is-drop-target');
    });
  });

  /* ---- swipe to complete ------------------------------------------------- */
  listHost.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      const row = e.target.closest('.task-row');
      if (!row || row.classList.contains('is-done')) return;
      if (e.target.closest('.row-menu, [data-check], .subtasks, .task-extra')) return;
      swipe = {
        row,
        id: row.dataset.id,
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        dx: 0,
        active: false,
      };
    },
    { passive: true }
  );

  listHost.addEventListener(
    'touchmove',
    (e) => {
      if (!swipe) return;
      const dx = e.touches[0].clientX - swipe.x;
      const dy = e.touches[0].clientY - swipe.y;
      if (!swipe.active) {
        if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) + 6) return;
        swipe.active = true;
        swipe.row.classList.add('is-swiping');
      }
      if (dx < 0) {
        e.preventDefault();
        swipe.dx = dx;
        swipe.row.style.transform = `translateX(${Math.max(dx, -96)}px)`;
        swipe.row.style.setProperty('--swipe-p', Math.min(1, Math.abs(dx) / 80));
      }
    },
    { passive: false }
  );

  const endSwipe = () => {
    if (!swipe) return;
    const { row, id, dx, active } = swipe;
    swipe = null;
    if (!active) return;
    row.classList.remove('is-swiping');
    row.style.transform = '';
    row.style.removeProperty('--swipe-p');
    state.pressedAt = Date.now();
    if (dx <= -64) complete(id);
  };
  listHost.addEventListener('touchend', endSwipe);
  listHost.addEventListener('touchcancel', endSwipe);

  return {
    destroy() {
      rootEl = null;
      listHost = null;
      swipe = null;
    },
  };
}
