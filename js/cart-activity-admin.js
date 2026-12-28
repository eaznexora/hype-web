/**
 * HYPE E-Commerce - Cart Activity & Abandoned Checkout Recovery Controller
 * Dedicated Page Controller: admin/cart-activity.html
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
    filter: 'abandoned',
    records: [],
    searchQuery: '',
    kpis: {
      abandonedCount2h: 0,
      checkoutDropoffsCount: 0,
      recoverableValue: 0,
      activeUnder2hCount: 0,
    },
    currentUser: null,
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

      // If non-401/403 status (e.g. 404, 500, or temporary server blip), do NOT redirect!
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
      // Network failure or server offline: do NOT redirect, fallback to cached admin user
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
   * Fetch Cart Activity telemetry from API
   */
  async function fetchCartActivity() {
    const tbody = document.getElementById('cartActivityTbody');
    if (tbody && (!state.records || state.records.length === 0)) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align:center; padding: 40px 16px; color:#94A3B8;">
            <div style="display:inline-flex; align-items:center; gap:10px;">
              <svg class="spin-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10" stroke-dasharray="32" stroke-linecap="round"></circle></svg>
              <span style="font-size:13.5px; font-weight:600;">Fetching live cart activity...</span>
            </div>
          </td>
        </tr>
      `;
    }

    try {
      const res = await fetch(`${API_BASE}/admin/cart-activity?filter=${encodeURIComponent(state.filter)}`, {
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
        throw new Error(data.error || 'Failed to fetch cart activity');
      }

      state.records = data.data || [];
      if (data.kpis) {
        state.kpis = data.kpis;
        updateKpiCards(data.kpis);
      }

      renderTable();
    } catch (err) {
      console.warn('[CART ACTIVITY ERROR]:', err.message);
      if (tbody) {
        tbody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align:center; padding: 36px 16px; color:#F87171;">
              <div style="font-weight:600; margin-bottom:4px;">Failed to load cart activity</div>
              <div style="font-size:12px; color:#94A3B8;">${escapeHtml(err.message)}</div>
            </td>
          </tr>
        `;
      }
    }
  }

  function updateKpiCards(kpis) {
    const elAbandoned = document.getElementById('cartKpiAbandoned');
    const elCheckout = document.getElementById('cartKpiCheckoutDropoffs');
    const elRecoverable = document.getElementById('cartKpiRecoverable');
    const elRecent = document.getElementById('cartKpiActiveRecent');
    const sidebarBadge = document.getElementById('sidebarCartBadge');

    if (elAbandoned) elAbandoned.textContent = (kpis.abandonedCount2h || 0).toString();
    if (elCheckout) elCheckout.textContent = (kpis.checkoutDropoffsCount || 0).toString();
    if (elRecoverable) elRecoverable.textContent = `₹${Number(kpis.recoverableValue || 0).toLocaleString('en-IN')}`;
    if (elRecent) elRecent.textContent = (kpis.activeUnder2hCount || 0).toString();

    if (sidebarBadge) {
      const c = kpis.abandonedCount2h || 0;
      sidebarBadge.textContent = c.toString();
      sidebarBadge.style.display = c > 0 ? 'inline-block' : 'none';
    }
  }

  /**
   * Render table rows with contact info, WhatsApp CTA, real images, and stage pills
   */
  function renderTable() {
    const tbody = document.getElementById('cartActivityTbody');
    const emptyState = document.getElementById('cartActivityEmptyState');
    const emptyMsg = document.getElementById('cartActivityEmptyMessage');
    if (!tbody) return;

    // Filter by search query if any
    let items = state.records || [];
    if (state.searchQuery.trim()) {
      const q = state.searchQuery.toLowerCase().trim();
      items = items.filter((r) => {
        const name = (r.customer?.name || r.userId?.name || '').toLowerCase();
        const email = (r.customer?.email || r.userId?.email || '').toLowerCase();
        const phone = (r.customer?.phone || r.userId?.phone || '').toLowerCase();
        const city = (r.shippingAddress?.city || '').toLowerCase();
        const session = (r.sessionId || '').toLowerCase();
        const prodMatch = (r.items || []).some((it) => (it.title || '').toLowerCase().includes(q));

        return (
          name.includes(q) ||
          email.includes(q) ||
          phone.includes(q) ||
          city.includes(q) ||
          session.includes(q) ||
          prodMatch
        );
      });
    }

    if (items.length === 0) {
      tbody.innerHTML = '';
      if (emptyState) {
        emptyState.style.display = 'block';
        if (emptyMsg) {
          if (state.searchQuery.trim()) {
            emptyMsg.textContent = `No cart sessions matching "${escapeHtml(state.searchQuery)}".`;
          } else if (state.filter === 'abandoned') {
            emptyMsg.textContent = 'No abandoned carts idle for 2+ hours found. Great job on customer conversions!';
          } else if (state.filter === 'checkout') {
            emptyMsg.textContent = 'No checkout drop-off sessions found.';
          } else if (state.filter === 'recent') {
            emptyMsg.textContent = 'No shoppers currently active in the last 2 hours.';
          } else {
            emptyMsg.textContent = 'No cart sessions matching this filter.';
          }
        }
      }
      return;
    }

    if (emptyState) emptyState.style.display = 'none';

    const checkoutUrl = `${window.location.origin}/checkout.html`;

    tbody.innerHTML = items
      .map((item) => {
        // Customer / Contact Details
        const name = (item.customer?.name || item.userId?.name || '').trim();
        const email = (item.customer?.email || item.userId?.email || '').trim();
        const rawPhone = (item.customer?.phone || item.userId?.phone || '').trim();
        const addr = item.shippingAddress;
        const cleanPhone = String(rawPhone).replace(/\D/g, '').slice(-10);

        let customerHtml = '';
        if (name) {
          const formattedPhone = cleanPhone.length === 10 ? `+91 ${cleanPhone}` : rawPhone;
          let addressLine = '';
          if (addr && (addr.line1 || addr.city)) {
            const parts = [addr.line1, addr.city, addr.state, addr.pincode].filter(Boolean);
            addressLine = parts.join(', ');
          }

          customerHtml = `
            <div>
              <div style="font-weight: 700; color: #F8FAFC; font-size: 13.5px; margin-bottom: 2px;">${escapeHtml(name)}</div>
              <div style="font-size: 12px; margin-bottom: 2px;">
                ${
                  cleanPhone.length === 10
                    ? `<a href="tel:+91${cleanPhone}" style="color: #60A5FA; font-weight: 600; text-decoration: none;">+91 ${cleanPhone}</a>`
                    : `<span style="color: #64748B;">${escapeHtml(formattedPhone || 'No Phone')}</span>`
                }
              </div>
              <div style="font-size: 11.5px; color: #94A3B8; margin-bottom: 3px;">
                ${escapeHtml(email || 'No email provided')}
              </div>
              ${addressLine ? `<div style="font-size: 11px; color: #64748B; line-height: 1.3;" title="${escapeHtml(addressLine)}">📍 ${escapeHtml(addressLine)}</div>` : ''}
            </div>
          `;
        } else {
          customerHtml = `
            <div>
              <div style="font-weight: 700; color: #CBD5E1; font-size: 13px;">Guest Shopper</div>
              <div style="font-size: 11px; color: #64748B; font-family: monospace; margin-top: 2px;">
                ${escapeHtml(item.sessionId ? item.sessionId.slice(0, 16) + '...' : 'Unknown Session')}
              </div>
            </div>
          `;
        }

        // Stage Pill
        const isCheckoutStage = item.stage === 'checkout';
        const stageHtml = isCheckoutStage
          ? `<span class="badge-pill badge-low-stock" style="padding: 3px 8px; font-size: 11px; font-weight: 700;"><svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"></circle></svg> Checkout</span>`
          : `<span class="badge-pill" style="background: rgba(139, 92, 246, 0.15); color: #A78BFA; border: 1px solid rgba(139, 92, 246, 0.3); padding: 3px 8px; font-size: 11px; font-weight: 700;"><svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"></circle></svg> Cart</span>`;

        // Products List & Real 44x44 Thumbnail
        const cartItems = Array.isArray(item.items) ? item.items : [];
        const firstItem = cartItems[0] || {};
        const rawFirstImg =
          (firstItem.productId && Array.isArray(firstItem.productId.images) && firstItem.productId.images[0]) ||
          firstItem.image ||
          (firstItem.productId && firstItem.productId.thumbnail) ||
          '';
        const resolvedFirstImg = resolveProductImage(rawFirstImg);
        const primaryTitle = firstItem.title || (firstItem.productId && firstItem.productId.name) || 'HYPE Drop Item';
        const totalQty = cartItems.reduce((acc, it) => acc + (it.quantity || 1), 0);
        const extraCount = cartItems.length > 1 ? ` (+${cartItems.length - 1} more)` : '';

        const metaParts = [];
        if (firstItem.size) metaParts.push(`Size: ${firstItem.size}`);
        if (firstItem.color) metaParts.push(firstItem.color);
        metaParts.push(`Qty: ${totalQty}`);
        const primaryMeta = metaParts.join(' · ');

        const productsHtml = `
          <div style="display:flex; align-items:center; gap:12px;">
            <img src="${escapeHtml(resolvedFirstImg)}" alt="${escapeHtml(primaryTitle)}" style="width: 44px; height: 44px; border-radius: 8px; object-fit: cover; border: 1px solid rgba(255,255,255,0.12); flex-shrink: 0; background: #0F172A;" onerror="this.onerror=null;this.src='${DARK_PLACEHOLDER_URI}'" />
            <div style="min-width: 0;">
              <div style="font-size: 13px; font-weight: 700; color: #F1F5F9; max-width: 220px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(primaryTitle)}">
                ${escapeHtml(primaryTitle)}${extraCount}
              </div>
              <div style="font-size: 11.5px; color: #94A3B8; margin-top: 2px;">
                ${escapeHtml(primaryMeta)}
              </div>
            </div>
          </div>
        `;

        // Cart Total
        const cartTotalHtml = `<span style="color: #F8FAFC; font-size: 13.5px; font-weight: 700;">₹${Number(item.cartTotal || 0).toLocaleString('en-IN')}</span>`;

        // Idle Duration Calculation
        const lastActive = new Date(item.lastActivityAt || item.updatedAt || Date.now());
        const diffMs = Math.max(0, Date.now() - lastActive.getTime());
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        let durationText = '';
        const isAbandoned2h = diffMs >= (2 * 60 * 60 * 1000);

        if (diffMins < 1) {
          durationText = 'Just now';
        } else if (diffMins < 60) {
          durationText = `${diffMins}m ago`;
        } else if (diffHours < 24) {
          const remainM = diffMins % 60;
          durationText = `${diffHours}h ${remainM}m ago`;
        } else {
          const diffDays = Math.floor(diffHours / 24);
          durationText = `${diffDays}d ago`;
        }

        const durationHtml = `
          <div>
            <div style="font-size: 12px; font-weight: 700; color: ${isAbandoned2h ? '#F87171' : '#34D399'};">
              ${durationText}
            </div>
            <div style="font-size: 10.5px; color: #64748B; margin-top: 1px;">
              ${lastActive.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
        `;

        // WhatsApp Recovery Button (Crisp SVG icon, clean phone)
        let recoveryHtml = '';
        if (cleanPhone.length === 10) {
          const firstName = name ? name.split(' ')[0] : 'there';
          const itemsSummary = cartItems
            .map((i) => `• ${i.title}${i.size ? ` (Size: ${i.size})` : ''} x${i.quantity || 1}`)
            .slice(0, 3)
            .join('\n');
          const moreSnippet = cartItems.length > 3 ? `\n...and ${cartItems.length - 3} more item(s)` : '';
          const totalStr = `₹${Number(item.cartTotal || 0).toLocaleString('en-IN')}`;

          const waMsg = `Hey ${firstName}! 👋\n\nWe noticed you left some exclusive items in your HYPE cart:\n${itemsSummary}${moreSnippet}\nTotal: ${totalStr}\n\nYour items are reserved for a limited time. Complete your order here:\n${checkoutUrl}\n\nNeed help with sizing or payment? Just reply to this message! ⚡`;
          const waUrl = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(waMsg)}`;

          recoveryHtml = `
            <a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="btn-glass" style="color: #25D366; border-color: rgba(37, 211, 102, 0.35); background: rgba(37, 211, 102, 0.08); padding: 5px 10px; font-size: 11px; font-weight: 600; text-decoration: none; border-radius: 8px; display: inline-flex; align-items: center; gap: 5px;" title="Send WhatsApp Recovery Message">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
              </svg>
              <span>WhatsApp</span>
            </a>
          `;
        } else {
          recoveryHtml = `<span style="color: #64748B; font-size: 11px; font-style: italic;">No Phone</span>`;
        }

        // Delete/Dismiss Button
        const actionsHtml = `
          <div style="display: inline-flex; align-items: center; justify-content: flex-end; gap: 8px;">
            ${recoveryHtml}
            <button class="btn-glass" style="padding: 6px 9px; color: #F87171; border-color: rgba(239, 68, 68, 0.25); border-radius: 8px; display: inline-flex; align-items: center; justify-content: center;" onclick="window.CartActivityAdmin.deleteSession('${item._id}')" title="Dismiss / Remove Session">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              </svg>
            </button>
          </div>
        `;

        return `
          <tr>
            <td>${customerHtml}</td>
            <td>${stageHtml}</td>
            <td>${productsHtml}</td>
            <td>${cartTotalHtml}</td>
            <td>${durationHtml}</td>
            <td style="text-align: right;">${actionsHtml}</td>
          </tr>
        `;
      })
      .join('');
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
    toast.style.zIndex = '9999';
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

  async function deleteSession(id) {
    if (!id) return;
    const confirmFn = window.hypeConfirm || (async (opts) => window.confirm(opts.message || 'Dismiss this session?'));
    const ok = await confirmFn({
      title: 'Dismiss Cart Session',
      message: 'Are you sure you want to dismiss and delete this cart activity record?',
      confirmText: 'Dismiss Permanently',
      isDanger: true,
    });
    if (!ok) return;

    try {
      const res = await fetch(`${API_BASE}/admin/cart-activity/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('hype_admin_token');
        localStorage.removeItem('hype_admin_user');
        window.location.replace('login.html');
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to dismiss session.');
      }
      showToast('Cart activity session dismissed.');
      await fetchCartActivity();
    } catch (err) {
      showToast(err.message || 'Failed to dismiss session.');
    }
  }

  // Setup Event Handlers
  function initEvents() {
    // 1. Filter Pills
    const filterContainer = document.getElementById('cartFilterPills');
    if (filterContainer) {
      filterContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-cart-filter]');
        if (!btn) return;
        e.preventDefault();

        filterContainer.querySelectorAll('button[data-cart-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');

        state.filter = btn.dataset.cartFilter || 'abandoned';
        fetchCartActivity();
      });
    }

    // 2. Refresh Button
    const refreshBtn = document.getElementById('cartActivityRefreshBtnTop');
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
          await fetchCartActivity();
          showToast('Cart activity refreshed.');
        } finally {
          refreshBtn.disabled = false;
          refreshBtn.innerHTML = origHtml;
        }
      });
    }

    // 3. Search Filter Input
    const searchInput = document.getElementById('cartSearchInput');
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
  }

  // Global interface
  window.CartActivityAdmin = {
    deleteSession,
    refresh: fetchCartActivity,
    DARK_PLACEHOLDER_URI,
  };

  // Mount on DOM Ready
  document.addEventListener('DOMContentLoaded', async () => {
    const authOk = await checkAdminAuth();
    if (!authOk) return;

    initEvents();
    await fetchCartActivity();
  });
})();
