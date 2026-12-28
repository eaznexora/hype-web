/**
 * HYPE E-COMMERCE - DEDICATED CATEGORIES ADMIN CONTROLLER
 * File: js/categories-admin.js
 * Description: Category management, 6-slot desktop navbar selector,
 * All-Categories top hero banner, and per-category banner & directory card artwork.
 */

(() => {
  'use strict';

  const API_BASE =
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? 'http://localhost:5000/api'
      : ((typeof window !== 'undefined' && window.location && (window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/'))) ? '/hype/api' : '/api');

  // State Management
  const CLIPBOARD_STORAGE_KEY = 'hype_cat_clipboard';

  function loadClipboardFromStorage() {
    try {
      const raw = sessionStorage.getItem(CLIPBOARD_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.sourceId ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function saveClipboardToStorage(clip) {
    try {
      if (!clip) {
        sessionStorage.removeItem(CLIPBOARD_STORAGE_KEY);
      } else {
        sessionStorage.setItem(CLIPBOARD_STORAGE_KEY, JSON.stringify(clip));
      }
    } catch (_) {}
  }

  const state = {
    categories: [],
    allCatsMenuDraft: [],
    allCatsRowExpanded: false,
    allCatsExpandedIds: new Set(),
    justExpandedParentId: null,
    allCatsDirty: false,
    clipboard: loadClipboardFromStorage(),
    dragPayload: null,
    middleHoldTimer: null,
    middleHoldTargetId: null,
    middleHoldZone: null,
    middleHoldArmed: false,
    editId: null,
    collapsedIds: new Set(),
    hasInitializedCollapse: false,
    levelFilter: 'all',
    treeFilterQuery: '',
    adminUser: null,
    allCatHeroData: null,
    selectedAllCatHeroFiles: {
      desktop: null,
      mobile: null,
    },
    selectedCategoryFiles: {
      heroDesktop: null,
      heroMobile: null,
      card: null,
    },
  };

  // Helper: Token retrieval
  function getAdminToken() {
    return localStorage.getItem('hype_admin_token') || '';
  }

  function getAuthHeaders() {
    const token = getAdminToken();
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  }

  function getAuthHeaderOnly() {
    const token = getAdminToken();
    return {
      Authorization: `Bearer ${token}`,
    };
  }

  // Normalize image path for admin (since admin pages are in /admin/)
  function normalizeImgPath(path) {
    if (!path) return '';
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
      return path;
    }
    const clean = path.replace(/^\.\.\//, '').replace(/^\//, '');
    return `../${clean}`;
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
          state.adminUser = data.user;
          const nameEl = document.getElementById('topbarAdminName');
          if (nameEl && data.user.name) {
            nameEl.textContent = data.user.name;
          }
          return true;
        }
      }

      const cached = localStorage.getItem('hype_admin_user');
      if (cached) {
        try {
          const user = JSON.parse(cached);
          if (user && user.role === 'admin') {
            state.adminUser = user;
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
            state.adminUser = user;
            return true;
          }
        } catch (_) {}
      }
      return true;
    }
  }

  // ==========================================================================
  // 2. DOM INITIALIZATION
  // ==========================================================================
  document.addEventListener('DOMContentLoaded', async () => {
    const isAuthed = await checkAuth();
    if (!isAuthed) return;

    initMobileDrawer();
    initFormHandlers();
    initSidebar();
    initAllCatHeroDropzones();
    initAllCatHeroToggle();
    initCategoryDropzones();
    initRootDropZone();

    await Promise.all([loadCategories(), loadAllCatHero()]);
  });

  // Mobile sidebar drawer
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

  // Sidebar navigation & logout
  function initSidebar() {
    // Expandable sidebar submenus handled solely by js/admin-sidebar.js

    const logoutBtn = document.getElementById('adminLogoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        const ok = await window.hypeConfirm({
          title: 'Sign Out',
          message: 'Are you sure you want to sign out of HYPE Admin?',
          confirmText: 'Sign Out',
          isDanger: true,
        });
        if (ok) {
          localStorage.removeItem('hype_admin_token');
          localStorage.removeItem('hype_admin_user');
          window.location.replace('login.html');
        }
      });
    }
  }

  function normId(val) {
    if (!val) return '';
    if (typeof val === 'object') return String(val._id || val.id || '');
    return String(val);
  }

  function normalizeCatRecord(c) {
    const rawId = normId(c._id);
    const rawParent = normId(c.parent);
    const rawLevel = Number(c.level) || (rawParent ? 2 : 1);
    return {
      _id: rawId,
      name: c.name,
      slug: c.slug,
      description: c.description || '',
      parent: rawParent || null,
      level: rawLevel,
      ancestors: Array.isArray(c.ancestors) ? c.ancestors.map((a) => normId(a)).filter(Boolean) : [],
      displayOrder: Number.isFinite(Number(c.displayOrder)) ? Number(c.displayOrder) : 0,
      showInDesktopNav: Boolean(c.showInDesktopNav) && (rawLevel === 1 || !rawParent),
      desktopNavOrder: c.desktopNavOrder !== undefined ? c.desktopNavOrder : 99,
      showInAllCategories: c.showInAllCategories !== false,
      allCategoriesOrder: Number.isFinite(Number(c.allCategoriesOrder)) ? Number(c.allCategoriesOrder) : 999,
      isActive: c.isActive !== false,
      heroDesktopImage: c.heroDesktopImage || '',
      heroMobileImage: c.heroMobileImage || '',
      cardImage: c.cardImage || c.image || '',
      productCount: c.productCount || 0,
      totalProductCount: c.totalProductCount !== undefined ? c.totalProductCount : (c.productCount || 0),
      childCount: c.childCount || 0,
      subtreeDepth: 0,
    };
  }

  function recomputeLocalHierarchyStats() {
    const childMap = new Map();
    state.categories.forEach((c) => {
      const pid = normId(c.parent);
      if (pid) {
        if (!childMap.has(pid)) childMap.set(pid, []);
        childMap.get(pid).push(String(c._id));
      }
    });

    function getDepth(id, seen = new Set()) {
      if (seen.has(id)) return 0;
      seen.add(id);
      const kids = childMap.get(id) || [];
      if (kids.length === 0) return 0;
      let maxD = 0;
      kids.forEach((k) => {
        const d = 1 + getDepth(k, seen);
        if (d > maxD) maxD = d;
      });
      return maxD;
    }

    state.categories.forEach((c) => {
      c.childCount = (childMap.get(c._id) || []).length;
      c.subtreeDepth = getDepth(c._id);
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==========================================================================
  // 3. CATEGORIES DATA LOADING
  // ==========================================================================
  async function loadCategories() {
    try {
      const res = await fetch(`${API_BASE}/admin/categories`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.categories)) {
          state.categories = data.categories.map(normalizeCatRecord);
          recomputeLocalHierarchyStats();

          // Default all parent categories to collapsed on initial load
          if (!state.hasInitializedCollapse) {
            state.categories.forEach((c) => {
              if (c.childCount > 0) state.collapsedIds.add(c._id);
            });
            state.hasInitializedCollapse = true;
          }
        }
      }
    } catch (err) {
      console.warn('[LOAD CATEGORIES ERROR]:', err);
    }

    // Update sidebar counter
    const sidebarCount = document.getElementById('sidebarCatCount');
    if (sidebarCount) {
      sidebarCount.textContent = state.categories.length;
    }

    // Sync All Categories Dropdown Draft from active L1 categories
    const l1Cats = state.categories.filter(
      (c) => c.isActive !== false && (c.level === 1 || !c.parent)
    );
    state.allCatsMenuDraft = [...l1Cats]
      .sort((a, b) => {
        const oa = Number.isFinite(Number(a.allCategoriesOrder)) ? Number(a.allCategoriesOrder) : 999;
        const ob = Number.isFinite(Number(b.allCategoriesOrder)) ? Number(b.allCategoriesOrder) : 999;
        if (oa !== ob) return oa - ob;
        const da = Number.isFinite(Number(a.displayOrder)) ? Number(a.displayOrder) : 0;
        const db = Number.isFinite(Number(b.displayOrder)) ? Number(b.displayOrder) : 0;
        if (da !== db) return da - db;
        return String(a.name || '').localeCompare(String(b.name || ''));
      })
      .map((c, idx) => ({
        _id: c._id,
        name: c.name,
        slug: c.slug,
        cardImage: c.cardImage || c.heroDesktopImage || '',
        totalProductCount: c.totalProductCount !== undefined ? c.totalProductCount : (c.productCount || 0),
        productCount: c.productCount || 0,
        childCount: c.childCount || 0,
        subtreeDepth: c.subtreeDepth || 0,
        showInAllCategories: c.showInAllCategories !== false,
        allCategoriesOrder: idx + 1,
      }));
    state.allCatsDirty = false;

    // Reconcile clipboard if source category was deleted
    if (state.clipboard && !state.categories.some((c) => c._id === state.clipboard.sourceId)) {
      state.clipboard = null;
      saveClipboardToStorage(null);
    } else if (state.clipboard) {
      const freshSource = state.categories.find((c) => c._id === state.clipboard.sourceId);
      if (freshSource) {
        state.clipboard.name = freshSource.name;
        state.clipboard.level = freshSource.level;
        state.clipboard.childCount = freshSource.childCount;
        state.clipboard.subtreeDepth = freshSource.subtreeDepth;
      }
    }

    renderDesktopNavbarManager();
    renderParentSelectorOptions();
    renderCategoriesTable();
    renderClipboardBar();
  }

  // ==========================================================================
  // 4. TOP SECTION: 6-SLOT DESKTOP HEADER NAVBAR SELECTOR (LEVEL 1 ONLY)
  // ==========================================================================
  function renderDesktopNavbarManager() {
    const slotsGrid = document.getElementById('navbarSlotsGrid');
    const pillsContainer = document.getElementById('desktopNavPreviewPills');
    if (!slotsGrid || !pillsContainer) return;

    const activeRootCats = state.categories.filter(
      (c) => c.isActive !== false && (c.level === 1 || !c.parent)
    );
    const navCats = activeRootCats
      .filter((c) => c.showInDesktopNav)
      .sort((a, b) => (a.desktopNavOrder || 99) - (b.desktopNavOrder || 99));

    let slotsHtml = '';
    for (let i = 0; i < 6; i++) {
      const selectedId = navCats[i] ? navCats[i]._id : '';
      slotsHtml += `
        <div class="navbar-slot-card">
          <div class="navbar-slot-header">
            <span class="navbar-slot-number">Slot #${i + 1}</span>
            <span style="font-size: 11px; color: ${selectedId ? '#60A5FA' : '#64748B'}; font-weight: 600;">
              ${selectedId ? 'Assigned' : 'Empty'}
            </span>
          </div>
          <select class="form-select navbar-slot-select" data-slot-index="${i}" style="padding: 8px 10px; font-size: 12px;">
            <option value="">-- Empty Slot --</option>
            ${activeRootCats
              .map(
                (c) => `<option value="${c._id}" ${c._id === selectedId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
              )
              .join('')}
          </select>
        </div>
      `;
    }
    slotsGrid.innerHTML = slotsHtml;
    if (window.initCustomSelects) {
      window.initCustomSelects(slotsGrid);
    }

    // Attach slot change listeners with duplicate prevention
    slotsGrid.querySelectorAll('.navbar-slot-select').forEach((sel) => {
      sel.addEventListener('change', () => {
        const changedSlotIdx = parseInt(sel.getAttribute('data-slot-index'), 10);
        const chosenVal = sel.value;

        if (chosenVal) {
          slotsGrid.querySelectorAll('.navbar-slot-select').forEach((otherSel) => {
            const otherIdx = parseInt(otherSel.getAttribute('data-slot-index'), 10);
            if (otherIdx !== changedSlotIdx && otherSel.value === chosenVal) {
              otherSel.value = '';
              if (window.refreshCustomSelect) window.refreshCustomSelect(otherSel);
              showToast(`Category moved to Slot #${changedSlotIdx + 1}`);
            }
          });
        }
        updateNavbarPreviewPills();
      });
    });

    updateNavbarPreviewPills();
  }

  function updateNavbarPreviewPills() {
    const pillsContainer = document.getElementById('desktopNavPreviewPills');
    if (!pillsContainer) return;

    const selects = document.querySelectorAll('.navbar-slot-select');
    const selectedNames = [];

    selects.forEach((sel) => {
      if (sel.value) {
        const cat = state.categories.find((c) => c._id === sel.value);
        if (cat) selectedNames.push(cat.name);
      }
    });

    pillsContainer.innerHTML = `
      <span class="nav-preview-pill active">Home</span>
      <span class="nav-preview-pill" style="opacity: 0.85; border-color: rgba(59, 130, 246, 0.4);">All Categories</span>
      ${
        selectedNames.length > 0
          ? selectedNames.map((name) => `<span class="nav-preview-pill">${name}</span>`).join('')
          : '<span style="font-size:12px; color:#64748B; font-style:italic;">No categories assigned to navbar</span>'
      }
    `;
  }

  async function handleSaveDesktopNav() {
    const btn = document.getElementById('btnSaveDesktopNav');
    const selects = document.querySelectorAll('.navbar-slot-select');
    const categoryIds = [];

    selects.forEach((sel) => {
      if (sel.value && !categoryIds.includes(sel.value)) {
        categoryIds.push(sel.value);
      }
    });

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Saving...';
    }

    try {
      const res = await fetch(`${API_BASE}/admin/categories/desktop-nav`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ categoryIds }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save navbar layout.');
      }

      // Update local state categories
      state.categories.forEach((cat) => {
        const idx = categoryIds.indexOf(cat._id);
        if (idx !== -1) {
          cat.showInDesktopNav = true;
          cat.desktopNavOrder = idx + 1;
        } else {
          cat.showInDesktopNav = false;
          cat.desktopNavOrder = 99;
        }
      });

      renderDesktopNavbarManager();
      renderCategoriesTable();
      showToast(data.message || 'Desktop navbar layout saved successfully!');
    } catch (err) {
      console.warn('[SAVE DESKTOP NAV ERROR]:', err);
      showToast(err.message || 'Error saving navbar layout.', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
          <span>Save Navbar Layout</span>
        `;
      }
    }
  }

  // ==========================================================================
  // 5. ALL CATEGORIES TOP HERO BANNER (SLOT 1 / 'all-categories-hero')
  // ==========================================================================
  async function loadAllCatHero() {
    try {
      const res = await fetch(`${API_BASE}/admin/banners?type=all-categories-hero`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return;
      const json = await res.json();
      if (!json.success || !json.data) return;

      const hero = json.data;
      state.allCatHeroData = hero;

      // Populate preview images
      const deskPrev = document.getElementById('allCatHeroDesktopPreview');
      const deskDrop = document.getElementById('allCatHeroDesktopDropzone');
      if (deskPrev && deskDrop && hero.desktopImage) {
        deskPrev.src = normalizeImgPath(hero.desktopImage);
        deskDrop.classList.add('has-image');
      }

      const mobPrev = document.getElementById('allCatHeroMobilePreview');
      const mobDrop = document.getElementById('allCatHeroMobileDropzone');
      if (mobPrev && mobDrop && hero.mobileImage) {
        mobPrev.src = normalizeImgPath(hero.mobileImage);
        mobDrop.classList.add('has-image');
      }

      // Target URL
      const redirectInput = document.getElementById('allCatHeroRedirectUrl');
      if (redirectInput) {
        redirectInput.value = hero.redirectUrl || 'categories.html';
      }

      // Active toggle
      const activeCb = document.getElementById('allCatHeroIsActive');
      if (activeCb) {
        activeCb.checked = hero.isActive !== false;
        updateAllCatHeroActiveText(activeCb.checked);
      }
    } catch (err) {
      console.warn('[LOAD ALL CAT HERO ERROR]:', err);
    }
  }

  function initAllCatHeroDropzones() {
    setupDropzone(
      'allCatHeroDesktopDropzone',
      'allCatHeroDesktopInput',
      'allCatHeroDesktopPreview',
      (file) => {
        state.selectedAllCatHeroFiles.desktop = file;
      }
    );

    setupDropzone(
      'allCatHeroMobileDropzone',
      'allCatHeroMobileInput',
      'allCatHeroMobilePreview',
      (file) => {
        state.selectedAllCatHeroFiles.mobile = file;
      }
    );

    const saveBtn = document.getElementById('btnSaveAllCatHero');
    if (saveBtn) {
      saveBtn.addEventListener('click', saveAllCatHero);
    }
  }

  function initAllCatHeroToggle() {
    const cb = document.getElementById('allCatHeroIsActive');
    if (cb) {
      cb.addEventListener('change', () => {
        updateAllCatHeroActiveText(cb.checked);
      });
    }
  }

  function updateAllCatHeroActiveText(isActive) {
    const textEl = document.getElementById('allCatHeroActiveText');
    const badgeEl = document.getElementById('allCatHeroBadge');
    if (textEl) textEl.textContent = isActive ? 'Active' : 'Hidden';
    if (badgeEl) {
      badgeEl.textContent = isActive ? 'Active' : 'Inactive';
      badgeEl.style.background = isActive ? 'rgba(16,185,129,0.15)' : 'rgba(100,116,139,0.2)';
      badgeEl.style.color = isActive ? '#6EE7B7' : '#94A3B8';
      badgeEl.style.borderColor = isActive ? 'rgba(16,185,129,0.3)' : 'rgba(100,116,139,0.3)';
    }
  }

  async function saveAllCatHero() {
    const btn = document.getElementById('btnSaveAllCatHero');
    const redirectInput = document.getElementById('allCatHeroRedirectUrl');
    const activeCb = document.getElementById('allCatHeroIsActive');

    const formData = new FormData();
    if (state.selectedAllCatHeroFiles.desktop) {
      formData.append('desktopImage', state.selectedAllCatHeroFiles.desktop);
    }
    if (state.selectedAllCatHeroFiles.mobile) {
      formData.append('mobileImage', state.selectedAllCatHeroFiles.mobile);
    }
    const redirectUrl = redirectInput ? redirectInput.value.trim() : 'categories.html';
    formData.append('redirectUrl', redirectUrl || 'categories.html');
    formData.append('isActive', activeCb ? activeCb.checked : true);

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Saving...';
    }

    try {
      const res = await fetch(`${API_BASE}/admin/banners/all-categories-hero`, {
        method: 'PUT',
        headers: getAuthHeaderOnly(),
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save All Categories Hero Banner.');
      }

      state.allCatHeroData = data.data;
      state.selectedAllCatHeroFiles.desktop = null;
      state.selectedAllCatHeroFiles.mobile = null;

      showToast('All Categories Hero Banner saved successfully!');
    } catch (err) {
      console.warn('[SAVE ALL CAT HERO ERROR]:', err);
      showToast(err.message || 'Error saving All Categories Hero.', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
          <span>Save All Categories Hero</span>
        `;
      }
    }
  }

  // ==========================================================================
  // 6. GENERIC DROPZONE HELPER
  // ==========================================================================
  function setupDropzone(dropzoneId, inputId, previewId, onFileSelected) {
    const dropzone = document.getElementById(dropzoneId);
    const input = document.getElementById(inputId);
    const preview = document.getElementById(previewId);
    if (!dropzone || !input) return;

    dropzone.addEventListener('click', (e) => {
      if (e.target !== input) input.click();
    });

    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (file) {
        onFileSelected(file);
        const reader = new FileReader();
        reader.onload = (e) => {
          if (preview) {
            preview.src = e.target.result;
            dropzone.classList.add('has-image');
          }
        };
        reader.readAsDataURL(file);
      }
    });

    ['dragenter', 'dragover'].forEach((eventName) => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.style.borderColor = '#3B82F6';
        dropzone.style.background = 'rgba(59, 130, 246, 0.12)';
      });
    });

    ['dragleave', 'drop'].forEach((eventName) => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.style.borderColor = '';
        dropzone.style.background = '';
      });
    });

    dropzone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const file = dt && dt.files && dt.files[0];
      if (file && file.type.startsWith('image/')) {
        onFileSelected(file);
        const reader = new FileReader();
        reader.onload = (ev) => {
          if (preview) {
            preview.src = ev.target.result;
            dropzone.classList.add('has-image');
          }
        };
        reader.readAsDataURL(file);
      }
    });
  }

  // ==========================================================================
  // 7. CATEGORY FORM IMAGE DROPZONES
  // ==========================================================================
  function initCategoryDropzones() {
    setupDropzone(
      'catHeroDesktopDropzone',
      'catHeroDesktopInput',
      'catHeroDesktopPreview',
      (file) => {
        state.selectedCategoryFiles.heroDesktop = file;
      }
    );

    setupDropzone(
      'catHeroMobileDropzone',
      'catHeroMobileInput',
      'catHeroMobilePreview',
      (file) => {
        state.selectedCategoryFiles.heroMobile = file;
      }
    );

    setupDropzone(
      'catCardImageDropzone',
      'catCardImageInput',
      'catCardImagePreview',
      (file) => {
        state.selectedCategoryFiles.card = file;
      }
    );
  }

  function resetCategoryDropzones() {
    state.selectedCategoryFiles = {
      heroDesktop: null,
      heroMobile: null,
      card: null,
    };

    ['catHeroDesktop', 'catHeroMobile', 'catCardImage'].forEach((prefix) => {
      const input = document.getElementById(`${prefix}Input`);
      const preview = document.getElementById(`${prefix}Preview`);
      const dropzone = document.getElementById(`${prefix}Dropzone`);

      if (input) input.value = '';
      if (preview) preview.src = '';
      if (dropzone) dropzone.classList.remove('has-image');
    });
  }

  // ==========================================================================
  // 8. MIDDLE SECTION: ADD / EDIT CATEGORY FORM (HIERARCHY-AWARE)
  // ==========================================================================
  function getCategoryPathLabel(cat) {
    if (!cat) return '';
    const byId = new Map(state.categories.map((c) => [c._id, c]));
    const names = [];
    let cur = cat;
    let guard = 0;
    while (cur && guard < 5) {
      names.unshift(cur.name);
      cur = cur.parent ? byId.get(cur.parent) : null;
      guard++;
    }
    return names.join(' › ');
  }

  function sortCatsOrder(a, b) {
    const oA = Number.isFinite(Number(a.displayOrder)) ? Number(a.displayOrder) : 0;
    const oB = Number.isFinite(Number(b.displayOrder)) ? Number(b.displayOrder) : 0;
    if (oA !== oB) return oA - oB;
    return String(a.name || '').localeCompare(String(b.name || ''));
  }

  function renderParentSelectorOptions(selectedParentId = '') {
    const parentSelect = document.getElementById('catParentSelect');
    if (!parentSelect) return;

    const currentVal = selectedParentId !== undefined && selectedParentId !== null
      ? selectedParentId
      : parentSelect.value;

    const editId = state.editId;
    const editChildCount = editId
      ? state.categories.filter((c) => c.parent === editId).length
      : 0;

    // Exclude self, descendants of self, L3 categories, or L2 parents if editing a node with children
    const invalidIds = new Set();
    if (editId) {
      invalidIds.add(editId);
      state.categories.forEach((c) => {
        if ((c.ancestors || []).includes(editId) || c.parent === editId) {
          invalidIds.add(c._id);
        }
      });
    }

    const l1Cats = state.categories.filter((c) => c.level === 1 || !c.parent).sort(sortCatsOrder);
    let optionsHtml = '<option value="">None (Top-Level Category &bull; L1)</option>';

    l1Cats.forEach((l1) => {
      if (!invalidIds.has(l1._id)) {
        optionsHtml += `<option value="${l1._id}">${escapeHtml(l1.name)} (L1 &rarr; creates Subcategory L2)</option>`;
      }
      if (editChildCount === 0) {
        const l2Cats = state.categories.filter((c) => c.parent === l1._id).sort(sortCatsOrder);
        l2Cats.forEach((l2) => {
          if (!invalidIds.has(l2._id)) {
            optionsHtml += `<option value="${l2._id}">&nbsp;&nbsp;&nbsp;&lfloor; ${escapeHtml(l1.name)} &rsaquo; ${escapeHtml(l2.name)} (L2 &rarr; creates L3)</option>`;
          }
        });
      }
    });

    parentSelect.innerHTML = optionsHtml;
    if (currentVal && Array.from(parentSelect.options).some((o) => o.value === currentVal)) {
      parentSelect.value = currentVal;
    } else {
      parentSelect.value = '';
    }

    if (window.refreshCustomSelect) {
      window.refreshCustomSelect(parentSelect);
    }
    updateLevelBadgeUI();
  }

  function updateLevelBadgeUI() {
    const parentSelect = document.getElementById('catParentSelect');
    const badge = document.getElementById('catLevelBadge');
    const btnAddSub = document.getElementById('btnSubmitAndAddSub');
    if (!parentSelect || !badge) return;

    const parentId = parentSelect.value;
    let level = 1;
    let parentCat = null;
    if (parentId) {
      parentCat = state.categories.find((c) => c._id === parentId);
      level = parentCat ? Math.min(3, (parentCat.level || 1) + 1) : 2;
    }

    if (level === 1) {
      badge.textContent = 'Level 1: Top Category';
      badge.style.background = 'rgba(59,130,246,0.16)';
      badge.style.color = '#60A5FA';
      badge.style.borderColor = 'rgba(59,130,246,0.35)';
    } else if (level === 2) {
      badge.textContent = `Level 2: Subcategory under ${parentCat ? parentCat.name : 'Parent'}`;
      badge.style.background = 'rgba(139,92,246,0.16)';
      badge.style.color = '#C4B5FD';
      badge.style.borderColor = 'rgba(139,92,246,0.35)';
    } else {
      badge.textContent = `Level 3: Sub-Subcategory under ${parentCat ? getCategoryPathLabel(parentCat) : 'Parent'}`;
      badge.style.background = 'rgba(16,185,129,0.16)';
      badge.style.color = '#6EE7B7';
      badge.style.borderColor = 'rgba(16,185,129,0.35)';
    }

    if (btnAddSub) {
      btnAddSub.style.display = level < 3 ? 'inline-flex' : 'none';
      btnAddSub.querySelector('span').textContent = level === 1 ? 'Save & Add Subcategory' : 'Save & Add Sub-Subcategory';
    }

    const showInAllGroup = document.getElementById('catShowInAllCatsGroup');
    const showInAllToggle = document.getElementById('catShowInAllCatsToggle');
    if (showInAllGroup) {
      showInAllGroup.style.display = level === 1 ? 'flex' : 'none';
    }
    if (showInAllToggle) {
      showInAllToggle.disabled = level !== 1;
    }
  }

  function initFormHandlers() {
    const form = document.getElementById('formCategory');
    const parentSelect = document.getElementById('catParentSelect');
    const nameInput = document.getElementById('catNameInput');
    const slugInput = document.getElementById('catSlugInput');
    const btnCancel = document.getElementById('btnCancelEdit');
    const btnSaveNav = document.getElementById('btnSaveDesktopNav');
    const btnSaveAndSub = document.getElementById('btnSubmitAndAddSub');
    const treeSearchInput = document.getElementById('catTreeSearchInput');
    const btnExpandAll = document.getElementById('btnExpandAllCats');
    const btnCollapseAll = document.getElementById('btnCollapseAllCats');

    if (parentSelect) {
      parentSelect.addEventListener('change', () => {
        updateLevelBadgeUI();
        if (!state.editId && nameInput && nameInput.value.trim() && slugInput) {
          const pCat = state.categories.find((c) => c._id === parentSelect.value);
          const nameSlug = nameInput.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
          slugInput.value = pCat && nameSlug ? `${pCat.slug}-${nameSlug}` : nameSlug;
        }
      });
    }

    // Auto-slug generation as name is typed
    if (nameInput && slugInput) {
      nameInput.addEventListener('input', () => {
        if (!state.editId) {
          const nameSlug = nameInput.value
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '');
          const parentId = parentSelect ? parentSelect.value : '';
          const pCat = parentId ? state.categories.find((c) => c._id === parentId) : null;
          slugInput.value = pCat && nameSlug ? `${pCat.slug}-${nameSlug}` : nameSlug;
        }
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => handleFormSubmit(e, false));
    }

    if (btnSaveAndSub) {
      btnSaveAndSub.addEventListener('click', (e) => handleFormSubmit(e, true));
    }

    if (btnCancel) {
      btnCancel.addEventListener('click', cancelEdit);
    }

    if (btnSaveNav) {
      btnSaveNav.addEventListener('click', (e) => {
        e.preventDefault();
        handleSaveDesktopNav();
      });
    }

    if (treeSearchInput) {
      treeSearchInput.addEventListener('input', () => {
        state.treeFilterQuery = treeSearchInput.value.trim().toLowerCase();
        renderCategoriesTable();
      });
    }

    if (btnExpandAll) {
      btnExpandAll.addEventListener('click', () => {
        state.collapsedIds.clear();
        state.allCatsRowExpanded = true;
        renderCategoriesTable();
      });
    }

    if (btnCollapseAll) {
      btnCollapseAll.addEventListener('click', () => {
        state.categories.forEach((c) => {
          if (c.childCount > 0) state.collapsedIds.add(c._id);
        });
        state.allCatsRowExpanded = false;
        renderCategoriesTable();
      });
    }

    const levelPillsContainer = document.getElementById('catLevelFilterPills');
    if (levelPillsContainer) {
      levelPillsContainer.addEventListener('click', (e) => {
        const pill = e.target.closest('.cat-level-pill[data-level]');
        if (!pill) return;
        const chosenLevel = pill.getAttribute('data-level') || 'all';
        state.levelFilter = chosenLevel;
        levelPillsContainer.querySelectorAll('.cat-level-pill').forEach((btn) => {
          btn.classList.toggle('active', btn === pill);
        });
        renderCategoriesTable();
      });
    }
  }

  async function handleFormSubmit(e, addChildAfter = false) {
    if (e && e.preventDefault) e.preventDefault();
    const name = document.getElementById('catNameInput').value.trim();
    const slug = document.getElementById('catSlugInput').value.trim();
    const parent = document.getElementById('catParentSelect') ? document.getElementById('catParentSelect').value : '';
    const displayOrder = document.getElementById('catDisplayOrderInput') ? document.getElementById('catDisplayOrderInput').value : '0';
    const description = document.getElementById('catDescInput') ? document.getElementById('catDescInput').value.trim() : '';
    const submitBtn = document.getElementById('btnSubmitCategory');

    if (!name) {
      window.hypeAlert({ title: 'Validation Error', message: 'Category name is required.' });
      return;
    }

    const formData = new FormData();
    formData.append('name', name);
    formData.append('slug', slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    formData.append('parent', parent || '');
    formData.append('displayOrder', displayOrder || '0');
    formData.append('description', description);
    const showInAllToggle = document.getElementById('catShowInAllCatsToggle');
    if (showInAllToggle && !parent) {
      formData.append('showInAllCategories', showInAllToggle.checked ? 'true' : 'false');
    } else if (parent) {
      formData.append('showInAllCategories', 'false');
    }

    if (!state.editId) {
      formData.append('isActive', 'true');
    }

    // Append any newly selected image files
    if (state.selectedCategoryFiles.heroDesktop) {
      formData.append('heroDesktopImage', state.selectedCategoryFiles.heroDesktop);
    }
    if (state.selectedCategoryFiles.heroMobile) {
      formData.append('heroMobileImage', state.selectedCategoryFiles.heroMobile);
    }
    if (state.selectedCategoryFiles.card) {
      formData.append('cardImage', state.selectedCategoryFiles.card);
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = state.editId ? 'Saving...' : 'Adding...';
    }

    const url = state.editId
      ? `${API_BASE}/admin/categories/${state.editId}`
      : `${API_BASE}/admin/categories`;
    const method = state.editId ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: getAuthHeaderOnly(),
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save category.');
      }

      const savedCat = normalizeCatRecord(data.category);
      showToast(data.message || `Category "${savedCat.name}" saved successfully!`);

      // Ensure parent branch stays expanded when creating/updating a child
      if (savedCat.parent) {
        state.collapsedIds.delete(savedCat.parent);
      }

      // Reload full hierarchy so ancestor propagation and counts stay accurate
      await loadCategories();

      if (addChildAfter && savedCat.level < 3) {
        addChildCategory(savedCat._id);
      } else {
        cancelEdit();
      }
    } catch (err) {
      console.warn('[CATEGORY SAVE ERROR]:', err);
      showToast(err.message || 'Error saving category.', 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
          <span>${state.editId ? 'Save Changes' : 'Save Category'}</span>
        `;
      }
    }
  }

  function addChildCategory(parentId) {
    cancelEdit();
    renderParentSelectorOptions(parentId);
    const parentCat = state.categories.find((c) => c._id === parentId);
    const heading = document.getElementById('formCategoryHeading');
    const nameInput = document.getElementById('catNameInput');
    if (parentCat && heading) {
      heading.textContent = parentCat.level === 1
        ? `Add Subcategory under "${parentCat.name}"`
        : `Add Sub-Subcategory under "${getCategoryPathLabel(parentCat)}"`;
    }
    const formCard = document.getElementById('categoryFormCard') || document.getElementById('formCategory');
    if (formCard) {
      formCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (nameInput) nameInput.focus();
  }

  function editCategory(id) {
    const cat = state.categories.find((c) => c._id === id);
    if (!cat) return;

    state.editId = id;
    const editIdInput = document.getElementById('catEditId');
    const heading = document.getElementById('formCategoryHeading');
    const nameInput = document.getElementById('catNameInput');
    const slugInput = document.getElementById('catSlugInput');
    const orderInput = document.getElementById('catDisplayOrderInput');
    const descInput = document.getElementById('catDescInput');
    const btnCancel = document.getElementById('btnCancelEdit');
    const submitBtn = document.getElementById('btnSubmitCategory');

    if (editIdInput) editIdInput.value = id;
    if (heading) heading.textContent = `Edit Category: "${cat.name}"`;
    if (nameInput) nameInput.value = cat.name || '';
    if (slugInput) slugInput.value = cat.slug || '';
    if (orderInput) orderInput.value = cat.displayOrder !== undefined ? cat.displayOrder : 0;
    if (descInput) descInput.value = cat.description || '';
    if (btnCancel) btnCancel.style.display = 'inline-flex';
    if (submitBtn) {
      submitBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
        <span>Save Changes</span>
      `;
    }

    const showInAllToggle = document.getElementById('catShowInAllCatsToggle');
    if (showInAllToggle) {
      showInAllToggle.checked = cat.showInAllCategories !== false;
    }

    renderParentSelectorOptions(cat.parent || '');

    // Populate image previews
    resetCategoryDropzones();

    if (cat.heroDesktopImage) {
      const prev = document.getElementById('catHeroDesktopPreview');
      const drop = document.getElementById('catHeroDesktopDropzone');
      if (prev && drop) {
        prev.src = normalizeImgPath(cat.heroDesktopImage);
        drop.classList.add('has-image');
      }
    }

    if (cat.heroMobileImage) {
      const prev = document.getElementById('catHeroMobilePreview');
      const drop = document.getElementById('catHeroMobileDropzone');
      if (prev && drop) {
        prev.src = normalizeImgPath(cat.heroMobileImage);
        drop.classList.add('has-image');
      }
    }

    if (cat.cardImage) {
      const prev = document.getElementById('catCardImagePreview');
      const drop = document.getElementById('catCardImageDropzone');
      if (prev && drop) {
        prev.src = normalizeImgPath(cat.cardImage);
        drop.classList.add('has-image');
      }
    }

    // Smooth scroll to form
    const formCard = document.getElementById('categoryFormCard') || document.getElementById('formCategory');
    if (formCard) {
      formCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (nameInput) nameInput.focus();
  }

  function cancelEdit() {
    state.editId = null;
    const editIdInput = document.getElementById('catEditId');
    const form = document.getElementById('formCategory');
    const heading = document.getElementById('formCategoryHeading');
    const btnCancel = document.getElementById('btnCancelEdit');
    const submitBtn = document.getElementById('btnSubmitCategory');

    if (editIdInput) editIdInput.value = '';
    if (form) form.reset();
    if (heading) heading.textContent = 'Add New Category';
    if (btnCancel) btnCancel.style.display = 'none';
    if (submitBtn) {
      submitBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
        <span>Save Category</span>
      `;
    }

    resetCategoryDropzones();
    const showInAllToggle = document.getElementById('catShowInAllCatsToggle');
    if (showInAllToggle) {
      showInAllToggle.checked = true;
    }
    renderParentSelectorOptions('');
  }

  function toggleCollapseCategory(id) {
    const cid = String(id);
    if (state.collapsedIds.has(cid)) {
      state.collapsedIds.delete(cid);
      state.justExpandedParentId = cid;
    } else {
      state.collapsedIds.add(cid);
      state.justExpandedParentId = null;
    }
    renderCategoriesTable();
  }

  function expandParentAndShow(id) {
    const cid = String(id);
    state.levelFilter = 'all';
    const levelPillsContainer = document.getElementById('catLevelFilterPills');
    if (levelPillsContainer) {
      levelPillsContainer.querySelectorAll('.cat-level-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-level') === 'all');
      });
    }
    // Expand this node and all its ancestors so nested children become immediately visible
    const byId = new Map(state.categories.map((c) => [String(c._id), c]));
    let cur = byId.get(cid);
    let guard = 0;
    while (cur && guard < 5) {
      state.collapsedIds.delete(String(cur._id));
      const pKey = normId(cur.parent);
      cur = pKey ? byId.get(pKey) : null;
      guard++;
    }
    state.justExpandedParentId = cid;
    renderCategoriesTable();
  }

  function toggleAllCatsBranchNode(id) {
    const cid = String(id);
    if (state.allCatsExpandedIds.has(cid)) {
      state.allCatsExpandedIds.delete(cid);
      state.justExpandedParentId = null;
    } else {
      state.allCatsExpandedIds.add(cid);
      state.justExpandedParentId = `allcat:${cid}`;
    }
    renderCategoriesTable();
  }

  function expandAllCatsChildAndShow(id) {
    const cid = String(id);
    state.allCatsRowExpanded = true;
    const byId = new Map(state.categories.map((c) => [String(c._id), c]));
    let cur = byId.get(cid);
    let guard = 0;
    while (cur && guard < 5) {
      state.allCatsExpandedIds.add(String(cur._id));
      const pKey = normId(cur.parent);
      cur = pKey ? byId.get(pKey) : null;
      guard++;
    }
    state.justExpandedParentId = `allcat:${cid}`;
    renderCategoriesTable();
  }

  function addAllCategoryTopLevelItem() {
    cancelEdit();
    const toggle = document.getElementById('catShowInAllCatsToggle');
    if (toggle) toggle.checked = true;
    const formCard = document.getElementById('categoryFormCard') || document.getElementById('formCategory');
    if (formCard) formCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const nameInput = document.getElementById('catNameInput');
    if (nameInput) nameInput.focus();
  }

  // ==========================================================================
  // 9. BOTTOM SECTION: HIERARCHICAL CATEGORIES TREE TABLE (4-COLUMN DECLUTTERED)
  // ==========================================================================
  function renderCategoriesTable() {
    const tbody = document.getElementById('categoriesTableTbody');
    if (!tbody) return;

    if (state.categories.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="4" style="text-align:center; padding:36px; color:#64748B;">
            No categories found. Use the form above to add a new category.
          </td>
        </tr>
      `;
      return;
    }

    const q = state.treeFilterQuery;
    const lvlFilter = state.levelFilter || 'all';
    const catById = new Map(state.categories.map((c) => [String(c._id), c]));
    const childrenByParent = new Map();
    state.categories.forEach((c) => {
      const pKey = normId(c.parent) || '__root__';
      if (!childrenByParent.has(pKey)) childrenByParent.set(pKey, []);
      childrenByParent.get(pKey).push(c);
    });
    childrenByParent.forEach((list) => list.sort(sortCatsOrder));

    let orderedRows = [];
    const isIsolatedLevelView = lvlFilter !== 'all';

    if (isIsolatedLevelView) {
      const targetLevel = Number(lvlFilter);
      orderedRows = state.categories
        .filter((c) => {
          const cLevel = Number(c.level) || (normId(c.parent) ? 2 : 1);
          if (cLevel !== targetLevel) return false;
          if (!q) return true;
          return (c.name || '').toLowerCase().includes(q) || (c.slug || '').toLowerCase().includes(q);
        })
        .sort(sortCatsOrder);
    } else if (q) {
      // Search mode: auto-expand matching branches along their ancestor path
      const matchingSet = new Set();
      state.categories.forEach((c) => {
        if (
          (c.name || '').toLowerCase().includes(q) ||
          (c.slug || '').toLowerCase().includes(q)
        ) {
          matchingSet.add(String(c._id));
          (c.ancestors || []).forEach((aid) => matchingSet.add(normId(aid)));
          let pKey = normId(c.parent);
          let guard = 0;
          while (pKey && guard < 5) {
            matchingSet.add(pKey);
            const pNode = catById.get(pKey);
            pKey = pNode ? normId(pNode.parent) : '';
            guard++;
          }
        }
      });

      function walkSearch(parentKey, visitedIds) {
        const kids = childrenByParent.get(parentKey) || [];
        kids.forEach((cat) => {
          const cid = String(cat._id);
          if (visitedIds.has(cid) || !matchingSet.has(cid)) return;
          visitedIds.add(cid);
          orderedRows.push(cat);
          walkSearch(cid, visitedIds);
        });
      }
      walkSearch('__root__', new Set());
    } else {
      // Default All Levels tree view: ONLY render L1 roots + recursively render expanded children directly underneath
      function walkTree(parentKey, visitedIds) {
        const kids = childrenByParent.get(parentKey) || [];
        kids.forEach((cat) => {
          const cid = String(cat._id);
          if (visitedIds.has(cid)) return;
          visitedIds.add(cid);
          orderedRows.push(cat);
          const isCollapsed = state.collapsedIds.has(cid);
          if (!isCollapsed) {
            walkTree(cid, visitedIds);
          }
        });
      }
      walkTree('__root__', new Set());

      // Only show genuine orphans whose parent ID no longer exists in DB — never dump collapsed L2/L3 children!
      state.categories.forEach((c) => {
        const pKey = normId(c.parent);
        if (pKey && !catById.has(pKey)) {
          orderedRows.push(c);
        }
      });
    }

    const TRASH_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;
    const COPY_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
    const GRIP_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5"></circle><circle cx="15" cy="6" r="1.5"></circle><circle cx="9" cy="12" r="1.5"></circle><circle cx="15" cy="12" r="1.5"></circle><circle cx="9" cy="18" r="1.5"></circle><circle cx="15" cy="18" r="1.5"></circle></svg>`;

    const clip = state.clipboard;
    const pasteDepth = clip ? (clip.includeChildren ? (Number(clip.subtreeDepth) || 0) : 0) : 0;

    // Show pinned "All Categories" special top row in All Levels or L1 view when not searching for something unrelated
    const showPinnedAllCats =
      !isIsolatedLevelView || lvlFilter === '1'
        ? (!q || 'all categories dropdown menu'.includes(q) || (state.allCatsMenuDraft || []).some((d) => d.name.toLowerCase().includes(q)))
        : false;
    const pinnedAllCatsHtml = showPinnedAllCats
      ? buildPinnedAllCategoriesRowsHtml({ catById, childrenByParent, COPY_SVG, GRIP_SVG, TRASH_SVG, clip, pasteDepth, q })
      : '';

    if (orderedRows.length === 0 && !pinnedAllCatsHtml) {
      tbody.innerHTML = `
        <tr>
          <td colspan="4" style="text-align:center; padding:36px; color:#64748B;">
            No categories match the current filter${q ? ` ("${escapeHtml(state.treeFilterQuery)}")` : ''}.
          </td>
        </tr>
      `;
      state.justExpandedParentId = null;
      return;
    }

    const regularRowsHtml = orderedRows
      .map((cat) => {
        const cid = String(cat._id);
        const level = Number(cat.level) || (normId(cat.parent) ? 2 : 1);
        const childList = childrenByParent.get(cid) || [];
        const hasChildren = childList.length > 0;
        const isCollapsed = !q && state.collapsedIds.has(cid);
        const revealTarget = state.justExpandedParentId;
        const justRevealed = Boolean(
          revealTarget &&
          !revealTarget.startsWith('allcat:') &&
          (normId(cat.parent) === revealTarget || (cat.ancestors || []).includes(revealTarget))
        );

        return renderCategoryRowHtml(cat, {
          visualDepth: isIsolatedLevelView ? 1 : level,
          isIsolatedLevelView,
          catById,
          hasChildren,
          isExpanded: !isCollapsed,
          onToggleExpand: `window.CategoriesAdmin.toggleCollapseCategory('${cid}')`,
          onClickChildCount: `window.CategoriesAdmin.expandParentAndShow('${cid}')`,
          inAllCatsBranch: false,
          justRevealed,
          clip,
          pasteDepth,
          COPY_SVG,
          GRIP_SVG,
          TRASH_SVG,
        });
      })
      .join('');

    tbody.innerHTML = pinnedAllCatsHtml + regularRowsHtml;
    state.justExpandedParentId = null;
    attachTreeDragAndDropHandlers();
  }

  function renderCategoryRowHtml(cat, opts) {
    const cid = String(cat._id);
    const level = Number(cat.level) || (normId(cat.parent) ? 2 : 1);
    const {
      visualDepth = level,
      isIsolatedLevelView = false,
      catById,
      hasChildren = false,
      isExpanded = false,
      onToggleExpand,
      onClickChildCount,
      inAllCatsBranch = false,
      isAllCatDirectChild = false,
      allCatDraftItem = null,
      allCatIndex = 0,
      justRevealed = false,
      clip = null,
      pasteDepth = 0,
      COPY_SVG,
      GRIP_SVG,
      TRASH_SVG,
    } = opts;

    const rowBaseClass = visualDepth === 1 ? 'cat-row-l1' : visualDepth === 2 ? 'cat-row-l2' : 'cat-row-l3';
    const indentClass =
      visualDepth === 2 ? 'cat-indent-l2' : visualDepth === 3 ? 'cat-indent-l3' : visualDepth >= 4 ? 'cat-indent-l4' : '';

    const isHiddenInAllCats = Boolean(isAllCatDirectChild && allCatDraftItem && allCatDraftItem.showInAllCategories === false);
    const isCatHidden = cat.isActive === false;
    const extraClasses = [
      rowBaseClass,
      inAllCatsBranch ? 'cat-row-allcat-child' : '',
      isHiddenInAllCats ? 'is-hidden-cat' : '',
      isCatHidden ? 'cat-row-hidden' : '',
      justRevealed ? 'cat-row-just-revealed' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const levelTag = `<span class="cat-level-tag cat-level-tag-l${level}">L${level}</span>`;

    let childSummaryPill = '';
    if (hasChildren) {
      const childNoun = level === 1
        ? (cat.childCount === 1 ? 'subcategory' : 'subcategories')
        : (cat.childCount === 1 ? 'sub-sub' : 'sub-subs');
      childSummaryPill = `<button type="button" class="cat-child-count-pill" onclick="${onClickChildCount}" title="View child categories">${cat.childCount} ${childNoun}</button>`;
    } else if (level === 1 && !inAllCatsBranch) {
      childSummaryPill = `<span class="cat-needs-sub-pill">Needs Subcategory</span>`;
    }

    const expandBtn = (!isIsolatedLevelView && hasChildren)
      ? `<button type="button" class="cat-expand-btn ${isExpanded ? 'is-expanded' : ''}" onclick="${onToggleExpand}" title="${isExpanded ? 'Collapse' : 'Expand'}" aria-label="${isExpanded ? 'Collapse' : 'Expand'}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
        </button>`
      : (!isIsolatedLevelView ? `<span class="cat-expand-spacer"></span>` : '');

    const orderNumBadge = isAllCatDirectChild
      ? `<span class="allcats-order-num">#${allCatIndex + 1}</span>`
      : '';

    const thumb = cat.cardImage || cat.heroDesktopImage || '';
    const thumbHtml = thumb
      ? `<img src="${normalizeImgPath(thumb)}" alt="${escapeHtml(cat.name)}" class="cat-row-thumb" onerror="this.style.display='none'">`
      : `<div class="cat-row-thumb cat-row-thumb-empty"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg></div>`;

    const parentDoc = isIsolatedLevelView && cat.parent && catById ? catById.get(normId(cat.parent)) : null;
    const subtitleHtml = parentDoc
      ? `<code>/${escapeHtml(cat.slug)}</code> <span class="cat-parent-hint">&middot; in ${escapeHtml(parentDoc.name)}</span>`
      : `<code>/${escapeHtml(cat.slug)}</code>`;

    const totalProd = cat.totalProductCount !== undefined ? cat.totalProductCount : (cat.productCount || 0);
    const directProd = cat.productCount || 0;
    const prodPill = totalProd > 0
      ? `<span class="cat-prod-pill has-items" title="Direct: ${directProd} | Total across descendants: ${totalProd}">${totalProd} item${totalProd === 1 ? '' : 's'}</span>`
      : `<span class="cat-prod-pill is-zero" title="0 products">0</span>`;

    // Clean understated Status & Nav column (NO glowing green Active badge)
    const statusParts = [];
    if (cat.isActive === false) {
      statusParts.push(`<span class="cat-hidden-pill">Hidden</span>`);
    }
    if (level === 1 && cat.showInDesktopNav) {
      statusParts.push(`<span class="cat-nav-badge" title="Pinned to Desktop Navbar Slot #${cat.desktopNavOrder}">Nav #${cat.desktopNavOrder}</span>`);
    }
    if (isAllCatDirectChild && allCatDraftItem) {
      const isShown = allCatDraftItem.showInAllCategories !== false;
      const eyeSvg = isShown
        ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`
        : `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;
      statusParts.push(
        `<button type="button" class="cat-menu-vis-btn ${isShown ? 'is-shown' : 'is-hidden'}" onclick="window.CategoriesAdmin.toggleAllCatsDraftItem('${cid}', ${!isShown})" title="${isShown ? 'Shown in All Categories dropdown — click to hide' : 'Hidden from All Categories dropdown — click to show'}">${eyeSvg}<span>${isShown ? 'In Menu' : 'Hidden'}</span></button>`
      );
    }
    const statusHtml = statusParts.length > 0
      ? statusParts.join('')
      : `<span class="cat-status-dash">&mdash;</span>`;

    const quickAddBtn = level === 1
      ? `<button type="button" class="btn-glass cat-act-btn cat-act-sub" onclick="window.CategoriesAdmin.addChildCategory('${cid}')">+ Subcategory</button>`
      : level === 2
        ? `<button type="button" class="btn-glass cat-act-btn cat-act-subsub" onclick="window.CategoriesAdmin.addChildCategory('${cid}')">+ Sub-Sub</button>`
        : '';

    const isCopiedSource = clip && clip.sourceId === cid;
    const canPasteInside = Boolean(
      clip &&
      clip.sourceId !== cid &&
      level < 3 &&
      level + 1 + pasteDepth <= 3 &&
      !(clip.includeChildren && (cat.ancestors || []).includes(clip.sourceId))
    );

    const pasteBtn = canPasteInside
      ? `<button type="button" class="btn-glass cat-act-btn cat-act-paste" onclick="window.CategoriesAdmin.pasteIntoCategory('${cid}')" title="Paste &quot;${escapeHtml(clip.name)}&quot; inside ${escapeHtml(cat.name)}">Paste Inside</button>`
      : '';

    const rowDataAttrs = inAllCatsBranch
      ? `data-in-allcats-branch="true" ${isAllCatDirectChild ? `data-allcat-child-id="${cid}" data-allcat-index="${allCatIndex}"` : ''} data-allcat-node-id="${cid}"`
      : `data-tree-row="true" data-cat-id="${cid}"`;

    const ROW_EYE_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
    const ROW_EYE_OFF_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;
    const visTitle = isCatHidden
      ? (level === 3 ? 'Unhide sub-subcategory' : 'Unhide category & subcategories')
      : (level === 3 ? 'Hide sub-subcategory' : 'Hide category & subcategories');

    return `
      <tr class="${extraClasses}" draggable="true" ${rowDataAttrs} data-cat-level="${level}">
        <td>
          <div class="cat-tree-cell-wrap ${indentClass}">
            <span class="cat-drag-handle" title="Drag to reorder or drop inside">${GRIP_SVG}</span>
            ${expandBtn}
            ${orderNumBadge}
            ${thumbHtml}
            <div class="cat-tree-meta">
              <div class="cat-tree-title-row">
                <span class="cat-tree-name">${escapeHtml(cat.name)}</span>
                ${levelTag}
                ${childSummaryPill}
              </div>
              <div class="cat-tree-slug-line">${subtitleHtml}</div>
            </div>
          </div>
        </td>
        <td>${prodPill}</td>
        <td>
          <div class="cat-status-nav-cell">
            ${statusHtml}
          </div>
        </td>
        <td style="text-align:right;">
          <div class="cat-actions-group">
            ${pasteBtn}
            ${quickAddBtn}
            <button type="button" class="btn-glass cat-act-btn cat-act-vis ${isCatHidden ? 'is-hidden-btn' : ''}" onclick="window.CategoriesAdmin.toggleCategoryVisibility('${cid}')" title="${visTitle}" aria-label="${visTitle}">${isCatHidden ? ROW_EYE_OFF_SVG : ROW_EYE_SVG}</button>
            <button type="button" class="btn-glass cat-act-btn cat-act-copy ${isCopiedSource ? 'is-copied' : ''}" onclick="window.CategoriesAdmin.copyCategory('${cid}')" title="Copy ${escapeHtml(cat.name)}" aria-label="Copy ${escapeHtml(cat.name)}">${COPY_SVG}</button>
            <button type="button" class="btn-glass cat-act-btn" onclick="window.CategoriesAdmin.editCategory('${cid}')">Edit</button>
            <button type="button" class="btn-glass btn-icon-danger" onclick="window.CategoriesAdmin.deleteCategory('${cid}')" title="Delete ${escapeHtml(cat.name)}" aria-label="Delete ${escapeHtml(cat.name)}">${TRASH_SVG}</button>
          </div>
        </td>
      </tr>
    `;
  }

  function buildPinnedAllCategoriesRowsHtml({ catById, childrenByParent, COPY_SVG, GRIP_SVG, TRASH_SVG, clip, pasteDepth, q }) {
    const draft = state.allCatsMenuDraft || [];
    const visibleCount = draft.filter((d) => d.showInAllCategories !== false).length;
    const isExpanded = Boolean(state.allCatsRowExpanded || q);
    const hasDraft = draft.length > 0;

    const expandBtn = hasDraft
      ? `<button type="button" class="cat-expand-btn ${isExpanded ? 'is-expanded' : ''}" onclick="window.CategoriesAdmin.toggleAllCatsRowExpanded()" title="${isExpanded ? 'Collapse' : 'Expand'}" aria-label="${isExpanded ? 'Collapse All Categories' : 'Expand All Categories'}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
        </button>`
      : `<span class="cat-expand-spacer"></span>`;

    const thumbHtml = `<div class="cat-row-thumb cat-row-thumb-empty" style="border-color:rgba(255,234,189,0.28); color:#FFEABD;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg></div>`;

    const summaryPill = `<button type="button" class="cat-child-count-pill" onclick="window.CategoriesAdmin.toggleAllCatsRowExpanded()" title="Expand storefront All Categories items">${visibleCount}/${draft.length} visible</button>`;

    const saveBtn = state.allCatsDirty
      ? `<button type="button" class="btn-glass cat-act-btn btn-save-menu-pill" id="btnSaveAllCatsMenuInline" onclick="window.CategoriesAdmin.handleSaveAllCatsMenu()">Save Menu</button>`
      : '';

    const pasteBtn = clip
      ? `<button type="button" class="btn-glass cat-act-btn cat-act-paste" onclick="window.CategoriesAdmin.pasteAsTopLevel()" title="Paste &quot;${escapeHtml(clip.name)}&quot; as L1 inside All Categories">Paste Inside</button>`
      : '';

    const statusCol = state.allCatsDirty
      ? `<span class="cat-nav-badge" style="color:#FDE68A; border-color:rgba(251,191,36,0.4);">Unsaved Order</span>`
      : `<span class="cat-nav-badge">Pinned Root</span>`;

    const parentRowHtml = `
      <tr class="cat-row-l1 cat-row-pinned-allcats" data-pinned-allcats="true">
        <td>
          <div class="cat-tree-cell-wrap">
            <span class="cat-drag-handle" style="opacity:0.25; cursor:default;" title="Pinned top dropdown row">${GRIP_SVG}</span>
            ${expandBtn}
            ${thumbHtml}
            <div class="cat-tree-meta">
              <div class="cat-tree-title-row">
                <span class="cat-tree-name">All Categories</span>
                <span class="cat-row-pinned-badge">Dropdown Menu</span>
                ${summaryPill}
              </div>
              <div class="cat-tree-slug-line"><code>/categories.html</code></div>
            </div>
          </div>
        </td>
        <td><span class="cat-prod-pill has-items" title="Visible top-level categories in storefront dropdown">${visibleCount} shown</span></td>
        <td><div class="cat-status-nav-cell">${statusCol}</div></td>
        <td style="text-align:right;">
          <div class="cat-actions-group">
            ${saveBtn}
            ${pasteBtn}
            <button type="button" class="btn-glass cat-act-btn cat-act-sub" onclick="window.CategoriesAdmin.addAllCategoryTopLevelItem()">+ Subcategory</button>
            <button type="button" class="btn-glass cat-act-btn cat-act-copy" onclick="window.CategoriesAdmin.copyVirtualAllCategoriesNotice()" title="Expand All Categories to copy a category">${COPY_SVG}</button>
            <button type="button" class="btn-glass cat-act-btn" onclick="window.CategoriesAdmin.focusAllCatHeroEditor()" title="Edit All Categories Hero Banner">Edit</button>
          </div>
        </td>
      </tr>
    `;

    if (!isExpanded || draft.length === 0) {
      return parentRowHtml;
    }

    // Recursively render L1 -> L2 -> L3 inside the All Categories branch using the exact same row template
    const matchingBranchIds = new Set();
    if (q) {
      state.categories.forEach((c) => {
        if ((c.name || '').toLowerCase().includes(q) || (c.slug || '').toLowerCase().includes(q)) {
          matchingBranchIds.add(String(c._id));
          (c.ancestors || []).forEach((aid) => matchingBranchIds.add(normId(aid)));
          let pk = normId(c.parent);
          let guard = 0;
          while (pk && guard < 5) {
            matchingBranchIds.add(pk);
            const p = catById.get(pk);
            pk = p ? normId(p.parent) : '';
            guard++;
          }
        }
      });
    }

    const rowChunks = [];
    const rootWasJustExpanded = state.justExpandedParentId === '__allcats_root__';

    function walkAllCatsDescendant(catNode, visualDepth, parentWasRevealed) {
      const cid = String(catNode._id);
      if (q && !matchingBranchIds.has(cid)) return;
      const kids = childrenByParent.get(cid) || [];
      const hasKids = kids.length > 0;
      const isNodeExpanded = Boolean(q || state.allCatsExpandedIds.has(cid));
      const revealFlag =
        parentWasRevealed ||
        state.justExpandedParentId === `allcat:${cid}`;

      rowChunks.push(
        renderCategoryRowHtml(catNode, {
          visualDepth,
          isIsolatedLevelView: false,
          catById,
          hasChildren: hasKids,
          isExpanded: isNodeExpanded,
          onToggleExpand: `window.CategoriesAdmin.toggleAllCatsBranchNode('${cid}')`,
          onClickChildCount: `window.CategoriesAdmin.expandAllCatsChildAndShow('${cid}')`,
          inAllCatsBranch: true,
          isAllCatDirectChild: false,
          justRevealed: Boolean(parentWasRevealed),
          clip,
          pasteDepth,
          COPY_SVG,
          GRIP_SVG,
          TRASH_SVG,
        })
      );

      if (hasKids && isNodeExpanded) {
        const shouldRevealKids = revealFlag && state.justExpandedParentId === `allcat:${cid}`;
        kids.forEach((kid) => walkAllCatsDescendant(kid, visualDepth + 1, Boolean(parentWasRevealed || shouldRevealKids)));
      }
    }

    draft.forEach((draftItem, idx) => {
      const l1Cat = catById.get(String(draftItem._id));
      if (!l1Cat) return;
      const cid = String(l1Cat._id);
      if (q && !matchingBranchIds.has(cid) && !'all categories'.includes(q)) return;

      const kids = childrenByParent.get(cid) || [];
      const hasKids = kids.length > 0;
      const isNodeExpanded = Boolean(q || state.allCatsExpandedIds.has(cid));
      const directRevealed = rootWasJustExpanded;

      rowChunks.push(
        renderCategoryRowHtml(l1Cat, {
          visualDepth: 2,
          isIsolatedLevelView: false,
          catById,
          hasChildren: hasKids,
          isExpanded: isNodeExpanded,
          onToggleExpand: `window.CategoriesAdmin.toggleAllCatsBranchNode('${cid}')`,
          onClickChildCount: `window.CategoriesAdmin.expandAllCatsChildAndShow('${cid}')`,
          inAllCatsBranch: true,
          isAllCatDirectChild: true,
          allCatDraftItem: draftItem,
          allCatIndex: idx,
          justRevealed: directRevealed,
          clip,
          pasteDepth,
          COPY_SVG,
          GRIP_SVG,
          TRASH_SVG,
        })
      );

      if (hasKids && isNodeExpanded) {
        const expandSub = rootWasJustExpanded || state.justExpandedParentId === `allcat:${cid}`;
        kids.forEach((kid) => walkAllCatsDescendant(kid, 3, expandSub));
      }
    });

    return parentRowHtml + rowChunks.join('');
  }

  // ==========================================================================
  // 11. PINNED ALL CATEGORIES MENU, 3-ZONE DRAG-AND-DROP & COPY/PASTE CLIPBOARD
  // ==========================================================================
  function toggleAllCatsRowExpanded() {
    state.allCatsRowExpanded = !state.allCatsRowExpanded;
    state.justExpandedParentId = state.allCatsRowExpanded ? '__allcats_root__' : null;
    renderCategoriesTable();
  }

  function focusAllCatHeroEditor() {
    const heroCard = document.getElementById('allCatHeroCard');
    if (heroCard) {
      heroCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      heroCard.style.boxShadow = '0 0 0 2px rgba(255, 234, 189, 0.45)';
      setTimeout(() => {
        heroCard.style.boxShadow = '';
      }, 1400);
    }
  }

  function copyVirtualAllCategoriesNotice() {
    if (!state.allCatsRowExpanded) {
      state.allCatsRowExpanded = true;
      renderCategoriesTable();
    }
    showToast('Expanded All Categories — click Copy on any category row inside it.', 'warning');
  }

  function moveAllCatsDraftItem(index, delta) {
    const arr = state.allCatsMenuDraft;
    const nextIdx = index + delta;
    if (!arr || index < 0 || index >= arr.length || nextIdx < 0 || nextIdx >= arr.length) return;
    const [item] = arr.splice(index, 1);
    arr.splice(nextIdx, 0, item);
    arr.forEach((entry, i) => {
      entry.allCategoriesOrder = i + 1;
    });
    state.allCatsDirty = true;
    renderCategoriesTable();
  }

  function toggleAllCatsDraftItem(categoryId, checked) {
    const found = (state.allCatsMenuDraft || []).find((d) => d._id === categoryId);
    if (!found) return;
    found.showInAllCategories = Boolean(checked);
    state.allCatsDirty = true;
    renderCategoriesTable();
  }

  async function handleSaveAllCatsMenu() {
    const btn = document.getElementById('btnSaveAllCatsMenuInline');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Saving...';
    }
    try {
      const items = (state.allCatsMenuDraft || []).map((entry, idx) => ({
        categoryId: entry._id,
        showInAllCategories: entry.showInAllCategories !== false,
        allCategoriesOrder: idx + 1,
      }));
      const res = await fetch(`${API_BASE}/admin/categories/all-categories-menu`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ items }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save All Categories menu layout.');
      }
      state.allCatsDirty = false;
      showToast('All Categories dropdown order & visibility saved!');
      await loadCategories();
    } catch (err) {
      console.warn('[SAVE ALL CATS MENU ERROR]:', err);
      showToast(err.message || 'Failed to save All Categories menu.', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Save Menu';
      }
    }
  }

  function clearMiddleHoldTimer() {
    if (state.middleHoldTimer) {
      clearTimeout(state.middleHoldTimer);
      state.middleHoldTimer = null;
    }
    state.middleHoldTargetId = null;
    state.middleHoldZone = null;
    state.middleHoldArmed = false;
  }

  function clearAllDragHighlights() {
    clearMiddleHoldTimer();
    document
      .querySelectorAll(
        '.cat-row-dragging, .drop-before, .drop-after, .drop-middle-pending, .drop-inside, .cat-row-drop-valid, .cat-row-drop-invalid, .is-dragging, .is-drag-over, .is-drag-active'
      )
      .forEach((el) => {
        el.classList.remove(
          'cat-row-dragging',
          'drop-before',
          'drop-after',
          'drop-middle-pending',
          'drop-inside',
          'cat-row-drop-valid',
          'cat-row-drop-invalid',
          'is-dragging',
          'is-drag-over',
          'is-drag-active'
        );
        if (el.dataset) delete el.dataset.dropZone;
      });
  }

  function initRootDropZone() {
    const rootDrop = document.getElementById('catRootDropZone');
    if (!rootDrop) return;

    rootDrop.addEventListener('dragover', (e) => {
      if (!state.dragPayload) return;
      e.preventDefault();
      rootDrop.classList.add('is-drag-over');
    });

    rootDrop.addEventListener('dragleave', () => {
      rootDrop.classList.remove('is-drag-over');
    });

    rootDrop.addEventListener('drop', async (e) => {
      e.preventDefault();
      rootDrop.classList.remove('is-drag-over');
      const payload = state.dragPayload;
      clearAllDragHighlights();
      state.dragPayload = null;
      if (!payload) return;
      await handleCategoryDropOnTarget(payload, null);
    });
  }

  function clearRowDropVisuals(row) {
    if (!row) return;
    row.classList.remove(
      'drop-before',
      'drop-after',
      'drop-middle-pending',
      'drop-inside',
      'cat-row-drop-valid',
      'cat-row-drop-invalid'
    );
  }

  function attachTreeDragAndDropHandlers() {
    // 1. All Categories branch rows (L1/L2/L3): direct L1s reorder inside All Categories; dragging any node out into regular tree duplicates cleanly
    const allCatRows = document.querySelectorAll('#categoriesTableTbody tr[data-in-allcats-branch="true"]');
    allCatRows.forEach((row) => {
      row.addEventListener('dragstart', (e) => {
        if (e.target.closest('button, a, input, label')) {
          e.preventDefault();
          return;
        }
        const catId = row.getAttribute('data-allcat-node-id');
        const cat = state.categories.find((c) => c._id === catId);
        if (!cat) return;
        state.dragPayload = {
          source: 'all-categories',
          isAllCatDirectChild: row.hasAttribute('data-allcat-child-id'),
          categoryId: cat._id,
          name: cat.name,
          level: cat.level || 1,
          childCount: cat.childCount || 0,
          subtreeDepth: cat.subtreeDepth || 0,
        };
        row.classList.add('cat-row-dragging');
        const rootDrop = document.getElementById('catRootDropZone');
        if (rootDrop) rootDrop.classList.add('is-drag-active');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'copyMove';
          e.dataTransfer.setData('text/plain', `allcat:${cat._id}`);
        }
      });

      row.addEventListener('dragend', () => {
        clearAllDragHighlights();
        state.dragPayload = null;
      });

      if (row.hasAttribute('data-allcat-child-id')) {
        row.addEventListener('dragover', (e) => {
          if (!state.dragPayload || state.dragPayload.source !== 'all-categories' || !state.dragPayload.isAllCatDirectChild) return;
          const targetId = row.getAttribute('data-allcat-child-id');
          if (!targetId || targetId === state.dragPayload.categoryId) return;
          e.preventDefault();
          const rect = row.getBoundingClientRect();
          const isTopHalf = (e.clientY - rect.top) < rect.height / 2;
          clearRowDropVisuals(row);
          row.classList.add(isTopHalf ? 'drop-before' : 'drop-after');
          row.dataset.dropZone = isTopHalf ? 'before' : 'after';
        });

        row.addEventListener('dragleave', (e) => {
          if (e.relatedTarget && row.contains(e.relatedTarget)) return;
          clearRowDropVisuals(row);
          delete row.dataset.dropZone;
        });

        row.addEventListener('drop', (e) => {
          if (!state.dragPayload || state.dragPayload.source !== 'all-categories' || !state.dragPayload.isAllCatDirectChild) return;
          e.preventDefault();
          const targetId = row.getAttribute('data-allcat-child-id');
          const zone = row.dataset.dropZone || 'after';
          const sourceId = state.dragPayload.categoryId;
          clearAllDragHighlights();
          state.dragPayload = null;
          if (!targetId || targetId === sourceId) return;

          const fromIdx = state.allCatsMenuDraft.findIndex((d) => d._id === sourceId);
          if (fromIdx === -1) return;
          const [moved] = state.allCatsMenuDraft.splice(fromIdx, 1);
          let toIdx = state.allCatsMenuDraft.findIndex((d) => d._id === targetId);
          if (toIdx === -1) return;
          if (zone === 'after') toIdx += 1;
          state.allCatsMenuDraft.splice(toIdx, 0, moved);
          state.allCatsMenuDraft.forEach((entry, i) => {
            entry.allCategoriesOrder = i + 1;
          });
          state.allCatsDirty = true;
          renderCategoriesTable();
        });
      }
    });

    // 2. Regular Category Hierarchy Tree rows with 3-zone hit-testing (before 25% / hold-inside 50% / after 25%)
    const rows = document.querySelectorAll('#categoriesTableTbody tr[data-tree-row="true"]');
    rows.forEach((row) => {
      row.addEventListener('dragstart', (e) => {
        if (e.target.closest('button, a, input, label')) {
          e.preventDefault();
          return;
        }
        const catId = row.getAttribute('data-cat-id');
        const cat = state.categories.find((c) => c._id === catId);
        if (!cat) return;
        state.dragPayload = {
          source: 'tree',
          categoryId: cat._id,
          name: cat.name,
          level: cat.level || 1,
          childCount: cat.childCount || 0,
          subtreeDepth: cat.subtreeDepth || 0,
        };
        row.classList.add('cat-row-dragging');
        const rootDrop = document.getElementById('catRootDropZone');
        if (rootDrop) rootDrop.classList.add('is-drag-active');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'copyMove';
          e.dataTransfer.setData('text/plain', `tree:${cat._id}`);
        }
      });

      row.addEventListener('dragend', () => {
        clearAllDragHighlights();
        state.dragPayload = null;
      });

      row.addEventListener('dragover', (e) => {
        if (!state.dragPayload) return;
        const targetId = row.getAttribute('data-cat-id');
        const targetCat = state.categories.find((c) => c._id === targetId);
        if (!targetCat) return;
        e.preventDefault();

        const rect = row.getBoundingClientRect();
        const relY = e.clientY - rect.top;
        const ratio = relY / Math.max(1, rect.height);
        const zone = ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside';
        row.dataset.dropZone = zone;

        // Clear all other rows' highlights so line indicator stays crisp
        document.querySelectorAll('#categoriesTableTbody tr[data-tree-row="true"]').forEach((other) => {
          if (other !== row) clearRowDropVisuals(other);
        });

        const isSelf = state.dragPayload.categoryId === targetId;

        if (zone === 'before' || zone === 'after') {
          if (state.middleHoldTimer) clearMiddleHoldTimer();
          clearRowDropVisuals(row);
          if (isSelf) {
            row.classList.add('cat-row-drop-invalid');
          } else {
            row.classList.add(zone === 'before' ? 'drop-before' : 'drop-after');
          }
          return;
        }

        // Middle 50%: arm "drop inside" ONLY after holding 450ms
        const targetLevel = targetCat.level || 1;
        const canAcceptChild = targetLevel < 3 && !isSelf;

        if (state.middleHoldTargetId === targetId && state.middleHoldZone === 'inside') {
          if (state.middleHoldArmed) {
            clearRowDropVisuals(row);
            row.classList.add(canAcceptChild ? 'drop-inside' : 'cat-row-drop-invalid');
          } else {
            clearRowDropVisuals(row);
            row.classList.add(canAcceptChild ? 'drop-middle-pending' : 'cat-row-drop-invalid');
          }
          return;
        }

        clearMiddleHoldTimer();
        state.middleHoldTargetId = targetId;
        state.middleHoldZone = 'inside';
        state.middleHoldArmed = false;

        clearRowDropVisuals(row);
        row.classList.add(canAcceptChild ? 'drop-middle-pending' : 'cat-row-drop-invalid');

        state.middleHoldTimer = setTimeout(() => {
          if (!state.dragPayload || state.middleHoldTargetId !== targetId || state.middleHoldZone !== 'inside') {
            return;
          }
          state.middleHoldArmed = true;

          // Auto-expand collapsed parent with children when held over middle 50%
          if (canAcceptChild && targetCat.childCount > 0 && state.collapsedIds.has(targetId) && !state.treeFilterQuery) {
            state.collapsedIds.delete(targetId);
            state.justExpandedParentId = targetId;
            renderCategoriesTable();
            state.middleHoldTargetId = targetId;
            state.middleHoldZone = 'inside';
            state.middleHoldArmed = true;
            const refreshedRow = document.querySelector(`#categoriesTableTbody tr[data-tree-row="true"][data-cat-id="${targetId}"]`);
            if (refreshedRow) {
              clearRowDropVisuals(refreshedRow);
              refreshedRow.classList.add('drop-inside');
              refreshedRow.dataset.dropZone = 'inside';
            }
          } else {
            const curRow = document.querySelector(`#categoriesTableTbody tr[data-tree-row="true"][data-cat-id="${targetId}"]`);
            if (curRow) {
              clearRowDropVisuals(curRow);
              curRow.classList.add(canAcceptChild ? 'drop-inside' : 'cat-row-drop-invalid');
            }
          }
        }, 450);
      });

      row.addEventListener('dragleave', (e) => {
        if (e.relatedTarget && row.contains(e.relatedTarget)) return;
        const targetId = row.getAttribute('data-cat-id');
        if (state.middleHoldTargetId === targetId) {
          clearMiddleHoldTimer();
        }
        clearRowDropVisuals(row);
        delete row.dataset.dropZone;
      });

      row.addEventListener('drop', async (e) => {
        e.preventDefault();
        const targetId = row.getAttribute('data-cat-id');
        const targetCat = state.categories.find((c) => c._id === targetId) || null;
        const zone = row.dataset.dropZone || 'inside';
        const wasArmedInside = Boolean(state.middleHoldArmed && state.middleHoldTargetId === targetId && state.middleHoldZone === 'inside');
        const payload = state.dragPayload;
        clearAllDragHighlights();
        state.dragPayload = null;
        if (!payload || !targetCat) return;

        if (zone === 'before' || zone === 'after') {
          await handleSiblingEdgeDrop(payload, targetCat, zone);
          return;
        }

        if (!wasArmedInside) {
          showToast('Hold over row center (~0.5s) to nest inside, or drop on top/bottom edge to reorder.', 'warning');
          return;
        }

        await handleCategoryDropOnTarget(payload, targetCat);
      });
    });
  }

  async function handleSiblingEdgeDrop(payload, targetCat, zone) {
    const sourceCat = state.categories.find((c) => c._id === payload.categoryId);
    if (!sourceCat || !targetCat || sourceCat._id === targetCat._id) return;

    const targetParentId = targetCat.parent || null;
    const targetParentDoc = targetParentId ? state.categories.find((c) => c._id === targetParentId) : null;
    const targetSiblingLevel = targetParentDoc ? (targetParentDoc.level || 1) + 1 : 1;

    // Collect current sorted siblings under targetParentId
    const siblings = state.categories
      .filter((c) => (c.parent || null) === targetParentId)
      .sort(sortCatsOrder)
      .map((c) => c._id);

    // Dragging OUT from All Categories edge drops duplicates as sibling right before/after targetCat
    if (payload.source === 'all-categories') {
      const canIncludeKids =
        sourceCat.childCount > 0 && targetSiblingLevel + (sourceCat.subtreeDepth || 0) <= 3;
      try {
        const dupRes = await fetch(`${API_BASE}/admin/categories/${sourceCat._id}/duplicate`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ targetParentId, includeChildren: canIncludeKids }),
        });
        const dupData = await dupRes.json();
        if (!dupRes.ok || !dupData.success || !dupData.category) {
          throw new Error(dupData.error || 'Failed to duplicate category here.');
        }
        const newId = String(dupData.category._id);
        const orderedIds = siblings.filter((id) => id !== newId);
        let tIdx = orderedIds.indexOf(targetCat._id);
        if (tIdx === -1) {
          orderedIds.push(newId);
        } else {
          orderedIds.splice(zone === 'after' ? tIdx + 1 : tIdx, 0, newId);
        }

        await fetch(`${API_BASE}/admin/categories/reorder-siblings`, {
          method: 'PUT',
          headers: getAuthHeaders(),
          body: JSON.stringify({ parentId: targetParentId, orderedIds }),
        });

        showToast(`Duplicated "${sourceCat.name}" ${zone === 'before' ? 'above' : 'below'} "${targetCat.name}".`);
        await loadCategories();
      } catch (err) {
        console.warn('[ALLCAT EDGE DUPLICATE ERROR]:', err);
        showToast(err.message || 'Failed to duplicate category.', 'error');
      }
      return;
    }

    // Regular tree row edge drop: reorder siblings (and reparent first if moving across branches)
    const isMovingParent = (sourceCat.parent || null) !== targetParentId;
    if (isMovingParent) {
      if (targetParentDoc && (targetParentDoc.ancestors || []).includes(sourceCat._id)) {
        showToast('Cannot move a category inside its own descendant.', 'warning');
        return;
      }
      if (targetSiblingLevel + (sourceCat.subtreeDepth || 0) > 3) {
        showToast('Cannot move here: subtree depth would exceed Level 3.', 'warning');
        return;
      }
    }

    const orderedIds = siblings.filter((id) => id !== sourceCat._id);
    const tIdx = orderedIds.indexOf(targetCat._id);
    if (tIdx === -1) {
      orderedIds.push(sourceCat._id);
    } else {
      orderedIds.splice(zone === 'after' ? tIdx + 1 : tIdx, 0, sourceCat._id);
    }

    try {
      const res = await fetch(`${API_BASE}/admin/categories/reorder-siblings`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          parentId: targetParentId,
          orderedIds,
          moveCategoryId: isMovingParent ? sourceCat._id : null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to reorder category.');
      }
      showToast(
        isMovingParent
          ? `Moved "${sourceCat.name}" ${zone === 'before' ? 'above' : 'below'} "${targetCat.name}".`
          : `Reordered "${sourceCat.name}" ${zone === 'before' ? 'above' : 'below'} "${targetCat.name}".`
      );
      await loadCategories();
    } catch (err) {
      console.warn('[REORDER SIBLINGS ERROR]:', err);
      showToast(err.message || 'Error reordering categories.', 'error');
    }
  }

  async function handleCategoryDropOnTarget(payload, targetCat) {
    const sourceCat = state.categories.find((c) => c._id === payload.categoryId);
    if (!sourceCat) return;

    const targetLevel = targetCat ? (targetCat.level || 1) : 0;
    if (targetLevel >= 3) {
      showToast('Level-3 sub-subcategories cannot contain nested children.', 'warning');
      return;
    }

    // Dragging from All Categories card into the tree always duplicates cleanly
    if (payload.source === 'all-categories') {
      if (targetCat && targetCat._id === sourceCat._id) {
        const dupSelf = await window.hypeConfirm({
          title: 'Duplicate Category',
          message: `Duplicate "${sourceCat.name}" at Top-Level (L1)?`,
          confirmText: 'Duplicate Here',
          isDanger: false,
        });
        if (!dupSelf) return;
        await executeCategoryDuplicate(sourceCat._id, null, sourceCat.childCount > 0);
        return;
      }

      const nextLevel = targetLevel + 1;
      const canIncludeKids = sourceCat.childCount > 0 && nextLevel + (sourceCat.subtreeDepth || 0) <= 3;
      await executeCategoryDuplicate(sourceCat._id, targetCat ? targetCat._id : null, canIncludeKids);
      return;
    }

    // Dragging inside the tree opens our custom dark Move vs. Duplicate modal
    if (targetCat && targetCat._id === sourceCat._id) return;

    const choice = await showDropActionModal(sourceCat, targetCat);
    if (!choice || choice.action === 'cancel') return;

    if (choice.action === 'move') {
      await executeCategoryMove(sourceCat._id, targetCat ? targetCat._id : null);
    } else if (choice.action === 'duplicate') {
      await executeCategoryDuplicate(
        sourceCat._id,
        targetCat ? targetCat._id : null,
        Boolean(choice.includeChildren)
      );
    }
  }

  function showDropActionModal(sourceCat, targetCat) {
    return new Promise((resolve) => {
      const existing = document.getElementById('hypeCustomModalBackdrop');
      if (existing) existing.remove();

      const targetLevel = targetCat ? (targetCat.level || 1) : 0;
      const nextLevel = targetLevel + 1;
      const subtreeDepth = sourceCat.subtreeDepth || 0;
      const targetParentId = targetCat ? targetCat._id : null;

      const isAlreadyHere = (sourceCat.parent || null) === targetParentId;
      const isCircular = Boolean(targetCat && (targetCat.ancestors || []).includes(sourceCat._id));
      const moveExceedsDepth = nextLevel + subtreeDepth > 3;
      const moveDisabled = isAlreadyHere || isCircular || moveExceedsDepth;

      let moveDisabledReason = '';
      if (isAlreadyHere) moveDisabledReason = 'Already in this parent';
      else if (isCircular) moveDisabledReason = 'Cannot move into its own descendant';
      else if (moveExceedsDepth) moveDisabledReason = `Subtree depth would exceed L3`;

      const canIncludeChildren = sourceCat.childCount > 0 && nextLevel + subtreeDepth <= 3;
      const hasChildren = sourceCat.childCount > 0;
      const dupCircular = Boolean(targetCat && (targetCat.ancestors || []).includes(sourceCat._id));
      const targetLabel = targetCat ? `"${targetCat.name}" (L${targetLevel})` : 'Top-Level (L1)';

      const backdrop = document.createElement('div');
      backdrop.id = 'hypeCustomModalBackdrop';
      backdrop.className = 'hype-modal-backdrop';

      const dialog = document.createElement('div');
      dialog.className = 'hype-modal-dialog';
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');

      const childToggleHtml = hasChildren
        ? `<label class="hype-drop-choice-options">
            <input type="checkbox" id="hypeDropIncludeChildren" ${canIncludeChildren && !dupCircular ? 'checked' : ''} ${!canIncludeChildren || dupCircular ? 'disabled' : ''}>
            <span>Include child categories when duplicating (${sourceCat.childCount})${(!canIncludeChildren || dupCircular) ? ' &mdash; disabled (depth/nesting limit)' : ''}</span>
          </label>`
        : '';

      const moveHintHtml = moveDisabledReason
        ? `<div style="margin-top:8px; font-size:12px; color:#FCA5A5;">Move unavailable: ${escapeHtml(moveDisabledReason)}. You can still Duplicate here.</div>`
        : '';

      dialog.innerHTML = `
        <div class="hype-modal-header">
          <div class="hype-modal-icon-badge" style="background: rgba(255, 234, 189, 0.14); border: 1px solid rgba(255, 234, 189, 0.35);">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFEABD" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 9 2 12 5 15"></polyline><polyline points="9 5 12 2 15 5"></polyline><polyline points="15 19 12 22 9 19"></polyline><polyline points="19 9 22 12 19 15"></polyline><line x1="2" y1="12" x2="22" y2="12"></line><line x1="12" y1="2" x2="12" y2="22"></line></svg>
          </div>
          <button type="button" class="hype-modal-close-btn" id="hypeDropCloseX" title="Cancel">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        <div class="hype-modal-body">
          <h3 class="hype-modal-title">Move or Duplicate "${escapeHtml(sourceCat.name)}"</h3>
          <p class="hype-modal-message">Destination: <strong>${escapeHtml(targetLabel)}</strong><br>Existing products remain safely linked to their categories.</p>
          ${childToggleHtml}
          ${moveHintHtml}
        </div>
        <div class="hype-modal-footer hype-modal-footer-triple">
          <button type="button" class="hype-btn-modal-cancel" id="hypeDropCancelBtn">Cancel</button>
          <button type="button" class="hype-btn-modal-secondary" id="hypeDropDupBtn">Duplicate here</button>
          <button type="button" class="hype-btn-modal-confirm gold" id="hypeDropMoveBtn" ${moveDisabled ? `disabled title="${escapeHtml(moveDisabledReason)}"` : ''}>Move here</button>
        </div>
      `;

      backdrop.appendChild(dialog);
      document.body.appendChild(backdrop);
      document.body.style.overflow = 'hidden';

      requestAnimationFrame(() => {
        backdrop.classList.add('active');
        dialog.classList.add('active');
      });

      function finish(result) {
        window.removeEventListener('keydown', onKey);
        backdrop.classList.remove('active');
        dialog.classList.remove('active');
        document.body.style.overflow = '';
        setTimeout(() => backdrop.remove(), 220);
        resolve(result);
      }

      function onKey(e) {
        if (e.key === 'Escape') finish({ action: 'cancel' });
      }
      window.addEventListener('keydown', onKey);

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) finish({ action: 'cancel' });
      });

      dialog.querySelector('#hypeDropCloseX').addEventListener('click', () => finish({ action: 'cancel' }));
      dialog.querySelector('#hypeDropCancelBtn').addEventListener('click', () => finish({ action: 'cancel' }));
      dialog.querySelector('#hypeDropDupBtn').addEventListener('click', () => {
        const chk = dialog.querySelector('#hypeDropIncludeChildren');
        finish({ action: 'duplicate', includeChildren: Boolean(chk && chk.checked) });
      });
      dialog.querySelector('#hypeDropMoveBtn').addEventListener('click', () => {
        if (!moveDisabled) finish({ action: 'move' });
      });
    });
  }

  async function executeCategoryMove(sourceId, targetParentId) {
    try {
      const res = await fetch(`${API_BASE}/admin/categories/${sourceId}/move`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ targetParentId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to move category.');
      }
      if (targetParentId) state.collapsedIds.delete(targetParentId);
      showToast(data.message || 'Category moved successfully!');
      await loadCategories();
    } catch (err) {
      console.warn('[MOVE CATEGORY ERROR]:', err);
      showToast(err.message || 'Error moving category.', 'error');
    }
  }

  async function executeCategoryDuplicate(sourceId, targetParentId, includeChildren = true) {
    try {
      const res = await fetch(`${API_BASE}/admin/categories/${sourceId}/duplicate`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ targetParentId, includeChildren }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to duplicate category.');
      }
      if (targetParentId) state.collapsedIds.delete(targetParentId);
      showToast(data.message || 'Category duplicated successfully!');
      await loadCategories();
    } catch (err) {
      console.warn('[DUPLICATE CATEGORY ERROR]:', err);
      showToast(err.message || 'Error duplicating category.', 'error');
    }
  }

  // Copy & Paste Clipboard Operations
  function copyCategory(id) {
    const cat = state.categories.find((c) => c._id === id);
    if (!cat) return;
    state.clipboard = {
      sourceId: cat._id,
      name: cat.name,
      level: cat.level || 1,
      childCount: cat.childCount || 0,
      subtreeDepth: cat.subtreeDepth || 0,
      includeChildren: (cat.childCount || 0) > 0,
    };
    saveClipboardToStorage(state.clipboard);
    renderCategoriesTable();
    renderClipboardBar();
    showToast(`Copied "${cat.name}" (L${state.clipboard.level}) — click "Paste Inside" on any target row.`);
  }

  function clearClipboard() {
    state.clipboard = null;
    saveClipboardToStorage(null);
    renderCategoriesTable();
    renderClipboardBar();
  }

  function toggleClipboardIncludeChildren(checked) {
    if (!state.clipboard) return;
    state.clipboard.includeChildren = Boolean(checked);
    saveClipboardToStorage(state.clipboard);
    renderCategoriesTable();
    renderClipboardBar();
  }

  async function pasteIntoCategory(targetParentId) {
    if (!state.clipboard) return;
    await executeCategoryDuplicate(
      state.clipboard.sourceId,
      targetParentId,
      Boolean(state.clipboard.includeChildren)
    );
  }

  async function pasteAsTopLevel() {
    if (!state.clipboard) return;
    await executeCategoryDuplicate(
      state.clipboard.sourceId,
      null,
      Boolean(state.clipboard.includeChildren)
    );
  }

  function renderClipboardBar() {
    const bar = document.getElementById('catClipboardBar');
    if (!bar) return;

    const clip = state.clipboard;
    if (!clip) {
      bar.style.display = 'none';
      bar.innerHTML = '';
      return;
    }

    const childToggle = clip.childCount > 0
      ? `<label class="cat-clipboard-toggle">
          <input type="checkbox" ${clip.includeChildren ? 'checked' : ''} onchange="window.CategoriesAdmin.toggleClipboardIncludeChildren(this.checked)">
          <span>Include children (${clip.childCount})</span>
        </label>`
      : '';

    bar.style.display = 'flex';
    bar.innerHTML = `
      <div class="cat-clipboard-info">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#FFEABD" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
        <span>Copied: <strong>${escapeHtml(clip.name)}</strong> <span class="cat-level-tag cat-level-tag-l${clip.level}">L${clip.level}</span></span>
      </div>
      ${childToggle}
      <div style="display:flex; align-items:center; gap:8px; margin-left:auto;">
        <button type="button" class="btn-glass cat-act-btn cat-act-paste" onclick="window.CategoriesAdmin.pasteAsTopLevel()">Paste as Top-Level (L1)</button>
        <button type="button" class="btn-glass cat-act-btn" onclick="window.CategoriesAdmin.clearClipboard()" title="Clear clipboard" aria-label="Clear clipboard">&times;</button>
      </div>
    `;
  }

  async function toggleCategoryVisibility(id) {
    const cat = state.categories.find((c) => c._id === String(id));
    if (!cat) return;

    const targetActive = cat.isActive === false;
    try {
      const res = await fetch(`${API_BASE}/admin/categories/${cat._id}/visibility`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ isActive: targetActive }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update category visibility.');
      }

      const subCount = Number(data.descendantCount || 0);
      const toastMsg =
        data.message ||
        `${targetActive ? 'Unhidden' : 'Hidden'} ${cat.name}${subCount > 0 ? ` and ${subCount} subcategor${subCount === 1 ? 'y' : 'ies'}` : ''}`;

      // Reload categories while preserving current state.collapsedIds & allCatsExpandedIds
      await loadCategories();
      if (typeof window.hypeToast === 'function') {
        window.hypeToast(toastMsg, 'success');
      } else {
        showToast(toastMsg);
      }
    } catch (err) {
      console.warn('[TOGGLE CATEGORY VISIBILITY ERROR]:', err);
      if (typeof window.hypeToast === 'function') {
        window.hypeToast(err.message || 'Error updating visibility.', 'error');
      } else {
        showToast(err.message || 'Error updating visibility.', 'error');
      }
    }
  }

  // ==========================================================================
  // 12. DELETE CATEGORY WITH PRODUCT ASSIGNMENT SAFEGUARD
  // ==========================================================================
  async function deleteCategory(id) {
    const cat = state.categories.find((c) => c._id === id);
    if (!cat) return;

    const ok = await window.hypeConfirm({
      title: 'Delete Category',
      message: `Are you sure you want to permanently delete category "${cat.name}"?`,
      confirmText: 'Delete Permanently',
      isDanger: true,
    });
    if (!ok) return;

    try {
      const res = await fetch(`${API_BASE}/admin/categories/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        window.hypeAlert({ title: 'Delete Failed', message: data.error || 'Failed to delete category.' });
        return;
      }

      if (state.editId === id) cancelEdit();
      await loadCategories();
      showToast(`Category "${cat.name}" deleted successfully.`);
    } catch (err) {
      console.warn('[DELETE CATEGORY ERROR]:', err);
      showToast(err.message || 'Error deleting category.', 'error');
    }
  }

  // ==========================================================================
  // 11. TOAST NOTIFICATIONS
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
    toast.style.border = type === 'error' ? '1px solid rgba(239, 68, 68, 0.5)' : (type === 'warning' ? '1px solid rgba(245, 158, 11, 0.5)' : '1px solid rgba(59, 130, 246, 0.5)');
    toast.style.color = '#FFFFFF';
    toast.style.padding = '12px 20px';
    toast.style.borderRadius = '12px';
    toast.style.boxShadow = '0 10px 30px rgba(0,0,0,0.5), 0 0 20px rgba(37,99,235,0.4)';
    toast.style.fontSize = '13.5px';
    toast.style.fontWeight = '600';
    toast.style.fontFamily = 'Manrope, sans-serif';
    toast.style.display = 'flex';
    toast.style.alignItems = 'center';
    toast.style.gap = '10px';
    toast.style.backdropFilter = 'blur(12px)';

    let iconSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    if (type === 'warning') {
      iconSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>';
    } else if (type === 'error') {
      iconSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>';
    }

    toast.innerHTML = `${iconSvg}<span>${message}</span>`;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 400);
    }, 3200);
  }

  // Public window interface for inline table handlers
  window.CategoriesAdmin = {
    editCategory,
    deleteCategory,
    cancelEdit,
    addChildCategory,
    toggleCollapseCategory,
    expandParentAndShow,
    toggleAllCatsRowExpanded,
    toggleAllCatsBranchNode,
    expandAllCatsChildAndShow,
    addAllCategoryTopLevelItem,
    focusAllCatHeroEditor,
    copyVirtualAllCategoriesNotice,
    handleSaveAllCatsMenu,
    moveAllCatsDraftItem,
    toggleAllCatsDraftItem,
    toggleCategoryVisibility,
    copyCategory,
    pasteIntoCategory,
    pasteAsTopLevel,
    clearClipboard,
    toggleClipboardIncludeChildren,
  };
})();
