/**
 * HYPE E-Commerce - Newsletter Subscribers Controller
 * Dedicated Page Controller: admin/inquiries.html
 */
(() => {
  'use strict';

  const API_BASE =
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? 'http://localhost:5000/api'
      : ((typeof window !== 'undefined' && window.location && (window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/'))) ? '/hype/api' : '/api');

  const state = {
    filter: 'all',
    searchQuery: '',
    inquiries: [],
    kpis: {
      totalSubscribers: 0,
      registeredCustomers: 0,
      guestSubscribers: 0,
      unreadCount: 0,
    },
    selectedInquiry: null,
  };

  function getAdminToken() {
    return localStorage.getItem('hype_admin_token');
  }

  function getAuthHeaders() {
    const token = getAdminToken();
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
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

  function cleanPhoneNumber(phone) {
    if (!phone) return '';
    let digits = String(phone).replace(/\D/g, '');
    if (digits.length === 10) {
      digits = '91' + digits;
    }
    return digits;
  }

  function formatCurrency(amount) {
    const num = Number(amount) || 0;
    return '₹' + num.toLocaleString('en-IN');
  }

  function formatDateIST(dateStr) {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '-';
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (_) {
      return '-';
    }
  }

  function getInitials(name) {
    if (!name || typeof name !== 'string') return 'NS';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function showToast(message, type = 'success') {
    const existing = document.getElementById('adminToast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'adminToast';
    toast.style.position = 'fixed';
    toast.style.bottom = '24px';
    toast.style.right = '24px';
    toast.style.background = 'rgba(15, 23, 42, 0.95)';
    toast.style.border =
      type === 'error'
        ? '1px solid rgba(239, 68, 68, 0.6)'
        : '1px solid rgba(232, 197, 142, 0.5)';
    toast.style.boxShadow =
      type === 'error'
        ? '0 10px 30px rgba(0, 0, 0, 0.5), 0 0 20px rgba(239, 68, 68, 0.3)'
        : '0 10px 30px rgba(0, 0, 0, 0.5), 0 0 20px rgba(232, 197, 142, 0.3)';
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
    toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';

    const iconSvg =
      type === 'error'
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`
        : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#E8C58E" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

    toast.innerHTML = `${iconSvg}<span>${escapeHtml(message)}</span>`;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 300);
    }, 3200);
  }

  /**
   * Fetch Newsletter Subscribers from backend
   */
  async function fetchSubscribers() {
    const loadingEl = document.getElementById('inquiriesLoadingState');
    const emptyEl = document.getElementById('inquiriesEmptyState');
    const tbody = document.getElementById('inquiriesTableTbody');

    if (loadingEl) loadingEl.style.display = 'block';
    if (emptyEl) emptyEl.style.display = 'none';

    try {
      const url = new URL(`${API_BASE}/admin/inquiries`, window.location.origin);
      if (state.filter && state.filter !== 'all') {
        url.searchParams.set('filter', state.filter);
      }
      if (state.searchQuery) {
        url.searchParams.set('search', state.searchQuery);
      }

      const res = await fetch(url.toString(), {
        headers: getAuthHeaders(),
      });

      if (res.status === 401) {
        window.location.replace('login.html');
        return;
      }

      const data = await res.json();

      if (res.ok && data.success) {
        state.inquiries = Array.isArray(data.inquiries) ? data.inquiries : [];
        if (data.kpis) {
          state.kpis = {
            totalSubscribers: data.kpis.totalSubscribers !== undefined ? data.kpis.totalSubscribers : (data.kpis.totalEntries || 0),
            registeredCustomers: data.kpis.registeredCustomers || 0,
            guestSubscribers: data.kpis.guestSubscribers !== undefined ? data.kpis.guestSubscribers : 0,
            unreadCount: data.kpis.unreadCount || 0,
          };
        }
        renderKPIs();
        renderTable();
      } else {
        showToast(data.error || 'Failed to load subscribers feed.', 'error');
        if (tbody) tbody.innerHTML = '';
        if (emptyEl) emptyEl.style.display = 'block';
      }
    } catch (err) {
      console.error('[Subscribers] Fetch error:', err);
      showToast('Network error loading subscribers feed.', 'error');
      if (emptyEl) emptyEl.style.display = 'block';
    } finally {
      if (loadingEl) loadingEl.style.display = 'none';
    }
  }

  /**
   * Render 3 Clean KPI Cards
   */
  function renderKPIs() {
    const kpiTotal = document.getElementById('kpiTotalSubscribers');
    const kpiRegistered = document.getElementById('kpiRegisteredCustomers');
    const kpiGuest = document.getElementById('kpiGuestSubscribers');

    if (kpiTotal) kpiTotal.textContent = Number(state.kpis.totalSubscribers || 0).toLocaleString('en-IN');
    if (kpiRegistered) kpiRegistered.textContent = Number(state.kpis.registeredCustomers || 0).toLocaleString('en-IN');
    if (kpiGuest) kpiGuest.textContent = Number(state.kpis.guestSubscribers || 0).toLocaleString('en-IN');

    // Update sidebar badge if present
    const sidebarBadge = document.getElementById('sidebarInquiriesBadge');
    if (sidebarBadge) {
      const unread = Number(state.kpis.unreadCount || 0);
      sidebarBadge.textContent = unread;
      sidebarBadge.style.display = unread > 0 ? 'inline-block' : 'none';
    }
  }

  /**
   * Render Subscribers Table Rows (4 Columns: Customer, Date, Status, Actions)
   */
  function renderTable() {
    const tbody = document.getElementById('inquiriesTableTbody');
    const emptyEl = document.getElementById('inquiriesEmptyState');
    if (!tbody) return;

    if (!state.inquiries || state.inquiries.length === 0) {
      tbody.innerHTML = '';
      if (emptyEl) emptyEl.style.display = 'block';
      return;
    }

    if (emptyEl) emptyEl.style.display = 'none';

    tbody.innerHTML = state.inquiries
      .map((item) => {
        const id = escapeHtml(item._id);
        const isReg = !!item.isRegisteredUser;
        const regBadge = isReg
          ? `<span class="user-badge-pill registered">Registered</span>`
          : `<span class="user-badge-pill guest">Guest</span>`;

        const displayName = escapeHtml(item.name || 'Newsletter Subscriber');
        const initials = getInitials(displayName);
        const email = escapeHtml(item.email || '-');
        const phone = escapeHtml(item.phone || '');
        const cleanPhone = cleanPhoneNumber(item.phone);

        // Address & spend telemetry
        const city = item.savedAddress && item.savedAddress.city ? escapeHtml(item.savedAddress.city) : '';
        const stateName = item.savedAddress && item.savedAddress.state ? escapeHtml(item.savedAddress.state) : '';
        const locationStr = city ? `${city}${stateName ? ', ' + stateName : ''}` : '';
        const ordersCount = Number(item.ordersCount || 0);
        const totalSpent = Number(item.totalSpent || 0);

        // Status: 'unread' / 'new' vs 'reviewed' / 'read'
        const rawStatus = item.status || 'unread';
        const isNew = rawStatus === 'unread' || rawStatus === 'new';
        const statusLabel = isNew ? 'New' : 'Reviewed';
        const statusClass = isNew ? 'sub-new' : 'sub-reviewed';

        // Direct WhatsApp Link
        const whatsappBtn = cleanPhone
          ? `<a href="https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hi ${displayName}, thank you for joining HYPE VIP Newsletter!`)}" target="_blank" class="inquiry-action-btn whatsapp" title="WhatsApp Subscriber"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg></a>`
          : '';

        return `
          <tr data-inquiry-id="${id}">
            <!-- 1. Subscriber / Customer Dossier -->
            <td>
              <div class="customer-info-cell">
                <div class="customer-avatar-circle">${initials}</div>
                <div class="customer-details-col">
                  <div class="customer-name-row">
                    <span class="customer-full-name">${displayName}</span>
                    ${regBadge}
                  </div>
                  <div>
                    <a href="mailto:${email}" class="customer-email-link" title="${email}">${email}</a>
                  </div>
                  ${phone ? `<div><a href="tel:${phone}" class="customer-phone-link"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>+91 ${phone.replace(/^91/, '')}</a></div>` : ''}
                  <div class="customer-meta-row">
                    ${locationStr ? `<span class="meta-city">${locationStr}</span> &bull; ` : ''}
                    <span class="meta-spend">${ordersCount} orders &bull; ${formatCurrency(totalSpent)}</span>
                  </div>
                </div>
              </div>
            </td>

            <!-- 2. Subscribed On (IST) -->
            <td>
              <span style="font-size: 12px; color: #CBD5E1; white-space: nowrap;">${formatDateIST(item.createdAt)}</span>
            </td>

            <!-- 3. Status (Clickable Toggle Pill) -->
            <td>
              <span class="subscriber-status-pill ${statusClass}" data-action="toggle-status" data-id="${id}" title="Click to toggle status (New / Reviewed)">
                <span class="status-dot"></span>
                <span>${statusLabel}</span>
              </span>
            </td>

            <!-- 4. Actions -->
            <td style="text-align: right;">
              <div class="inquiry-actions-row" style="justify-content: flex-end;">
                ${whatsappBtn}
                <button type="button" class="inquiry-action-btn view-details-btn" data-action="view" data-id="${id}" title="View Subscriber Dossier">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                    <circle cx="12" cy="12" r="3"></circle>
                  </svg>
                </button>
                <button type="button" class="inquiry-action-btn delete" data-action="delete" data-id="${id}" title="Delete Subscriber">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  </svg>
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  /**
   * Open Subscriber Dossier Modal
   */
  function openInquiryModal(inquiryId) {
    const item = state.inquiries.find((i) => i._id === inquiryId);
    if (!item) return;

    state.selectedInquiry = item;
    const modal = document.getElementById('inquiryDetailsModal');
    const modalBody = document.getElementById('inquiryModalBody');
    const modalWaBtn = document.getElementById('modalWhatsAppBtn');
    const modalEmailBtn = document.getElementById('modalEmailBtn');
    const modalToggleStatusBtn = document.getElementById('modalToggleStatusBtn');

    if (!modal || !modalBody) return;

    const isReg = !!item.isRegisteredUser;
    const displayName = escapeHtml(item.name || 'Newsletter Subscriber');
    const initials = getInitials(displayName);
    const email = escapeHtml(item.email || '');
    const phone = escapeHtml(item.phone || '');
    const cleanPhone = cleanPhoneNumber(phone);

    const addr = item.savedAddress || {};
    const addressStr = [addr.line1, addr.line2, addr.city, addr.state, addr.pincode]
      .filter(Boolean)
      .map(escapeHtml)
      .join(', ') || 'No shipping address on file';

    const ordersCount = Number(item.ordersCount || 0);
    const totalSpent = Number(item.totalSpent || 0);
    const isNew = item.status === 'unread' || item.status === 'new';

    modalBody.innerHTML = `
      <!-- Customer Identity Card -->
      <div class="dossier-card">
        <div style="display: flex; align-items: center; gap: 14px;">
          <div class="customer-avatar-circle" style="width: 48px; height: 48px; font-size: 16px;">${initials}</div>
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <h4 style="font-family: 'Urbanist', -apple-system, sans-serif; font-size: 16px; font-weight: 800; color: #F8FAFC; margin: 0;">${displayName}</h4>
              <span class="user-badge-pill ${isReg ? 'registered' : 'guest'}">${isReg ? 'Registered Customer' : 'Guest'}</span>
            </div>
            <div style="font-size: 12.5px; color: #94A3B8; margin-top: 4px;">
              <span>${email}</span>
              ${phone ? ` &bull; <span>+91 ${phone.replace(/^91/, '')}</span>` : ''}
            </div>
          </div>
        </div>

        <div class="dossier-grid">
          <div class="dossier-stat-item">
            <span class="dossier-stat-label">Total Store Orders</span>
            <span class="dossier-stat-value" style="color: #38BDF8;">${ordersCount} orders</span>
          </div>
          <div class="dossier-stat-item">
            <span class="dossier-stat-label">Total Spend (LTV)</span>
            <span class="dossier-stat-value" style="color: #E8C58E;">${formatCurrency(totalSpent)}</span>
          </div>
          <div class="dossier-stat-item">
            <span class="dossier-stat-label">User ID</span>
            <span class="dossier-stat-value" style="font-family: 'JetBrains Mono', monospace; font-size: 11.5px; color: #94A3B8;">${item.userId ? escapeHtml(item.userId) : 'Guest (Unregistered)'}</span>
          </div>
          <div class="dossier-stat-item">
            <span class="dossier-stat-label">Subscribed On</span>
            <span class="dossier-stat-value" style="font-size: 12px; color: #CBD5E1;">${formatDateIST(item.createdAt)}</span>
          </div>
        </div>
      </div>

      <!-- Saved Shipping Address -->
      <div class="dossier-card">
        <span class="dossier-stat-label">Saved Shipping Address</span>
        <div style="margin-top: 6px; font-size: 13px; color: #E2E8F0; line-height: 1.5;">${addressStr}</div>
      </div>

      <!-- Subscription Source Details -->
      <div class="dossier-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
          <span class="dossier-stat-label">Subscription Source</span>
          <span class="dossier-stat-label" style="color: #E8C58E; font-weight: 700;">HYPE Footer Stay in the Loop</span>
        </div>
        <div style="font-size: 12.5px; color: #94A3B8;">Captured via storefront newsletter form with real-time customer telemetry enrichment.</div>
      </div>
    `;

    // Configure outreach buttons
    if (modalWaBtn) {
      if (cleanPhone) {
        modalWaBtn.href = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hi ${displayName}, thank you for joining HYPE VIP Newsletter!`)}`;
        modalWaBtn.style.display = 'inline-flex';
      } else {
        modalWaBtn.style.display = 'none';
      }
    }

    if (modalEmailBtn) {
      if (email) {
        modalEmailBtn.href = `mailto:${email}?subject=${encodeURIComponent('Welcome to HYPE VIP Newsletter')}`;
        modalEmailBtn.style.display = 'inline-flex';
      } else {
        modalEmailBtn.style.display = 'none';
      }
    }

    if (modalToggleStatusBtn) {
      modalToggleStatusBtn.textContent = isNew ? 'Mark as Reviewed' : 'Mark as New';
      modalToggleStatusBtn.onclick = () => {
        const nextStatus = isNew ? 'reviewed' : 'new';
        toggleInquiryStatus(item._id, nextStatus);
      };
    }

    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeInquiryModal() {
    const modal = document.getElementById('inquiryDetailsModal');
    if (modal) modal.classList.remove('active');
    document.body.style.overflow = '';
    state.selectedInquiry = null;
  }

  /**
   * Toggle Subscriber Status (new / reviewed)
   */
  async function toggleInquiryStatus(id, newStatus, silent = false) {
    try {
      const res = await fetch(`${API_BASE}/admin/inquiries/${id}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const item = state.inquiries.find((i) => i._id === id);
        if (item) item.status = newStatus;

        // Recalculate unread KPI locally
        state.kpis.unreadCount = state.inquiries.filter(i => i.status === 'unread' || i.status === 'new').length;

        renderKPIs();
        renderTable();
        if (!silent) {
          const displayStatus = (newStatus === 'new' || newStatus === 'unread') ? 'New' : 'Reviewed';
          showToast(`Subscriber marked as ${displayStatus}.`, 'success');
          closeInquiryModal();
        }
      } else if (!silent) {
        showToast(data.error || 'Failed to update status.', 'error');
      }
    } catch (_) {
      if (!silent) showToast('Network error updating status.', 'error');
    }
  }

  /**
   * Delete Subscriber Entry
   */
  async function deleteInquiry(id) {
    const confirmFn =
      window.hypeConfirm ||
      ((opts) => Promise.resolve(window.confirm(opts.message || 'Delete this subscriber?')));

    const ok = await confirmFn({
      title: 'Delete Newsletter Subscriber',
      message: 'Are you sure you want to permanently remove this newsletter subscriber? This action cannot be undone.',
      confirmText: 'Delete Permanently',
      isDanger: true,
    });

    if (!ok) return;

    try {
      const res = await fetch(`${API_BASE}/admin/inquiries/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('Subscriber removed successfully.', 'success');
        state.inquiries = state.inquiries.filter((i) => i._id !== id);
        state.kpis.totalSubscribers = Math.max(0, (state.kpis.totalSubscribers || 1) - 1);
        state.kpis.unreadCount = state.inquiries.filter(i => i.status === 'unread' || i.status === 'new').length;
        renderKPIs();
        renderTable();
      } else {
        showToast(data.error || 'Failed to delete subscriber.', 'error');
      }
    } catch (_) {
      showToast('Network error deleting subscriber.', 'error');
    }
  }

  /**
   * Initialize Event Listeners
   */
  function initEvents() {
    // Refresh button
    const refreshBtn = document.getElementById('refreshInquiriesBtn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        showToast('Refreshing subscribers...', 'success');
        fetchSubscribers();
      });
    }

    // Filter pills
    const filterPills = document.getElementById('inquiryFilterPills');
    if (filterPills) {
      filterPills.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-inquiry-filter]');
        if (!btn) return;

        filterPills.querySelectorAll('[data-inquiry-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');

        state.filter = btn.getAttribute('data-inquiry-filter') || 'all';
        fetchSubscribers();
      });
    }

    // Live search input with debounce
    const searchInput = document.getElementById('inquirySearchInput');
    if (searchInput) {
      let debounceTimer = null;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          state.searchQuery = e.target.value.trim();
          fetchSubscribers();
        }, 280);
      });
    }

    // Table click listener (toggle-status, view details, delete)
    const table = document.getElementById('inquiriesTable');
    if (table) {
      table.addEventListener('click', (e) => {
        const actionEl = e.target.closest('[data-action]');
        if (!actionEl) return;
        const action = actionEl.getAttribute('data-action');
        const id = actionEl.getAttribute('data-id');

        if (action === 'toggle-status') {
          const item = state.inquiries.find((i) => i._id === id);
          if (!item) return;
          const isCurrentlyNew = item.status === 'unread' || item.status === 'new';
          const nextStatus = isCurrentlyNew ? 'reviewed' : 'new';
          toggleInquiryStatus(id, nextStatus);
        } else if (action === 'view') {
          openInquiryModal(id);
        } else if (action === 'delete') {
          deleteInquiry(id);
        }
      });
    }

    // Modal close listeners
    const modal = document.getElementById('inquiryDetailsModal');
    const closeBtn = document.getElementById('closeInquiryModalBtn');
    if (closeBtn) closeBtn.addEventListener('click', closeInquiryModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeInquiryModal();
      });
    }
  }

  // Initialize on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initEvents();
      fetchSubscribers();
    });
  } else {
    initEvents();
    fetchSubscribers();
  }
})();
