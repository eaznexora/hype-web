/**
 * HYPE E-Commerce - Customer Directory & Intelligence Controller
 * Dedicated Page Controller: admin/users.html
 */
(() => {
  'use strict';

  const API_BASE =
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? 'http://localhost:5000/api'
      : ((typeof window !== 'undefined' && window.location && (window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/'))) ? '/hype/api' : '/api');

  const RAW_PLACEHOLDER_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="%23475569" stroke-width="1.5"><rect width="24" height="24" fill="%230F172A"/><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>';
  const DARK_PLACEHOLDER_URI = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(RAW_PLACEHOLDER_SVG)}`;

  const state = {
    filter: 'all',
    records: [],
    searchQuery: '',
    kpis: {
      totalCustomers: 0,
      repeatBuyers: 0,
      totalCustomerRevenue: 0,
      newThisMonth: 0,
    },
    currentUser: null,
    selectedUser: null,
  };

  function getAdminToken() {
    return localStorage.getItem('hype_admin_token');
  }

  function getAuthHeaders() {
    const token = getAdminToken();
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Resolves relative image paths cleanly without 404s or fallback dummy model photos.
   */
  function resolveProductImage(path) {
    if (!path || typeof path !== 'string') return DARK_PLACEHOLDER_URI;
    const p = path.trim();
    if (!p) return DARK_PLACEHOLDER_URI;
    if (p.startsWith('http://') || p.startsWith('https://') || p.startsWith('data:')) {
      return p;
    }
    if (p.startsWith('assets/')) {
      return `../${p}`;
    }
    if (p.startsWith('/assets/')) {
      return `..${p}`;
    }
    if (p.startsWith('../assets/')) {
      return p;
    }
    if (p.startsWith('/uploads/') || p.startsWith('uploads/')) {
      const clean = p.startsWith('/') ? p.slice(1) : p;
      const origin =
        typeof window !== 'undefined' &&
        window.location &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
          ? 'http://localhost:5000'
          : (window.location ? window.location.origin : '');
      return `${origin}/${clean}`;
    }
    return p;
  }

  /**
   * Check admin session validity
   */
  async function checkAdminAuth() {
    const token = getAdminToken();
    if (!token) {
      window.location.replace('login.html');
      return false;
    }

    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      // ONLY redirect if the server explicitly returns HTTP 401 or 403
      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('hype_admin_token');
        localStorage.removeItem('hype_admin_user');
        window.location.replace('login.html');
        return false;
      }

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.user) {
          if (data.user.role !== 'admin') {
            localStorage.removeItem('hype_admin_token');
            localStorage.removeItem('hype_admin_user');
            window.location.replace('login.html');
            return false;
          }
          state.currentUser = data.user;
          updateAdminUI(data.user);
          return true;
        }
      }

      const cached = localStorage.getItem('hype_admin_user');
      if (cached) {
        try {
          const user = JSON.parse(cached);
          if (user && user.role === 'admin') {
            state.currentUser = user;
            updateAdminUI(user);
            return true;
          }
        } catch (_) {}
      }
      return true;
    } catch (_) {
      const cached = localStorage.getItem('hype_admin_user');
      if (cached) {
        try {
          const user = JSON.parse(cached);
          if (user && user.role === 'admin') {
            state.currentUser = user;
            updateAdminUI(user);
            return true;
          }
        } catch (_) {}
      }
      return true;
    }
  }

  function updateAdminUI(user) {
    if (!user) return;
    const name = user.name || user.email || 'HYPE Admin';
    const initials = name.slice(0, 2).toUpperCase();

    const topbarName = document.getElementById('adminUserDisplayName');
    if (topbarName) topbarName.textContent = name;

    const sidebarName = document.getElementById('sidebarUserName');
    if (sidebarName) sidebarName.textContent = name;

    document.querySelectorAll('.admin-avatar-img, .sidebar-user-avatar').forEach((el) => {
      el.textContent = initials;
    });
  }

  /**
   * Fetch customer intelligence list from API
   */
  async function fetchUsers() {
    const tbody = document.getElementById('usersTableBody');
    if (tbody && (!state.records || state.records.length === 0)) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align:center; padding: 40px 16px; color:#94A3B8;">
            <div style="display:inline-flex; align-items:center; gap:10px;">
              <svg class="spin-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10" stroke-dasharray="32" stroke-linecap="round"></circle></svg>
              <span style="font-size:13.5px; font-weight:600;">Loading customer directory...</span>
            </div>
          </td>
        </tr>
      `;
    }

    try {
      const res = await fetch(`${API_BASE}/admin/users?tab=${encodeURIComponent(state.filter)}`, {
        headers: getAuthHeaders(),
      });

      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('hype_admin_token');
        localStorage.removeItem('hype_admin_user');
        window.location.replace('login.html');
        return;
      }

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch users');
      }

      state.records = data.data || [];
      if (data.kpis) {
        state.kpis = data.kpis;
        updateKpiCards(data.kpis);
      }

      renderTable();
    } catch (err) {
      console.warn('[USERS ERROR]:', err.message);
      if (tbody) {
        tbody.innerHTML = `
          <tr>
            <td colspan="5" style="text-align:center; padding: 36px 16px; color:#F87171;">
              <div style="font-weight:600; margin-bottom:4px;">Failed to load customers</div>
              <div style="font-size:12px; color:#94A3B8;">${escapeHtml(err.message)}</div>
            </td>
          </tr>
        `;
      }
    }
  }

  function updateKpiCards(kpis) {
    const elTotal = document.getElementById('userKpiTotalCustomers');
    const elRepeat = document.getElementById('userKpiRepeatBuyers');
    const elRev = document.getElementById('userKpiRevenue');
    const elNew = document.getElementById('userKpiNewMonth');

    if (elTotal) elTotal.textContent = (kpis.totalCustomers || 0).toLocaleString('en-IN');
    if (elRepeat) elRepeat.textContent = (kpis.repeatBuyers || 0).toLocaleString('en-IN');
    if (elRev) elRev.textContent = `₹${Number(kpis.totalCustomerRevenue || 0).toLocaleString('en-IN')}`;
    if (elNew) elNew.textContent = (kpis.newThisMonth || 0).toLocaleString('en-IN');
  }

  /**
   * Render table rows with contact info, location, spend, and actions
   */
  function renderTable() {
    const tbody = document.getElementById('usersTableBody');
    const emptyState = document.getElementById('usersEmptyState');
    const emptyMsg = document.getElementById('usersEmptyMessage');
    if (!tbody) return;

    let items = state.records || [];
    if (state.searchQuery.trim()) {
      const q = state.searchQuery.toLowerCase().trim();
      items = items.filter((u) => {
        const name = (u.name || '').toLowerCase();
        const email = (u.email || '').toLowerCase();
        const phone = (u.phone || '').toLowerCase();
        const city = (u.primaryCity || '').toLowerCase();
        const stateName = (u.primaryState || '').toLowerCase();
        const pin = (u.primaryPincode || '').toLowerCase();

        return (
          name.includes(q) ||
          email.includes(q) ||
          phone.includes(q) ||
          city.includes(q) ||
          stateName.includes(q) ||
          pin.includes(q)
        );
      });
    }

    if (items.length === 0) {
      tbody.innerHTML = '';
      if (emptyState) {
        emptyState.style.display = 'block';
        if (emptyMsg) {
          if (state.searchQuery.trim()) {
            emptyMsg.textContent = `No customers matching "${escapeHtml(state.searchQuery)}".`;
          } else if (state.filter === 'repeat') {
            emptyMsg.textContent = 'No repeat buyers found with 2 or more placed orders.';
          } else if (state.filter === 'address') {
            emptyMsg.textContent = 'No customers with saved shipping addresses found.';
          } else if (state.filter === 'admins') {
            emptyMsg.textContent = 'No admin accounts matching this filter.';
          } else {
            emptyMsg.textContent = 'No customer accounts registered yet.';
          }
        }
      }
      return;
    }

    if (emptyState) emptyState.style.display = 'none';

    tbody.innerHTML = items
      .map((user) => {
        const name = user.name || 'Anonymous Shopper';
        const initials = name
          .split(' ')
          .filter(Boolean)
          .slice(0, 2)
          .map((p) => p[0].toUpperCase())
          .join('') || 'CU';

        const joinedStr = user.createdAt
          ? `Joined ${new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}`
          : 'Joined recently';

        // Auth Pill & Blocked Pill
        let authBadgeHtml = '';
        if (user.role === 'admin') {
          authBadgeHtml = `<span class="badge-pill badge-in-stock" style="font-size: 10.5px; padding: 2px 7px;">Admin</span>`;
        } else if (user.isGoogleAuth) {
          authBadgeHtml = `<span class="badge-pill" style="font-size: 10.5px; padding: 2px 7px; background: rgba(59, 130, 246, 0.15); color: #60A5FA; border: 1px solid rgba(59, 130, 246, 0.3);">Google</span>`;
        } else if (user.authBadge === 'Email') {
          authBadgeHtml = `<span class="badge-pill" style="font-size: 10.5px; padding: 2px 7px; background: rgba(139, 92, 246, 0.15); color: #A78BFA; border: 1px solid rgba(139, 92, 246, 0.3);">Email</span>`;
        } else {
          authBadgeHtml = `<span class="badge-pill" style="font-size: 10.5px; padding: 2px 7px; background: rgba(245, 158, 11, 0.15); color: #FBBF24; border: 1px solid rgba(245, 158, 11, 0.3);">Guest</span>`;
        }

        const isBlocked = Boolean(user.isBlocked);
        const blockedPillHtml = isBlocked
          ? `<span class="badge-pill" style="font-size: 10px; padding: 2px 7px; background: rgba(239, 68, 68, 0.18); color: #F87171; border: 1px solid rgba(239, 68, 68, 0.45);">Blocked</span>`
          : '';

        // Customer Column
        const customerHtml = `
          <div style="display: flex; align-items: center; gap: 12px;">
            <div class="user-avatar-initials">${escapeHtml(initials)}</div>
            <div style="min-width: 0;">
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <span style="font-weight: 700; color: #F8FAFC; font-size: 13.5px;">${escapeHtml(name)}</span>
                ${authBadgeHtml}
                ${blockedPillHtml}
              </div>
              <div style="font-size: 11px; color: #64748B; margin-top: 2px;">
                ${joinedStr}
              </div>
            </div>
          </div>
        `;

        // Contact Column
        const cleanPhone = user.cleanPhone || '';
        const formattedPhone = cleanPhone.length === 10 ? `+91 ${cleanPhone}` : user.phone || '';
        const contactHtml = `
          <div>
            <div style="font-size: 12.5px; margin-bottom: 2px;">
              ${
                cleanPhone.length === 10
                  ? `<a href="tel:+91${cleanPhone}" onclick="event.stopPropagation();" style="color: #60A5FA; font-weight: 600; text-decoration: none;">+91 ${cleanPhone}</a>`
                  : `<span style="color: #64748B;">${escapeHtml(formattedPhone || 'No Phone')}</span>`
              }
            </div>
            <div style="font-size: 11.5px; color: #94A3B8;">
              ${escapeHtml(user.email || 'No email')}
            </div>
          </div>
        `;

        // Location Column
        const locationHtml = `
          <div>
            <div style="font-size: 12.5px; color: #CBD5E1; font-weight: 600;">
              ${escapeHtml(user.location || '—')}
            </div>
            ${
              user.primaryPincode
                ? `<div style="font-size: 11px; color: #64748B; margin-top: 2px;">PIN: ${escapeHtml(user.primaryPincode)}</div>`
                : ''
            }
          </div>
        `;

        // Orders & Spend Column
        const ordersCount = user.ordersCount || 0;
        const totalSpend = Number(user.totalSpend || 0);
        const ordersHtml = `
          <div>
            <div style="font-size: 12.5px; font-weight: 600; color: #E2E8F0;">
              ${ordersCount} ${ordersCount === 1 ? 'Order' : 'Orders'}
            </div>
            <div style="font-size: 13.5px; font-weight: 700; color: #F59E0B; margin-top: 2px;">
              ₹${totalSpend.toLocaleString('en-IN')}
            </div>
          </div>
        `;

        // Quick Actions Column
        let waBtn = '';
        let callBtn = '';
        if (cleanPhone.length === 10) {
          const firstName = name.split(' ')[0] || 'there';
          const waMsg = `Hi ${firstName}! ⚡ Thanks for shopping with HYPE. How can our team assist you today?`;
          const waUrl = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(waMsg)}`;

          waBtn = `
            <a href="${waUrl}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();" class="btn-glass" style="color: #25D366; background: rgba(37, 211, 102, 0.08); border-color: rgba(37, 211, 102, 0.3); padding: 5px 9px; font-size: 11px; font-weight: 600; border-radius: 8px; text-decoration: none; display: inline-flex; align-items: center; gap: 5px;" title="WhatsApp Customer">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
              </svg>
              <span>WhatsApp</span>
            </a>
          `;

          callBtn = `
            <a href="tel:+91${cleanPhone}" onclick="event.stopPropagation();" class="btn-glass" style="color: #60A5FA; background: rgba(59, 130, 246, 0.08); border-color: rgba(59, 130, 246, 0.3); padding: 5px 9px; font-size: 11px; font-weight: 600; border-radius: 8px; text-decoration: none; display: inline-flex; align-items: center; gap: 5px;" title="Call Customer">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
              </svg>
              <span>Call</span>
            </a>
          `;
        }

        const detailsBtn = `
          <button class="btn-glass" style="padding: 5px 9px; font-size: 11px; font-weight: 600; border-radius: 8px; display: inline-flex; align-items: center; gap: 5px; color: #F8FAFC;" onclick="event.stopPropagation(); window.UsersAdmin.openDossier('${user._id}')">
            <span>Dossier</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </button>
        `;

        const safeName = (user.name || 'User').replace(/'/g, "\\'");

        const blockBtn = `
          <button class="btn-glass" style="width: 34px; height: 34px; padding: 0; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; ${
            isBlocked
              ? 'background: rgba(239, 68, 68, 0.18); border-color: rgba(239, 68, 68, 0.45); color: #F87171;'
              : 'color: #F59E0B; border-color: rgba(245, 158, 11, 0.3); background: rgba(245, 158, 11, 0.08);'
          }" onclick="event.stopPropagation(); window.UsersAdmin.toggleBlockUser('${user._id}', '${escapeHtml(safeName)}', ${isBlocked});" title="${isBlocked ? 'Unblock User' : 'Block User'}" aria-label="${isBlocked ? 'Unblock User' : 'Block User'}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line>
            </svg>
          </button>
        `;

        const deleteBtn = `
          <button class="btn-glass" style="width: 34px; height: 34px; padding: 0; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; color: #EF4444; border-color: rgba(239, 68, 68, 0.3); background: rgba(239, 68, 68, 0.08);" onclick="event.stopPropagation(); window.UsersAdmin.deleteUser('${user._id}', '${escapeHtml(safeName)}');" title="Delete User Permanently" aria-label="Delete User">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        `;

        const actionsHtml = `
          <div style="display: inline-flex; align-items: center; justify-content: flex-end; gap: 6px;">
            ${waBtn}
            ${callBtn}
            ${detailsBtn}
            ${blockBtn}
            ${deleteBtn}
          </div>
        `;

        return `
          <tr class="user-row-clickable" onclick="window.UsersAdmin.openDossier('${user._id}')" title="Click to view complete customer dossier">
            <td>${customerHtml}</td>
            <td>${contactHtml}</td>
            <td>${locationHtml}</td>
            <td>${ordersHtml}</td>
            <td style="text-align: right;">${actionsHtml}</td>
          </tr>
        `;
      })
      .join('');
  }

  /**
   * Open Full Customer Dossier Popup Modal
   */
  async function openDossier(userId) {
    if (!userId) return;

    const backdrop = document.getElementById('dossierModalBackdrop');
    if (!backdrop) return;

    // Reset fields to loading state
    const nameEl = document.getElementById('dossierUserName');
    if (nameEl) nameEl.textContent = 'Loading dossier...';

    backdrop.classList.add('active');
    document.body.style.overflow = 'hidden';

    try {
      const res = await fetch(`${API_BASE}/admin/users/${userId}`, {
        headers: getAuthHeaders(),
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const resData = await res.json();
      if (!resData.success || !resData.data) {
        throw new Error(resData.error || 'Failed to load customer dossier.');
      }

      const { user, orders, cartActivity, allAddresses, metrics } = resData.data;
      state.selectedUser = resData.data;

      // Populate Header
      const userName = user.name || 'Anonymous Shopper';
      const initials = userName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0].toUpperCase())
        .join('') || 'CU';

      const avatarEl = document.getElementById('dossierAvatar');
      if (avatarEl) avatarEl.textContent = initials;
      if (nameEl) nameEl.textContent = userName;

      const roleBadge = document.getElementById('dossierRoleBadge');
      if (roleBadge) {
        roleBadge.textContent = user.role === 'admin' ? 'Admin' : 'Customer';
        roleBadge.className = `badge-pill ${user.role === 'admin' ? 'badge-in-stock' : ''}`;
      }

      const authBadge = document.getElementById('dossierAuthBadge');
      if (authBadge) {
        authBadge.textContent = user.authBadge || 'Email';
      }

      const memberSinceEl = document.getElementById('dossierMemberSince');
      if (memberSinceEl) {
        memberSinceEl.textContent = user.createdAt
          ? `Member since: ${new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}`
          : 'Member since: —';
      }

      const userIdEl = document.getElementById('dossierUserId');
      if (userIdEl) {
        userIdEl.textContent = `ID: ${user._id}`;
      }

      // WhatsApp & Call Header Buttons
      const cleanPhone = user.cleanPhone || '';
      const waBtn = document.getElementById('dossierWhatsAppBtn');
      const callBtn = document.getElementById('dossierCallBtn');

      if (cleanPhone.length === 10) {
        const firstName = userName.split(' ')[0] || 'there';
        const waMsg = `Hi ${firstName}! ⚡ This is the HYPE concierge team reaching out regarding your account. How can we help you today?`;
        if (waBtn) {
          waBtn.href = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(waMsg)}`;
          waBtn.style.opacity = '1';
          waBtn.style.pointerEvents = 'auto';
        }
        if (callBtn) {
          callBtn.href = `tel:+91${cleanPhone}`;
          callBtn.style.opacity = '1';
          callBtn.style.pointerEvents = 'auto';
        }
      } else {
        if (waBtn) {
          waBtn.href = '#';
          waBtn.style.opacity = '0.35';
          waBtn.style.pointerEvents = 'none';
        }
        if (callBtn) {
          callBtn.href = '#';
          callBtn.style.opacity = '0.35';
          callBtn.style.pointerEvents = 'none';
        }
      }

      // Block & Delete Header Buttons
      const isBlocked = Boolean(user.isBlocked);
      const dossierBlockBtn = document.getElementById('dossierBlockBtn');
      const dossierDeleteBtn = document.getElementById('dossierDeleteBtn');

      if (dossierBlockBtn) {
        dossierBlockBtn.title = isBlocked ? 'Unblock User' : 'Block User';
        dossierBlockBtn.setAttribute('aria-label', dossierBlockBtn.title);
        dossierBlockBtn.style.color = isBlocked ? '#F87171' : '#F59E0B';
        dossierBlockBtn.style.background = isBlocked ? 'rgba(239, 68, 68, 0.18)' : 'rgba(245, 158, 11, 0.08)';
        dossierBlockBtn.style.borderColor = isBlocked ? 'rgba(239, 68, 68, 0.45)' : 'rgba(245, 158, 11, 0.3)';
        dossierBlockBtn.onclick = () => window.UsersAdmin.toggleBlockUser(user._id, userName, isBlocked);
      }

      if (dossierDeleteBtn) {
        dossierDeleteBtn.onclick = () => window.UsersAdmin.deleteUser(user._id, userName);
      }

      // 1. Overview Grid
      const overviewGrid = document.getElementById('dossierOverviewGrid');
      if (overviewGrid) {
        overviewGrid.innerHTML = `
          <div class="dossier-data-box">
            <div class="dossier-data-label">Full Name</div>
            <div class="dossier-data-value">${escapeHtml(userName)}</div>
          </div>
          <div class="dossier-data-box">
            <div class="dossier-data-label">Mobile Phone</div>
            <div class="dossier-data-value" style="color: ${cleanPhone ? '#60A5FA' : '#64748B'};">
              ${cleanPhone ? `+91 ${cleanPhone}` : 'No phone recorded'}
            </div>
          </div>
          <div class="dossier-data-box">
            <div class="dossier-data-label">Email Address</div>
            <div class="dossier-data-value" style="font-size: 12.5px;">${escapeHtml(user.email || '—')}</div>
          </div>
          <div class="dossier-data-box">
            <div class="dossier-data-label">Sign-Up Method</div>
            <div class="dossier-data-value">${escapeHtml(user.authBadge || 'Email')}</div>
          </div>
          <div class="dossier-data-box">
            <div class="dossier-data-label">Total Placed Orders</div>
            <div class="dossier-data-value">${metrics.totalOrders || 0}</div>
          </div>
          <div class="dossier-data-box">
            <div class="dossier-data-label">Lifetime Spend</div>
            <div class="dossier-data-value" style="color: #F59E0B;">₹${Number(metrics.totalSpend || 0).toLocaleString('en-IN')}</div>
          </div>
          <div class="dossier-data-box">
            <div class="dossier-data-label">Average Order Value</div>
            <div class="dossier-data-value">₹${Number(metrics.aov || 0).toLocaleString('en-IN')}</div>
          </div>
          <div class="dossier-data-box">
            <div class="dossier-data-label">Last Order Placed</div>
            <div class="dossier-data-value" style="font-size: 12.5px;">
              ${metrics.lastOrderDate ? new Date(metrics.lastOrderDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Never'}
            </div>
          </div>
        `;
      }

      // 2. Delivery Addresses
      const addrGrid = document.getElementById('dossierAddressesGrid');
      if (addrGrid) {
        if (!allAddresses || allAddresses.length === 0) {
          addrGrid.innerHTML = `
            <div style="grid-column: 1 / -1; padding: 18px; text-align: center; color: #64748B; font-size: 13px; background: rgba(15, 23, 42, 0.4); border-radius: 12px;">
              No saved or past delivery addresses on file for this customer.
            </div>
          `;
        } else {
          addrGrid.innerHTML = allAddresses
            .map((addr) => {
              const fullAddr = [addr.line1, addr.line2, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ');
              return `
                <div class="dossier-address-card">
                  <div style="display: flex; align-items: center; justify-content: space-between;">
                    <span style="font-weight: 700; font-size: 12.5px; color: #E2E8F0;">${escapeHtml(addr.label || 'Address')}</span>
                    ${addr.isDefault ? '<span class="badge-pill" style="font-size: 10px; padding: 1px 6px;">Default</span>' : ''}
                  </div>
                  <div style="font-size: 12px; color: #94A3B8; line-height: 1.4;">
                    ${escapeHtml(fullAddr)}
                  </div>
                  ${addr.phone ? `<div style="font-size: 11.5px; color: #60A5FA; margin-top: 2px;">Phone: ${escapeHtml(addr.phone)}</div>` : ''}
                </div>
              `;
            })
            .join('');
        }
      }

      // 3. Complete Order History
      const ordersContainer = document.getElementById('dossierOrdersList');
      if (ordersContainer) {
        if (!orders || orders.length === 0) {
          ordersContainer.innerHTML = `
            <div style="padding: 24px; text-align: center; color: #64748B; font-size: 13px; background: rgba(15, 23, 42, 0.4); border-radius: 12px;">
              No orders placed by this customer yet.
            </div>
          `;
        } else {
          ordersContainer.innerHTML = orders
            .map((ord) => {
              const ordDate = ord.createdAt
                ? new Date(ord.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                : '—';

              const statusColor =
                ord.status === 'delivered'
                  ? '#34D399'
                  : ord.status === 'shipped'
                  ? '#60A5FA'
                  : ord.status === 'cancelled'
                  ? '#F87171'
                  : '#FBBF24';

              const itemsHtml = (ord.items || [])
                .map((it) => {
                  const resolvedImg = resolveProductImage(it.image);
                  const meta = [it.size ? `Size: ${it.size}` : '', it.color ? it.color : '', `Qty: ${it.quantity || 1}`].filter(Boolean).join(' · ');
                  return `
                    <div style="display: flex; align-items: center; gap: 10px; background: rgba(15, 23, 42, 0.5); padding: 6px 10px; border-radius: 8px;">
                      <img src="${escapeHtml(resolvedImg)}" alt="${escapeHtml(it.name || '')}" class="dossier-thumb-img" onerror="this.onerror=null;this.src='${DARK_PLACEHOLDER_URI}'" />
                      <div style="min-width: 0; flex: 1;">
                        <div style="font-size: 12.5px; font-weight: 600; color: #F1F5F9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                          ${escapeHtml(it.name || 'Drop Item')}
                        </div>
                        <div style="font-size: 11px; color: #94A3B8;">${escapeHtml(meta)} &bull; ₹${Number(it.price || 0).toLocaleString('en-IN')}</div>
                      </div>
                    </div>
                  `;
                })
                .join('');

              return `
                <div class="dossier-order-item">
                  <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
                    <div style="display: flex; align-items: center; gap: 8px;">
                      <span style="font-weight: 700; color: #F8FAFC; font-size: 13.5px;">#${escapeHtml(ord.orderNumber)}</span>
                      <span class="badge-pill" style="font-size: 11px; padding: 2px 7px; color: ${statusColor}; border-color: ${statusColor}40;">
                        ${escapeHtml(ord.status || 'Processing')}
                      </span>
                      <span style="font-size: 11px; color: #64748B;">${ordDate}</span>
                    </div>
                    <div style="font-weight: 700; font-size: 14px; color: #F8FAFC;">
                      Total: ₹${Number(ord.totalAmount || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; margin-top: 4px;">
                    ${itemsHtml}
                  </div>
                </div>
              `;
            })
            .join('');
        }
      }

      // 4. Wishlist & Current Cart
      const wishlistContainer = document.getElementById('dossierWishlistList');
      const wishlistCountBadge = document.getElementById('dossierWishlistCountBadge');
      const wishlistItems = Array.isArray(user.wishlist) ? user.wishlist : [];

      if (wishlistCountBadge) {
        wishlistCountBadge.textContent = `${wishlistItems.length} ${wishlistItems.length === 1 ? 'item' : 'items'}`;
      }

      if (wishlistContainer) {
        if (wishlistItems.length === 0) {
          wishlistContainer.innerHTML = `
            <div style="font-size: 12px; color: #64748B; padding: 12px; text-align: center;">
              No saved wishlist items.
            </div>
          `;
        } else {
          wishlistContainer.innerHTML = wishlistItems
            .map((item) => {
              const img = (item.images && item.images[0]) || '';
              const resolvedImg = resolveProductImage(img);
              const title = item.title || item.name || 'Drop Product';
              return `
                <div style="display: flex; align-items: center; gap: 10px; background: rgba(15, 23, 42, 0.45); padding: 8px 10px; border-radius: 8px;">
                  <img src="${escapeHtml(resolvedImg)}" alt="${escapeHtml(title)}" class="dossier-thumb-img" onerror="this.onerror=null;this.src='${DARK_PLACEHOLDER_URI}'" />
                  <div style="min-width: 0; flex: 1;">
                    <div style="font-size: 12.5px; font-weight: 600; color: #F1F5F9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                      ${escapeHtml(title)}
                    </div>
                    <div style="font-size: 11.5px; color: #F59E0B; font-weight: 700;">₹${Number(item.price || 0).toLocaleString('en-IN')}</div>
                  </div>
                </div>
              `;
            })
            .join('');
        }
      }

      // Active Cart Box
      const cartContainer = document.getElementById('dossierCartItemsList');
      const cartStatusBadge = document.getElementById('dossierCartStatusBadge');

      if (cartActivity && Array.isArray(cartActivity.items) && cartActivity.items.length > 0) {
        if (cartStatusBadge) {
          cartStatusBadge.textContent = `${cartActivity.items.length} in ${cartActivity.stage || 'cart'} (₹${Number(cartActivity.cartTotal || 0).toLocaleString('en-IN')})`;
          cartStatusBadge.className = 'badge-pill badge-low-stock';
        }

        if (cartContainer) {
          cartContainer.innerHTML = cartActivity.items
            .map((it) => {
              const resolvedImg = resolveProductImage(it.image);
              const meta = [it.size ? `Size: ${it.size}` : '', it.color ? it.color : '', `Qty: ${it.quantity || 1}`].filter(Boolean).join(' · ');
              return `
                <div style="display: flex; align-items: center; gap: 10px; background: rgba(15, 23, 42, 0.45); padding: 8px 10px; border-radius: 8px;">
                  <img src="${escapeHtml(resolvedImg)}" alt="${escapeHtml(it.title || '')}" class="dossier-thumb-img" onerror="this.onerror=null;this.src='${DARK_PLACEHOLDER_URI}'" />
                  <div style="min-width: 0; flex: 1;">
                    <div style="font-size: 12.5px; font-weight: 600; color: #F1F5F9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                      ${escapeHtml(it.title || 'Cart Item')}
                    </div>
                    <div style="font-size: 11px; color: #94A3B8;">${escapeHtml(meta)} &bull; ₹${Number(it.price || 0).toLocaleString('en-IN')}</div>
                  </div>
                </div>
              `;
            })
            .join('');
        }
      } else {
        if (cartStatusBadge) {
          cartStatusBadge.textContent = 'No active cart';
          cartStatusBadge.className = 'badge-pill';
        }
        if (cartContainer) {
          cartContainer.innerHTML = `
            <div style="font-size: 12px; color: #64748B; padding: 12px; text-align: center;">
              No items currently sitting in cart session.
            </div>
          `;
        }
      }
    } catch (err) {
      if (nameEl) nameEl.textContent = 'Failed to load dossier';
      console.error('[DOSSIER ERROR]:', err);
    }
  }

  function closeDossier() {
    const backdrop = document.getElementById('dossierModalBackdrop');
    if (backdrop) backdrop.classList.remove('active');
    document.body.style.overflow = '';
  }

  // Setup Event Handlers
  function initEvents() {
    // 1. Filter Pills
    const filterContainer = document.getElementById('userFilterPills');
    if (filterContainer) {
      filterContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-user-filter]');
        if (!btn) return;
        e.preventDefault();

        filterContainer.querySelectorAll('button[data-user-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');

        state.filter = btn.dataset.userFilter || 'all';
        fetchUsers();
      });
    }

    // 2. Refresh Button
    const refreshBtn = document.getElementById('usersRefreshBtnTop');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        refreshBtn.disabled = true;
        const origHtml = refreshBtn.innerHTML;
        refreshBtn.innerHTML = `
          <svg class="spin-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="2" x2="12" y2="6"></line><line x1="12" y1="18" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="6" y2="12"></line><line x1="18" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line></svg>
          <span>Refreshing...</span>
        `;
        try {
          await fetchUsers();
        } finally {
          refreshBtn.disabled = false;
          refreshBtn.innerHTML = origHtml;
        }
      });
    }

    // 3. Search Filter Input
    const searchInput = document.getElementById('userSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.searchQuery = searchInput.value;
        renderTable();
      });
    }

    // 4. Mobile Drawer Toggle
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    if (mobileMenuBtn && window.AdminSidebar && typeof window.AdminSidebar.open === 'function') {
      mobileMenuBtn.addEventListener('click', () => window.AdminSidebar.open());
    }

    // 5. Close Dossier Modal Events
    const closeBtn = document.getElementById('dossierCloseBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        closeDossier();
      });
    }

    const backdrop = document.getElementById('dossierModalBackdrop');
    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          closeDossier();
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDossier();
      }
    });
  }

  function showToast(message) {
    const existing = document.getElementById('adminToast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'adminToast';
    toast.style.position = 'fixed';
    toast.style.bottom = '24px';
    toast.style.right = '24px';
    toast.style.background = 'rgba(15, 23, 42, 0.95)';
    toast.style.border = '1px solid rgba(59, 130, 246, 0.5)';
    toast.style.boxShadow = '0 10px 30px rgba(0, 0, 0, 0.5), 0 0 20px rgba(37, 99, 235, 0.3)';
    toast.style.color = '#FFFFFF';
    toast.style.padding = '12px 20px';
    toast.style.borderRadius = '12px';
    toast.style.fontSize = '13.5px';
    toast.style.fontWeight = '600';
    toast.style.zIndex = '999999';
    toast.style.display = 'flex';
    toast.style.alignItems = 'center';
    toast.style.gap = '10px';
    toast.style.backdropFilter = 'blur(12px)';
    toast.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
      <span>${escapeHtml(message)}</span>
    `;

    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 400);
    }, 3200);
  }

  async function toggleBlockUser(userId, userName, currentBlocked) {
    if (!userId) return;
    const isBlocking = !currentBlocked;
    const confirmFn = window.hypeConfirm || (async (opts) => window.confirm(opts.message || 'Proceed?'));
    const ok = await confirmFn({
      title: isBlocking ? `Block ${userName}?` : `Restore access for ${userName}?`,
      message: isBlocking
        ? 'This user will be immediately signed out and restricted from placing orders or accessing their account until unblocked.'
        : 'This user will be permitted to log in, browse, and place orders again.',
      confirmText: isBlocking ? 'Block Account' : 'Unblock Account',
      isDanger: isBlocking,
    });
    if (!ok) return;

    try {
      const res = await fetch(`${API_BASE}/admin/users/${userId}/block`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update user block status.');
      }

      showToast(data.message || (isBlocking ? 'User blocked.' : 'User unblocked.'));
      await fetchUsers();

      const backdrop = document.getElementById('dossierModalBackdrop');
      if (backdrop && backdrop.classList.contains('active') && state.selectedUser?.user?._id === userId) {
        await openDossier(userId);
      }
    } catch (err) {
      showToast(err.message || 'Action failed.');
    }
  }

  async function deleteUser(userId, userName) {
    if (!userId) return;
    const confirmFn = window.hypeConfirm || (async (opts) => window.confirm(opts.message || 'Delete user?'));
    const ok = await confirmFn({
      title: `Delete ${userName}?`,
      message: 'This permanently removes the user account and saved profile data. This action cannot be undone.',
      confirmText: 'Delete Permanently',
      isDanger: true,
    });
    if (!ok) return;

    try {
      const res = await fetch(`${API_BASE}/admin/users/${userId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete user.');
      }

      showToast('User account permanently deleted.');
      closeDossier();
      await fetchUsers();
    } catch (err) {
      showToast(err.message || 'Failed to delete user.');
    }
  }

  // Global interface
  window.UsersAdmin = {
    openDossier,
    closeDossier,
    toggleBlockUser,
    deleteUser,
    refresh: fetchUsers,
    DARK_PLACEHOLDER_URI,
  };

  // Mount on DOM Ready
  document.addEventListener('DOMContentLoaded', async () => {
    const authOk = await checkAdminAuth();
    if (!authOk) return;

    initEvents();
    await fetchUsers();
  });
})();
