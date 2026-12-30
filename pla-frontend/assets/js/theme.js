/**
 * Theme + accent persistence.
 * The <html> attributes are set by an inline boot script before paint; this
 * module keeps them in sync and broadcasts changes to the shell.
 */

const THEME_KEY = 'pla.theme';
const ACCENT_KEY = 'pla.accent';
const THEME_MIGRATION_KEY = 'pla.themeVersion';
const THEME_VERSION = 'hazelnut-v1';

let migratedTheme = false;

const LEGACY_ACCENT_MAP = {
  terracotta: 'hazelnut',
  sage: 'matcha',
  ochre: 'oat',
  rose: 'berry',
  indigo: 'taro',
};

export const ACCENTS = [
  { id: 'hazelnut', label: 'Hazelnut', hex: '#7a5c43' },
  { id: 'taro', label: 'Taro Milk', hex: '#7b6b80' },
  { id: 'oat', label: 'Oat Latte', hex: '#a68b6d' },
  { id: 'matcha', label: 'Matcha', hex: '#6b7f5e' },
  { id: 'berry', label: 'Berry Mocha', hex: '#7d5258' },
];

export function normalizeAccent(id) {
  if (!id) return 'hazelnut';
  const mapped = LEGACY_ACCENT_MAP[id] || id;
  return ACCENTS.some((a) => a.id === mapped) ? mapped : 'hazelnut';
}

export function consumeThemeMigration() {
  const was = migratedTheme;
  migratedTheme = false;
  return was;
}

const mql = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-color-scheme: dark)')
  : null;

const listeners = new Set();

export function getThemePref() {
  const stored = localStorage.getItem(THEME_KEY);
  return ['light', 'dark', 'auto'].includes(stored) ? stored : 'auto';
}

export function getTheme() {
  const pref = getThemePref();
  if (pref === 'auto') return mql && mql.matches ? 'dark' : 'light';
  return pref;
}

export function getAccent() {
  return normalizeAccent(localStorage.getItem(ACCENT_KEY));
}

export function applyTheme(pref = getThemePref(), { persist = true } = {}) {
  const theme = pref === 'auto' ? (mql && mql.matches ? 'dark' : 'light') : pref;
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.themePref = pref;
  if (persist) localStorage.setItem(THEME_KEY, pref);

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#181512' : '#f5f1ec');

  listeners.forEach((fn) => fn({ theme, pref }));
  return theme;
}

export function applyAccent(id = getAccent()) {
  const next = normalizeAccent(id);
  document.documentElement.dataset.accent = next;
  localStorage.setItem(ACCENT_KEY, next);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', getTheme() === 'dark' ? '#181512' : '#f5f1ec');
  listeners.forEach((fn) => fn({ accent: next }));
  return next;
}

export function cycleTheme() {
  const pref = getThemePref();
  const next = pref === 'auto' ? 'light' : pref === 'light' ? 'dark' : 'auto';
  applyTheme(next);
  return next;
}

export function onThemeChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initTheme() {
  if (localStorage.getItem(THEME_MIGRATION_KEY) !== THEME_VERSION) {
    localStorage.setItem(ACCENT_KEY, 'hazelnut');
    localStorage.setItem(THEME_MIGRATION_KEY, THEME_VERSION);
    migratedTheme = true;
  }
  applyTheme(getThemePref(), { persist: false });
  applyAccent(getAccent());
  if (mql) {
    const onChange = () => {
      if (getThemePref() === 'auto') applyTheme('auto', { persist: false });
    };
    if (mql.addEventListener) mql.addEventListener('change', onChange);
    else if (mql.addListener) mql.addListener(onChange);
  }
}

export const THEME_LABEL = { light: 'Light', dark: 'Dark', auto: 'System' };
