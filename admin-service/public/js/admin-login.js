(function () {
  'use strict';

  const THEME_KEY = 'puffy.admin.theme';
  const root = document.documentElement;
  const themeBtn = document.querySelector('[data-theme-toggle]');
  const themeLabel = document.querySelector('[data-theme-label]');

  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    root.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (_) {}
    if (themeBtn) {
      themeBtn.querySelector('.icon-sun')?.toggleAttribute('hidden', next !== 'dark');
      themeBtn.querySelector('.icon-moon')?.toggleAttribute('hidden', next === 'dark');
      const tip = next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
      themeBtn.setAttribute('aria-label', tip);
      themeBtn.setAttribute('title', tip);
    }
    if (themeLabel) {
      themeLabel.textContent = next === 'dark' ? 'Light mode' : 'Dark mode';
    }
  }

  try {
    const saved = localStorage.getItem(THEME_KEY);
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(saved || (prefersDark ? 'dark' : 'light'));
  } catch (_) {
    applyTheme('light');
  }

  themeBtn?.addEventListener('click', () => {
    applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  // Redirect notice messages (?reason=restricted|expired|signed_out)
  const notice = document.querySelector('[data-notice]');
  const params = new URLSearchParams(window.location.search);
  const reason = params.get('reason');
  const messages = {
    restricted: { text: 'Direct URL access is blocked. Sign in first to open the admin console.', info: false },
    expired: { text: 'Your session expired. Sign in again to continue.', info: false },
    signed_out: { text: 'You have signed out cleanly.', info: true },
  };
  if (notice && reason && messages[reason]) {
    notice.textContent = messages[reason].text;
    notice.classList.toggle('is-info', messages[reason].info);
    notice.hidden = false;
  }

  // Show/hide password
  const pwdInput = document.getElementById('admin-password');
  const toggleBtn = document.querySelector('[data-toggle-password]');
  toggleBtn?.addEventListener('click', () => {
    const isHidden = pwdInput.type === 'password';
    pwdInput.type = isHidden ? 'text' : 'password';
    toggleBtn.setAttribute('aria-pressed', String(isHidden));
    toggleBtn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
    toggleBtn.querySelector('.icon-eye-open')?.toggleAttribute('hidden', isHidden);
    toggleBtn.querySelector('.icon-eye-off')?.toggleAttribute('hidden', !isHidden);
  });

  // Caps Lock indicator
  const capsHint = document.querySelector('[data-caps-hint]');
  function updateCaps(e) {
    if (!capsHint || typeof e.getModifierState !== 'function') return;
    capsHint.hidden = !e.getModifierState('CapsLock');
  }
  pwdInput?.addEventListener('keydown', updateCaps);
  pwdInput?.addEventListener('keyup', updateCaps);

  // Submit sign in
  const form = document.querySelector('[data-login-form]');
  const errorBox = document.querySelector('[data-form-error]');
  const submitBtn = document.querySelector('[data-submit-btn]');
  const submitLabel = document.querySelector('[data-submit-label]');

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (errorBox) {
      errorBox.hidden = true;
      errorBox.textContent = '';
    }

    const identifier = form.identifier.value.trim();
    const password = form.password.value;
    const remember = Boolean(form.remember.checked);

    if (!identifier || !password) {
      errorBox.textContent = 'Enter both your admin email (or username) and password.';
      errorBox.hidden = false;
      return;
    }

    submitBtn.disabled = true;
    if (submitLabel) submitLabel.textContent = 'Verifying…';

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ identifier, password, remember }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        errorBox.textContent = data.message || 'Sign-in failed. Check your credentials.';
        errorBox.hidden = false;
        submitBtn.disabled = false;
        if (submitLabel) submitLabel.textContent = 'Enter admin console';
        return;
      }
      window.location.replace(data.redirect || '/portal');
    } catch (_) {
      errorBox.textContent = 'Could not reach the admin auth microservice.';
      errorBox.hidden = false;
      submitBtn.disabled = false;
      if (submitLabel) submitLabel.textContent = 'Enter admin console';
    }
  });
})();
