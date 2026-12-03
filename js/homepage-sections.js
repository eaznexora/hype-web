/**
 * HYPE E-COMMERCE - HOMEPAGE PRODUCT SECTIONS CONTROLLER
 * File: js/homepage-sections.js
 * Description: Controller for managing the 4 alternating homepage product sections.
 */

(() => {
  'use strict';

  const API_BASE =
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? 'http://localhost:5000/api'
      : '/hype/api';

  // State
  const state = {
    adminUser: null,
    sections: [],
    categories: [],
    products: [],
    manualSelections: {
      1: new Set(),
      2: new Set(),
      3: new Set(),
      4: new Set(),
    },
  };

  // Helper: Token retrieval
  function getAdminToken() {
    return localStorage.getItem('hype_admin_token') || '';
  }

  // Helper: Image path resolver for Admin pages
  function resolveAdminAsset(path) {
    if (!path) return '../assets/images/logo.png';
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
      return path;
    }
    const clean = path.replace(/^\.\.\//, '').replace(/^\//, '');
    return '../' + clean;
  }

  // ==========================================================================
  // 1. AUTH GUARD
  // ==========================================================================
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

      if (!res.ok) {
        throw new Error('Unauthorized');
      }

      const data = await res.json();
      if (!data.success || !data.user || data.user.role !== 'admin') {
        throw new Error('Not an admin');
      }

      state.adminUser = data.user;
      const nameEl = document.getElementById('topbarAdminName');
      if (nameEl && data.user.name) {
        nameEl.textContent = data.user.name;
      }
      return true;
    } catch (_) {
      localStorage.removeItem('hype_admin_token');
      localStorage.removeItem('hype_admin_user');
      window.location.replace('login.html');
      return false;
    }
  }

  // ==========================================================================
  // 2. DOM INITIALIZATION
  // ==========================================================================
  document.addEventListener('DOMContentLoaded', async () => {
    const isAuthed = await checkAuth();
    if (!isAuthed) return;

    initMobileDrawer();
    initSidebar();

    await loadInitialData();
  });

  // Mobile drawer
  function initMobileDrawer() {
    const mobileBtn = document.getElementById('mobileMenuBtn');
    const closeBtn = document.getElementById('sidebarCloseBtn');
    const sidebar = document.getElementById('adminSidebar');
    const backdrop = document.getElementById('adminBackdrop');

    if (mobileBtn && sidebar) {
      mobileBtn.addEventListener('click', () => {
        sidebar.classList.add('open');
        if (backdrop) backdrop.classList.add('active');
        document.body.style.overflow = 'hidden';
      });
    }

    function closeSidebar() {
      if (sidebar) sidebar.classList.remove('open');
      if (backdrop) backdrop.classList.remove('active');
      document.body.style.overflow = '';
    }

    if (closeBtn) closeBtn.addEventListener('click', closeSidebar);
    if (backdrop) backdrop.addEventListener('click', closeSidebar);
  }

  // Sidebar Submenus and Logout
  function initSidebar() {
    const logoutBtn = document.getElementById('adminLogoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        const confirmed = window.hypeConfirm
          ? await window.hypeConfirm({
              title: 'Sign Out',
              message: 'Are you sure you want to sign out of the HYPE Admin Panel?',
              confirmText: 'Sign Out',
              danger: true,
            })
          : confirm('Are you sure you want to sign out of the HYPE Admin Panel?');

        if (confirmed) {
          localStorage.removeItem('hype_admin_token');
          localStorage.removeItem('hype_admin_user');
          window.location.replace('login.html');
        }
      });
    }

    // Expandable menus handled solely by js/admin-sidebar.js
  }

  // ==========================================================================
  // 3. LOAD INITIAL DATA
  // ==========================================================================
  async function loadInitialData() {
    const token = getAdminToken();
    const grid = document.getElementById('homepageSectionsGrid');

    try {
      // Parallel fetch: Sections, Categories, Products
      const [secRes, catRes, prodRes] = await Promise.all([
        fetch(`${API_BASE}/admin/homepage-sections`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_BASE}/categories`),
        fetch(`${API_BASE}/products?limit=100`),
      ]);

      if (!secRes.ok) throw new Error('Failed to load homepage sections');

      const [secJson, catJson, prodJson] = await Promise.all([
        secRes.json(),
        catRes.ok ? catRes.json() : { categories: [] },
        prodRes.ok ? prodRes.json() : { products: [] },
      ]);

      state.sections = secJson.data || [];
      state.categories = catJson.categories || [];
      state.products = prodJson.products || prodJson.data || [];

      // Initialize manual selections state for slots 1-4
      state.sections.forEach((sec) => {
        const slot = Number(sec.slotNumber);
        if ([1, 2, 3, 4].includes(slot) && Array.isArray(sec.productIds)) {
          state.manualSelections[slot] = new Set(
            sec.productIds.map((p) => (p._id ? p._id.toString() : p.toString()))
          );
        }
      });

      renderSectionCards();
    } catch (err) {
      console.error('[LOAD HOMEPAGE SECTIONS ERROR]:', err);
      if (grid) {
        grid.innerHTML = `
          <div style="padding: 32px; text-align: center; color: #EF4444; grid-column: 1 / -1;">
            Failed to load sections. ${err.message || ''}
          </div>
        `;
      }
      showToast(err.message || 'Error loading sections', 'error');
    }
  }

  // ==========================================================================
  // 4. RENDER 4 SECTION CARDS
  // ==========================================================================
  function renderSectionCards() {
    const grid = document.getElementById('homepageSectionsGrid');
    if (!grid) return;

    let html = '';

    const defaultNames = {
      1: 'You might also like!',
      2: 'Trending Drops',
      3: 'Streetwear Picks',
      4: 'Best Sellers',
    };

    [1, 2, 3, 4].forEach((slot) => {
      const sec = state.sections.find((s) => Number(s.slotNumber) === slot) || {
        slotNumber: slot,
        title: defaultNames[slot] || 'Featured Drops',
        filterType: 'latest',
        categorySlug: '',
        productIds: [],
        maxItems: 6,
        viewAllUrl: 'categories.html',
        isActive: true,
      };

      const isActive = sec.isActive !== false;
      const statusBadge = isActive
        ? `<span class="badge badge-active" id="slotBadge_${slot}">Active</span>`
        : `<span class="badge badge-inactive" id="slotBadge_${slot}">Inactive</span>`;

      // Category options
      const categoryOptions = state.categories
        .map((c) => {
          const selected = (sec.categorySlug || '').toLowerCase() === (c.slug || '').toLowerCase();
          return `<option value="${c.slug}" ${selected ? 'selected' : ''}>${c.name}</option>`;
        })
        .join('');

      // Manual Products checklist items
      const selectedSet = state.manualSelections[slot] || new Set();
      const productListHtml = state.products
        .map((p) => {
          const pId = p._id.toString();
          const isChecked = selectedSet.has(pId);
          const thumbSrc = resolveAdminAsset(p.images && p.images[0] ? p.images[0] : '');
          const badgePill = p.badge
            ? `<span style="font-size:10px; background:rgba(255,196,0,0.15); color:#FBBF24; padding:2px 6px; border-radius:10px; border:1px solid rgba(255,196,0,0.3);">${p.badge}</span>`
            : '';

          return `
            <label class="manual-product-item ${isChecked ? 'selected' : ''}" data-product-id="${pId}">
              <input type="checkbox" value="${pId}" ${isChecked ? 'checked' : ''} onchange="window.toggleProductSelection(${slot}, '${pId}', this)" style="accent-color: var(--color-primary); width:15px; height:15px; cursor:pointer;">
              <img src="${thumbSrc}" alt="${p.name}" class="manual-product-thumb" onerror="this.onerror=null;this.src='../assets/images/logo.png';this.classList.add('hype-logo-fallback');">
              <div style="flex:1; min-width:0;">
                <div style="font-size:12.5px; font-weight:600; color:#F8FAFC; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${p.name}</div>
                <div style="font-size:11px; color:var(--text-muted); display:flex; align-items:center; gap:8px;">
                  <span>₹${(p.price || 0).toLocaleString()}</span>
                  ${badgePill}
                </div>
              </div>
            </label>
          `;
        })
        .join('');

      html += `
        <div class="homepage-section-card" id="sectionCard_${slot}">
          <!-- Header -->
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 1px solid var(--admin-border); padding-bottom: 14px;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span class="banner-slot-badge">SECTION #${slot}</span>
              <span style="font-size:12px; color:var(--text-muted);">Slot ${slot}</span>
            </div>
            ${statusBadge}
          </div>

          <!-- Section Heading (Title) -->
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" for="title_${slot}">
              Top-Left Heading Text <span style="color:#EF4444;">*</span>
            </label>
            <input type="text" id="title_${slot}" class="banner-url-input" placeholder="e.g. You might also like!" value="${escapeHtml(sec.title || '')}">
          </div>

          <!-- Filter Mode & Active Switch Row -->
          <div style="display:grid; grid-template-columns: 2fr 1fr; gap:12px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="filterType_${slot}">Product Filter Mode</label>
              <select id="filterType_${slot}" class="custom-select" onchange="window.handleFilterTypeChange(${slot}, this.value)">
                <option value="latest" ${sec.filterType === 'latest' ? 'selected' : ''}>Latest Arrivals</option>
                <option value="trending" ${sec.filterType === 'trending' ? 'selected' : ''}>Trending Drops Only</option>
                <option value="category" ${sec.filterType === 'category' ? 'selected' : ''}>Specific Category</option>
                <option value="manual" ${sec.filterType === 'manual' ? 'selected' : ''}>Hand-Picked Products</option>
              </select>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Visibility</label>
              <div class="toggle-switch-row" style="background:rgba(255,255,255,0.02); padding:9px 12px;">
                <span style="font-size:12px; color:var(--text-muted);">Show</span>
                <label class="switch">
                  <input type="checkbox" id="isActive_${slot}" ${isActive ? 'checked' : ''} onchange="window.handleActiveToggle(${slot}, this.checked)">
                  <span class="slider"></span>
                </label>
              </div>
            </div>
          </div>

          <!-- Conditional: Category Filter Row -->
          <div class="form-group" id="categoryRow_${slot}" style="margin-bottom:0; display: ${sec.filterType === 'category' ? 'block' : 'none'};">
            <label class="form-label" for="categorySlug_${slot}">Select Target Category</label>
            <select id="categorySlug_${slot}" class="custom-select">
              ${categoryOptions || '<option value="">No categories available</option>'}
            </select>
          </div>

          <!-- Conditional: Manual Products Picker Row -->
          <div class="manual-products-picker" id="manualRow_${slot}" style="display: ${sec.filterType === 'manual' ? 'flex' : 'none'};">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11.5px; font-weight:600; color:#E2E8F0;">Hand-Pick Products</span>
              <span style="font-size:11px; color:#60A5FA; background:rgba(59,130,246,0.15); padding:2px 8px; border-radius:10px;" id="selectedCount_${slot}">
                ${selectedSet.size} selected
              </span>
            </div>
            <input type="text" class="banner-url-input" placeholder="Search products by title..." oninput="window.filterProductChecklist(${slot}, this.value)" style="padding: 7px 10px; font-size:12px;">
            <div class="manual-products-list" id="manualList_${slot}">
              ${productListHtml || '<div style="padding:10px; text-align:center; font-size:12px; color:var(--text-muted);">No products found</div>'}
            </div>
          </div>

          <!-- Max Products & View All URL Row -->
          <div style="display:grid; grid-template-columns: 1fr 2fr; gap:12px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="maxItems_${slot}">Max Items</label>
              <select id="maxItems_${slot}" class="custom-select">
                <option value="6" ${sec.maxItems === 6 ? 'selected' : ''}>6 Items</option>
                <option value="8" ${sec.maxItems === 8 ? 'selected' : ''}>8 Items</option>
                <option value="10" ${sec.maxItems === 10 ? 'selected' : ''}>10 Items</option>
                <option value="12" ${sec.maxItems === 12 ? 'selected' : ''}>12 Items</option>
              </select>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" for="viewAllUrl_${slot}">View All URL</label>
              <input type="text" id="viewAllUrl_${slot}" class="banner-url-input" placeholder="e.g. categories.html?cat=clothing" value="${escapeHtml(sec.viewAllUrl || 'categories.html')}">
            </div>
          </div>

          <!-- Card Footer -->
          <div class="banner-card-footer" style="margin-top: 8px;">
            <div class="banner-slot-status-info" id="slotInfo_${slot}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
              <span>Ready to save</span>
            </div>
            <button type="button" class="btn btn-primary" id="saveBtn_${slot}" onclick="window.saveSection(${slot})" style="padding: 8px 18px; font-size:13px;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
              <span>Save Section #${slot}</span>
            </button>
          </div>
        </div>
      `;
    });

    grid.innerHTML = html;

    // Enhance standard dropdowns with HYPE Custom UI
    if (window.HypeCustomUI && typeof window.HypeCustomUI.initAll === 'function') {
      window.HypeCustomUI.initAll();
    }
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // ==========================================================================
  // 5. INTERACTIVE HANDLERS (GLOBAL WINDOW EXPORTS)
  // ==========================================================================
  window.handleFilterTypeChange = (slot, val) => {
    const catRow = document.getElementById(`categoryRow_${slot}`);
    const manRow = document.getElementById(`manualRow_${slot}`);

    if (catRow) catRow.style.display = val === 'category' ? 'block' : 'none';
    if (manRow) manRow.style.display = val === 'manual' ? 'flex' : 'none';
  };

  window.handleActiveToggle = (slot, isChecked) => {
    const badge = document.getElementById(`slotBadge_${slot}`);
    if (!badge) return;

    if (isChecked) {
      badge.textContent = 'Active';
      badge.className = 'badge badge-active';
    } else {
      badge.textContent = 'Inactive';
      badge.className = 'badge badge-inactive';
    }
  };

  window.filterProductChecklist = (slot, query) => {
    const list = document.getElementById(`manualList_${slot}`);
    if (!list) return;

    const term = (query || '').toLowerCase().trim();
    const items = list.querySelectorAll('.manual-product-item');

    items.forEach((item) => {
      const text = item.textContent.toLowerCase();
      item.style.display = text.includes(term) ? 'flex' : 'none';
    });
  };

  window.toggleProductSelection = (slot, productId, checkbox) => {
    if (!state.manualSelections[slot]) {
      state.manualSelections[slot] = new Set();
    }

    if (checkbox.checked) {
      state.manualSelections[slot].add(productId);
      checkbox.closest('.manual-product-item').classList.add('selected');
    } else {
      state.manualSelections[slot].delete(productId);
      checkbox.closest('.manual-product-item').classList.remove('selected');
    }

    const countEl = document.getElementById(`selectedCount_${slot}`);
    if (countEl) {
      countEl.textContent = `${state.manualSelections[slot].size} selected`;
    }
  };

  // ==========================================================================
  // 6. SAVE SECTION HANDLER
  // ==========================================================================
  window.saveSection = async (slot) => {
    const token = getAdminToken();
    if (!token) {
      showToast('You must be logged in as an admin', 'error');
      return;
    }

    const titleInput = document.getElementById(`title_${slot}`);
    const filterSelect = document.getElementById(`filterType_${slot}`);
    const activeCheck = document.getElementById(`isActive_${slot}`);
    const catSelect = document.getElementById(`categorySlug_${slot}`);
    const maxSelect = document.getElementById(`maxItems_${slot}`);
    const urlInput = document.getElementById(`viewAllUrl_${slot}`);
    const saveBtn = document.getElementById(`saveBtn_${slot}`);
    const infoEl = document.getElementById(`slotInfo_${slot}`);

    const title = titleInput ? titleInput.value.trim() : '';
    const filterType = filterSelect ? filterSelect.value : 'latest';
    const isActive = activeCheck ? activeCheck.checked : true;
    const categorySlug = catSelect ? catSelect.value.trim() : '';
    const maxItems = maxSelect ? parseInt(maxSelect.value, 10) || 6 : 6;
    const viewAllUrl = urlInput ? urlInput.value.trim() || 'categories.html' : 'categories.html';

    if (!title) {
      showToast(`Please enter a Section Title for Section #${slot}`, 'error');
      if (titleInput) titleInput.focus();
      return;
    }

    const productIds = Array.from(state.manualSelections[slot] || []);

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.innerHTML = `
        <svg class="admin-spinner" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="animation: spin 0.8s linear infinite;">
          <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
          <path d="M12 2a10 10 0 0 1 10 10" stroke-linecap="round"></path>
        </svg>
        <span>Saving...</span>
      `;
    }

    try {
      const payload = {
        title,
        filterType,
        categorySlug,
        productIds,
        maxItems,
        viewAllUrl,
        isActive,
      };

      const res = await fetch(`${API_BASE}/admin/homepage-sections/${slot}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || `Failed to update Section #${slot}`);
      }

      if (infoEl) {
        infoEl.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
          <span style="color:#6EE7B7;">Saved successfully just now</span>
        `;
      }

      showToast(`Homepage Section #${slot} ("${title}") saved successfully!`);
    } catch (err) {
      console.error(`[SAVE SECTION ${slot} ERROR]:`, err);
      showToast(err.message || `Error saving Section #${slot}`, 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
          <span>Save Section #${slot}</span>
        `;
      }
    }
  };

  // ==========================================================================
  // 7. TOAST NOTIFICATIONS
  // ==========================================================================
  function showToast(message, type = 'success') {
    const existing = document.querySelector('.admin-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'admin-toast';
    toast.style.position = 'fixed';
    toast.style.bottom = '24px';
    toast.style.right = '24px';
    toast.style.zIndex = '9999';
    toast.style.background = 'rgba(15, 23, 42, 0.95)';
    toast.style.border =
      type === 'error'
        ? '1px solid rgba(239, 68, 68, 0.5)'
        : type === 'warning'
        ? '1px solid rgba(245, 158, 11, 0.5)'
        : '1px solid rgba(59, 130, 246, 0.5)';
    toast.style.color = '#FFFFFF';
    toast.style.padding = '12px 20px';
    toast.style.borderRadius = '12px';
    toast.style.boxShadow =
      type === 'error'
        ? '0 10px 30px rgba(0,0,0,0.5), 0 0 20px rgba(239,68,68,0.3)'
        : '0 10px 30px rgba(0,0,0,0.5), 0 0 20px rgba(37,99,235,0.4)';
    toast.style.backdropFilter = 'blur(16px)';
    toast.style.fontFamily = 'inherit';
    toast.style.fontSize = '13.5px';
    toast.style.fontWeight = '600';
    toast.style.display = 'flex';
    toast.style.alignItems = 'center';
    toast.style.gap = '10px';
    toast.style.animation = 'fadeInUp 0.3s ease';

    const iconSvg =
      type === 'error'
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>';

    toast.innerHTML = `${iconSvg}<span>${message}</span>`;
    document.body.appendChild(toast);

    setTimeout(() => {
      if (toast && toast.parentElement) {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
      }
    }, 3500);
  }
})();
