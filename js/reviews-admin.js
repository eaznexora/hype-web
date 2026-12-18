/**
 * HYPE E-Commerce - Product Reviews Moderation Controller
 * Dedicated Page Controller: admin/reviews.html
 */
(() => {
  'use strict';

  const API_BASE =
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? 'http://localhost:5000/api'
      : '/hype/api';

  const state = {
    status: 'all',
    search: '',
    reviews: [],
    stats: {
      total: 0,
      visible: 0,
      hidden: 0,
      averageRating: 0,
    },
  };

  function getAdminToken() {
    return localStorage.getItem('hype_admin_token') || '';
  }

  function getAuthHeaders() {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getAdminToken()}`,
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

  function resolveThumb(rawPath) {
    if (!rawPath) return '../assets/images/logo.png';
    if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) return rawPath;
    let clean = rawPath.replace(/^(\.\.\/|\.\/)+/, '').replace(/^\/+/, '');
    if (clean.startsWith('hype/')) clean = clean.slice('hype/'.length);
    return `../${clean}`;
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

  function renderStars(rating) {
    const n = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
    return '★'.repeat(n) + '☆'.repeat(5 - n);
  }

  function showToast(message, type = 'success') {
    if (window.HypeUI && typeof window.HypeUI.toast === 'function') {
      window.HypeUI.toast(message, type);
      return;
    }
    const existing = document.getElementById('adminReviewToast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'adminReviewToast';
    toast.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: rgba(15, 23, 42, 0.96);
      border: 1px solid ${type === 'error' ? 'rgba(239,68,68,0.6)' : 'rgba(232,197,142,0.5)'};
      color: #fff;
      padding: 12px 20px;
      border-radius: 12px;
      font-size: 13.5px;
      font-weight: 600;
      z-index: 999999;
      box-shadow: 0 10px 30px rgba(0,0,0,0.5);
    `;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }

  async function confirmModal(opts) {
    if (typeof window.hypeConfirm === 'function') {
      return await window.hypeConfirm(opts);
    }
    return window.confirm(opts.message || 'Are you sure?');
  }

  async function checkAuth() {
    const token = getAdminToken();
    if (!token) {
      window.location.replace('login.html');
      return false;
    }
    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('hype_admin_token');
        localStorage.removeItem('hype_admin_user');
        window.location.replace('login.html');
        return false;
      }
      const data = await res.json();
      if (!data.success || !data.user || data.user.role !== 'admin') {
        localStorage.removeItem('hype_admin_token');
        localStorage.removeItem('hype_admin_user');
        window.location.replace('login.html');
        return false;
      }
      const nameEl = document.getElementById('topbarAdminName');
      if (nameEl) nameEl.textContent = data.user.name || 'HYPE Master';
      return true;
    } catch (_) {
      return true;
    }
  }

  function renderKPIs() {
    const elTotal = document.getElementById('kpiTotalReviews');
    const elVis = document.getElementById('kpiVisibleReviews');
    const elHid = document.getElementById('kpiHiddenReviews');
    const elAvg = document.getElementById('kpiAverageRating');

    if (elTotal) elTotal.textContent = Number(state.stats.total || 0).toLocaleString('en-IN');
    if (elVis) elVis.textContent = Number(state.stats.visible || 0).toLocaleString('en-IN');
    if (elHid) elHid.textContent = Number(state.stats.hidden || 0).toLocaleString('en-IN');
    if (elAvg) elAvg.textContent = `${Number(state.stats.averageRating || 0).toFixed(1)} ★`;
  }

  function renderTable() {
    const tbody = document.getElementById('reviewsTableTbody');
    const loadingEl = document.getElementById('reviewsLoadingState');
    const emptyEl = document.getElementById('reviewsEmptyState');
    if (!tbody) return;

    if (loadingEl) loadingEl.style.display = 'none';

    if (!state.reviews || state.reviews.length === 0) {
      tbody.innerHTML = '';
      if (emptyEl) emptyEl.style.display = 'block';
      return;
    }

    if (emptyEl) emptyEl.style.display = 'none';

    tbody.innerHTML = state.reviews
      .map((r) => {
        const id = escapeHtml(r._id);
        const thumbUrl = escapeHtml(resolveThumb(r.productImage));
        const isLogo = thumbUrl.includes('assets/images/logo.png');
        const prodHref = r.productSlug
          ? `../products.html?slug=${encodeURIComponent(r.productSlug)}`
          : '#';
        const statusBadge = r.isHidden
          ? `<span class="review-status-pill review-status-hidden">Hidden</span>`
          : `<span class="review-status-pill review-status-visible">Visible</span>`;
        const toggleBtnClass = r.isHidden ? 'unhide-btn' : 'hide-btn';
        const toggleLabel = r.isHidden ? 'Unhide' : 'Hide';

        return `
          <tr data-review-id="${id}">
            <td>
              <div class="review-product-cell">
                <img src="${thumbUrl}" alt="${escapeHtml(r.productName)}" class="review-product-thumb ${isLogo ? 'hype-logo-fallback' : ''}" onerror="this.onerror=null;this.src='../assets/images/logo.png';this.classList.add('hype-logo-fallback');">
                <div style="min-width: 0;">
                  <a href="${prodHref}" target="_blank" class="review-product-name" title="${escapeHtml(r.productName)}">${escapeHtml(r.productName)}</a>
                  <span class="review-product-slug">${escapeHtml(r.productSlug || '-')}</span>
                </div>
              </div>
            </td>
            <td>
              <div class="review-customer-name">${escapeHtml(r.userName || 'Customer')}</div>
              <div class="review-customer-email">${escapeHtml(r.userEmail || '—')}</div>
            </td>
            <td>
              <span class="review-rating-pill" title="${Number(r.rating)} / 5">
                <span>${Number(r.rating)}.0</span>
                <span>${renderStars(r.rating)}</span>
              </span>
            </td>
            <td>
              <div class="review-comment-text">${escapeHtml(r.comment || '')}</div>
            </td>
            <td style="font-size: 12px; color: #94A3B8; white-space: nowrap;">
              ${escapeHtml(formatDateIST(r.createdAt))}
            </td>
            <td>${statusBadge}</td>
            <td>
              <div class="review-actions-cell">
                <button type="button" class="review-mod-btn ${toggleBtnClass}" data-action="toggle-visibility" data-id="${id}">
                  <span>${toggleLabel}</span>
                </button>
                <button type="button" class="review-mod-btn delete-btn" data-action="delete" data-id="${id}" title="Delete Review Permanently">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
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

  async function fetchReviews() {
    const loadingEl = document.getElementById('reviewsLoadingState');
    const emptyEl = document.getElementById('reviewsEmptyState');
    if (loadingEl) loadingEl.style.display = 'block';
    if (emptyEl) emptyEl.style.display = 'none';

    try {
      const url = new URL(`${API_BASE}/admin/reviews`, window.location.origin);
      url.searchParams.set('status', state.status);
      if (state.search.trim()) url.searchParams.set('search', state.search.trim());

      const res = await fetch(url.toString(), { headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load reviews');
      }

      state.reviews = Array.isArray(data.reviews) ? data.reviews : [];
      state.stats = data.stats || state.stats;
      renderKPIs();
      renderTable();
    } catch (err) {
      if (loadingEl) loadingEl.style.display = 'none';
      showToast(err.message || 'Error fetching reviews.', 'error');
    }
  }

  async function toggleVisibility(reviewId) {
    try {
      const res = await fetch(`${API_BASE}/admin/reviews/${encodeURIComponent(reviewId)}/visibility`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update review visibility.');
      }
      showToast(data.message || 'Review visibility updated.', 'success');
      await fetchReviews();
    } catch (err) {
      showToast(err.message || 'Error updating review visibility.', 'error');
    }
  }

  async function deleteReview(reviewId) {
    const confirmed = await confirmModal({
      title: 'Delete Customer Review',
      message: 'Are you sure you want to permanently delete this review? Product ratings will be recalculated immediately.',
      confirmText: 'Delete Review',
      isDanger: true,
    });
    if (!confirmed) return;

    try {
      const res = await fetch(`${API_BASE}/admin/reviews/${encodeURIComponent(reviewId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete review.');
      }
      showToast(data.message || 'Review deleted.', 'success');
      await fetchReviews();
    } catch (err) {
      showToast(err.message || 'Error deleting review.', 'error');
    }
  }

  function wireEvents() {
    const pillsWrap = document.getElementById('reviewFilterPills');
    if (pillsWrap) {
      pillsWrap.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-review-filter]');
        if (!btn) return;
        pillsWrap.querySelectorAll('.timeframe-pill').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        state.status = btn.getAttribute('data-review-filter') || 'all';
        fetchReviews();
      });
    }

    const searchInput = document.getElementById('reviewSearchInput');
    if (searchInput) {
      let timer;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          state.search = e.target.value || '';
          fetchReviews();
        }, 260);
      });
    }

    const refreshBtn = document.getElementById('refreshReviewsBtn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', fetchReviews);
    }

    const tbody = document.getElementById('reviewsTableTbody');
    if (tbody) {
      tbody.addEventListener('click', (e) => {
        const toggleBtn = e.target.closest('[data-action="toggle-visibility"]');
        if (toggleBtn) {
          const id = toggleBtn.getAttribute('data-id');
          if (id) toggleVisibility(id);
          return;
        }
        const delBtn = e.target.closest('[data-action="delete"]');
        if (delBtn) {
          const id = delBtn.getAttribute('data-id');
          if (id) deleteReview(id);
        }
      });
    }
  }

  async function init() {
    wireEvents();
    const ok = await checkAuth();
    if (!ok) return;
    await fetchReviews();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
