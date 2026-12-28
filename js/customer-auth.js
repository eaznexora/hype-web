/**
 * HYPE E-Commerce — Customer Authentication System
 * Handles Email/Password Sign In & Sign Up, Mandatory Indian Mobile (+91),
 * Google Identity Services (GIS) with graceful fallback, Pending Wishlist Sync,
 * and Redirect routing.
 */

(function () {
  'use strict';

  const isSubfolder = window.location.pathname.includes('/pages/');
  const isLoginPage = window.location.pathname.replace(/\.html(?=$|[?#])/i, '').split('/').filter(Boolean).pop() === 'login';
  const API_BASE = window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')
    ? 'http://localhost:5000/api'
    : ((window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/')) ? '/hype/api' : '/api');

  // ==========================================
  // FULL-SCREEN UNCLOSABLE SUSPENSION MODAL
  // ==========================================
  function renderLockoutModal(customMessage) {
    localStorage.setItem('hype_blocked_state', 'true');
    try {
      document.body.style.overflow = 'hidden';
    } catch (_) { }

    // Remove temporary banners if any
    const banner = document.getElementById('hypeSuspendedBanner');
    if (banner) banner.remove();

    if (document.getElementById('hypeLockoutOverlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'hypeLockoutOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:99999999;background:rgba(5,8,17,0.94);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);display:flex;align-items:center;justify-content:center;padding:20px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;user-select:none;touch-action:none;';

    const msg = customMessage || 'Your account has been restricted by HYPE administration. You cannot browse or place orders while this restriction is active.';

    overlay.innerHTML = `
      <div style="background:rgba(15,23,42,0.92);border:1px solid rgba(239,68,68,0.4);box-shadow:0 25px 60px rgba(0,0,0,0.85),0 0 45px rgba(239,68,68,0.2);border-radius:24px;width:100%;max-width:440px;padding:40px 30px;text-align:center;color:#F8FAFC;">
        <div style="width:72px;height:72px;margin:0 auto 22px;border-radius:50%;background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.35);display:flex;align-items:center;justify-content:center;">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
            <circle cx="12" cy="16" r="1.5"></circle>
          </svg>
        </div>
        <h2 style="font-size:22px;font-weight:700;color:#FFFFFF;margin:0 0 12px;letter-spacing:-0.3px;">Account Suspended</h2>
        <p style="font-size:14px;line-height:1.6;color:#94A3B8;margin:0 0 30px;">
          ${msg}
        </p>
        <button id="lockoutSignOutBtn" type="button" style="width:100%;height:48px;background:#EF4444;color:#FFFFFF;border:none;border-radius:12px;font-size:14.5px;font-weight:600;cursor:pointer;transition:background 0.2s,transform 0.1s;box-shadow:0 4px 16px rgba(239,68,68,0.35);">
          Sign Out
        </button>
      </div>
    `;

    document.body.appendChild(overlay);

    const signoutBtn = document.getElementById('lockoutSignOutBtn');
    if (signoutBtn) {
      signoutBtn.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        performCustomerLogout({ redirectTo: 'login' });
      };
    }
  }

  function removeLockoutModal() {
    const overlay = document.getElementById('hypeLockoutOverlay');
    if (overlay) {
      overlay.remove();
      try {
        document.body.style.overflow = '';
      } catch (_) { }
    }
  }

  // Trap Escape key
  window.addEventListener('keydown', (e) => {
    if (document.getElementById('hypeLockoutOverlay')) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    }
  }, true);

  // Global fetch interceptor for 403 ACCOUNT_BLOCKED responses
  if (!window.__hypeFetchPatched) {
    window.__hypeFetchPatched = true;
    const originalFetch = window.fetch;
    window.fetch = async function (...args) {
      const res = await originalFetch.apply(this, args);
      if (res && res.status === 403) {
        try {
          const clone = res.clone();
          clone.json().then((data) => {
            if (data && (data.code === 'ACCOUNT_BLOCKED' || data.blocked === true)) {
              renderLockoutModal(data.message || data.error);
            }
          }).catch(() => { });
        } catch (_) { }
      }
      return res;
    };
  }

  let checkingBlockStatus = false;
  async function checkAccountBlockStatus() {
    const token = localStorage.getItem('hype_user_token');
    const blockedState = localStorage.getItem('hype_blocked_state') === 'true';

    if (!token) {
      if (blockedState) {
        localStorage.removeItem('hype_blocked_state');
        removeLockoutModal();
      }
      return;
    }

    // Instantly freeze if already marked as blocked in local storage
    if (blockedState) {
      renderLockoutModal();
    }

    if (checkingBlockStatus) return;
    checkingBlockStatus = true;

    try {
      const res = await fetch(`${API_BASE}/auth/block-status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 403 || data.blocked === true || data.code === 'ACCOUNT_BLOCKED') {
        renderLockoutModal(data.message || data.error);
      } else if (res.ok && data.blocked === false) {
        localStorage.removeItem('hype_blocked_state');
        removeLockoutModal();
      }
    } catch (_) { } finally {
      checkingBlockStatus = false;
    }
  }

  // Export to window
  window.hypeCheckBlockStatus = checkAccountBlockStatus;
  window.hypeRenderLockoutModal = renderLockoutModal;

  // Immediate block check on script load
  if (localStorage.getItem('hype_blocked_state') === 'true' && localStorage.getItem('hype_user_token')) {
    renderLockoutModal();
  }
  checkAccountBlockStatus();

  // Tab focus, visibilitychange, and 5-second interval checks
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkAccountBlockStatus();
  });
  window.addEventListener('focus', checkAccountBlockStatus);
  setInterval(checkAccountBlockStatus, 5000);

  // Get return URL from query params
  const urlParams = new URLSearchParams(window.location.search);
  const redirectUrl = urlParams.get('redirect') || (isSubfolder ? 'profile' : 'profile');

  // DOM Elements
  const tabSignIn = document.getElementById('tabSignIn');
  const tabSignUp = document.getElementById('tabSignUp');
  const formSignIn = document.getElementById('formSignIn');
  const formSignUp = document.getElementById('formSignUp');
  const googleBtn = document.getElementById('googleSignInBtn');
  const phoneModal = document.getElementById('phoneCaptureModal');
  const phoneCaptureForm = document.getElementById('phoneCaptureForm');
  const phoneCaptureInput = document.getElementById('phoneCaptureInput');

  // If already logged in, redirect away (ONLY on login.html)
  const existingToken = localStorage.getItem('hype_user_token');
  if (isLoginPage && existingToken && !urlParams.get('force')) {
    fetch(`${API_BASE}/auth/block-status`, {
      headers: { Authorization: `Bearer ${existingToken}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data && (data.blocked === true || data.code === 'ACCOUNT_BLOCKED')) {
          renderLockoutModal(data.message);
        } else if (data && data.success) {
          window.location.href = redirectUrl;
        } else {
          localStorage.removeItem('hype_user_token');
          localStorage.removeItem('hype_user_data');
        }
      })
      .catch(() => { });
  }

  // 1. Tab Switching
  if (tabSignIn && tabSignUp) {
    tabSignIn.addEventListener('click', () => {
      tabSignIn.classList.add('active');
      tabSignUp.classList.remove('active');
      formSignIn.style.display = 'flex';
      formSignUp.style.display = 'none';
      clearAlerts();
    });

    tabSignUp.addEventListener('click', () => {
      tabSignUp.classList.add('active');
      tabSignIn.classList.remove('active');
      formSignUp.style.display = 'flex';
      formSignIn.style.display = 'none';
      clearAlerts();
    });

    // Check if action parameter asks for signup
    if (urlParams.get('action') === 'signup') {
      tabSignUp.click();
    }
  }

  // Helper: Display Alerts
  function showAlert(msg, isSuccess = false) {
    const box = document.getElementById('authAlertBox');
    if (!box) {
      if (window.hypeAlert) {
        window.hypeAlert(isSuccess ? 'Success' : 'Notice', msg);
      } else {
        alert(msg);
      }
      return;
    }
    box.textContent = msg;
    box.className = 'auth-alert ' + (isSuccess ? 'success' : 'error');
    box.style.display = 'block';
  }

  function clearAlerts() {
    const box = document.getElementById('authAlertBox');
    if (box) {
      box.style.display = 'none';
      box.textContent = '';
    }
  }

  // Check if redirected here due to account block/suspension
  if (urlParams.get('blocked') === '1') {
    showAlert('Account Suspended — Your account has been restricted by HYPE administration. Contact support if you believe this is an error.');
  }

  // Helper: Normalize & validate 10-digit Indian phone
  function validateIndianPhone(phone) {
    if (!phone) return null;
    const clean = String(phone).replace(/[\s\-\+]/g, '');
    let tenDigit = clean;
    if (clean.length === 12 && clean.startsWith('91')) {
      tenDigit = clean.slice(2);
    } else if (clean.length === 11 && clean.startsWith('0')) {
      tenDigit = clean.slice(1);
    }
    if (/^[6-9]\d{9}$/.test(tenDigit)) {
      return tenDigit;
    }
    return null;
  }

  // Helper: Process pending wishlist items
  async function syncPendingWishlist(token) {
    const pendingItem = sessionStorage.getItem('hype_pending_wishlist');
    if (pendingItem) {
      try {
        await fetch(`${API_BASE}/auth/wishlist/add`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ productId: pendingItem }),
        });
        sessionStorage.removeItem('hype_pending_wishlist');
      } catch (_) { }
    }
  }

  // Helper: Complete Login Sequence
  async function completeAuth(token, user, needsPhone) {
    localStorage.setItem('hype_user_token', token);
    localStorage.setItem('hype_user_data', JSON.stringify(user));

    await syncPendingWishlist(token);

    if (needsPhone) {
      if (phoneModal) {
        phoneModal.style.display = 'flex';
        return;
      }
    }

    showAlert('Authentication successful! Redirecting...', true);
    setTimeout(() => {
      window.location.href = redirectUrl;
    }, 600);
  }

  // 2. Form Submit: Sign In
  if (formSignIn) {
    formSignIn.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlerts();

      const email = document.getElementById('signInEmail').value.trim();
      const password = document.getElementById('signInPassword').value;

      if (!email || !password) {
        showAlert('Please enter both email and password.');
        return;
      }

      const submitBtn = formSignIn.querySelector('button[type="submit"]');
      const origText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in...';

      try {
        const res = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });

        const data = await res.json();
        if (!res.ok || !data.success) {
          if (res.status === 403 && (data.code === 'ACCOUNT_BLOCKED' || data.blocked === true || (data.message && data.message.includes('suspended')))) {
            renderLockoutModal(data.message || data.error);
            submitBtn.disabled = false;
            submitBtn.textContent = origText;
            return;
          }
          throw new Error(data.error || 'Login failed. Please check your credentials.');
        }

        await completeAuth(data.token, data.user, false);
      } catch (err) {
        showAlert(err.message || 'Login failed. Please try again.');
        submitBtn.disabled = false;
        submitBtn.textContent = origText;
      }
    });
  }

  // 3. Form Submit: Sign Up
  if (formSignUp) {
    formSignUp.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlerts();

      const name = document.getElementById('signUpName').value.trim();
      const email = document.getElementById('signUpEmail').value.trim();
      const rawPhone = document.getElementById('signUpPhone').value.trim();
      const password = document.getElementById('signUpPassword').value;

      if (!name || !email || !password) {
        showAlert('Please fill in all required fields.');
        return;
      }

      const phone = validateIndianPhone(rawPhone);
      if (!phone) {
        showAlert('Please enter a valid 10-digit Indian mobile number (e.g., 9876543210).');
        return;
      }

      if (password.length < 6) {
        showAlert('Password must be at least 6 characters.');
        return;
      }

      const submitBtn = formSignUp.querySelector('button[type="submit"]');
      const origText = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating account...';

      try {
        const res = await fetch(`${API_BASE}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, phone, password }),
        });

        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Sign up failed.');
        }

        await completeAuth(data.token, data.user, false);
      } catch (err) {
        showAlert(err.message || 'Registration failed. Please try again.');
        submitBtn.disabled = false;
        submitBtn.textContent = origText;
      }
    });
  }

  // 4. Phone Capture Modal Submit (For Google Users missing phone)
  if (phoneCaptureForm) {
    phoneCaptureForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawPhone = phoneCaptureInput.value.trim();
      const phone = validateIndianPhone(rawPhone);

      if (!phone) {
        if (window.hypeAlert) {
          window.hypeAlert('Invalid Number', 'Please enter a valid 10-digit Indian mobile number.');
        } else {
          alert('Please enter a valid 10-digit Indian mobile number.');
        }
        return;
      }

      const token = localStorage.getItem('hype_user_token');
      try {
        const res = await fetch(`${API_BASE}/auth/update-phone`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ phone }),
        });
        const data = await res.json();
        if (data.success) {
          phoneModal.style.display = 'none';
          window.location.href = redirectUrl;
        } else {
          throw new Error(data.error || 'Failed to update phone number.');
        }
      } catch (err) {
        alert(err.message || 'Error updating phone number.');
      }
    });
  }

  // 5. Password Visibility Toggles
  document.querySelectorAll('.toggle-password-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.target;
      const input = document.getElementById(targetId);
      if (input) {
        if (input.type === 'password') {
          input.type = 'text';
          btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
        } else {
          input.type = 'password';
          btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
        }
      }
    });
  });

  // 6. Google Identity Services Setup (FedCM-immune official renderButton + non-FedCM fallback)
  let googleConfig = { googleClientId: '' };
  let googleGsiInitialized = false;

  function renderGoogleOverlayButton() {
    const overlayEl = document.getElementById('googleRenderBtnOverlay');
    const wrapEl = document.getElementById('googleBtnWrap') || googleBtn;
    if (!overlayEl || !wrapEl) return;
    if (!(window.google && window.google.accounts && window.google.accounts.id)) return;

    const measured = Math.round(wrapEl.getBoundingClientRect().width || wrapEl.offsetWidth || 356);
    const btnWidth = Math.min(400, Math.max(240, measured));

    overlayEl.innerHTML = '';
    window.google.accounts.id.renderButton(overlayEl, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      shape: 'rectangular',
      text: 'continue_with',
      width: btnWidth,
    });
    overlayEl.style.pointerEvents = 'auto';
  }

  function mountGoogleIdentity() {
    if (!(window.google && window.google.accounts && window.google.accounts.id)) return false;
    const clientId = (googleConfig && googleConfig.googleClientId || '').trim();
    if (!clientId) return false;

    if (!googleGsiInitialized) {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: handleGoogleResponse,
        auto_select: false,
        cancel_on_tap_outside: true,
        use_fedcm_for_prompt: false,
        itp_support: true,
      });
      googleGsiInitialized = true;
    }

    renderGoogleOverlayButton();
    return true;
  }

  function setGoogleBtnBusy(isBusy) {
    const wrapEl = document.getElementById('googleBtnWrap');
    const overlayEl = document.getElementById('googleRenderBtnOverlay');
    if (googleBtn) {
      googleBtn.style.opacity = isBusy ? '0.7' : '1';
      googleBtn.style.pointerEvents = isBusy ? 'none' : 'auto';
    }
    if (wrapEl) {
      wrapEl.style.opacity = isBusy ? '0.7' : '1';
    }
    if (overlayEl && googleGsiInitialized) {
      overlayEl.style.pointerEvents = isBusy ? 'none' : 'auto';
    }
  }

  async function initGoogleAuth() {
    try {
      const res = await fetch(`${API_BASE}/auth/config`);
      if (res.ok) {
        googleConfig = await res.json();
      }
    } catch (_) { }

    if (!googleBtn) return;

    if (googleConfig && googleConfig.googleClientId && googleConfig.googleClientId.trim()) {
      // Secondary fallback click handler (in case overlay hasn't mounted or iframe is blocked)
      if (!googleBtn.dataset.gisFallbackBound) {
        googleBtn.dataset.gisFallbackBound = '1';
        googleBtn.addEventListener('click', (e) => {
          e.preventDefault();
          if (mountGoogleIdentity() && window.google && window.google.accounts && window.google.accounts.id) {
            try {
              window.google.accounts.id.prompt((notification) => {
                if (notification && (notification.isNotDisplayed() || notification.isSkippedMoment())) {
                  const overlayEl = document.getElementById('googleRenderBtnOverlay');
                  if (!overlayEl || overlayEl.childElementCount === 0) {
                    showAlert('Google Sign-In prompt could not open. Please allow popups or sign in with email below.');
                  }
                }
              });
            } catch (_) {
              showAlert('Google Sign-In prompt was blocked by browser settings. Please try email sign-in below.');
            }
          }
        });
      }

      if (!mountGoogleIdentity()) {
        let script = document.getElementById('google-gsi-script');
        if (!script) {
          script = document.createElement('script');
          script.id = 'google-gsi-script';
          script.src = 'https://accounts.google.com/gsi/client';
          script.async = true;
          script.defer = true;
          script.onload = () => mountGoogleIdentity();
          document.head.appendChild(script);
        } else {
          script.addEventListener('load', () => mountGoogleIdentity(), { once: true });
        }
      }

      let resizeTimer = null;
      window.addEventListener('resize', () => {
        if (!googleGsiInitialized) return;
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(renderGoogleOverlayButton, 200);
      });
    } else {
      // Graceful Fallback: GOOGLE_CLIENT_ID not configured
      googleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (window.hypeAlert) {
          window.hypeAlert(
            'Google Sign-In Notice',
            'Google Sign-In is configured for live domains. To enable local Google Sign-In, please set GOOGLE_CLIENT_ID in server/.env.\n\nYou can sign in or create an account right now with Email & Mobile Number below!'
          );
        } else {
          alert('To enable Google Sign-In, please set GOOGLE_CLIENT_ID in server/.env. You can sign in with Email & Mobile Number.');
        }
      });
    }
  }

  async function handleGoogleResponse(response) {
    if (!response || !response.credential) return;

    clearAlerts();
    setGoogleBtnBusy(true);

    try {
      const res = await fetch(`${API_BASE}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: response.credential }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 403 && (data.code === 'ACCOUNT_BLOCKED' || data.blocked === true || (data.message && data.message.includes('suspended')))) {
          setGoogleBtnBusy(false);
          renderLockoutModal(data.message || data.error);
          return;
        }
        throw new Error(data.error || 'Google authentication failed.');
      }

      await completeAuth(data.token, data.user, data.needsPhone);
    } catch (err) {
      showAlert(err.message || 'Google Sign-In error.');
      setGoogleBtnBusy(false);
    }
  }

  let isLoggingOut = false;
  function clearCustomerAuthStorageAndCookies() {
    const authKeys = [
      'hype_user_token',
      'hype_user_data',
      'hype_blocked_state',
      'hype_pending_wishlist',
      'hype_user',
      'hype_auth_token',
    ];
    authKeys.forEach((k) => {
      try { localStorage.removeItem(k); } catch (_) { }
      try { sessionStorage.removeItem(k); } catch (_) { }
    });

    // Expire non-HttpOnly auth cookies across root and /hype subpaths
    try {
      const cookieNames = new Set(['hype_user_token', 'hype_token', 'token', 'auth_token']);
      if (document.cookie) {
        document.cookie.split(';').forEach((part) => {
          const eqIdx = part.indexOf('=');
          const name = (eqIdx > -1 ? part.slice(0, eqIdx) : part).trim();
          if (name && /^(hype_user|token|auth_token|hype_token)/i.test(name)) {
            cookieNames.add(name);
          }
        });
      }
      cookieNames.forEach((name) => {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/hype`;
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/hype/`;
      });
    } catch (_) { }
  }

  async function performCustomerLogout(options = {}) {
    if (isLoggingOut) return;
    isLoggingOut = true;

    const token = localStorage.getItem('hype_user_token');
    try {
      const headers = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      await Promise.race([
        fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          credentials: 'include',
          headers,
        }),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);
    } catch (_) { }

    clearCustomerAuthStorageAndCookies();
    try { document.body.style.overflow = ''; } catch (_) { }

    const targetPage = String(options.redirectTo || './').replace(/\.html(?=$|[?#])/i, '');
    const cleanTarget = targetPage === 'index' ? './' : targetPage;
    const isPagesDir = window.location.pathname.includes('/pages/');
    window.location.href = cleanTarget === './'
      ? (isPagesDir ? '../' : './')
      : (isPagesDir ? `../${cleanTarget}` : cleanTarget);
  }

  window.hypeCustomerLogout = performCustomerLogout;

  // Global capture-phase delegated Log Out listener (bypasses drawer onclick="event.stopPropagation()")
  document.addEventListener(
    'click',
    (e) => {
      const btn = e.target.closest(
        '.profile-logout-btn, #customerLogoutBtn, #logoutBtn, [data-action="logout"], [data-action="customer-logout"], .profile-action-btn-item'
      );
      if (!btn || btn.id === 'adminLogoutBtn') return;

      const isExplicitLogout =
        btn.classList.contains('profile-logout-btn') ||
        btn.id === 'customerLogoutBtn' ||
        btn.id === 'logoutBtn' ||
        btn.getAttribute('data-action') === 'logout' ||
        btn.getAttribute('data-action') === 'customer-logout' ||
        /\b(log\s*out|sign\s*out)\b/i.test(btn.textContent || '');

      if (!isExplicitLogout) return;

      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      performCustomerLogout();
    },
    true
  );

  // Initialize
  initGoogleAuth();
})();
