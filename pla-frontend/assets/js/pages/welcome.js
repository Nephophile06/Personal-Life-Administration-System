import { icon } from '../icons.js';
import { pipGlyph } from '../mascot.js';
import { welcomeScene } from '../illustrations.js';
import { greeting, esc, formatDate, todayISO } from '../ui/format.js';
import { navigate } from '../router.js';

async function hashPassword(raw) {
  const value = String(raw || '');
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return btoa(unescape(encodeURIComponent(value)));
}

/**
 * Welcome — standard Log in and Sign up with username & password,
 * backed locally by IndexedDB (ready to swap to JSP/Oracle auth endpoints).
 */
export default function welcome(root, ctx) {
  const profile = ctx.getProfile() || {};
  const g = greeting();
  const today = todayISO();
  const name = profile.name || 'Maya Chen';
  const email = profile.email || '';
  const savedUsername = profile.username || '';

  root.innerHTML = `
    <div class="welcome">
      <section class="welcome__art" aria-hidden="true">
        <div class="welcome__folio-head">
          <span class="welcome__folio-date">${formatDate(today, 'long-year')}</span>
          <span class="welcome__folio-tag">Personal life administration</span>
        </div>

        <div class="welcome__folio-center">
          <div class="welcome__scene">${welcomeScene(g.period)}</div>
          <div class="welcome__quote">
            <p>“${g.line}”</p>
            <span class="welcome__quote-by">— Puffy, by the window</span>
          </div>
          <ul class="welcome__truths">
            <li>${icon('lock', 13)} Private &amp; secure</li>
            <li>${icon('wifi-off', 13)} Works offline</li>
            <li>${icon('leaf', 13)} One thing at a time</li>
          </ul>
        </div>
      </section>

      <section class="welcome__copy">
        <header class="welcome__top">
          <a class="brand welcome__brand" href="#/welcome">
            <span class="brand__mark">${pipGlyph(22)}</span>
            <span class="brand__word">Puffy</span>
          </a>
          <button class="welcome__demo-link" type="button" data-demo>
            Explore demo desk ${icon('arrow-right', 14)}
          </button>
        </header>

        <div class="welcome__body">
          <h1>A quiet desk for<br><em>ordinary days.</em></h1>
          <p class="lede">Keep your tasks, bills, monthly spending, and daily habits together in one calm workspace.</p>

          <div class="auth" data-auth data-mode="returning">
            <div class="auth__tabs" role="group" aria-label="Account options">
              <button class="auth__tab" type="button" data-auth-tab="returning" aria-pressed="true" aria-controls="auth-returning">Welcome back</button>
              <button class="auth__tab" type="button" data-auth-tab="new" aria-pressed="false" aria-controls="auth-new">New account</button>
            </div>

            <div class="auth__panel" id="auth-returning" data-panel="returning">
              <form class="auth__form" data-login novalidate>
                <div class="field">
                  <label for="login-username">Username</label>
                  <input class="input" id="login-username" name="username" autocomplete="username" maxlength="40" value="${esc(savedUsername)}" placeholder="Enter your username" required>
                </div>
                <div class="field">
                  <label for="login-password">Password</label>
                  <input class="input" id="login-password" name="password" type="password" autocomplete="current-password" maxlength="80" placeholder="Enter your password" required>
                </div>
                <p class="auth__error" data-login-error role="alert"></p>
                <button class="btn btn--primary btn--lg btn--block" type="submit" data-return>
                  Enter my desk ${icon('arrow-right', 17)}
                </button>
                <p class="auth__note">New here? <button class="linkish" type="button" data-auth-tab="new">Create an account</button></p>
              </form>
            </div>

            <div class="auth__panel" id="auth-new" data-panel="new" hidden>
              <form class="auth__form" data-signup novalidate>
                <div class="field">
                  <label for="signup-name">Full name</label>
                  <input class="input" id="signup-name" name="name" autocomplete="name" maxlength="40" placeholder="e.g. Maya Chen" required>
                </div>
                <div class="field">
                  <label for="signup-username">Username <span class="muted">No spaces</span></label>
                  <input class="input" id="signup-username" name="username" autocomplete="username" maxlength="32" placeholder="e.g. mayachen" required>
                </div>
                <div class="field">
                  <label for="signup-password">Password <span class="muted">At least 6 characters</span></label>
                  <input class="input" id="signup-password" name="password" type="password" autocomplete="new-password" minlength="6" maxlength="80" placeholder="Create a password" required>
                </div>
                <p class="auth__error" data-auth-error role="alert"></p>
                <button class="btn btn--primary btn--lg btn--block" type="submit" data-signup-submit>
                  Begin with Puffy ${icon('arrow-right', 17)}
                </button>
                <p class="auth__note">Already have a desk? <button class="linkish" type="button" data-auth-tab="returning">Welcome back</button></p>
              </form>
            </div>
          </div>

          <div class="welcome__alt">
            <span>Just browsing first?</span>
            <button class="linkish" type="button" data-demo-alt>
              Continue as demo user →
            </button>
          </div>
        </div>
      </section>
    </div>
  `;

  const auth = root.querySelector('[data-auth]');
  const panels = root.querySelectorAll('[data-panel]');
  const tabs = root.querySelectorAll('[data-auth-tab]');
  const loginForm = root.querySelector('[data-login]');
  const loginError = root.querySelector('[data-login-error]');
  const loginSubmit = root.querySelector('[data-return]');
  const loginUserInput = root.querySelector('#login-username');
  const loginPassInput = root.querySelector('#login-password');

  const signupForm = root.querySelector('[data-signup]');
  const signupError = root.querySelector('[data-auth-error]');
  const signupSubmit = root.querySelector('[data-signup-submit]');
  const nameInput = root.querySelector('#signup-name');
  const signupUserInput = root.querySelector('#signup-username');
  const signupPassInput = root.querySelector('#signup-password');

  function setMode(mode) {
    auth.dataset.mode = mode;
    tabs.forEach((tab) => {
      if (!tab.closest('[data-panel]')) {
        tab.setAttribute('aria-pressed', String(tab.dataset.authTab === mode));
      }
    });
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.panel !== mode;
    });
    if (loginError) loginError.textContent = '';
    if (signupError) signupError.textContent = '';
    if (mode === 'new') nameInput?.focus();
    else loginUserInput?.focus();
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => setMode(tab.dataset.authTab));
  });

  [loginUserInput, loginPassInput].forEach((el) =>
    el?.addEventListener('input', () => {
      if (loginError) loginError.textContent = '';
    })
  );
  [nameInput, signupUserInput, signupPassInput].forEach((el) =>
    el?.addEventListener('input', () => {
      if (signupError) signupError.textContent = '';
    })
  );

  const enter = async (button, message, patch = {}, errorEl = null) => {
    if (button?.disabled) return;
    if (button) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    }
    try {
      await ctx.finishOnboarding(patch);
      ctx.toast(message);
      navigate('dashboard');
    } catch (err) {
      console.warn('Could not finish onboarding', err);
      if (errorEl) errorEl.textContent = 'Could not save your session. Check browser storage permissions.';
      ctx.toast('Could not open the desk. Local storage may be blocked.', { type: 'error' });
    } finally {
      if (button) {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    }
  };

  loginForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(loginForm);
    const username = String(data.get('username') || '').trim();
    const password = String(data.get('password') || '');

    if (!username) {
      if (loginError) loginError.textContent = 'Please enter your username.';
      loginUserInput?.focus();
      return;
    }
    if (!password) {
      if (loginError) loginError.textContent = 'Please enter your password.';
      loginPassInput?.focus();
      return;
    }

    const current = ctx.getProfile() || {};
    if (!current.username || !current.passwordHash) {
      if (loginError) loginError.textContent = 'No account found yet. Please sign up first, or explore the demo desk.';
      return;
    }

    const enteredHash = await hashPassword(password);
    if (
      current.username.toLowerCase() !== username.toLowerCase() ||
      current.passwordHash !== enteredHash
    ) {
      if (loginError) loginError.textContent = 'Incorrect username or password.';
      loginPassInput?.focus();
      return;
    }

    const first = (current.name || username).split(' ')[0];
    await enter(loginSubmit, `Welcome back, ${first}.`, {}, loginError);
  });

  signupForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(signupForm);
    const enteredName = String(data.get('name') || '').trim();
    const enteredUsername = String(data.get('username') || '').trim();
    const enteredPassword = String(data.get('password') || '');

    if (!enteredName) {
      if (signupError) signupError.textContent = 'Please enter your full name.';
      nameInput?.focus();
      return;
    }
    if (!enteredUsername || enteredUsername.length < 3 || /\s/.test(enteredUsername)) {
      if (signupError) signupError.textContent = 'Username must be at least 3 characters with no spaces.';
      signupUserInput?.focus();
      return;
    }
    if (enteredPassword.length < 6) {
      if (signupError) signupError.textContent = 'Password must be at least 6 characters.';
      signupPassInput?.focus();
      return;
    }

    const passwordHash = await hashPassword(enteredPassword);
    const first = enteredName.split(' ')[0];
    await enter(
      signupSubmit,
      `Account created. Welcome, ${first}.`,
      {
        name: enteredName,
        username: enteredUsername,
        passwordHash,
      },
      signupError
    );
  });

  root.querySelectorAll('[data-demo], [data-demo-alt]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      enter(event.currentTarget, 'Demo desk open. Have a look around.', { name, email });
    });
  });

  return {};
}
