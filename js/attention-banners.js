/**
 * HYPE E-COMMERCE - ATTENTION BANNERS ADMIN CONTROLLER
 * File: js/attention-banners.js
 * Description: Controller for managing reusable themed showcase Attention Banners (e.g. Fresh Drops, Men's Choice).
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
    bannersList: [],
    editingBannerId: null,
    selectedFiles: {
      titleImage: null,
      desktopBgImage: null,
      mobileBgImage: null,
      card1Image: null,
      card2Image: null,
      card3Image: null,
      card4Image: null,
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
    initBuilderActions();

    await loadAttentionBanners();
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
  // 3. DROPZONES SETUP
  // ==========================================================================
  const dropzoneConfigs = [
    { key: 'titleImage', dropzoneId: 'titleImageDropzone', inputId: 'titleImageInput', previewId: 'titleImagePreview' },
    { key: 'desktopBgImage', dropzoneId: 'desktopBgDropzone', inputId: 'desktopBgInput', previewId: 'desktopBgPreview' },
    { key: 'mobileBgImage', dropzoneId: 'mobileBgDropzone', inputId: 'mobileBgInput', previewId: 'mobileBgPreview' },
    { key: 'card1Image', dropzoneId: 'card1Dropzone', inputId: 'card1Input', previewId: 'card1Preview' },
    { key: 'card2Image', dropzoneId: 'card2Dropzone', inputId: 'card2Input', previewId: 'card2Preview' },
    { key: 'card3Image', dropzoneId: 'card3Dropzone', inputId: 'card3Input', previewId: 'card3Preview' },
    { key: 'card4Image', dropzoneId: 'card4Dropzone', inputId: 'card4Input', previewId: 'card4Preview' },
  ];

  function initDropzones() {
    dropzoneConfigs.forEach((cfg) => {
      const dropzone = document.getElementById(cfg.dropzoneId);
      const input = document.getElementById(cfg.inputId);
      const preview = document.getElementById(cfg.previewId);

      if (!dropzone || !input || !preview) return;

      // File input change
      input.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) {
          handleFileSelected(cfg.key, file, preview, dropzone);
        }
      });

      // Drag and Drop
      ['dragenter', 'dragover'].forEach((eventName) => {
        dropzone.addEventListener(eventName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          dropzone.classList.add('drag-over');
        });
      });

      ['dragleave', 'drop'].forEach((eventName) => {
        dropzone.addEventListener(eventName, (e) => {
          e.preventDefault();
          e.stopPropagation();
          dropzone.classList.remove('drag-over');
        });
      });

      dropzone.addEventListener('drop', (e) => {
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) {
          handleFileSelected(cfg.key, file, preview, dropzone);
        }
      });
    });
  }

  function handleFileSelected(key, file, previewEl, dropzoneEl) {
    state.selectedFiles[key] = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      previewEl.src = e.target.result;
      dropzoneEl.classList.add('has-image');
    };
    reader.readAsDataURL(file);
  }

  // ==========================================================================
  // 4. BUILDER CONTROLS & RESET
  // ==========================================================================
  function initBuilderActions() {
    const resetBtn = document.getElementById('resetBuilderBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        resetBuilderForm();
      });
    }

    const cancelBtn = document.getElementById('cancelEditBtn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        resetBuilderForm();
      });
    }
  }

  function resetBuilderForm() {
    state.editingBannerId = null;
    document.getElementById('bannerEditId').value = '';
    document.getElementById('bannerName').value = 'Fresh Drops';
    document.getElementById('displayOrder').value = (state.bannersList.length + 1) || '1';
    document.getElementById('isActive').checked = true;

    // Default card URLs
    document.getElementById('card1RedirectUrl').value = 'categories.html?cat=sneakers';
    document.getElementById('card2RedirectUrl').value = 'categories.html?cat=perfumes';
    document.getElementById('card3RedirectUrl').value = 'categories.html?cat=fitness-wearables';
    document.getElementById('card4RedirectUrl').value = 'categories.html';

    // Clear previews and inputs
    dropzoneConfigs.forEach((cfg) => {
      state.selectedFiles[cfg.key] = null;
      const dropzone = document.getElementById(cfg.dropzoneId);
      const input = document.getElementById(cfg.inputId);
      const preview = document.getElementById(cfg.previewId);

      if (dropzone) dropzone.classList.remove('has-image');
      if (input) input.value = '';
      if (preview) preview.src = '';
    });

    // Reset Builder UI labels
    const titleText = document.querySelector('#builderFormTitle span');
    if (titleText) titleText.textContent = 'Attention Banner Builder';

    const saveBtnText = document.getElementById('saveBannerBtnText');
    if (saveBtnText) saveBtnText.textContent = 'Save Attention Banner';

    const cancelBtn = document.getElementById('cancelEditBtn');
    if (cancelBtn) cancelBtn.style.display = 'none';

    const statusInfo = document.getElementById('builderStatusInfo');
    if (statusInfo) {
      statusInfo.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
        <span>Ready to save Attention Banner</span>
      `;
    }
  }

  // ==========================================================================
  // 5. LOAD ATTENTION BANNERS LIST
  // ==========================================================================
  async function loadAttentionBanners() {
    const token = getAdminToken();
    const container = document.getElementById('attentionBannersListContainer');
    if (!container) return;

    try {
      const res = await fetch(`${API_BASE}/admin/attention-banners`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error('Failed to load attention banners');
      }

      const json = await res.json();
      state.bannersList = json.data || [];

      renderAttentionBannersList();
    } catch (err) {
      console.error('[LOAD ATTENTION BANNERS ERROR]:', err);
      container.innerHTML = `
        <div style="padding: 24px; text-align: center; color: #EF4444;">
          Failed to load Attention Banners. ${err.message || ''}
        </div>
      `;
      showToast(err.message || 'Error loading attention banners', 'error');
    }
  }

  function renderAttentionBannersList() {
    const container = document.getElementById('attentionBannersListContainer');
    if (!container) return;

    if (!state.bannersList.length) {
      container.innerHTML = `
        <div style="padding: 36px 20px; text-align: center; color: var(--text-muted); background: rgba(255,255,255,0.02); border-radius: 16px; border: 1px dashed rgba(255,255,255,0.08);">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" style="margin-bottom: 10px; opacity:0.5;"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
          <p style="font-size: 14px; margin-bottom: 8px;">No attention banners created yet.</p>
          <span style="font-size: 12px; color: var(--text-muted);">Use the builder above to create your first themed showcase block.</span>
        </div>
      `;
      return;
    }

    let html = '<div style="display: flex; flex-direction: column; gap: 16px;">';

    state.bannersList.forEach((banner) => {
      const isActive = banner.isActive !== false;
      const statusBadge = isActive
        ? `<span style="background: rgba(16, 185, 129, 0.15); color: #6EE7B7; border: 1px solid rgba(16, 185, 129, 0.3); padding: 4px 10px; border-radius: 20px; font-size: 11.5px; font-weight: 600;">Active</span>`
        : `<span style="background: rgba(100, 116, 139, 0.15); color: #94A3B8; border: 1px solid rgba(100, 116, 139, 0.3); padding: 4px 10px; border-radius: 20px; font-size: 11.5px; font-weight: 600;">Inactive</span>`;

      const titleImgSrc = resolveAdminAsset(banner.titleImage);
      const desktopBgSrc = resolveAdminAsset(banner.desktopBgImage);

      // Card thumbnails preview strip
      const cards = banner.cards || [];
      const cardsStrip = [1, 2, 3, 4]
        .map((slotNum) => {
          const card = cards.find((c) => c.slot === slotNum) || {};
          const cardSrc = resolveAdminAsset(card.image);
          return `
            <div style="position: relative; width: 52px; height: 52px; border-radius: 8px; overflow: hidden; background: rgba(0,0,0,0.4); border: 1px solid rgba(255,255,255,0.1);" title="Slot ${slotNum}: ${card.redirectUrl || ''}">
              ${
                cardSrc
                  ? `<img src="${cardSrc}" alt="Card ${slotNum}" style="width: 100%; height: 100%; object-fit: cover;">`
                  : `<span style="font-size: 10px; color: var(--text-muted); display:flex; align-items:center; justify-content:center; height:100%;">#${slotNum}</span>`
              }
              <span style="position: absolute; bottom: 2px; right: 2px; font-size: 9px; padding: 1px 4px; background: rgba(0,0,0,0.7); border-radius: 4px; color: #E2E8F0;">#${slotNum}</span>
            </div>
          `;
        })
        .join('');

      html += `
        <div class="admin-card" style="padding: 18px 20px; background: rgba(15, 23, 42, 0.6); border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; display: flex; flex-direction: column; gap: 14px;">
          <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px;">
            <!-- Left: Graphic + Title + Order Info -->
            <div style="display: flex; align-items: center; gap: 14px;">
              <div style="width: 80px; height: 42px; border-radius: 8px; background: rgba(0,0,0,0.5); border: 1px solid rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: center; padding: 4px; overflow: hidden;">
                ${
                  titleImgSrc
                    ? `<img src="${titleImgSrc}" alt="${banner.name}" style="max-width: 100%; max-height: 100%; object-fit: contain;">`
                    : `<span style="font-size: 11px; color: var(--text-muted);">Title</span>`
                }
              </div>
              <div>
                <div style="display: flex; align-items: center; gap: 8px;">
                  <h3 style="font-size: 15px; font-weight: 600; color: #F8FAFC; margin: 0;">${banner.name}</h3>
                  <span style="font-size: 11px; background: rgba(59, 130, 246, 0.15); color: #60A5FA; border: 1px solid rgba(59, 130, 246, 0.3); padding: 2px 8px; border-radius: 12px; font-weight: 500;">Order: ${banner.displayOrder || 1}</span>
                  ${statusBadge}
                </div>
                <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 4px; display: flex; gap: 12px;">
                  <span>Desktop Backdrop: ${desktopBgSrc ? 'Uploaded' : 'Default'}</span>
                  <span>4 Highlight Cards Configured</span>
                </div>
              </div>
            </div>

            <!-- Right: Actions -->
            <div style="display: flex; align-items: center; gap: 8px;">
              <button type="button" class="btn-glass" onclick="window.editAttentionBanner('${banner._id}')" style="padding: 7px 14px; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px;">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                <span>Edit</span>
              </button>
              <button type="button" class="btn-glass" onclick="window.deleteAttentionBanner('${banner._id}', '${encodeURIComponent(banner.name)}')" style="padding: 7px 12px; font-size: 12.5px; color: #F87171; border-color: rgba(239,68,68,0.3); display: inline-flex; align-items: center; gap: 6px;">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                <span>Delete</span>
              </button>
            </div>
          </div>

          <!-- Cards strip preview -->
          <div style="display: flex; align-items: center; gap: 10px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.05); overflow-x: auto;">
            <span style="font-size: 11.5px; color: var(--text-muted); font-weight: 500;">Cards:</span>
            <div style="display: flex; gap: 8px;">
              ${cardsStrip}
            </div>
          </div>
        </div>
      `;
    });

    html += '</div>';
    container.innerHTML = html;
  }

  // ==========================================================================
  // 6. EDIT ATTENTION BANNER
  // ==========================================================================
  window.editAttentionBanner = (bannerId) => {
    const banner = state.bannersList.find((b) => String(b._id) === String(bannerId));
    if (!banner) {
      showToast('Attention banner not found', 'error');
      return;
    }

    state.editingBannerId = banner._id;
    document.getElementById('bannerEditId').value = banner._id;
    document.getElementById('bannerName').value = banner.name || '';
    document.getElementById('displayOrder').value = banner.displayOrder || 1;
    document.getElementById('isActive').checked = banner.isActive !== false;

    // Reset selected files
    dropzoneConfigs.forEach((cfg) => {
      state.selectedFiles[cfg.key] = null;
      const input = document.getElementById(cfg.inputId);
      if (input) input.value = '';
    });

    // Populate Title Graphic
    const titleDropzone = document.getElementById('titleImageDropzone');
    const titlePreview = document.getElementById('titleImagePreview');
    if (banner.titleImage && titlePreview && titleDropzone) {
      titlePreview.src = resolveAdminAsset(banner.titleImage);
      titleDropzone.classList.add('has-image');
    }

    // Populate Desktop Backdrop
    const desktopDropzone = document.getElementById('desktopBgDropzone');
    const desktopPreview = document.getElementById('desktopBgPreview');
    if (banner.desktopBgImage && desktopPreview && desktopDropzone) {
      desktopPreview.src = resolveAdminAsset(banner.desktopBgImage);
      desktopDropzone.classList.add('has-image');
    }

    // Populate Mobile Backdrop
    const mobileDropzone = document.getElementById('mobileBgDropzone');
    const mobilePreview = document.getElementById('mobileBgPreview');
    if (banner.mobileBgImage && mobilePreview && mobileDropzone) {
      mobilePreview.src = resolveAdminAsset(banner.mobileBgImage);
      mobileDropzone.classList.add('has-image');
    }

    // Populate 4 Highlight Cards
    const cards = banner.cards || [];
    [1, 2, 3, 4].forEach((slot) => {
      const card = cards.find((c) => c.slot === slot) || {};
      const cardDropzone = document.getElementById(`card${slot}Dropzone`);
      const cardPreview = document.getElementById(`card${slot}Preview`);
      const cardUrlInput = document.getElementById(`card${slot}RedirectUrl`);

      if (card.image && cardPreview && cardDropzone) {
        cardPreview.src = resolveAdminAsset(card.image);
        cardDropzone.classList.add('has-image');
      }

      if (cardUrlInput) {
        cardUrlInput.value = card.redirectUrl || '';
      }
    });

    // Update Builder UI state
    const titleText = document.querySelector('#builderFormTitle span');
    if (titleText) titleText.textContent = `Edit Attention Banner: "${banner.name}"`;

    const saveBtnText = document.getElementById('saveBannerBtnText');
    if (saveBtnText) saveBtnText.textContent = 'Update Attention Banner';

    const cancelBtn = document.getElementById('cancelEditBtn');
    if (cancelBtn) cancelBtn.style.display = 'inline-block';

    const statusInfo = document.getElementById('builderStatusInfo');
    if (statusInfo) {
      statusInfo.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#60A5FA" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
        <span style="color:#93C5FD;">Editing mode: existing images will be preserved unless you choose replacements.</span>
      `;
    }

    // Scroll to builder
    const builderCard = document.getElementById('attentionBannerBuilderCard');
    if (builderCard) {
      builderCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // ==========================================================================
  // 7. SAVE ATTENTION BANNER (CREATE / UPDATE)
  // ==========================================================================
  window.saveAttentionBanner = async () => {
    const token = getAdminToken();
    if (!token) {
      showToast('You must be logged in as an admin to perform this action', 'error');
      return;
    }

    const editId = document.getElementById('bannerEditId').value.trim();
    const name = document.getElementById('bannerName').value.trim();
    const displayOrder = parseInt(document.getElementById('displayOrder').value, 10) || 1;
    const isActive = document.getElementById('isActive').checked;

    if (!name) {
      showToast('Please enter a Banner Section Name (e.g. Fresh Drops)', 'error');
      document.getElementById('bannerName').focus();
      return;
    }

    // If new banner (not editing), ensure required graphics are selected
    if (!editId) {
      const missing = [];
      if (!state.selectedFiles.titleImage) missing.push('Header Title Graphic');
      if (!state.selectedFiles.desktopBgImage) missing.push('Desktop Background');
      if (!state.selectedFiles.mobileBgImage) missing.push('Mobile Background');
      if (!state.selectedFiles.card1Image) missing.push('Card #1 Image');
      if (!state.selectedFiles.card2Image) missing.push('Card #2 Image');
      if (!state.selectedFiles.card3Image) missing.push('Card #3 Image');
      if (!state.selectedFiles.card4Image) missing.push('Card #4 Image');

      if (missing.length > 0) {
        showToast(`Please upload missing graphics: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '...' : ''}`, 'error');
        return;
      }
    }

    const saveBtn = document.getElementById('saveBannerBtn');
    const saveBtnText = document.getElementById('saveBannerBtnText');

    if (saveBtn) {
      saveBtn.disabled = true;
      if (saveBtnText) {
        saveBtnText.textContent = editId ? 'Updating Banner...' : 'Creating Banner...';
      }
    }

    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('displayOrder', String(displayOrder));
      formData.append('isActive', isActive ? 'true' : 'false');

      // Card Redirect URLs
      formData.append('card1RedirectUrl', document.getElementById('card1RedirectUrl').value.trim() || 'categories.html');
      formData.append('card2RedirectUrl', document.getElementById('card2RedirectUrl').value.trim() || 'categories.html');
      formData.append('card3RedirectUrl', document.getElementById('card3RedirectUrl').value.trim() || 'categories.html');
      formData.append('card4RedirectUrl', document.getElementById('card4RedirectUrl').value.trim() || 'categories.html');

      // Append files if selected
      if (state.selectedFiles.titleImage) {
        formData.append('titleImage', state.selectedFiles.titleImage);
      }
      if (state.selectedFiles.desktopBgImage) {
        formData.append('desktopBgImage', state.selectedFiles.desktopBgImage);
      }
      if (state.selectedFiles.mobileBgImage) {
        formData.append('mobileBgImage', state.selectedFiles.mobileBgImage);
      }
      if (state.selectedFiles.card1Image) {
        formData.append('card1Image', state.selectedFiles.card1Image);
      }
      if (state.selectedFiles.card2Image) {
        formData.append('card2Image', state.selectedFiles.card2Image);
      }
      if (state.selectedFiles.card3Image) {
        formData.append('card3Image', state.selectedFiles.card3Image);
      }
      if (state.selectedFiles.card4Image) {
        formData.append('card4Image', state.selectedFiles.card4Image);
      }

      const url = editId
        ? `${API_BASE}/admin/attention-banners/${editId}`
        : `${API_BASE}/admin/attention-banners`;

      const method = editId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || 'Failed to save attention banner');
      }

      showToast(`Attention Banner "${name}" saved successfully!`);
      resetBuilderForm();
      await loadAttentionBanners();
    } catch (err) {
      console.error('[SAVE ATTENTION BANNER ERROR]:', err);
      showToast(err.message || 'Error saving attention banner', 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        if (saveBtnText) {
          saveBtnText.textContent = state.editingBannerId ? 'Update Attention Banner' : 'Save Attention Banner';
        }
      }
    }
  };

  // ==========================================================================
  // 8. DELETE ATTENTION BANNER
  // ==========================================================================
  window.deleteAttentionBanner = async (bannerId, encodedName) => {
    const token = getAdminToken();
    if (!token) {
      showToast('You must be logged in as an admin', 'error');
      return;
    }

    const name = decodeURIComponent(encodedName || 'this attention banner');
    const confirmed = window.hypeConfirm
      ? await window.hypeConfirm({
          title: 'Delete Attention Banner',
          message: `Are you sure you want to permanently delete "${name}"? This showcase banner will be removed from the storefront.`,
          confirmText: 'Delete Banner',
          danger: true,
        })
      : confirm(`Are you sure you want to delete "${name}"?`);

    if (!confirmed) return;

    try {
      const res = await fetch(`${API_BASE}/admin/attention-banners/${bannerId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || 'Failed to delete attention banner');
      }

      showToast(`Attention banner "${name}" deleted successfully.`);

      if (state.editingBannerId === bannerId) {
        resetBuilderForm();
      }

      await loadAttentionBanners();
    } catch (err) {
      console.error('[DELETE ATTENTION BANNER ERROR]:', err);
      showToast(err.message || 'Error deleting attention banner', 'error');
    }
  };

  // ==========================================================================
  // 9. TOAST NOTIFICATIONS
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
