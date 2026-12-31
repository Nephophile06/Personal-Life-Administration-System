import { clamp, esc } from './format.js';

/** SVG ring. Percentage 0–100. */
export function ring({
  value = 0,
  size = 92,
  stroke = 7,
  label = '',
  sub = '',
  level = '',
  labelClass = '',
} = {}) {
  const v = clamp(Number(value) || 0, 0, 100);
  const r = 44;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - v / 100);
  return `
    <div class="ring-wrap" style="--ring-size:${size}px;--ring-width:${stroke}px">
      <svg class="ring" viewBox="0 0 100 100" aria-hidden="true">
        <circle class="ring__track" cx="50" cy="50" r="${r}"/>
        <circle class="ring__value ${level ? `ring__value--${level}` : ''}" cx="50" cy="50" r="${r}"
          stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
          data-target-offset="${offset.toFixed(2)}"/>
      </svg>
      <div class="ring__center ${labelClass}">
        <span class="ring__num">${label}</span>
        ${sub ? `<span class="ring__sub">${sub}</span>` : ''}
      </div>
    </div>`;
}

export function bar(value, { level = '', tall = false, thin = false, label = 'Progress' } = {}) {
  const v = clamp(Number(value) || 0, 0, 100).toFixed(1);
  return `<div class="bar ${tall ? 'bar--tall' : ''} ${thin ? 'bar--thin' : ''}" role="progressbar" aria-label="${esc(label)}" aria-valuenow="${Math.round(v)}" aria-valuemin="0" aria-valuemax="100">
    <div class="bar__fill" ${level ? `data-level="${level}"` : ''} style="--p:${v}"></div>
  </div>`;
}

/* ---- Mood faces ---------------------------------------------------------- */

const MOODS = [
  { level: 1, key: 'rough', label: 'Rough' },
  { level: 2, key: 'low', label: 'Low' },
  { level: 3, key: 'okay', label: 'Okay' },
  { level: 4, key: 'good', label: 'Good' },
  { level: 5, key: 'great', label: 'Great' },
];

const FACE_ART = {
  1: `<path d="M9.8 13.6 Q12 11.8 14.2 12.6" stroke-width="1.5"/>
    <path d="M26.2 13.6 Q24 11.8 21.8 12.6" stroke-width="1.5"/>
    <path d="M10.4 16.5 Q12.3 18.2 14.2 16.5" stroke-width="1.6"/>
    <path d="M21.8 16.5 Q23.7 18.2 25.6 16.5" stroke-width="1.6"/>
    <path d="M24.6 18.8c0.8 1.2 1.2 1.9 1.2 2.4a1.2 1.2 0 1 1-2.4 0c0-0.5 0.4-1.2 1.2-2.4Z" fill="currentColor" stroke="none" opacity="0.38"/>
    <path d="M13.2 25.2 Q18 21.6 22.8 25.2" stroke-width="1.75"/>`,
  2: `<path d="M10.2 13.5 Q12.4 12.5 14.5 13.1" stroke-width="1.45"/>
    <path d="M25.8 13.5 Q23.6 12.5 21.5 13.1" stroke-width="1.45"/>
    <circle cx="12.6" cy="16.4" r="1.45" fill="currentColor" stroke="none"/>
    <circle cx="23.4" cy="16.4" r="1.45" fill="currentColor" stroke="none"/>
    <path d="M13.8 24.4 Q18 22.2 22.2 24.4" stroke-width="1.7"/>`,
  3: `<circle cx="12.8" cy="16.2" r="1.55" fill="currentColor" stroke="none"/>
    <circle cx="23.2" cy="16.2" r="1.55" fill="currentColor" stroke="none"/>
    <ellipse cx="9.6" cy="20.4" rx="2.1" ry="1.2" fill="currentColor" stroke="none" opacity="0.14"/>
    <ellipse cx="26.4" cy="20.4" rx="2.1" ry="1.2" fill="currentColor" stroke="none" opacity="0.14"/>
    <path d="M13.6 23.2 Q18 24 22.4 23.2" stroke-width="1.7"/>`,
  4: `<circle cx="12.6" cy="15.8" r="1.6" fill="currentColor" stroke="none"/>
    <circle cx="23.4" cy="15.8" r="1.6" fill="currentColor" stroke="none"/>
    <ellipse cx="9.4" cy="20.2" rx="2.4" ry="1.35" fill="currentColor" stroke="none" opacity="0.16"/>
    <ellipse cx="26.6" cy="20.2" rx="2.4" ry="1.35" fill="currentColor" stroke="none" opacity="0.16"/>
    <path d="M12.6 21.8 Q18 26.4 23.4 21.8" stroke-width="1.75"/>`,
  5: `<path d="M10.2 16.6 Q12.6 13.4 15 16.6" stroke-width="1.8"/>
    <path d="M21 16.6 Q23.4 13.4 25.8 16.6" stroke-width="1.8"/>
    <ellipse cx="9.2" cy="20.4" rx="2.5" ry="1.4" fill="currentColor" stroke="none" opacity="0.18"/>
    <ellipse cx="26.8" cy="20.4" rx="2.5" ry="1.4" fill="currentColor" stroke="none" opacity="0.18"/>
    <path d="M12 21.2 Q18 27.6 24 21.2 Q18 22.4 12 21.2 Z" fill="currentColor" fill-opacity="0.16" stroke-width="1.7"/>`,
};

