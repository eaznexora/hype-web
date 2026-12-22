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
    categories: [],
    homepageSectionsMap: new Map(),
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

  function getTypeMeta(type, block) {
    switch (type) {
      case 'hero-carousel':
        return { pill: 'Hero Carousel', cls: 'type-hero' };
      case 'promo-grid':
        return { pill: '4-Card Mini Promos', cls: 'type-promo' };
      case 'attention-banner': {
        const isSix = block && (block.layoutVariant === '6-image' || block.bannerType === '6-image');
        return { pill: isSix ? '6-Image Showcase' : 'Attention Banner', cls: 'type-attention' };
      }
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
        const meta = getTypeMeta(block.type, block);
        const visible = block.isVisible !== false;
        const editHref = escapeHtml(block.editUrl || 'homepage-banners.html');
        const editActionHtml = block.type === 'product-section'
          ? `<button type="button" class="layout-edit-link" data-action="edit-product-row" data-slot="${Number(block.slotNumber || 1)}">Edit Content</button>`
          : (block.isCustom && (block.type === 'hero-carousel' || block.type === 'promo-grid')
              ? ''
              : `<a href="${editHref}" class="layout-edit-link">Edit Content</a>`);
        const deleteBtnHtml = block.isCustom
          ? `<button type="button" class="layout-del-btn" data-action="delete-block" data-index="${idx}" title="Delete Custom Section" aria-label="Delete ${escapeHtml(block.label || block.key)}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg></button>`
          : '';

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

              ${editActionHtml}
              ${deleteBtnHtml}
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
      const [layoutRes, secRes, catRes] = await Promise.all([
        fetch(`${API_BASE}/admin/homepage-layout`, { headers: getAuthHeaders() }),
        fetch(`${API_BASE}/admin/homepage-sections`, { headers: getAuthHeaders() }).catch(() => null),
        fetch(`${API_BASE}/categories`).catch(() => null),
      ]);
      const data = await layoutRes.json();
      if (!layoutRes.ok || !data.success) {
        throw new Error(data.error || 'Failed to load homepage layout.');
      }

      if (secRes && secRes.ok) {
        const secJson = await secRes.json().catch(() => null);
        const list = (secJson && secJson.data) || [];
        state.homepageSectionsMap = new Map(list.map((s) => [Number(s.slotNumber), s]));
      }
      if (catRes && catRes.ok) {
        const catJson = await catRes.json().catch(() => null);
        state.categories = (catJson && (catJson.all || catJson.categories || catJson.data)) || [];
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

  // ==========================================================================
  // SEARCH-AND-ADD PRODUCT PICKER + PRODUCT ROW EDITOR + "+ ADD SECTION" BUILDER
  // ==========================================================================
  function initProductPicker(containerEl, initialProducts = []) {
    let selected = (initialProducts || []).map((p) => ({
      _id: String(p._id || p.id || p),
      name: p.name || 'Product',
      price: Number(p.price || p.sellingPrice || 0),
      image: p.image || (Array.isArray(p.images) && p.images[0]) || '',
      categoryName: p.categoryName || (p.category && p.category.name) || '',
    }));

    containerEl.innerHTML = `
      <div class="picker-box">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:12px; font-weight:700; color:#E2E8F0;">Search &amp; Add Products</span>
          <span class="picker-count-pill" style="font-size:11px; color:#FFEABD; background:rgba(255,234,189,0.12); padding:2px 8px; border-radius:999px;">0 selected</span>
        </div>
        <div class="picker-search-wrap">
          <input type="text" class="form-input picker-search-input" placeholder="Type product title or slug to search...">
          <div class="picker-dropdown"></div>
        </div>
        <div class="picker-selected-list"></div>
      </div>
    `;

    const searchInput = containerEl.querySelector('.picker-search-input');
    const dropdown = containerEl.querySelector('.picker-dropdown');
    const selectedList = containerEl.querySelector('.picker-selected-list');
    const countPill = containerEl.querySelector('.picker-count-pill');
    let debounceTimer = null;

    function renderSelected() {
      if (countPill) countPill.textContent = `${selected.length} selected`;
      if (selected.length === 0) {
        selectedList.innerHTML = `<div style="font-size:12px; color:#64748B; text-align:center; padding:10px;">No products hand-picked yet. Use search above to add products.</div>`;
        return;
      }
      selectedList.innerHTML = selected
        .map((p, idx) => {
          const thumb = escapeHtml(resolveAdminThumbUrl(p.image || 'assets/images/logo.png'));
          return `
            <div class="picker-selected-row">
              <span style="font-size:11px; color:#64748B; width:20px;">#${idx + 1}</span>
              <img src="${thumb}" class="picker-thumb" alt="" onerror="this.src='../assets/images/logo.png'">
              <div style="flex:1; min-width:0;">
                <div style="font-size:12.5px; font-weight:600; color:#F8FAFC; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(p.name)}</div>
                <div style="font-size:11px; color:#94A3B8;">₹${Number(p.price || 0).toLocaleString('en-IN')}</div>
              </div>
              <button type="button" class="layout-nudge-btn picker-up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="Move Up">&uarr;</button>
              <button type="button" class="layout-nudge-btn picker-down" data-idx="${idx}" ${idx === selected.length - 1 ? 'disabled' : ''} title="Move Down">&darr;</button>
              <button type="button" class="layout-del-btn picker-remove" data-idx="${idx}" style="width:28px; height:28px;" title="Remove">&times;</button>
            </div>
          `;
        })
        .join('');
    }

    async function runSearch(query) {
      try {
        const res = await fetch(
          `${API_BASE}/admin/products/search?q=${encodeURIComponent(query)}&limit=18`,
          { headers: getAuthHeaders() }
        );
        const data = await res.json();
        const items = (data && data.products) || [];
        if (items.length === 0) {
          dropdown.innerHTML = `<div style="padding:12px; text-align:center; font-size:12px; color:#64748B;">No matching products found.</div>`;
        } else {
          const pickedIds = new Set(selected.map((s) => s._id));
          dropdown.innerHTML = items
            .map((p) => {
              const isAdded = pickedIds.has(String(p._id));
              const thumb = escapeHtml(resolveAdminThumbUrl(p.image || 'assets/images/logo.png'));
              return `
                <div class="picker-result-row">
                  <img src="${thumb}" class="picker-thumb" alt="" onerror="this.src='../assets/images/logo.png'">
                  <div style="flex:1; min-width:0;">
                    <div style="font-size:12.5px; font-weight:600; color:#F8FAFC; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(p.name)}</div>
                    <div style="font-size:11px; color:#94A3B8;">₹${Number(p.price || 0).toLocaleString('en-IN')}${p.categoryName ? ` &middot; ${escapeHtml(p.categoryName)}` : ''}</div>
                  </div>
                  <button type="button" class="btn-glass picker-add-btn" data-product='${escapeHtml(JSON.stringify(p))}' ${isAdded ? 'disabled style="opacity:0.5; padding:4px 10px; font-size:11.5px;"' : 'style="padding:4px 10px; font-size:11.5px; color:#FFEABD; border-color:rgba(255,234,189,0.45);"'}>${isAdded ? 'Added' : '+ Add'}</button>
                </div>
              `;
            })
            .join('');
        }
        dropdown.classList.add('is-open');
      } catch (err) {
        console.warn('[PRODUCT SEARCH ERROR]:', err);
      }
    }

    searchInput.addEventListener('focus', () => {
      runSearch(searchInput.value.trim());
    });

    searchInput.addEventListener('input', () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => runSearch(searchInput.value.trim()), 240);
    });

    dropdown.addEventListener('click', (e) => {
      const addBtn = e.target.closest('.picker-add-btn');
      if (!addBtn || addBtn.disabled) return;
      try {
        const prod = JSON.parse(addBtn.getAttribute('data-product'));
        if (!selected.some((s) => s._id === String(prod._id))) {
          selected.push({
            _id: String(prod._id),
            name: prod.name,
            price: Number(prod.price || 0),
            image: prod.image || '',
            categoryName: prod.categoryName || '',
          });
          renderSelected();
          addBtn.disabled = true;
          addBtn.textContent = 'Added';
          addBtn.style.opacity = '0.5';
        }
      } catch (_) {}
    });

    selectedList.addEventListener('click', (e) => {
      const upBtn = e.target.closest('.picker-up');
      if (upBtn) {
        const i = parseInt(upBtn.getAttribute('data-idx'), 10);
        if (i > 0) {
          const [m] = selected.splice(i, 1);
          selected.splice(i - 1, 0, m);
          renderSelected();
        }
        return;
      }
      const downBtn = e.target.closest('.picker-down');
      if (downBtn) {
        const i = parseInt(downBtn.getAttribute('data-idx'), 10);
        if (i < selected.length - 1) {
          const [m] = selected.splice(i, 1);
          selected.splice(i + 1, 0, m);
          renderSelected();
        }
        return;
      }
      const rmBtn = e.target.closest('.picker-remove');
      if (rmBtn) {
        const i = parseInt(rmBtn.getAttribute('data-idx'), 10);
        selected.splice(i, 1);
        renderSelected();
        if (dropdown.classList.contains('is-open')) runSearch(searchInput.value.trim());
      }
    });

    document.addEventListener('click', (e) => {
      if (!containerEl.contains(e.target)) {
        dropdown.classList.remove('is-open');
      }
    });

    renderSelected();
    return {
      getSelectedIds: () => selected.map((s) => s._id),
    };
  }

  function buildCategoryOptionsHtml(selectedSlug) {
    const l1AndAll = (state.categories || []).slice();
    if (l1AndAll.length === 0) return '<option value="">No categories available</option>';
    return l1AndAll
      .map((c) => {
        const sel = (c.slug || '').toLowerCase() === String(selectedSlug || '').toLowerCase() ? 'selected' : '';
        return `<option value="${escapeHtml(c.slug)}" ${sel}>${escapeHtml(c.name)} (${escapeHtml(c.slug)})</option>`;
      })
      .join('');
  }

  function openProductRowEditorModal(slotNumber) {
    const backdrop = document.getElementById('productRowEditorModalBackdrop');
    const body = document.getElementById('productRowModalBody');
    const titleEl = document.getElementById('productRowModalTitle');
    if (!backdrop || !body) return;

    const sec = state.homepageSectionsMap.get(Number(slotNumber)) || {
      slotNumber,
      title: 'Featured Drops',
      filterType: 'latest',
      categorySlug: '',
      productIds: [],
      maxItems: 6,
      viewAllUrl: 'categories.html',
      isActive: true,
    };

    if (titleEl) titleEl.textContent = `Edit Product Grid Row (Slot #${slotNumber})`;

    body.innerHTML = `
      <form id="formEditProductRow">
        <div style="display:grid; grid-template-columns: 1fr 160px; gap:12px;">
          <div class="form-group">
            <label class="form-label" for="editRowTitle">Section Heading *</label>
            <input type="text" id="editRowTitle" class="form-input" value="${escapeHtml(sec.title || '')}" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="editRowMaxItems">Max Items</label>
            <select id="editRowMaxItems" class="form-select">
              ${[4, 6, 8, 10, 12].map((n) => `<option value="${n}" ${Number(sec.maxItems || 6) === n ? 'selected' : ''}>${n} Items</option>`).join('')}
            </select>
          </div>
        </div>
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-top:12px;">
          <div class="form-group">
            <label class="form-label" for="editRowFilterType">Filter Mode</label>
            <select id="editRowFilterType" class="form-select">
              <option value="latest" ${sec.filterType === 'latest' ? 'selected' : ''}>Latest Drops</option>
              <option value="trending" ${sec.filterType === 'trending' ? 'selected' : ''}>Trending</option>
              <option value="category" ${sec.filterType === 'category' ? 'selected' : ''}>Specific Category</option>
              <option value="manual" ${sec.filterType === 'manual' ? 'selected' : ''}>Manual Selection (Hand-pick Products)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="editRowViewAll">View All URL</label>
            <input type="text" id="editRowViewAll" class="form-input" value="${escapeHtml(sec.viewAllUrl || 'categories.html')}">
          </div>
        </div>
        <div class="form-group" id="editRowCategoryGroup" style="margin-top:12px; display:${sec.filterType === 'category' ? 'block' : 'none'};">
          <label class="form-label" for="editRowCategorySlug">Target Category</label>
          <select id="editRowCategorySlug" class="form-select">${buildCategoryOptionsHtml(sec.categorySlug)}</select>
        </div>
        <div id="editRowPickerGroup" style="margin-top:12px; display:${sec.filterType === 'manual' ? 'block' : 'none'};"></div>
        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:18px; padding-top:14px; border-top:1px solid rgba(255,255,255,0.08);">
          <button type="button" class="btn-glass" id="btnCancelProductRowEdit">Cancel</button>
          <button type="submit" class="btn-primary" id="btnSaveProductRowModal">Save Product Row</button>
        </div>
      </form>
    `;

    const pickerContainer = document.getElementById('editRowPickerGroup');
    const picker = initProductPicker(pickerContainer, Array.isArray(sec.productIds) ? sec.productIds : []);
    const filterSel = document.getElementById('editRowFilterType');
    const catGroup = document.getElementById('editRowCategoryGroup');

    filterSel.addEventListener('change', () => {
      catGroup.style.display = filterSel.value === 'category' ? 'block' : 'none';
      pickerContainer.style.display = filterSel.value === 'manual' ? 'block' : 'none';
    });

    document.getElementById('btnCancelProductRowEdit').addEventListener('click', () => {
      backdrop.classList.remove('is-open');
    });

    document.getElementById('formEditProductRow').addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveBtn = document.getElementById('btnSaveProductRowModal');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      try {
        const res = await fetch(`${API_BASE}/admin/homepage-sections/${slotNumber}`, {
          method: 'PUT',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            title: document.getElementById('editRowTitle').value.trim(),
            filterType: filterSel.value,
            categorySlug: document.getElementById('editRowCategorySlug').value,
            productIds: picker.getSelectedIds(),
            maxItems: Number(document.getElementById('editRowMaxItems').value) || 6,
            viewAllUrl: document.getElementById('editRowViewAll').value.trim() || 'categories.html',
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update product row.');
        backdrop.classList.remove('is-open');
        showToast(data.message || 'Product row saved!');
        await loadLayout();
      } catch (err) {
        showToast(err.message || 'Failed to update product row.', 'error');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Product Row';
      }
    });

    backdrop.classList.add('is-open');
  }

  function openAddSectionModal() {
    const backdrop = document.getElementById('addSectionModalBackdrop');
    const body = document.getElementById('addSectionModalBody');
    const backBtn = document.getElementById('btnAddSectionBack');
    const titleEl = document.getElementById('addSectionModalTitle');
    if (!backdrop || !body) return;

    function renderStep1() {
      if (backBtn) backBtn.style.display = 'none';
      if (titleEl) titleEl.textContent = 'Add Section to Homepage';
      body.innerHTML = `
        <div class="layout-type-grid">
          <button type="button" class="layout-type-option" data-pick-type="hero-carousel">
            <span class="layout-type-pill type-hero">Big Banner</span>
            <span class="layout-type-option-title">Big Banner (Hero Carousel)</span>
            <span class="layout-type-option-desc">Full-width responsive hero banner with desktop &amp; mobile imagery and click destination.</span>
          </button>
          <button type="button" class="layout-type-option" data-pick-type="promo-grid">
            <span class="layout-type-pill type-promo">Promo Grid</span>
            <span class="layout-type-option-title">4-Card Mini Promo Banners</span>
            <span class="layout-type-option-desc">4 quick-link visual promo tiles arranged side-by-side cleanly on desktop &amp; mobile.</span>
          </button>
          <button type="button" class="layout-type-option" data-pick-type="product-section">
            <span class="layout-type-pill type-product">Product Row</span>
            <span class="layout-type-option-title">Product Grid Row</span>
            <span class="layout-type-option-desc">Add a new product row powered by Latest, Trending, Category, or Search &amp; Add hand-picked products.</span>
          </button>
          <button type="button" class="layout-type-option" data-pick-type="attention-banner">
            <span class="layout-type-pill type-attention">Showcase</span>
            <span class="layout-type-option-title">6-Image Showcase Banner</span>
            <span class="layout-type-option-desc">Spotlight showcase grid with background art, title artwork, and 6 (or 4) clickable cards.</span>
          </button>
        </div>
      `;

      body.querySelectorAll('[data-pick-type]').forEach((btn) => {
        btn.addEventListener('click', () => renderStep2(btn.getAttribute('data-pick-type')));
      });
    }

    function renderStep2(type) {
      if (backBtn) {
        backBtn.style.display = 'inline-flex';
        backBtn.onclick = renderStep1;
      }

      if (type === 'product-section') {
        if (titleEl) titleEl.textContent = 'Add Product Grid Row';
        body.innerHTML = `
          <form id="formAddProductRow">
            <div style="display:grid; grid-template-columns: 1fr 150px; gap:12px;">
              <div class="form-group">
                <label class="form-label" for="addSecTitle">Section Heading *</label>
                <input type="text" id="addSecTitle" class="form-input" placeholder="e.g. Limited Grails, Summer Drops" required>
              </div>
              <div class="form-group">
                <label class="form-label" for="addSecMaxItems">Max Items</label>
                <select id="addSecMaxItems" class="form-select">
                  <option value="4">4 Items</option>
                  <option value="6" selected>6 Items</option>
                  <option value="8">8 Items</option>
                  <option value="12">12 Items</option>
                </select>
              </div>
            </div>
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-top:12px;">
              <div class="form-group">
                <label class="form-label" for="addSecFilter">Filter Mode</label>
                <select id="addSecFilter" class="form-select">
                  <option value="latest">Latest Drops</option>
                  <option value="trending">Trending</option>
                  <option value="category">Specific Category</option>
                  <option value="manual" selected>Manual Selection (Search &amp; Add)</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label" for="addSecViewAll">View All Link</label>
                <input type="text" id="addSecViewAll" class="form-input" value="categories.html">
              </div>
            </div>
            <div class="form-group" id="addSecCatGroup" style="margin-top:12px; display:none;">
              <label class="form-label" for="addSecCategory">Target Category</label>
              <select id="addSecCategory" class="form-select">${buildCategoryOptionsHtml('')}</select>
            </div>
            <div id="addSecPickerContainer" style="margin-top:12px;"></div>
            <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:18px; padding-top:14px; border-top:1px solid rgba(255,255,255,0.08);">
              <button type="submit" class="btn-primary" id="btnCreateProductRow">Add Product Row</button>
            </div>
          </form>
        `;

        const pickerContainer = document.getElementById('addSecPickerContainer');
        const picker = initProductPicker(pickerContainer, []);
        const filterSel = document.getElementById('addSecFilter');
        const catGroup = document.getElementById('addSecCatGroup');
        filterSel.addEventListener('change', () => {
          catGroup.style.display = filterSel.value === 'category' ? 'block' : 'none';
          pickerContainer.style.display = filterSel.value === 'manual' ? 'block' : 'none';
        });

        document.getElementById('formAddProductRow').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = document.getElementById('btnCreateProductRow');
          btn.disabled = true;
          btn.textContent = 'Creating...';
          try {
            const res = await fetch(`${API_BASE}/admin/homepage-sections`, {
              method: 'POST',
              headers: getAuthHeaders(),
              body: JSON.stringify({
                title: document.getElementById('addSecTitle').value.trim(),
                filterType: filterSel.value,
                categorySlug: document.getElementById('addSecCategory').value,
                productIds: picker.getSelectedIds(),
                maxItems: Number(document.getElementById('addSecMaxItems').value) || 6,
                viewAllUrl: document.getElementById('addSecViewAll').value.trim() || 'categories.html',
              }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to add product row.');
            backdrop.classList.remove('is-open');
            showToast(data.message || 'Product Grid Row added!');
            await loadLayout();
          } catch (err) {
            showToast(err.message || 'Error creating product row.', 'error');
          } finally {
            btn.disabled = false;
            btn.textContent = 'Add Product Row';
          }
        });
        return;
      }

      if (type === 'hero-carousel') {
        if (titleEl) titleEl.textContent = 'Add Big Banner (Hero Carousel)';
        body.innerHTML = `
          <form id="formAddCustomHero">
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
              <div class="form-group">
                <label class="form-label" for="addHeroLabel">Section Label *</label>
                <input type="text" id="addHeroLabel" class="form-input" placeholder="e.g. Archive Collection Hero" required>
              </div>
              <div class="form-group">
                <label class="form-label" for="addHeroLink">Click Destination URL</label>
                <input type="text" id="addHeroLink" class="form-input" value="categories.html">
              </div>
            </div>
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-top:12px;">
              <div class="form-group">
                <label class="form-label" for="addHeroDesktopFile">Desktop Banner Image</label>
                <input type="file" id="addHeroDesktopFile" accept="image/*" class="form-input">
              </div>
              <div class="form-group">
                <label class="form-label" for="addHeroMobileFile">Mobile Banner Image (Optional)</label>
                <input type="file" id="addHeroMobileFile" accept="image/*" class="form-input">
              </div>
            </div>
            <div style="display:flex; justify-content:flex-end; margin-top:18px; padding-top:14px; border-top:1px solid rgba(255,255,255,0.08);">
              <button type="submit" class="btn-primary" id="btnCreateCustomHero">Add Big Banner</button>
            </div>
          </form>
        `;

        document.getElementById('formAddCustomHero').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = document.getElementById('btnCreateCustomHero');
          btn.disabled = true;
          btn.textContent = 'Uploading...';
          try {
            const fd = new FormData();
            fd.append('type', 'hero-carousel');
            fd.append('label', document.getElementById('addHeroLabel').value.trim());
            fd.append('redirectUrl', document.getElementById('addHeroLink').value.trim() || 'categories.html');
            const df = document.getElementById('addHeroDesktopFile').files[0];
            const mf = document.getElementById('addHeroMobileFile').files[0];
            if (df) fd.append('desktopImage', df);
            if (mf) fd.append('mobileImage', mf);
            const res = await fetch(`${API_BASE}/admin/homepage-layout/custom-block`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${getAdminToken()}` },
              body: fd,
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to add hero banner.');
            backdrop.classList.remove('is-open');
            showToast(data.message || 'Big Banner added!');
            await loadLayout();
          } catch (err) {
            showToast(err.message || 'Error creating banner.', 'error');
          } finally {
            btn.disabled = false;
            btn.textContent = 'Add Big Banner';
          }
        });
        return;
      }

      if (type === 'promo-grid') {
        if (titleEl) titleEl.textContent = 'Add 4-Card Mini Promo Banners';
        const cardsHtml = [1, 2, 3, 4].map((s) => `
          <div class="modal-card-slot-box">
            <span style="font-size:11px; font-weight:700; color:#D8B4FE;">Promo Card #${s}</span>
            <input type="file" id="addPromoCardFile_${s}" accept="image/*" class="form-input" style="font-size:11.5px; padding:6px;">
            <input type="text" id="addPromoCardUrl_${s}" class="form-input" value="categories.html" placeholder="Redirect URL" style="font-size:12px;">
          </div>
        `).join('');

        body.innerHTML = `
          <form id="formAddCustomPromo">
            <div class="form-group">
              <label class="form-label" for="addPromoLabel">Section Label *</label>
              <input type="text" id="addPromoLabel" class="form-input" value="Featured Mini Promos" required>
            </div>
            <div class="modal-cards-grid">${cardsHtml}</div>
            <div style="display:flex; justify-content:flex-end; margin-top:18px; padding-top:14px; border-top:1px solid rgba(255,255,255,0.08);">
              <button type="submit" class="btn-primary" id="btnCreateCustomPromo">Add 4-Card Promos</button>
            </div>
          </form>
        `;

        document.getElementById('formAddCustomPromo').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = document.getElementById('btnCreateCustomPromo');
          btn.disabled = true;
          btn.textContent = 'Uploading...';
          try {
            const fd = new FormData();
            fd.append('type', 'promo-grid');
            fd.append('label', document.getElementById('addPromoLabel').value.trim());
            [1, 2, 3, 4].forEach((s) => {
              const f = document.getElementById(`addPromoCardFile_${s}`).files[0];
              if (f) fd.append(`card${s}Image`, f);
              fd.append(`card${s}RedirectUrl`, document.getElementById(`addPromoCardUrl_${s}`).value.trim() || 'categories.html');
            });
            const res = await fetch(`${API_BASE}/admin/homepage-layout/custom-block`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${getAdminToken()}` },
              body: fd,
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to add promo row.');
            backdrop.classList.remove('is-open');
            showToast(data.message || '4-Card Mini Promo section added!');
            await loadLayout();
          } catch (err) {
            showToast(err.message || 'Error creating promo section.', 'error');
          } finally {
            btn.disabled = false;
            btn.textContent = 'Add 4-Card Promos';
          }
        });
        return;
      }

      if (type === 'attention-banner') {
        if (titleEl) titleEl.textContent = 'Add Showcase Banner (6-Image / 4-Card)';
        body.innerHTML = `
          <form id="formAddShowcaseBanner">
            <div style="display:grid; grid-template-columns: 1fr 180px; gap:12px;">
              <div class="form-group">
                <label class="form-label" for="addAttName">Showcase Name *</label>
                <input type="text" id="addAttName" class="form-input" placeholder="e.g. Curated Archive Showcase" required>
              </div>
              <div class="form-group">
                <label class="form-label" for="addAttVariant">Grid Layout</label>
                <select id="addAttVariant" class="form-select">
                  <option value="6-image" selected>6-Image Grid (3x2)</option>
                  <option value="4-card">4-Card Grid (4x1)</option>
                </select>
              </div>
            </div>
            <div style="display:grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap:10px; margin-top:12px;">
              <div class="form-group">
                <label class="form-label" for="addAttTitleImg">Title Art (Optional)</label>
                <input type="file" id="addAttTitleImg" accept="image/*" class="form-input" style="font-size:11px; padding:6px;">
              </div>
              <div class="form-group">
                <label class="form-label" for="addAttDesktopBg">Desktop BG</label>
                <input type="file" id="addAttDesktopBg" accept="image/*" class="form-input" style="font-size:11px; padding:6px;">
              </div>
              <div class="form-group">
                <label class="form-label" for="addAttMobileBg">Mobile BG</label>
                <input type="file" id="addAttMobileBg" accept="image/*" class="form-input" style="font-size:11px; padding:6px;">
              </div>
            </div>
            <div class="modal-cards-grid" id="addAttCardsGrid"></div>
            <div style="display:flex; justify-content:flex-end; margin-top:18px; padding-top:14px; border-top:1px solid rgba(255,255,255,0.08);">
              <button type="submit" class="btn-primary" id="btnCreateShowcaseBanner">Create Showcase Banner</button>
            </div>
          </form>
        `;

        const variantSel = document.getElementById('addAttVariant');
        const cardsGrid = document.getElementById('addAttCardsGrid');

        function renderCardSlots() {
          const count = variantSel.value === '6-image' ? 6 : 4;
          let html = '';
          for (let s = 1; s <= count; s++) {
            html += `
              <div class="modal-card-slot-box">
                <span style="font-size:11px; font-weight:700; color:#7DD3FC;">Image Card #${s}</span>
                <input type="file" id="addAttCardFile_${s}" accept="image/*" class="form-input" style="font-size:11.5px; padding:6px;">
                <input type="text" id="addAttCardUrl_${s}" class="form-input" value="categories.html" placeholder="Redirect URL" style="font-size:12px;">
              </div>
            `;
          }
          cardsGrid.innerHTML = html;
        }
        variantSel.addEventListener('change', renderCardSlots);
        renderCardSlots();

        document.getElementById('formAddShowcaseBanner').addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = document.getElementById('btnCreateShowcaseBanner');
          btn.disabled = true;
          btn.textContent = 'Creating...';
          try {
            const fd = new FormData();
            const count = variantSel.value === '6-image' ? 6 : 4;
            fd.append('name', document.getElementById('addAttName').value.trim());
            fd.append('layoutVariant', variantSel.value);
            fd.append('isActive', 'true');
            fd.append('addToLayout', 'true');
            const tf = document.getElementById('addAttTitleImg').files[0];
            const dbf = document.getElementById('addAttDesktopBg').files[0];
            const mbf = document.getElementById('addAttMobileBg').files[0];
            if (tf) fd.append('titleImage', tf);
            if (dbf) fd.append('desktopBgImage', dbf);
            if (mbf) fd.append('mobileBgImage', mbf);
            for (let s = 1; s <= count; s++) {
              const f = document.getElementById(`addAttCardFile_${s}`).files[0];
              if (f) fd.append(`card${s}Image`, f);
              fd.append(`card${s}RedirectUrl`, document.getElementById(`addAttCardUrl_${s}`).value.trim() || 'categories.html');
            }
            const res = await fetch(`${API_BASE}/admin/attention-banners`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${getAdminToken()}` },
              body: fd,
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create showcase banner.');
            backdrop.classList.remove('is-open');
            showToast(data.message || 'Showcase Banner added!');
            await loadLayout();
          } catch (err) {
            showToast(err.message || 'Error creating showcase banner.', 'error');
          } finally {
            btn.disabled = false;
            btn.textContent = 'Create Showcase Banner';
          }
        });
      }
    }

    renderStep1();
    backdrop.classList.add('is-open');
  }

  async function deleteCustomBlock(idx) {
    const block = state.blocks[idx];
    if (!block || !block.isCustom) return;

    const confirmed = typeof window.hypeConfirm === 'function'
      ? await window.hypeConfirm({
          title: 'Delete Custom Section',
          message: `Permanently delete "${block.label || block.key}" from the homepage stack?`,
          confirmText: 'Delete Section',
          cancelText: 'Cancel',
          danger: true,
        })
      : false;
    if (!confirmed) return;

    try {
      let url = '';
      if (block.type === 'product-section' && block.slotNumber) {
        url = `${API_BASE}/admin/homepage-sections/${block.slotNumber}`;
      } else if (block.type === 'attention-banner' && block.attentionBannerId) {
        url = `${API_BASE}/admin/attention-banners/${block.attentionBannerId}`;
      } else {
        url = `${API_BASE}/admin/homepage-layout/custom-block/${encodeURIComponent(block.key)}`;
      }
      const res = await fetch(url, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete section.');
      }
      showToast(data.message || 'Section deleted.', 'success');
      await loadLayout();
    } catch (err) {
      showToast(err.message || 'Failed to delete section.', 'error');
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
          return;
        }
        const editRowBtn = e.target.closest('[data-action="edit-product-row"]');
        if (editRowBtn) {
          const slot = parseInt(editRowBtn.getAttribute('data-slot'), 10);
          openProductRowEditorModal(slot);
          return;
        }
        const delBtn = e.target.closest('[data-action="delete-block"]');
        if (delBtn) {
          const idx = parseInt(delBtn.getAttribute('data-index'), 10);
          deleteCustomBlock(idx);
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

    const addBtn = document.getElementById('btnOpenAddSection');
    if (addBtn) addBtn.addEventListener('click', openAddSectionModal);

    const closeAddBtn = document.getElementById('btnCloseAddSectionModal');
    const addBackdrop = document.getElementById('addSectionModalBackdrop');
    if (closeAddBtn && addBackdrop) {
      closeAddBtn.addEventListener('click', () => addBackdrop.classList.remove('is-open'));
      addBackdrop.addEventListener('click', (e) => {
        if (e.target === addBackdrop) addBackdrop.classList.remove('is-open');
      });
    }

    const closeRowBtn = document.getElementById('btnCloseProductRowModal');
    const rowBackdrop = document.getElementById('productRowEditorModalBackdrop');
    if (closeRowBtn && rowBackdrop) {
      closeRowBtn.addEventListener('click', () => rowBackdrop.classList.remove('is-open'));
      rowBackdrop.addEventListener('click', (e) => {
        if (e.target === rowBackdrop) rowBackdrop.classList.remove('is-open');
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
