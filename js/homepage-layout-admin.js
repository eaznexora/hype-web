/**
 * HYPE E-Commerce - Homepage Layout Stack Manager Controller
 * Drag-and-drop ordering + visibility controls for all homepage banners and product rows.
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
    blocks: [],
    isCustomized: false,
    hasUnsavedChanges: false,
    dragIndex: null,
    promoBadgeEnabled: true,
    promoBadgeText: 'Upto 20% Off on Selected Products',
    promoBadgeLink: '',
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

  function showToast(msg, type = 'success') {
    if (typeof window.hypeToast === 'function') {
      window.hypeToast(msg, type);
    }
  }

  function getTypeMeta(type) {
    switch (type) {
      case 'hero-carousel':
        return { pill: 'Hero Carousel', cls: 'type-hero' };
      case 'promo-grid':
        return { pill: '4-Card Mini Promos', cls: 'type-promo' };
      case 'attention-banner':
        return { pill: 'Attention Banner', cls: 'type-attention' };
      case 'product-section':
      default:
        return { pill: 'Product Row', cls: 'type-product' };
    }
  }

  function resolveAdminThumbUrl(rawPath) {
    if (!rawPath) return '';
    if (rawPath.startsWith('http://') || rawPath.startsWith('https://') || rawPath.startsWith('data:')) {
      return rawPath;
    }
    let clean = String(rawPath).replace(/^(\.\.\/|\.\/)+/, '').replace(/^\/+/, '');
    if (clean.startsWith('hype/')) clean = clean.slice('hype/'.length);
    return `../${clean}`;
  }

  function buildPreviewThumbHtml(block) {
    const type = block.type;
    const imgs = Array.isArray(block.previewImages) ? block.previewImages.filter(Boolean) : [];
    const single = block.previewImage || imgs[0] || '';

    if (type === 'promo-grid' && imgs.length > 0) {
      const tiles = imgs.slice(0, 4).map((p) => {
        const src = escapeHtml(resolveAdminThumbUrl(p));
        return `<img src="${src}" alt="" loading="lazy" onerror="this.src='../assets/images/logo.png'">`;
      }).join('');
      return `<div class="layout-thumb-box"><div class="layout-thumb-grid-2x2">${tiles}</div></div>`;
    }

    if (type === 'attention-banner') {
      if (imgs.length >= 2) {
        const tiles = imgs.slice(0, 4).map((p) => {
          const src = escapeHtml(resolveAdminThumbUrl(p));
          return `<img src="${src}" alt="" loading="lazy" onerror="this.src='../assets/images/logo.png'">`;
        }).join('');
        return `<div class="layout-thumb-box"><div class="layout-thumb-grid-2x2">${tiles}</div></div>`;
      }
      if (single) {
        const src = escapeHtml(resolveAdminThumbUrl(single));
        return `<div class="layout-thumb-box"><img src="${src}" class="layout-thumb-img" alt="" loading="lazy" onerror="this.src='../assets/images/logo.png'"></div>`;
      }
    }

    if (type === 'hero-carousel' && single) {
      const src = escapeHtml(resolveAdminThumbUrl(single));
      return `<div class="layout-thumb-box"><img src="${src}" class="layout-thumb-img" alt="" loading="lazy" onerror="this.src='../assets/images/logo.png'"></div>`;
    }

    if (type === 'product-section') {
      return `
        <div class="layout-thumb-box">
          <div class="layout-thumb-icon-box" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
              <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
              <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
              <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
            </svg>
          </div>
        </div>
      `;
    }

    return `
      <div class="layout-thumb-box">
        <div class="layout-thumb-icon-box" style="background: rgba(56, 189, 248, 0.12); color: #7DD3FC;" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2"></rect>
            <circle cx="8.5" cy="8.5" r="1.5"></circle>
            <polyline points="21 15 16 10 5 21"></polyline>
          </svg>
        </div>
      </div>
    `;
  }

  function syncToolbarState() {
    const modeBadge = document.getElementById('layoutModeBadge');
    const unsavedBadge = document.getElementById('layoutUnsavedBadge');
    if (modeBadge) {
      modeBadge.classList.toggle('is-custom', state.isCustomized);
      modeBadge.textContent = state.isCustomized ? 'Custom Stack Active' : 'Default Interleaved Stack';
    }
    if (unsavedBadge) {
      unsavedBadge.classList.toggle('active', state.hasUnsavedChanges);
    }
  }

  function markUnsaved() {
    state.hasUnsavedChanges = true;
    syncToolbarState();
  }

  function moveBlock(fromIdx, toIdx) {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= state.blocks.length || toIdx >= state.blocks.length) {
      return;
    }
    const [moved] = state.blocks.splice(fromIdx, 1);
    state.blocks.splice(toIdx, 0, moved);
    state.blocks.forEach((b, i) => {
      b.order = i;
    });
    markUnsaved();
    renderStackList();
  }

  function renderStackList() {
    const listEl = document.getElementById('layoutStackList');
    const loadingEl = document.getElementById('layoutLoadingState');
    if (!listEl) return;

    if (loadingEl) loadingEl.style.display = 'none';
    listEl.style.display = 'flex';

    listEl.innerHTML = state.blocks
      .map((block, idx) => {
        const meta = getTypeMeta(block.type);
        const visible = block.isVisible !== false;
        const editHref = escapeHtml(block.editUrl || 'homepage-banners.html');

        return `
          <div class="layout-block-card ${visible ? '' : 'is-hidden-block'}" draggable="true" data-index="${idx}" data-key="${escapeHtml(block.key)}">
            <div class="layout-block-left">
              <span class="drag-grip-handle" title="Drag to reorder">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                  <circle cx="9" cy="6" r="1"></circle><circle cx="15" cy="6" r="1"></circle>
                  <circle cx="9" cy="12" r="1"></circle><circle cx="15" cy="12" r="1"></circle>
                  <circle cx="9" cy="18" r="1"></circle><circle cx="15" cy="18" r="1"></circle>
                </svg>
              </span>

              <span class="layout-order-num">#${idx + 1}</span>

              ${buildPreviewThumbHtml(block)}

              <div class="layout-block-info">
                <div class="layout-block-title-row">
                  <span class="layout-block-title">${escapeHtml(block.label || block.key)}</span>
                  <span class="layout-type-pill ${meta.cls}">${escapeHtml(meta.pill)}</span>
                </div>
                <span class="layout-block-meta">${escapeHtml(block.meta || block.key)}</span>
              </div>
            </div>

            <div class="layout-block-right">
              <div class="layout-nudge-group">
                <button type="button" class="layout-nudge-btn" data-action="move-up" data-index="${idx}" ${idx === 0 ? 'disabled' : ''} title="Move Up">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>
                </button>
                <button type="button" class="layout-nudge-btn" data-action="move-down" data-index="${idx}" ${idx === state.blocks.length - 1 ? 'disabled' : ''} title="Move Down">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
                </button>
              </div>

              <div class="layout-visibility-wrap" title="Toggle storefront visibility">
                <span class="layout-vis-text ${visible ? '' : 'is-off'}">${visible ? 'Visible' : 'Hidden'}</span>
                <label class="switch" style="margin: 0;">
                  <input type="checkbox" class="layout-vis-checkbox" data-index="${idx}" ${visible ? 'checked' : ''}>
                  <span class="slider"></span>
                </label>
              </div>

              <a href="${editHref}" class="layout-edit-link">Edit Content</a>
            </div>
          </div>
        `;
      })
      .join('');

    wireDragHandlers();
  }

  function wireDragHandlers() {
    const listEl = document.getElementById('layoutStackList');
    if (!listEl) return;

    const cards = Array.from(listEl.querySelectorAll('.layout-block-card'));
    cards.forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        const idx = parseInt(card.getAttribute('data-index'), 10);
        state.dragIndex = idx;
        card.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(idx));
        }
      });

      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (state.dragIndex === null) return;
        const targetIdx = parseInt(card.getAttribute('data-index'), 10);
        if (targetIdx === state.dragIndex) return;

        const rect = card.getBoundingClientRect();
        const isAfter = (e.clientY - rect.top) > rect.height / 2;
        card.classList.toggle('drop-below', isAfter);
        card.classList.toggle('drop-above', !isAfter);
      });

      card.addEventListener('dragleave', () => {
        card.classList.remove('drop-above', 'drop-below');
      });

      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('drop-above', 'drop-below');
        if (state.dragIndex === null) return;
        const rawTarget = parseInt(card.getAttribute('data-index'), 10);
        const rect = card.getBoundingClientRect();
        const isAfter = (e.clientY - rect.top) > rect.height / 2;

        let destIdx = isAfter ? rawTarget + 1 : rawTarget;
        if (state.dragIndex < destIdx) destIdx -= 1;
        moveBlock(state.dragIndex, destIdx);
        state.dragIndex = null;
      });

      card.addEventListener('dragend', () => {
        state.dragIndex = null;
        cards.forEach((c) => c.classList.remove('is-dragging', 'drop-above', 'drop-below'));
      });
    });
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
        window.location.replace('login.html');
        return false;
      }
      const data = await res.json();
      if (!data.success || !data.user || data.user.role !== 'admin') {
        window.location.replace('login.html');
        return false;
      }
      const nameEl = document.getElementById('topbarAdminName');
      if (nameEl && data.user.name) nameEl.textContent = data.user.name;
      return true;
    } catch (_) {
      return true;
    }
  }

  function renderPromoBadgePreview() {
    const toggle = document.getElementById('promoBadgeToggle');
    const textInput = document.getElementById('promoBadgeTextInput');
    const linkInput = document.getElementById('promoBadgeLinkInput');
    const visText = document.getElementById('promoBadgeVisText');
    const livePill = document.getElementById('promoBadgeLivePill');
    const previewText = document.getElementById('promoBadgePreviewText');
    const previewStatus = document.getElementById('promoBadgePreviewStatus');

    const enabled = toggle ? Boolean(toggle.checked) : state.promoBadgeEnabled;
    const textVal = textInput ? textInput.value : state.promoBadgeText;
    const linkVal = linkInput ? linkInput.value.trim() : state.promoBadgeLink;
    const trimmed = String(textVal || '').trim();

    state.promoBadgeEnabled = enabled;
    state.promoBadgeText = textVal;
    state.promoBadgeLink = linkVal;

    if (visText) {
      visText.textContent = enabled ? 'Visible' : 'Hidden';
      visText.classList.toggle('is-off', !enabled);
    }
    if (previewText) {
      previewText.textContent = trimmed || 'Hidden when copy is empty';
    }
    if (livePill) {
      livePill.classList.toggle('is-dimmed', !enabled || !trimmed);
    }
    if (previewStatus) {
      if (!enabled) previewStatus.textContent = 'Live Pill Preview (Hidden on Storefront)';
      else if (!trimmed) previewStatus.textContent = 'Live Pill Preview (Empty Copy — Hidden)';
      else if (linkVal) previewStatus.textContent = `Live Pill Preview (Clickable → ${linkVal})`;
      else previewStatus.textContent = 'Live Pill Preview';
    }
  }

  function hydratePromoBadgeForm(data) {
    state.promoBadgeEnabled = data.promoBadgeEnabled !== false;
    state.promoBadgeText = typeof data.promoBadgeText === 'string'
      ? data.promoBadgeText
      : 'Upto 20% Off on Selected Products';
    state.promoBadgeLink = typeof data.promoBadgeLink === 'string' ? data.promoBadgeLink : '';

    const toggle = document.getElementById('promoBadgeToggle');
    const textInput = document.getElementById('promoBadgeTextInput');
    const linkInput = document.getElementById('promoBadgeLinkInput');
    if (toggle) toggle.checked = state.promoBadgeEnabled;
    if (textInput) textInput.value = state.promoBadgeText;
    if (linkInput) linkInput.value = state.promoBadgeLink;

    renderPromoBadgePreview();
  }

  async function savePromoBadge() {
    const btn = document.getElementById('btnSavePromoBadge');
    const toggle = document.getElementById('promoBadgeToggle');
    const textInput = document.getElementById('promoBadgeTextInput');
    const linkInput = document.getElementById('promoBadgeLinkInput');

    try {
      if (btn) {
        btn.disabled = true;
        btn.style.opacity = '0.7';
      }
      const res = await fetch(`${API_BASE}/admin/homepage-layout`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          promoBadgeEnabled: toggle ? Boolean(toggle.checked) : true,
          promoBadgeText: textInput ? textInput.value.trim() : '',
          promoBadgeLink: linkInput ? linkInput.value.trim() : '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save promo badge.');
      }
      hydratePromoBadgeForm(data);
      showToast(data.message || 'Homepage promo badge saved!', 'success');
    } catch (err) {
      showToast(err.message || 'Error saving promo badge.', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.style.opacity = '1';
      }
    }
  }

  async function loadLayout() {
    try {
      const res = await fetch(`${API_BASE}/admin/homepage-layout`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load homepage layout.');
      }
      state.blocks = Array.isArray(data.homepageLayout) ? data.homepageLayout : [];
      state.isCustomized = Boolean(data.isCustomized);
      state.hasUnsavedChanges = false;
      hydratePromoBadgeForm(data);
      syncToolbarState();
      renderStackList();
    } catch (err) {
      showToast(err.message || 'Error loading homepage layout.', 'error');
    }
  }

  async function saveLayout() {
    const btn = document.getElementById('btnSaveLayout');
    try {
      if (btn) {
        btn.disabled = true;
        btn.style.opacity = '0.7';
      }
      const payload = state.blocks.map((b, i) => ({
        key: b.key,
        type: b.type,
        label: b.label || '',
        order: i,
        isVisible: b.isVisible !== false,
        attentionBannerId: b.attentionBannerId || '',
        bannerType: b.bannerType || '',
        slotNumber: b.slotNumber !== undefined && b.slotNumber !== null ? b.slotNumber : null,
      }));

      const toggle = document.getElementById('promoBadgeToggle');
      const textInput = document.getElementById('promoBadgeTextInput');
      const linkInput = document.getElementById('promoBadgeLinkInput');

      const res = await fetch(`${API_BASE}/admin/homepage-layout`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          homepageLayout: payload,
          promoBadgeEnabled: toggle ? Boolean(toggle.checked) : state.promoBadgeEnabled,
          promoBadgeText: textInput ? textInput.value.trim() : state.promoBadgeText,
          promoBadgeLink: linkInput ? linkInput.value.trim() : state.promoBadgeLink,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save homepage layout.');
      }

      state.blocks = Array.isArray(data.homepageLayout) ? data.homepageLayout : state.blocks;
      state.isCustomized = true;
      state.hasUnsavedChanges = false;
      syncToolbarState();
      renderStackList();
      showToast(data.message || 'Homepage layout saved cleanly!', 'success');
    } catch (err) {
      showToast(err.message || 'Error saving homepage layout.', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.style.opacity = '1';
      }
    }
  }

  async function resetLayout() {
    const confirmed = typeof window.hypeConfirm === 'function'
      ? await window.hypeConfirm({
          title: 'Reset Homepage Layout',
          message: 'Restore the default interleaved homepage section order and show all active sections?',
          confirmText: 'Reset Default',
          cancelText: 'Cancel',
          danger: true,
        })
      : false;
    if (!confirmed) return;

    const btn = document.getElementById('btnResetLayout');
    try {
      if (btn) btn.disabled = true;
      const res = await fetch(`${API_BASE}/admin/homepage-layout/reset`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to reset homepage layout.');
      }

      state.blocks = Array.isArray(data.homepageLayout) ? data.homepageLayout : [];
      state.isCustomized = false;
      state.hasUnsavedChanges = false;
      syncToolbarState();
      renderStackList();
      showToast(data.message || 'Homepage layout restored to default order.', 'success');
    } catch (err) {
      showToast(err.message || 'Error resetting homepage layout.', 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function wireEvents() {
    const listEl = document.getElementById('layoutStackList');
    if (listEl) {
      listEl.addEventListener('click', (e) => {
        const upBtn = e.target.closest('[data-action="move-up"]');
        if (upBtn) {
          const idx = parseInt(upBtn.getAttribute('data-index'), 10);
          moveBlock(idx, idx - 1);
          return;
        }
        const downBtn = e.target.closest('[data-action="move-down"]');
        if (downBtn) {
          const idx = parseInt(downBtn.getAttribute('data-index'), 10);
          moveBlock(idx, idx + 1);
        }
      });

      listEl.addEventListener('change', (e) => {
        if (!e.target.classList.contains('layout-vis-checkbox')) return;
        const idx = parseInt(e.target.getAttribute('data-index'), 10);
        if (state.blocks[idx]) {
          state.blocks[idx].isVisible = Boolean(e.target.checked);
          markUnsaved();
          renderStackList();
        }
      });
    }

    const saveBtn = document.getElementById('btnSaveLayout');
    if (saveBtn) saveBtn.addEventListener('click', saveLayout);

    const resetBtn = document.getElementById('btnResetLayout');
    if (resetBtn) resetBtn.addEventListener('click', resetLayout);

    const saveBadgeBtn = document.getElementById('btnSavePromoBadge');
    if (saveBadgeBtn) saveBadgeBtn.addEventListener('click', savePromoBadge);

    const promoToggle = document.getElementById('promoBadgeToggle');
    if (promoToggle) promoToggle.addEventListener('change', renderPromoBadgePreview);

    const promoText = document.getElementById('promoBadgeTextInput');
    if (promoText) promoText.addEventListener('input', renderPromoBadgePreview);

    const promoLink = document.getElementById('promoBadgeLinkInput');
    if (promoLink) promoLink.addEventListener('input', renderPromoBadgePreview);
  }

  async function init() {
    wireEvents();
    const ok = await checkAuth();
    if (!ok) return;
    await loadLayout();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
