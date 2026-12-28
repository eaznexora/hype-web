/**
 * HYPE E-COMMERCE - HOMEPAGE BANNERS ADMIN CONTROLLER
 * File: js/homepage-banners.js
 * Description: Dedicated controller for managing the 3 homepage hero carousel slides.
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
  const state = {
    adminUser: null,
    slotsData: {},
    selectedFiles: {
      1: { desktop: null, mobile: null },
      2: { desktop: null, mobile: null },
      3: { desktop: null, mobile: null },
    },
    miniSlotsData: {},
    selectedMiniFiles: {
      1: { desktop: null, mobile: null },
      2: { desktop: null, mobile: null },
      3: { desktop: null, mobile: null },
      4: { desktop: null, mobile: null },
    },
  };

  // Helper: Token retrieval
  function getAdminToken() {
    return localStorage.getItem('hype_admin_token') || '';
  }

  // Helper: Image path resolver for Admin pages
  function resolveAdminAsset(path) {
    if (!path) return '';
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
    initDropzones();
    initActiveToggles();
    initMiniDropzones();
    initMiniActiveToggles();

    await loadBannerSlots();
    await loadMiniBannerSlots();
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

  // Sidebar Submenus and Logout
  function initSidebar() {
    // Logout button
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
  // 3. LOAD BANNER SLOTS DATA
  // ==========================================================================
  async function loadBannerSlots() {
    const token = getAdminToken();
    try {
      const res = await fetch(`${API_BASE}/admin/banners?type=homepage-hero`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error('Failed to load banner slides');
      }

      const json = await res.json();
      const slots = json.data || [];

      slots.forEach((banner) => {
        const slot = Number(banner.slotNumber);
        if (![1, 2, 3].includes(slot)) return;

        state.slotsData[slot] = banner;

        // Desktop Preview
        const desktopDropzone = document.getElementById(`desktopDropzone_${slot}`);
        const desktopPreview = document.getElementById(`desktopPreview_${slot}`);
        if (banner.desktopImage && desktopPreview && desktopDropzone) {
          desktopPreview.src = resolveAdminAsset(banner.desktopImage);
          desktopDropzone.classList.add('has-image');
        }

        // Mobile Preview
        const mobileDropzone = document.getElementById(`mobileDropzone_${slot}`);
        const mobilePreview = document.getElementById(`mobilePreview_${slot}`);
        if (banner.mobileImage && mobilePreview && mobileDropzone) {
          mobilePreview.src = resolveAdminAsset(banner.mobileImage);
          mobileDropzone.classList.add('has-image');
        }

        // Redirection Target URL
        const redirectInput = document.getElementById(`redirectUrl_${slot}`);
        if (redirectInput && banner.redirectUrl) {
          redirectInput.value = banner.redirectUrl;
        }

        // Active Toggle & Header Badge Sync
        const activeCheck = document.getElementById(`isActive_${slot}`);
        const isActive = banner.isActive === true;

        if (activeCheck) activeCheck.checked = isActive;
        updateBadgeUI(slot, isActive);

        // Slot Status Info
        const info = document.getElementById(`slotInfo_${slot}`);
        if (info && banner.updatedAt) {
          const dateStr = new Date(banner.updatedAt).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });
          info.innerHTML = `
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
            <span>Last saved: ${dateStr}</span>
          `;
        }
      });
    } catch (err) {
      console.error('[LOAD BANNERS ERROR]:', err);
      showToast(err.message || 'Error loading homepage banners', 'error');
    }
  }

  // Update Slide Card's top-right status badge (Active green vs Inactive muted slate)
  function updateBadgeUI(slot, isActive) {
    const badge = document.getElementById(`slotBadge_${slot}`);
    if (!badge) return;

    if (isActive) {
      badge.textContent = 'Active';
      badge.style.background = 'rgba(16, 185, 129, 0.15)';
      badge.style.color = '#6EE7B7';
      badge.style.borderColor = 'rgba(16, 185, 129, 0.3)';
    } else {
      badge.textContent = 'Inactive';
      badge.style.background = 'rgba(100, 116, 139, 0.15)';
      badge.style.color = '#94A3B8';
      badge.style.borderColor = 'rgba(100, 116, 139, 0.3)';
    }
  }

  // Listen to active toggle changes & auto-persist
  function initActiveToggles() {
    [1, 2, 3].forEach((slot) => {
      const toggle = document.getElementById(`isActive_${slot}`);
      if (!toggle) return;

      toggle.addEventListener('change', async () => {
        const isChecked = toggle.checked;
        updateBadgeUI(slot, isChecked);

        if (state.slotsData[slot]) {
          state.slotsData[slot].isActive = isChecked;
        }

        // Instant auto-persistence to backend
        await autoPersistToggle(slot, isChecked);
      });
    });
  }

  // Auto-persist active state to backend
  async function autoPersistToggle(slot, isActive) {
    const token = getAdminToken();
    if (!token) return;

    try {
      const redirectInput = document.getElementById(`redirectUrl_${slot}`);
      const redirectUrl = redirectInput ? redirectInput.value.trim() : 'categories.html';

      const formData = new FormData();
      formData.append('isActive', isActive ? 'true' : 'false');
      formData.append('redirectUrl', redirectUrl || 'categories.html');

      const res = await fetch(`${API_BASE}/admin/banners/homepage/${slot}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const json = await res.json();
      if (res.ok && json.success) {
        state.slotsData[slot] = json.data;
        updateBadgeUI(slot, json.data.isActive);
        showToast(`Slide ${slot} ${isActive ? 'activated' : 'deactivated'} in hero carousel.`);
      }
    } catch (err) {
      console.warn('[AUTO PERSIST TOGGLE WARN]:', err);
    }
  }

  // ==========================================================================
  // 4. DROPZONE & FILE UPLOAD HANDLERS
  // ==========================================================================
  function initDropzones() {
    [1, 2, 3].forEach((slot) => {
      setupFileZone(slot, 'desktop');
      setupFileZone(slot, 'mobile');
    });
  }

  function setupFileZone(slot, type) {
    const dropzone = document.getElementById(`${type}Dropzone_${slot}`);
    const input = document.getElementById(`${type}Input_${slot}`);
    const preview = document.getElementById(`${type}Preview_${slot}`);

    if (!dropzone || !input || !preview) return;

    // File input change
    input.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleChosenFile(slot, type, file, dropzone, preview);
    });

    // Drag and drop events
    ['dragenter', 'dragover'].forEach((eventName) => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.style.borderColor = 'var(--color-primary)';
        dropzone.style.background = 'rgba(37, 99, 235, 0.15)';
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
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleChosenFile(slot, type, file, dropzone, preview);
    });
  }

  function handleChosenFile(slot, type, file, dropzone, preview) {
    if (!file.type.startsWith('image/')) {
      showToast('Please upload a valid image file (PNG, JPG, WebP)', 'error');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      showToast('Image file size must be less than 15MB', 'error');
      return;
    }

    state.selectedFiles[slot][type] = file;

    const reader = new FileReader();
    reader.onload = (e) => {
      preview.src = e.target.result;
      dropzone.classList.add('has-image');
    };
    reader.readAsDataURL(file);

    showToast(`Slide ${slot} ${type} banner selected: "${file.name}"`);
  }

  // ==========================================================================
  // 5. SAVE BANNER SLIDE HANDLER
  // ==========================================================================
  window.saveBannerSlide = async function (slotNumber) {
    const token = getAdminToken();
    if (!token) {
      window.location.replace('login.html');
      return;
    }

    const saveBtn = document.getElementById(`saveBtn_${slotNumber}`);
    const redirectInput = document.getElementById(`redirectUrl_${slotNumber}`);
    const activeToggle = document.getElementById(`isActive_${slotNumber}`);

    const redirectUrl = redirectInput ? redirectInput.value.trim() : 'categories.html';
    const isActive = activeToggle ? activeToggle.checked : true;

    // Check if slot has any desktop image
    const desktopFile = state.selectedFiles[slotNumber].desktop;
    const mobileFile = state.selectedFiles[slotNumber].mobile;
    const existingSlot = state.slotsData[slotNumber];

    if (!desktopFile && (!existingSlot || !existingSlot.desktopImage)) {
      showToast(`Please upload a Desktop Banner for Slide ${slotNumber} before saving.`, 'error');
      return;
    }

    // Set button loading state
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.innerHTML = `
        <svg class="admin-spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="animation: spin 0.8s linear infinite;">
          <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
          <path d="M12 2a10 10 0 0 1 10 10" stroke-linecap="round"></path>
        </svg>
        <span>Saving Slide ${slotNumber}...</span>
      `;
    }

    try {
      const formData = new FormData();
      formData.append('redirectUrl', redirectUrl || 'categories.html');
      formData.append('isActive', isActive ? 'true' : 'false');

      if (desktopFile) {
        formData.append('desktopImage', desktopFile);
      }
      if (mobileFile) {
        formData.append('mobileImage', mobileFile);
      }

      const res = await fetch(`${API_BASE}/admin/banners/homepage/${slotNumber}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || `Failed to update Slide ${slotNumber}`);
      }

      // Update state and UI
      state.slotsData[slotNumber] = json.data;
      state.selectedFiles[slotNumber].desktop = null;
      state.selectedFiles[slotNumber].mobile = null;

      updateBadgeUI(slotNumber, json.data.isActive);

      const info = document.getElementById(`slotInfo_${slotNumber}`);
      if (info) {
        info.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
          <span style="color:#6EE7B7;">Saved successfully just now</span>
        `;
      }

      showToast(`Homepage Banner Slide #${slotNumber} saved successfully!`);
    } catch (err) {
      console.error('[SAVE SLIDE ERROR]:', err);
      showToast(err.message || `Error saving Slide ${slotNumber}`, 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
          <span>Save Slide ${slotNumber}</span>
        `;
      }
    }
  };

  // ==========================================================================
  // 5B. MINI PROMO BANNERS CONTROLLER (SLOTS 1..4)
  // ==========================================================================
  async function loadMiniBannerSlots() {
    const token = getAdminToken();
    if (!token) return;

    try {
      const res = await fetch(`${API_BASE}/admin/banners?type=promo-banner`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Failed to fetch mini promo banners');

      const json = await res.json();
      if (!json.success || !Array.isArray(json.data)) return;

      json.data.forEach((banner) => {
        const slot = Number(banner.slotNumber);
        if (slot < 1 || slot > 4) return;

        state.miniSlotsData[slot] = banner;

        // Desktop Preview
        const desktopPreview = document.getElementById(`miniDesktopPreview_${slot}`);
        const desktopDropzone = document.getElementById(`miniDesktopDropzone_${slot}`);
        if (desktopPreview && banner.desktopImage) {
          desktopPreview.src = resolveAdminAsset(banner.desktopImage);
          if (desktopDropzone) desktopDropzone.classList.add('has-image');
        }

        // Mobile Preview
        const mobilePreview = document.getElementById(`miniMobilePreview_${slot}`);
        const mobileDropzone = document.getElementById(`miniMobileDropzone_${slot}`);
        if (mobilePreview && banner.mobileImage) {
          mobilePreview.src = resolveAdminAsset(banner.mobileImage);
          if (mobileDropzone) mobileDropzone.classList.add('has-image');
        }

        // Redirection Target URL
        const redirectInput = document.getElementById(`miniRedirectUrl_${slot}`);
        if (redirectInput && banner.redirectUrl) {
          redirectInput.value = banner.redirectUrl;
        }

        // Active Toggle & Status Badge
        const activeCheck = document.getElementById(`miniIsActive_${slot}`);
        const isActive = banner.isActive !== false;
        if (activeCheck) activeCheck.checked = isActive;
        updateMiniBadgeUI(slot, isActive);

        // Slot Status Info
        const info = document.getElementById(`miniSlotInfo_${slot}`);
        if (info && banner.updatedAt) {
          const dateStr = new Date(banner.updatedAt).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });
          info.innerHTML = `
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
            <span>Last saved: ${dateStr}</span>
          `;
        }
      });
    } catch (err) {
      console.error('[LOAD MINI BANNERS ERROR]:', err);
    }
  }

  function updateMiniBadgeUI(slot, isActive) {
    const badge = document.getElementById(`miniSlotBadge_${slot}`);
    if (!badge) return;

    if (isActive) {
      badge.textContent = 'Active';
      badge.style.background = 'rgba(16, 185, 129, 0.15)';
      badge.style.color = '#6EE7B7';
      badge.style.borderColor = 'rgba(16, 185, 129, 0.3)';
    } else {
      badge.textContent = 'Inactive';
      badge.style.background = 'rgba(100, 116, 139, 0.15)';
      badge.style.color = '#94A3B8';
      badge.style.borderColor = 'rgba(100, 116, 139, 0.3)';
    }
  }

  function initMiniActiveToggles() {
    [1, 2, 3, 4].forEach((slot) => {
      const toggle = document.getElementById(`miniIsActive_${slot}`);
      if (!toggle) return;

      toggle.addEventListener('change', async () => {
        const isChecked = toggle.checked;
        updateMiniBadgeUI(slot, isChecked);

        if (state.miniSlotsData[slot]) {
          state.miniSlotsData[slot].isActive = isChecked;
        }

        await autoPersistMiniToggle(slot, isChecked);
      });
    });
  }

  async function autoPersistMiniToggle(slot, isActive) {
    const token = getAdminToken();
    if (!token) return;

    try {
      const redirectInput = document.getElementById(`miniRedirectUrl_${slot}`);
      const redirectUrl = redirectInput ? redirectInput.value.trim() : 'categories.html';

      const formData = new FormData();
      formData.append('isActive', isActive ? 'true' : 'false');
      formData.append('redirectUrl', redirectUrl || 'categories.html');

      const res = await fetch(`${API_BASE}/admin/banners/promo/${slot}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const json = await res.json();
      if (res.ok && json.success) {
        state.miniSlotsData[slot] = json.data;
        updateMiniBadgeUI(slot, json.data.isActive);
        showToast(`Mini Banner #${slot} ${isActive ? 'activated' : 'deactivated'}.`);
      }
    } catch (err) {
      console.warn('[AUTO PERSIST MINI TOGGLE WARN]:', err);
    }
  }

  function initMiniDropzones() {
    [1, 2, 3, 4].forEach((slot) => {
      setupMiniFileZone(slot, 'desktop');
      setupMiniFileZone(slot, 'mobile');
    });
  }

  function setupMiniFileZone(slot, type) {
    const prefix = type === 'desktop' ? 'miniDesktop' : 'miniMobile';
    const dropzone = document.getElementById(`${prefix}Dropzone_${slot}`);
    const input = document.getElementById(`${prefix}Input_${slot}`);
    const preview = document.getElementById(`${prefix}Preview_${slot}`);

    if (!dropzone || !input || !preview) return;

    input.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleChosenMiniFile(slot, type, file, dropzone, preview);
    });

    ['dragenter', 'dragover'].forEach((eventName) => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.style.borderColor = 'var(--color-primary)';
        dropzone.style.background = 'rgba(37, 99, 235, 0.15)';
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
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleChosenMiniFile(slot, type, file, dropzone, preview);
    });
  }

  function handleChosenMiniFile(slot, type, file, dropzone, preview) {
    if (!file.type.startsWith('image/')) {
      showToast('Please upload a valid image file (PNG, JPG, WebP)', 'error');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      showToast('Image file size must be less than 15MB', 'error');
      return;
    }

    state.selectedMiniFiles[slot][type] = file;

    const reader = new FileReader();
    reader.onload = (e) => {
      preview.src = e.target.result;
      dropzone.classList.add('has-image');
    };
    reader.readAsDataURL(file);

    showToast(`Mini Banner #${slot} ${type} image selected: "${file.name}"`);
  }

  window.saveMiniBanner = async function (slotNumber) {
    const token = getAdminToken();
    if (!token) {
      window.location.replace('login.html');
      return;
    }

    const saveBtn = document.getElementById(`saveMiniBtn_${slotNumber}`);
    const redirectInput = document.getElementById(`miniRedirectUrl_${slotNumber}`);
    const activeToggle = document.getElementById(`miniIsActive_${slotNumber}`);

    const redirectUrl = redirectInput ? redirectInput.value.trim() : 'categories.html';
    const isActive = activeToggle ? activeToggle.checked : true;

    const desktopFile = state.selectedMiniFiles[slotNumber].desktop;
    const mobileFile = state.selectedMiniFiles[slotNumber].mobile;
    const existingSlot = state.miniSlotsData[slotNumber];

    if (!desktopFile && (!existingSlot || !existingSlot.desktopImage)) {
      showToast(`Please upload a Desktop Banner for Mini Banner #${slotNumber} before saving.`, 'error');
      return;
    }

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.innerHTML = `
        <svg class="admin-spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="animation: spin 0.8s linear infinite;">
          <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
          <path d="M12 2a10 10 0 0 1 10 10" stroke-linecap="round"></path>
        </svg>
        <span>Saving Mini Banner #${slotNumber}...</span>
      `;
    }

    try {
      const formData = new FormData();
      formData.append('redirectUrl', redirectUrl || 'categories.html');
      formData.append('isActive', isActive ? 'true' : 'false');

      if (desktopFile) {
        formData.append('desktopImage', desktopFile);
      }
      if (mobileFile) {
        formData.append('mobileImage', mobileFile);
      }

      const res = await fetch(`${API_BASE}/admin/banners/promo/${slotNumber}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || `Failed to update Mini Banner #${slotNumber}`);
      }

      state.miniSlotsData[slotNumber] = json.data;
      state.selectedMiniFiles[slotNumber].desktop = null;
      state.selectedMiniFiles[slotNumber].mobile = null;

      updateMiniBadgeUI(slotNumber, json.data.isActive);

      const info = document.getElementById(`miniSlotInfo_${slotNumber}`);
      if (info) {
        info.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
          <span style="color:#6EE7B7;">Saved successfully just now</span>
        `;
      }

      showToast(`Mini Promo Banner #${slotNumber} saved successfully!`);
    } catch (err) {
      console.error('[SAVE MINI BANNER ERROR]:', err);
      showToast(err.message || `Error saving Mini Banner #${slotNumber}`, 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
          <span>Save Mini Banner ${slotNumber}</span>
        `;
      }
    }
  };

  // ==========================================================================
  // 6. TOAST NOTIFICATIONS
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