export function moodFace(level = 3, size = 36) {
  const n = [1, 2, 3, 4, 5].includes(Number(level)) ? Number(level) : 3;
  return `<svg class="mood-svg mood-svg--${n}" width="${size}" height="${size}" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <circle class="mood-svg__disc" cx="18" cy="18" r="15.5"/>
    ${FACE_ART[n]}
  </svg>`;
}

export function moodPicker(selected = null, { withLabels = true, name = 'mood', attr = 'data-mood' } = {}) {
  return `<div class="moods" role="group" aria-label="How are you feeling?">
    ${MOODS.map(
      (m) => `<div class="mood-choice">
        <button type="button" class="mood" data-mood-level="${m.level}" ${attr}="${m.level}" aria-pressed="${selected === m.level}" aria-label="${m.label}" title="${m.label}">
          ${moodFace(m.level, 44)}
        </button>
        ${withLabels ? `<span class="mood-label">${m.label}</span>` : ''}
      </div>`
    ).join('')}
  </div>`;
}

export const moodMeta = (level) =>
  MOODS.find((m) => m.level === Number(level)) || { level: 0, key: 'none', label: 'Not checked in' };

/* ---- Page furniture ------------------------------------------------------ */

export function pageHead({ eyebrow = '', title, sub = '', actions = '', className = '' }) {
  return `<header class="page-head ${className}">
    <div class="page-head__text">
      ${eyebrow ? `<span class="eyebrow">${eyebrow}</span>` : ''}
      <h1>${title}</h1>
      ${sub ? `<p class="page-head__sub">${sub}</p>` : ''}
    </div>
    ${actions ? `<div class="page-head__actions">${actions}</div>` : ''}
  </header>`;
}

export function sectionHead({ title, link = '', href = '', note = '' }) {
  return `<div class="section-head">
    <h2>${title}${note ? ` <span class="muted tiny" style="font-family:var(--font-body);letter-spacing:0">${note}</span>` : ''}</h2>
    ${link ? `<a class="section-head__link" href="${href}">${link}</a>` : ''}
  </div>`;
}

export function emptyState({ illustration = '', title, text = '', action = '' }) {
  return `<div class="empty">
    ${illustration ? `<div class="empty__art">${illustration}</div>` : ''}
    <h3>${esc(title)}</h3>
    ${text ? `<p>${text}</p>` : ''}
    ${action}
  </div>`;
}

/** Tick a number up without ever touching reduced-motion users. */
export function countTo(el, target, { duration = 900, decimals = 0, prefix = '', suffix = '' } = {}) {
  if (!el) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = (n) =>
    `${prefix}${n.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}${suffix}`;
  if (reduce) {
    el.textContent = fmt(Number(target) || 0);
    return;
  }
  const start = performance.now();
  const from = 0;
  const to = Number(target) || 0;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = fmt(from + (to - from) * eased);
    if (t < 1) requestAnimationFrame(tick);
    else el.textContent = fmt(to);
  };
  requestAnimationFrame(tick);
}

/** Animate a ring from empty to its target once inserted. */
export function hydrateRings(root = document) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  requestAnimationFrame(() => {
    root.querySelectorAll('.ring__value').forEach((circle) => {
      const target = circle.dataset.targetOffset;
      if (!target) return;
      const d = circle.getAttribute('stroke-dashoffset');
      circle.setAttribute('stroke-dashoffset', circle.getAttribute('stroke-dasharray'));
      requestAnimationFrame(() => {
        circle.setAttribute('stroke-dashoffset', target);
      });
      // keep the DOM honest if the transition is skipped
      setTimeout(() => circle.setAttribute('stroke-dashoffset', d), 1200);
    });
  });
}

export function avatar(name = '', size = '') {
  const init = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
  return `<span class="avatar ${size}" aria-hidden="true">${esc(init || 'P')}</span>`;
}

export const SEG = (items, active) =>
  items
    .map(
      (item) =>
        `<button type="button" data-seg="${item.value}" aria-selected="${item.value === active}">${item.label}</button>`
    )
    .join('');
