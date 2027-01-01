<%@ page language="java" contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow">
  <title>Admin Sign In · Puffy</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='15' fill='%237a5c43'/%3E%3Cpath d='M18 24h28l-3.2 26c-.3 2.4-2.3 4.2-4.7 4.2H25.9c-2.4 0-4.4-1.8-4.7-4.2Z' fill='%23fdfbf8'/%3E%3Crect x='16' y='18' width='32' height='6.5' rx='3' fill='%23ebe1d4'/%3E%3C/svg%3E">
  <link rel="stylesheet" href="/assets/css/admin.css">
  <script src="/assets/js/admin-login.js" defer></script>
</head>
<body class="gate-body">
  <div class="gate-split">
    <!-- ==================== LEFT EDITORIAL FOLIO ==================== -->
    <section class="gate-folio" aria-label="Puffy Admin overview">
      <div class="gate-folio__head">
        <a class="brand" href="/login">
          <span class="brand__mark" aria-hidden="true">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M5 9h14l-1.4 10a2 2 0 0 1-2 1.7H8.4a2 2 0 0 1-2-1.7Z"/>
              <rect x="4" y="6" width="16" height="3" rx="1.5"/>
            </svg>
          </span>
          <span class="brand__text">
            <span class="brand__word">Puffy</span>
            <span class="brand__sub">Private Desk</span>
          </span>
        </a>
      </div>

      <div class="gate-folio__center">
        <div class="gate-scene" aria-hidden="true">
          <svg viewBox="0 0 420 280" fill="none" xmlns="http://www.w3.org/2000/svg">
            <ellipse cx="210" cy="242" rx="158" ry="18" fill="var(--accent-soft)" opacity="0.65"/>
            <!-- Back ledger sheet -->
            <rect x="116" y="42" width="176" height="184" rx="18" fill="var(--surface)" stroke="var(--line-strong)" stroke-width="1.2"/>
            <rect x="142" y="70" width="84" height="8" rx="4" fill="var(--accent-soft)"/>
            <rect x="142" y="88" width="124" height="5" rx="2.5" fill="var(--line)"/>
            <rect x="142" y="102" width="102" height="5" rx="2.5" fill="var(--line)"/>
            <rect x="142" y="128" width="124" height="44" rx="10" fill="var(--surface-2)" stroke="var(--line)"/>
            <rect x="156" y="144" width="16" height="20" rx="4" fill="var(--accent-soft)"/>
            <rect x="180" y="138" width="16" height="26" rx="4" fill="var(--accent)"/>
            <rect x="204" y="148" width="16" height="16" rx="4" fill="var(--accent-soft)"/>
            <rect x="228" y="134" width="16" height="30" rx="4" fill="var(--sage)"/>
            <!-- Floating status card -->
            <rect x="242" y="146" width="118" height="62" rx="14" fill="var(--surface)" stroke="var(--line-strong)" stroke-width="1.2"/>
            <circle cx="264" cy="177" r="11" fill="var(--sage-soft)"/>
            <path d="M259.5 177.5l3 3 6-6.5" stroke="var(--sage)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            <rect x="284" y="167" width="56" height="7" rx="3.5" fill="var(--ink-soft)" opacity="0.72"/>
            <rect x="284" y="182" width="40" height="5" rx="2.5" fill="var(--muted)" opacity="0.45"/>
            <!-- Small badge card -->
            <rect x="64" y="96" width="88" height="48" rx="13" fill="var(--surface)" stroke="var(--line-strong)" stroke-width="1.2"/>
            <rect x="78" y="110" width="22" height="6" rx="3" fill="var(--ochre)"/>
            <rect x="78" y="124" width="58" height="5" rx="2.5" fill="var(--line-strong)"/>
            <!-- Puffy cup mascot -->
            <g transform="translate(152 140)">
              <path d="M22 6c-3 5 3 8 0 13" stroke="var(--muted)" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>
              <path d="M36 4c-3 5 3 9 0 14" stroke="var(--muted)" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>
              <path d="M50 6c-3 5 3 8 0 13" stroke="var(--muted)" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>
              <path d="M12 34h48l-5.5 54c-.5 4.2-4 7.4-8.2 7.4H25.7c-4.2 0-7.7-3.2-8.2-7.4L12 34Z" fill="var(--accent)" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>
              <path d="M15.4 55h41.2l-2.3 22H17.7l-2.3-22Z" fill="var(--paper)" opacity="0.95"/>
              <rect x="8" y="25" width="56" height="10" rx="5" fill="var(--surface)" stroke="var(--ink)" stroke-width="2"/>
              <rect x="16" y="20" width="40" height="6" rx="3" fill="var(--surface-2)" stroke="var(--ink)" stroke-width="1.8"/>
              <circle cx="29" cy="64" r="2.2" fill="var(--ink)"/>
              <circle cx="43" cy="64" r="2.2" fill="var(--ink)"/>
              <path d="M31.5 70.5c2.4 2.4 6.6 2.4 9 0" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>
            </g>
            <!-- Soft plant sprig -->
            <path d="M78 232v-42" stroke="var(--sage)" stroke-width="2.2" stroke-linecap="round"/>
            <path d="M78 214c-11-2-18-10-18-19 10 0 18 7 18 19Z" fill="var(--sage-soft)" stroke="var(--sage)" stroke-width="1.6"/>
            <path d="M78 202c11-2 18-10 18-19-10 0-18 7-18 19Z" fill="var(--sage-soft)" stroke="var(--sage)" stroke-width="1.6"/>
            <line x1="56" y1="234" x2="364" y2="234" stroke="var(--line-strong)" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
        </div>

        <blockquote class="gate-quote">
          <p>“A calm desk keeps every task, bill,<br>and account quietly in order.”</p>
          <cite>— Puffy Administration</cite>
        </blockquote>

        <div class="gate-pillars" aria-label="Console capabilities">
          <div class="gate-pillar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="4.6" y="10.2" width="14.8" height="10.4" rx="2.6"/>
              <path d="M8.2 10.2V7.8a3.8 3.8 0 0 1 7.6 0v2.4"/>
            </svg>
            <strong>Protected</strong>
            <span>Session gate</span>
          </div>
          <div class="gate-pillar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="9.5" cy="8.5" r="3.2"/>
              <path d="M3.5 19.5c1.2-3.2 3.3-4.8 6-4.8s4.8 1.6 6 4.8"/>
              <path d="M16 6.2a2.8 2.8 0 0 1 0 5.2M17.5 15.2c1.4.6 2.5 1.9 3 4.3"/>
            </svg>
            <strong>Directory</strong>
            <span>Users &amp; labels</span>
          </div>
          <div class="gate-pillar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
              <path d="M3.6 7.2h8.2M16.4 7.2h4M3.6 16.8h3.8M12 16.8h8.4"/>
              <circle cx="14.2" cy="7.2" r="2.4"/><circle cx="9.6" cy="16.8" r="2.4"/>
            </svg>
            <strong>Oversight</strong>
            <span>AI &amp; audit logs</span>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== RIGHT SIGN-IN WORKSPACE ==================== -->
    <main class="gate-main">
      <div class="gate-main__top">
        <span class="gate-mobile-brand">
          <span class="brand__mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M5 9h14l-1.4 10a2 2 0 0 1-2 1.7H8.4a2 2 0 0 1-2-1.7Z"/>
              <rect x="4" y="6" width="16" height="3" rx="1.5"/>
            </svg>
          </span>
          <span class="brand__word">Puffy</span>
        </span>
        <button type="button" class="theme-pill" data-theme-toggle aria-label="Switch to dark mode" title="Switch to dark mode">
          <svg class="icon-sun" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" hidden>
            <circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/>
          </svg>
          <svg class="icon-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>
          </svg>
          <span data-theme-label>Dark mode</span>
        </button>
      </div>

      <div class="gate-content">
        <header class="gate-header">
          <p class="eyebrow">Administrator Sign In</p>
          <h1 id="gate-heading">Sign in to the <em>console.</em></h1>
        </header>

        <section class="gate-card" aria-labelledby="gate-heading">
          <div class="notice-banner" data-notice role="status" aria-live="polite" hidden></div>

          <form class="gate-form" data-login-form novalidate>
            <div class="field">
              <label for="admin-identifier">Admin email or username</label>
              <input
                type="text"
                id="admin-identifier"
                name="identifier"
                autocomplete="username"
                placeholder="admin@puffy.local"
                required
                autofocus
              >
            </div>

            <div class="field">
              <div class="field__label-row">
                <label for="admin-password">Password</label>
                <span class="caps-hint" data-caps-hint hidden>Caps Lock is on</span>
              </div>
              <div class="password-box">
                <input
                  type="password"
                  id="admin-password"
                  name="password"
                  autocomplete="current-password"
                  placeholder="Enter admin password"
                  required
                >
                <button
                  type="button"
                  class="eye-btn"
                  data-toggle-password
                  aria-label="Show password"
                  aria-pressed="false"
                >
                  <svg class="icon-eye-open" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
                    <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/>
                    <circle cx="12" cy="12" r="2.8"/>
                  </svg>
                  <svg class="icon-eye-off" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden>
                    <path d="M3 3l18 18"/>
                    <path d="M10.6 5.7A10.6 10.6 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a18.7 18.7 0 0 1-3.3 4.1M6.6 6.7C3.8 8.6 2 12 2 12s3.8 6.5 10 6.5c1.5 0 2.9-.3 4.2-.9"/>
                  </svg>
                </button>
              </div>
            </div>

            <label class="remember-check">
              <input type="checkbox" name="remember" id="admin-remember">
              <span>Keep session open on this device</span>
            </label>

            <p class="form-error" data-form-error role="alert" hidden></p>

            <button class="btn btn--primary btn--block gate-submit" type="submit" data-submit-btn>
              <span data-submit-label>Enter admin console</span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 12h14m-5.5-5.5L19 12l-5.5 5.5"/>
              </svg>
            </button>
          </form>
        </section>
      </div>
    </main>
  </div>
</body>
</html>
