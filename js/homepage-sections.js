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
      : ((typeof window !== 'undefined' && window.location && (window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/'))) ? '/hype/api' : '/api');

  // State
  const state = {
    adminUser: null,
    sections: [],
    categories: [],
    products: [],
    manualSelections: {},
    manualOrdered: {},
    searchTimers: {},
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

      // Initialize ordered manual selections state for all slots (1-4 + dynamic custom slots 5+)
      state.manualOrdered = {};
      state.manualSelections = {};
      state.sections.forEach((sec) => {
        const slot = Number(sec.slotNumber);
        const list = Array.isArray(sec.productIds)
          ? sec.productIds.map((p) =>
              typeof p === 'object' && p !== null
                ? {
                    _id: String(p._id),
                    name: p.name || 'Product',
                    price: Number(p.price || 0),
                    image: Array.isArray(p.images) && p.images[0] ? p.images[0] : '',
                  }
                : { _id: String(p), name: 'Product', price: 0, image: '' }
            )
          : [];
        state.manualOrdered[slot] = list;
        state.manualSelections[slot] = new Set(list.map((p) => p._id));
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

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==========================================================================
  // 4. RENDER ALL SECTION CARDS (SLOTS 1-4 + CUSTOM SLOTS 5+)
  // ==========================================================================
  function renderManualSelectedHtml(slot) {
    const items = state.manualOrdered[slot] || [];
    if (items.length === 0) {
      return `<div style="padding:10px; text-align:center; font-size:12px; color:var(--text-muted);">No products pinned yet. Search above and click + Add.</div>`;
    }
    return items
      .map((p, idx) => {
        const thumbSrc = resolveAdminAsset(p.image || '');
        return `
          <div class="manual-product-item selected" style="justify-content:space-between;">
            <div style="display:flex; align-items:center; gap:8px; min-width:0; flex:1;">
              <span style="font-size:11px; color:#64748B;">#${idx + 1}</span>
              <img src="${thumbSrc}" alt="${escapeHtml(p.name)}" class="manual-product-thumb" onerror="this.onerror=null;this.src='../assets/images/logo.png';">
              <div style="min-width:0; flex:1;">
                <div style="font-size:12.5px; font-weight:600; color:#F8FAFC; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(p.name)}</div>
                <div style="font-size:11px; color:var(--text-muted);">₹${Number(p.price || 0).toLocaleString('en-IN')}</div>
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
              <button type="button" class="btn-glass" style="padding:3px 7px; font-size:11px;" onclick="window.moveManualProduct(${slot}, ${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>&uarr;</button>
              <button type="button" class="btn-glass" style="padding:3px 7px; font-size:11px;" onclick="window.moveManualProduct(${slot}, ${idx}, 1)" ${idx === items.length - 1 ? 'disabled' : ''}>&darr;</button>
              <button type="button" class="btn-glass" style="padding:3px 7px; font-size:11px; color:#F87171;" onclick="window.removeManualProduct(${slot}, ${idx})">&times;</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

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

    const allSlots = Array.from(
      new Set([1, 2, 3, 4, ...state.sections.map((s) => Number(s.slotNumber))])
    )
      .filter((n) => Number.isFinite(n) && n >= 1)
      .sort((a, b) => a - b);

    allSlots.forEach((slot) => {
      const sec = state.sections.find((s) => Number(s.slotNumber) === slot) || {
        slotNumber: slot,
        title: defaultNames[slot] || `Custom Section #${slot}`,
        filterType: 'latest',
        categorySlug: '',
        productIds: [],
        maxItems: 6,
        viewAllUrl: 'categories.html',
        isActive: true,
        isCustom: slot > 4,
      };
      const isCustomSlot = slot > 4 || Boolean(sec.isCustom);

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

      const selectedItems = state.manualOrdered[slot] || [];

      html += `
        <div class="homepage-section-card" id="sectionCard_${slot}">
          <!-- Header -->
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 1px solid var(--admin-border); padding-bottom: 14px;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span class="banner-slot-badge">SECTION #${slot}</span>
              <span style="font-size:12px; color:var(--text-muted);">${isCustomSlot ? 'Custom Row' : `Slot ${slot}`}</span>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              ${statusBadge}
              ${isCustomSlot ? `<button type="button" class="btn-glass" style="padding:4px 9px; font-size:11px; color:#FCA5A5; border-color:rgba(248,113,113,0.35);" onclick="window.deleteCustomSection(${slot})">Delete</button>` : ''}
            </div>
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
                <option value="manual" ${sec.filterType === 'manual' ? 'selected' : ''}>Manual Selection (Hand-pick Products)</option>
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

          <!-- Conditional: Search-and-Add Manual Products Picker -->
          <div class="manual-products-picker" id="manualRow_${slot}" style="display: ${sec.filterType === 'manual' ? 'flex' : 'none'}; flex-direction:column; gap:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:11.5px; font-weight:600; color:#E2E8F0;">Hand-Pick Products (Search &amp; Add)</span>
              <span style="font-size:11px; color:#FFEABD; background:rgba(255,234,189,0.14); padding:2px 8px; border-radius:10px;" id="selectedCount_${slot}">
                ${selectedItems.length} selected
              </span>
            </div>
            <div style="position:relative;">
              <input type="text" id="manualSearchInput_${slot}" class="banner-url-input" placeholder="Search products by title..." oninput="window.searchManualProducts(${slot}, this.value)" onfocus="window.searchManualProducts(${slot}, this.value)" style="padding: 7px 10px; font-size:12px;">
              <div id="manualSearchDropdown_${slot}" style="display:none; position:absolute; left:0; right:0; top:100%; margin-top:4px; z-index:30; max-height:210px; overflow-y:auto; background:#0b1120; border:1px solid rgba(255,255,255,0.15); border-radius:10px; box-shadow:0 12px 28px rgba(0,0,0,0.65);"></div>
            </div>
            <div class="manual-products-list" id="manualList_${slot}">
              ${renderManualSelectedHtml(slot)}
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

  function syncManualSelectionUi(slot) {
    const listEl = document.getElementById(`manualList_${slot}`);
    const countEl = document.getElementById(`selectedCount_${slot}`);
    const items = state.manualOrdered[slot] || [];
    state.manualSelections[slot] = new Set(items.map((p) => p._id));
    if (listEl) listEl.innerHTML = renderManualSelectedHtml(slot);
    if (countEl) countEl.textContent = `${items.length} selected`;
  }

  window.searchManualProducts = (slot, query) => {
    if (state.searchTimers[slot]) clearTimeout(state.searchTimers[slot]);
    state.searchTimers[slot] = setTimeout(async () => {
      const dd = document.getElementById(`manualSearchDropdown_${slot}`);
      if (!dd) return;
      try {
        const res = await fetch(
          `${API_BASE}/admin/products/search?q=${encodeURIComponent(String(query || '').trim())}&limit=15`,
          { headers: { Authorization: `Bearer ${getAdminToken()}` } }
        );
        const data = await res.json();
        const results = (data && data.products) || [];
        const pickedSet = state.manualSelections[slot] || new Set();
        if (results.length === 0) {
          dd.innerHTML = `<div style="padding:10px; font-size:12px; color:#64748B; text-align:center;">No matching products found.</div>`;
        } else {
          dd.innerHTML = results
            .map((p) => {
              const isAdded = pickedSet.has(String(p._id));
              const thumb = resolveAdminAsset(p.image || '');
              return `
                <div style="display:flex; align-items:center; gap:8px; padding:7px 10px; border-bottom:1px solid rgba(255,255,255,0.06);">
                  <img src="${thumb}" style="width:32px; height:32px; border-radius:6px; object-fit:cover; background:#0d1220;" onerror="this.src='../assets/images/logo.png'">
                  <div style="flex:1; min-width:0;">
                    <div style="font-size:12px; font-weight:600; color:#F8FAFC; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(p.name)}</div>
                    <div style="font-size:10.5px; color:#94A3B8;">₹${Number(p.price || 0).toLocaleString('en-IN')}</div>
                  </div>
                  <button type="button" class="btn-glass" style="padding:3px 9px; font-size:11px; color:${isAdded ? '#64748B' : '#FFEABD'};" ${isAdded ? 'disabled' : ''} onclick='window.addManualProduct(${slot}, ${JSON.stringify(p).replace(/'/g, "&#39;")})'>${isAdded ? 'Added' : '+ Add'}</button>
                </div>
              `;
            })
            .join('');
        }
        dd.style.display = 'block';
      } catch (err) {
        console.warn('[MANUAL SEARCH ERROR]:', err);
      }
    }, 220);
  };

  window.addManualProduct = (slot, prod) => {
    if (!state.manualOrdered[slot]) state.manualOrdered[slot] = [];
    const pid = String(prod._id);
    if (!state.manualOrdered[slot].some((p) => p._id === pid)) {
      state.manualOrdered[slot].push({
        _id: pid,
        name: prod.name,
        price: Number(prod.price || 0),
        image: prod.image || '',
      });
      syncManualSelectionUi(slot);
      const inp = document.getElementById(`manualSearchInput_${slot}`);
      window.searchManualProducts(slot, inp ? inp.value : '');
    }
  };

  window.moveManualProduct = (slot, idx, delta) => {
    const arr = state.manualOrdered[slot];
    if (!arr) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= arr.length) return;
    const [m] = arr.splice(idx, 1);
    arr.splice(nextIdx, 0, m);
    syncManualSelectionUi(slot);
  };

  window.removeManualProduct = (slot, idx) => {
    const arr = state.manualOrdered[slot];
    if (!arr) return;
    arr.splice(idx, 1);
    syncManualSelectionUi(slot);
  };

  window.deleteCustomSection = async (slot) => {
    const ok = typeof window.hypeConfirm === 'function'
      ? await window.hypeConfirm({
          title: 'Delete Section',
          message: `Delete Custom Section #${slot}? This removes it from the storefront homepage.`,
          confirmText: 'Delete',
          danger: true,
        })
      : false;
    if (!ok) return;
    try {
      const res = await fetch(`${API_BASE}/admin/homepage-sections/${slot}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getAdminToken()}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to delete section.');
      showToast(data.message || 'Section deleted.');
      await loadInitialData();
    } catch (err) {
      showToast(err.message || 'Failed to delete section.', 'error');
    }
  };

  document.addEventListener('click', (e) => {
    document.querySelectorAll('[id^="manualSearchDropdown_"]').forEach((dd) => {
      const slot = dd.id.replace('manualSearchDropdown_', '');
      const inp = document.getElementById(`manualSearchInput_${slot}`);
      if (dd.style.display === 'block' && !dd.contains(e.target) && e.target !== inp) {
        dd.style.display = 'none';
      }
    });
  });

  // Wire Add New Product Row button on admin/homepage-sections.html
  document.addEventListener('DOMContentLoaded', () => {
    const addBtn = document.getElementById('btnAddNewProductSection');
    if (addBtn) {
      addBtn.addEventListener('click', async () => {
        try {
          addBtn.disabled = true;
          const res = await fetch(`${API_BASE}/admin/homepage-sections`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${getAdminToken()}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              title: 'Featured Collection',
              filterType: 'manual',
              maxItems: 6,
              viewAllUrl: 'categories.html',
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create section.');
          showToast(data.message || 'New Product Grid Row added!');
          await loadInitialData();
        } catch (err) {
          showToast(err.message || 'Failed to add product row.', 'error');
        } finally {
          addBtn.disabled = false;
        }
      });
    }
  });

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

    const productIds = (state.manualOrdered[slot] || []).map((p) => p._id);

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
