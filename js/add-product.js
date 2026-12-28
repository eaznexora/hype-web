/**
 * HYPE Admin - Dedicated Add & Edit Product Controller (js/add-product.js)
 * Pure Vanilla ES6+ - Two-Column Layout, Multi-Image Drag-and-Drop, Auth Guard & MongoDB CRUD
 */

(function () {
  'use strict';

  const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:5000/api'
    : ((window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/')) ? '/hype/api' : '/api');

  // Fallback categories synchronized with MongoDB
  const DEFAULT_CATEGORIES = [
    { name: 'Apparel', slug: 'apparel' },
    { name: 'Sneakers', slug: 'sneakers' },
    { name: 'Fitness Wearables', slug: 'fitness-wearables' },
    { name: 'HYPE Exclusives', slug: 'hype' },
    { name: 'Perfumes', slug: 'perfumes' },
    { name: 'Accessories', slug: 'accessories' },
    { name: 'Top Brands', slug: 'brands' },
    { name: "What's New", slug: 'new' },
    { name: 'Men', slug: 'men' },
    { name: 'Women', slug: 'women' },
  ];

  // Controller State
  const state = {
    editId: null,
    manualSlug: false,
    slots: [null, null, null, null], // File object or URL string
    colors: [{ name: 'Brown', hex: '#423433' }],
    sizes: ['S', 'M', 'L', 'XL'],
    sizePricingMap: {},
    categories: [],
    homepageSections: [],
    selectedSectionSlots: new Set(),
  };

  // ==========================================================================
  // 1. AUTH GUARD
  // ==========================================================================
  function getAdminToken() {
    return localStorage.getItem('hype_admin_token');
  }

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

      updateAdminProfileUI(data.user);
      return true;
    } catch (_) {
      // Cached user fallback
      const cached = localStorage.getItem('hype_admin_user');
      if (cached) {
        try {
          updateAdminProfileUI(JSON.parse(cached));
          return true;
        } catch (_) {}
      }
      return true;
    }
  }

  function updateAdminProfileUI(user) {
    if (!user) return;
    const nameEl = document.querySelector('.admin-avatar-name');
    const roleEl = document.querySelector('.admin-avatar-role');
    const imgEl = document.querySelector('.admin-avatar-img');

    if (nameEl) nameEl.textContent = user.name || 'HYPE Admin';
    if (roleEl) roleEl.textContent = user.role === 'admin' ? 'Super Admin' : user.role;
    if (imgEl && user.name) {
      const initials = user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
      imgEl.textContent = initials || 'HA';
    }
  }

  // ==========================================================================
  // 2. CASCADING CATEGORIES LOADER (L1 -> L2 -> L3)
  // ==========================================================================
  function sortCatsOrder(a, b) {
    const oA = Number.isFinite(Number(a.displayOrder)) ? Number(a.displayOrder) : 0;
    const oB = Number.isFinite(Number(b.displayOrder)) ? Number(b.displayOrder) : 0;
    if (oA !== oB) return oA - oB;
    return String(a.name || '').localeCompare(String(b.name || ''));
  }

  function resolveCatId(valOrObj) {
    if (!valOrObj) return '';
    if (typeof valOrObj === 'object') {
      return valOrObj._id ? String(valOrObj._id) : (valOrObj.slug || '');
    }
    const str = String(valOrObj);
    const match = state.categories.find(
      (c) => String(c._id) === str || c.slug === str || c.name === str
    );
    return match ? String(match._id || match.slug) : str;
  }

  function populateSubcategorySelect(parentId, selectedSubVal = '') {
    const subSelect = document.getElementById('productSubcategorySelect');
    const subSubSelect = document.getElementById('productSubSubcategorySelect');
    if (!subSelect) return;

    const children = parentId
      ? state.categories
          .filter((c) => String(c.parent || '') === String(parentId) && c.isActive !== false)
          .sort(sortCatsOrder)
      : [];

    if (!parentId) {
      subSelect.innerHTML = '<option value="">Select Category first...</option>';
      subSelect.disabled = true;
    } else if (children.length === 0) {
      subSelect.innerHTML = '<option value="">-- No Subcategories --</option>';
      subSelect.disabled = true;
    } else {
      subSelect.innerHTML = '<option value="">-- None / Top-Level Only --</option>';
      children.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c._id || c.slug;
        opt.textContent = c.name;
        subSelect.appendChild(opt);
      });
      subSelect.disabled = false;
    }

    const resolvedSub = resolveCatId(selectedSubVal);
    if (resolvedSub && Array.from(subSelect.options).some((o) => o.value === resolvedSub)) {
      subSelect.value = resolvedSub;
    } else {
      subSelect.value = '';
    }

    if (window.refreshCustomSelect) window.refreshCustomSelect(subSelect);
    if (subSubSelect) populateSubSubcategorySelect(subSelect.value, '');
  }

  function populateSubSubcategorySelect(subId, selectedL3Val = '') {
    const subSubSelect = document.getElementById('productSubSubcategorySelect');
    if (!subSubSelect) return;

    const children = subId
      ? state.categories
          .filter((c) => String(c.parent || '') === String(subId) && c.isActive !== false)
          .sort(sortCatsOrder)
      : [];

    if (!subId) {
      subSubSelect.innerHTML = '<option value="">Select Subcategory first...</option>';
      subSubSelect.disabled = true;
    } else if (children.length === 0) {
      subSubSelect.innerHTML = '<option value="">-- No Sub-Subcategories --</option>';
      subSubSelect.disabled = true;
    } else {
      subSubSelect.innerHTML = '<option value="">-- None / Subcategory Only --</option>';
      children.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c._id || c.slug;
        opt.textContent = c.name;
        subSubSelect.appendChild(opt);
      });
      subSubSelect.disabled = false;
    }

    const resolvedL3 = resolveCatId(selectedL3Val);
    if (resolvedL3 && Array.from(subSubSelect.options).some((o) => o.value === resolvedL3)) {
      subSubSelect.value = resolvedL3;
    } else {
      subSubSelect.value = '';
    }

    if (window.refreshCustomSelect) window.refreshCustomSelect(subSubSelect);
  }

  async function loadCategories() {
    const select = document.getElementById('productCategorySelect');
    const subSelect = document.getElementById('productSubcategorySelect');
    const subSubSelect = document.getElementById('productSubSubcategorySelect');
    if (!select) return;

    try {
      const token = getAdminToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`${API_BASE}/admin/categories`, { headers });
      if (res.ok) {
        const data = await res.json();
        const rawList = data.categories || data.data || [];
        if (data.success && Array.isArray(rawList) && rawList.length > 0) {
          state.categories = rawList;
        }
      } else {
        const pubRes = await fetch(`${API_BASE}/categories`);
        if (pubRes.ok) {
          const pubData = await pubRes.json();
          const rawPub = pubData.all || pubData.data || [];
          if (pubData.success && Array.isArray(rawPub) && rawPub.length > 0) {
            state.categories = rawPub;
          }
        }
      }
    } catch (err) {
      console.warn('[ADD PRODUCT]: Categories API offline, using defaults.', err);
    }

    if (state.categories.length === 0) {
      state.categories = DEFAULT_CATEGORIES.map((c) => ({ ...c, _id: c.slug, level: 1, parent: null }));
    }

    const level1Cats = state.categories
      .filter((c) => (Number(c.level) === 1 || !c.parent) && c.isActive !== false)
      .sort(sortCatsOrder);

    select.innerHTML = '<option value="">Select a category...</option>';
    level1Cats.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat._id || cat.slug;
      opt.textContent = cat.name;
      select.appendChild(opt);
    });

    if (window.refreshCustomSelect) {
      window.refreshCustomSelect(select);
    }

    if (!select.dataset.cascadeBound) {
      select.dataset.cascadeBound = '1';
      select.addEventListener('change', () => {
        populateSubcategorySelect(select.value, '');
      });
    }
    if (subSelect && !subSelect.dataset.cascadeBound) {
      subSelect.dataset.cascadeBound = '1';
      subSelect.addEventListener('change', () => {
        populateSubSubcategorySelect(subSelect.value, '');
      });
    }
    if (subSubSelect) {
      populateSubSubcategorySelect('', '');
    }
    populateSubcategorySelect(select.value, '');
  }

  // ==========================================================================
  // 2B. HOMEPAGE SECTIONS LOADER & TOGGLES
  // ==========================================================================
  async function loadHomepageSections() {
    try {
      const token = getAdminToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`${API_BASE}/admin/homepage-sections`, { headers });
      if (res.ok) {
        const json = await res.json();
        if (json && json.success && Array.isArray(json.data)) {
          state.homepageSections = json.data;
        }
      }
    } catch (err) {
      console.warn('[ADD PRODUCT]: Homepage sections API offline, using defaults.', err);
    }

    if (!state.homepageSections || state.homepageSections.length === 0) {
      state.homepageSections = [
        { slotNumber: 1, title: 'You might also like!', productIds: [] },
        { slotNumber: 2, title: 'Trending Drops', productIds: [] },
        { slotNumber: 3, title: 'Streetwear Picks', productIds: [] },
        { slotNumber: 4, title: 'New Season Picks', productIds: [] },
      ];
    }

    renderHomepageSectionToggles();
  }

  function renderHomepageSectionToggles() {
    const container = document.getElementById('homepageSectionsToggles');
    if (!container) return;

    container.innerHTML = '';
    [1, 2, 3, 4].forEach((slot) => {
      const sec = state.homepageSections.find((s) => s.slotNumber === slot) || {
        slotNumber: slot,
        title: slot === 1 ? 'You might also like!' : slot === 2 ? 'Trending Drops' : slot === 3 ? 'Streetwear Picks' : 'New Season Picks',
      };

      const isChecked = state.selectedSectionSlots.has(slot);

      const row = document.createElement('div');
      row.className = 'toggle-switch-row';
      row.style.cssText = 'padding: 8px 12px; background: rgba(18, 27, 48, 0.45); border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.05); margin-bottom: 2px;';

      row.innerHTML = `
        <div class="switch-label-wrap" style="flex: 1; min-width: 0; padding-right: 8px;">
          <span style="font-size: 12px; font-weight: 600; color: #F8FAFC; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block;" title="Section #${slot}: ${sec.title}">
            Section #${slot}: ${sec.title}
          </span>
        </div>
        <label class="switch" style="flex-shrink: 0;">
          <input type="checkbox" id="homepageSectionSlotToggle_${slot}" ${isChecked ? 'checked' : ''}>
          <span class="slider"></span>
        </label>
      `;

      const checkbox = row.querySelector(`#homepageSectionSlotToggle_${slot}`);
      if (checkbox) {
        checkbox.addEventListener('change', (e) => {
          if (e.target.checked) {
            state.selectedSectionSlots.add(slot);
          } else {
            state.selectedSectionSlots.delete(slot);
          }
        });
      }

      container.appendChild(row);
    });
  }

  // ==========================================================================
  // 3. IMAGE SLOTS & DRAG-AND-DROP
  // ==========================================================================
  function initImageSlots() {
    for (let i = 0; i < 4; i++) {
      const card = document.getElementById(`slotCard${i}`);
      const input = document.getElementById(`slotInput${i}`);
      if (!card) continue;

      // Drag and Drop listeners
      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
        card.classList.add('dragover');
      });

      card.addEventListener('dragenter', (e) => {
        e.preventDefault();
        e.stopPropagation();
        card.classList.add('dragover');
      });

      card.addEventListener('dragleave', (e) => {
        e.preventDefault();
        e.stopPropagation();
        card.classList.remove('dragover');
      });

      card.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        card.classList.remove('dragover');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleSlotFile(i, e.dataTransfer.files[0]);
        }
      });
    }
  }

  function triggerSlotUpload(slotIndex) {
    const input = document.getElementById(`slotInput${slotIndex}`);
    if (input) input.click();
  }

  function showErrorToast(message) {
    if (window.HypeUI && typeof window.HypeUI.toast === 'function') {
      window.HypeUI.toast(message, 'error');
      return;
    }
    const existing = document.getElementById('addProductErrorToast');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.id = 'addProductErrorToast';
    toast.style.cssText = 'position:fixed;bottom:24px;right:24px;max-width:420px;padding:14px 18px;background:rgba(127,29,29,0.96);border:1px solid rgba(248,113,113,0.55);color:#FEF2F2;font-size:13.5px;font-weight:600;border-radius:12px;box-shadow:0 12px 30px rgba(0,0,0,0.55);z-index:999999;line-height:1.45;';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 5500);
  }

  function isAcceptedImageFile(file) {
    if (!file) return false;
    const mime = String(file.type || '').toLowerCase();
    if (mime.startsWith('image/')) return true;
    return /\.(jpg|jpeg|jfif|png|webp|svg|avif|heic|heif|gif)$/i.test(file.name || '');
  }

  function handleSlotFile(slotIndex, file) {
    if (!isAcceptedImageFile(file)) {
      const msg = 'Please select a valid image file (JPG, PNG, WEBP, AVIF, HEIC, JFIF, SVG, GIF).';
      showErrorToast(msg);
      if (window.hypeAlert) {
        window.hypeAlert({ title: 'Invalid File', message: msg });
      } else {
        alert(msg);
      }
      return;
    }

    state.slots[slotIndex] = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      const preview = document.getElementById(`slotPreview${slotIndex}`);
      const card = document.getElementById(`slotCard${slotIndex}`);
      if (preview) preview.src = e.target.result;
      if (card) card.classList.add('has-image');
    };
    reader.readAsDataURL(file);
  }

  function clearSlot(slotIndex) {
    state.slots[slotIndex] = null;
    const preview = document.getElementById(`slotPreview${slotIndex}`);
    const card = document.getElementById(`slotCard${slotIndex}`);
    const input = document.getElementById(`slotInput${slotIndex}`);
    if (preview) preview.src = '';
    if (card) card.classList.remove('has-image');
    if (input) input.value = '';
  }

  // ==========================================================================
  // 4. VARIANTS (COLOURS & SIZES)
  // ==========================================================================
  function renderColorChips() {
    const container = document.getElementById('prodColorsContainer');
    if (!container) return;
    container.innerHTML = state.colors
      .map(
        (c, idx) => `
        <div class="color-chip">
          <span class="color-chip-preview" style="background:${c.hex};"></span>
          <span>${c.name}</span>
          <button type="button" class="chip-remove-btn" onclick="window.AddProductCtrl.removeColor(${idx})"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
        </div>`
      )
      .join('');
  }

  function addColor() {
    const picker = document.getElementById('prodColorPicker');
    const nameInput = document.getElementById('prodColorNameInput');
    const hex = picker ? picker.value : '#000000';
    const name = nameInput && nameInput.value.trim() ? nameInput.value.trim() : hex;
    state.colors.push({ name, hex });
    renderColorChips();
    if (nameInput) nameInput.value = '';
  }

  function removeColor(idx) {
    state.colors.splice(idx, 1);
    renderColorChips();
  }

  function renderSizeChips() {
    const container = document.getElementById('prodSizesContainer');
    if (container) {
      container.innerHTML = state.sizes
        .map(
          (s) => `
          <div class="size-pill-tag">
            <span>${s}</span>
            <button type="button" class="chip-remove-btn" onclick="window.AddProductCtrl.removeSize('${s}')"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
          </div>`
        )
        .join('');
    }
    renderSizePricingTable();
  }

  function renderSizePricingTable() {
    const wrap = document.getElementById('sizePricingWrapper');
    const tbody = document.getElementById('sizePricingTableBody');
    if (!wrap || !tbody) return;

    if (!Array.isArray(state.sizes) || state.sizes.length === 0) {
      wrap.style.display = 'none';
      tbody.innerHTML = '';
      return;
    }

    wrap.style.display = 'block';
    const basePrice = document.getElementById('prodPriceInput')?.value?.trim() || '';
    const baseMrp = document.getElementById('prodMrpInput')?.value?.trim() || '';
    const baseStock = document.getElementById('prodStockInput')?.value?.trim() || '';

    tbody.innerHTML = state.sizes
      .map((size) => {
        const entry = state.sizePricingMap[size] || {};
        const pVal = entry.sellingPrice !== undefined && entry.sellingPrice !== null && entry.sellingPrice !== '' ? entry.sellingPrice : '';
        const mVal = entry.mrp !== undefined && entry.mrp !== null && entry.mrp !== '' ? entry.mrp : '';
        const sVal = entry.stock !== undefined && entry.stock !== null && entry.stock !== '' ? entry.stock : '';
        const safeSize = String(size).replace(/"/g, '&quot;');
        return `
          <tr>
            <td><span class="badge-pill" style="background:rgba(255,255,255,0.08); color:#F8FAFC;">${safeSize}</span></td>
            <td>
              <input type="number" min="0" step="1" class="form-input size-pricing-inp" data-size="${safeSize}" data-field="sellingPrice" value="${pVal}" placeholder="${basePrice ? `Base (₹${basePrice})` : 'Base Price'}" style="padding:7px 10px; font-size:12.5px;">
            </td>
            <td>
              <input type="number" min="0" step="1" class="form-input size-pricing-inp" data-size="${safeSize}" data-field="mrp" value="${mVal}" placeholder="${baseMrp ? `Base (₹${baseMrp})` : 'Optional MRP'}" style="padding:7px 10px; font-size:12.5px;">
            </td>
            <td>
              <input type="number" min="0" step="1" class="form-input size-pricing-inp" data-size="${safeSize}" data-field="stock" value="${sVal}" placeholder="${baseStock ? `Base (${baseStock})` : 'Base Stock'}" style="padding:7px 10px; font-size:12.5px;">
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('.size-pricing-inp').forEach((inp) => {
      inp.addEventListener('input', () => {
        const sz = inp.getAttribute('data-size');
        const field = inp.getAttribute('data-field');
        if (!sz || !field) return;
        if (!state.sizePricingMap[sz]) state.sizePricingMap[sz] = {};
        const raw = inp.value.trim();
        state.sizePricingMap[sz][field] = raw === '' ? null : Number(raw);
      });
    });
  }

  function applyBasePricingToAllSizes() {
    const basePriceRaw = document.getElementById('prodPriceInput')?.value?.trim() || '';
    const baseMrpRaw = document.getElementById('prodMrpInput')?.value?.trim() || '';
    const baseStockRaw = document.getElementById('prodStockInput')?.value?.trim() || '';

    const basePrice = basePriceRaw !== '' ? Number(basePriceRaw) : null;
    const baseMrp = baseMrpRaw !== '' ? Number(baseMrpRaw) : null;
    const baseStock = baseStockRaw !== '' ? Number(baseStockRaw) : null;

    state.sizes.forEach((size) => {
      state.sizePricingMap[size] = {
        sellingPrice: basePrice,
        mrp: baseMrp,
        stock: baseStock,
      };
    });
    renderSizePricingTable();
  }

  function updatePresetPillButtons() {
    document.querySelectorAll('.preset-pill-btn').forEach((btn) => {
      const sizeVal = btn.textContent.trim();
      if (state.sizes.includes(sizeVal)) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }

  function toggleSizePreset(size) {
    const idx = state.sizes.indexOf(size);
    if (idx > -1) {
      state.sizes.splice(idx, 1);
    } else {
      state.sizes.push(size);
    }
    renderSizeChips();
    updatePresetPillButtons();
  }

  function addCustomSize() {
    const input = document.getElementById('prodCustomSizeInput');
    if (!input || !input.value.trim()) return;
    const size = input.value.trim();
    if (!state.sizes.includes(size)) {
      state.sizes.push(size);
      renderSizeChips();
      updatePresetPillButtons();
    }
    input.value = '';
  }

  function removeSize(size) {
    state.sizes = state.sizes.filter((s) => s !== size);
    renderSizeChips();
    updatePresetPillButtons();
  }

  // ==========================================================================
  // 4B. SEO PREVIEW, COUNTERS & SLUG HELPER
  // ==========================================================================
  function slugify(text) {
    return String(text || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  function updateSeoPreviewAndCounters() {
    const titleInput = document.getElementById('prodNameInput');
    const descInput = document.getElementById('prodDescInput');
    const slugInput = document.getElementById('prodSlugInput');
    const metaTitleInput = document.getElementById('prodMetaTitleInput');
    const metaDescInput = document.getElementById('prodMetaDescInput');
    const indexToggle = document.getElementById('prodIndexToggle');

    const rawTitle = titleInput ? titleInput.value.trim() : '';
    const rawDesc = descInput ? descInput.value.trim() : '';
    const rawSlug = slugInput ? slugInput.value.trim() : '';
    const rawMetaTitle = metaTitleInput ? metaTitleInput.value : '';
    const rawMetaDesc = metaDescInput ? metaDescInput.value : '';
    const isIndex = indexToggle ? indexToggle.checked : true;

    // 1. Slug preview & breadcrumb
    const activeSlug = slugify(rawSlug || rawTitle || 'your-product-slug');
    const slugPill = document.getElementById('slugPillPreview');
    const serpSlug = document.getElementById('serpSlugText');
    if (slugPill) slugPill.textContent = activeSlug;
    if (serpSlug) serpSlug.textContent = activeSlug;

    // 2. Meta Title Counter (Max 60 recommended)
    const titleCounter = document.getElementById('metaTitleCounter');
    if (titleCounter) {
      const len = rawMetaTitle.length;
      titleCounter.textContent = `${len} / 60`;
      titleCounter.classList.remove('limit-warn', 'limit-exceeded');
      if (len > 70) {
        titleCounter.classList.add('limit-exceeded');
      } else if (len > 60) {
        titleCounter.classList.add('limit-warn');
      }
    }

    // 3. Meta Desc Counter (Max 160 recommended)
    const descCounter = document.getElementById('metaDescCounter');
    if (descCounter) {
      const len = rawMetaDesc.length;
      descCounter.textContent = `${len} / 160`;
      descCounter.classList.remove('limit-warn', 'limit-exceeded');
      if (len > 180) {
        descCounter.classList.add('limit-exceeded');
      } else if (len > 160) {
        descCounter.classList.add('limit-warn');
      }
    }

    // 4. Live Google SERP Snippet
    const serpTitle = document.getElementById('serpTitlePreview');
    if (serpTitle) {
      const displayTitle = rawMetaTitle.trim() || (rawTitle ? `${rawTitle} | HYPE` : 'Product Title | HYPE');
      serpTitle.textContent = displayTitle;
    }

    const serpDesc = document.getElementById('serpDescPreview');
    if (serpDesc) {
      const fallbackDesc = rawDesc || 'Detail the silhouette, materials (e.g. 280 GSM heavyweight cotton), aesthetic fit, and wash care instructions...';
      serpDesc.textContent = rawMetaDesc.trim() || fallbackDesc;
    }

    // 5. Indexing Status
    const toggleLabel = document.getElementById('seoIndexToggleLabel');
    const serpBadge = document.getElementById('serpIndexBadge');
    if (toggleLabel) {
      toggleLabel.textContent = isIndex ? 'Index & Follow' : 'noindex, nofollow';
      toggleLabel.className = isIndex ? 'badge-pill badge-in-stock' : 'badge-pill badge-out-stock';
    }
    if (serpBadge) {
      serpBadge.textContent = isIndex ? 'Index & Follow' : 'noindex (Hidden)';
      serpBadge.style.background = isIndex ? 'rgba(74, 222, 128, 0.12)' : 'rgba(239, 68, 68, 0.12)';
      serpBadge.style.color = isIndex ? '#4ADE80' : '#F87171';
      serpBadge.style.borderColor = isIndex ? 'rgba(74, 222, 128, 0.25)' : 'rgba(239, 68, 68, 0.25)';
    }
  }

  // ==========================================================================
  // 5. PRICING & SAVINGS CALCULATION
  // ==========================================================================
  function updateSavingsBadge() {
    const priceEl = document.getElementById('prodPriceInput');
    const origEl = document.getElementById('prodOriginalPriceInput');
    const badgeEl = document.getElementById('prodSavingsBadge');
    if (!priceEl || !badgeEl) return;

    const price = parseFloat(priceEl.value) || 0;
    const orig = parseFloat(origEl ? origEl.value : 0) || 0;

    if (orig > price && price > 0) {
      const savings = orig - price;
      const pct = Math.round((savings / orig) * 100);
      badgeEl.style.display = 'inline-flex';
      badgeEl.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 4px;"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg><span>Save ₹${savings.toLocaleString('en-IN')} (${pct}% OFF)</span>`;
    } else {
      badgeEl.style.display = 'none';
    }
  }

  // ==========================================================================
  // 6. EDIT MODE PRE-FILLING
  // ==========================================================================
  async function checkEditMode() {
    const urlParams = new URLSearchParams(window.location.search);
    const id = urlParams.get('id') || urlParams.get('edit');
    if (!id) return;

    state.editId = id;
    document.getElementById('prodEditId').value = id;

    // Update Header and UI Labels
    const docTitle = document.getElementById('documentTitle');
    const headingTitle = document.getElementById('pageHeadingTitle');
    const breadcrumb = document.getElementById('pageBreadcrumb');
    const submitBtn = document.getElementById('btnSubmitProduct');
    const deleteBtn = document.getElementById('btnDeleteProduct');

    if (docTitle) docTitle.textContent = 'HYPE Admin - Edit Product';
    if (headingTitle) headingTitle.textContent = 'Edit Product';
    if (breadcrumb) breadcrumb.textContent = 'Admin / Products / Edit Product';
    if (submitBtn) submitBtn.textContent = 'Save Changes';
    if (deleteBtn) deleteBtn.style.display = 'flex';

    // Fetch product details
    try {
      let product = null;
      // 1. Try dedicated admin endpoint first
      try {
        const adminSingleRes = await fetch(`${API_BASE}/admin/products/${encodeURIComponent(id)}`, {
          headers: { Authorization: `Bearer ${getAdminToken()}` },
        });
        if (adminSingleRes.ok) {
          const singleData = await adminSingleRes.json();
          if (singleData.success && singleData.product) {
            product = singleData.product;
          }
        }
      } catch (_) {}

      // 2. Try public products endpoint
      if (!product) {
        try {
          const res = await fetch(`${API_BASE}/products/${encodeURIComponent(id)}`);
          if (res.ok) {
            const data = await res.json();
            if (data.success) {
              product = data.product || data.data;
            }
          }
        } catch (_) {}
      }

      // 3. Fallback: check admin products list
      if (!product) {
        const adminRes = await fetch(`${API_BASE}/admin/products`, {
          headers: { Authorization: `Bearer ${getAdminToken()}` },
        });
        if (adminRes.ok) {
          const adminData = await adminRes.json();
          if (adminData.success && Array.isArray(adminData.products)) {
            product = adminData.products.find((p) => p._id === id || p.id === id || p.slug === id);
          }
        }
      }

      if (product) {
        populateFormFields(product);
      }
    } catch (err) {
      console.warn('[EDIT PRODUCT FETCH BLIP]:', err);
    }
  }

  function populateFormFields(p) {
    const nameInput = document.getElementById('prodNameInput');
    const catSelect = document.getElementById('productCategorySelect');
    const stockInput = document.getElementById('prodStockInput');
    const badgeInput = document.getElementById('prodBadgeInput');
    const descInput = document.getElementById('prodDescInput');
    const priceInput = document.getElementById('prodPriceInput');
    const origPriceInput = document.getElementById('prodOriginalPriceInput');
    const trendingToggle = document.getElementById('prodTrendingToggle');
    const trendingPill = document.getElementById('trendingPillIndicator');

    if (nameInput) nameInput.value = p.name || '';
    if (catSelect) {
      const resolvedL1 = resolveCatId(p.category || p.categorySlug);
      catSelect.value = resolvedL1 || '';
      if (window.refreshCustomSelect) {
        window.refreshCustomSelect(catSelect);
      }
      populateSubcategorySelect(catSelect.value, p.subcategory);
      const subSelect = document.getElementById('productSubcategorySelect');
      populateSubSubcategorySelect(subSelect ? subSelect.value : '', p.subSubcategory);
    }
    if (stockInput) stockInput.value = p.stock !== undefined ? p.stock : 50;
    if (badgeInput) badgeInput.value = p.badge || '';
    if (descInput) descInput.value = p.description || '';
    if (priceInput) priceInput.value = p.price || '';
    if (origPriceInput) origPriceInput.value = p.originalPrice || '';

    const isTrend = Boolean(p.isTrending || (p.badge && (p.badge.includes('Trending') || p.badge.includes('TRENDING'))));
    if (trendingToggle) trendingToggle.checked = isTrend;
    if (trendingPill) trendingPill.textContent = isTrend ? 'TRENDING' : 'Standard';

    // 4 Image Slots (skip default fallback logo so upload slots remain clean until real images are uploaded)
    const imgs = (p.images && p.images.length > 0 ? p.images : (p.image ? [p.image] : []))
      .filter((u) => u && !u.endsWith('assets/images/logo.png'));
    imgs.forEach((imgUrl, i) => {
      if (i < 4 && imgUrl) {
        state.slots[i] = imgUrl;
        const preview = document.getElementById(`slotPreview${i}`);
        const card = document.getElementById(`slotCard${i}`);
        if (preview) {
          const norm = imgUrl.startsWith('..') ? imgUrl : (imgUrl.startsWith('assets') ? `../${imgUrl}` : imgUrl);
          preview.onerror = () => {
            preview.onerror = null;
            preview.src = '../assets/images/logo.png';
            preview.classList.add('hype-logo-fallback');
          };
          preview.src = norm;
        }
        if (card) card.classList.add('has-image');
      }
    });

    // Colours
    if (Array.isArray(p.colorVariants) && p.colorVariants.length > 0) {
      state.colors = [...p.colorVariants];
      renderColorChips();
    }

    // Sizes & Per-Size Pricing
    state.sizePricingMap = {};
    if (Array.isArray(p.sizePricing)) {
      p.sizePricing.forEach((entry) => {
        if (entry && entry.size) {
          state.sizePricingMap[String(entry.size).trim()] = {
            sellingPrice: entry.sellingPrice !== undefined && entry.sellingPrice !== null ? Number(entry.sellingPrice) : null,
            mrp: entry.mrp !== undefined && entry.mrp !== null ? Number(entry.mrp) : null,
            stock: entry.stock !== undefined && entry.stock !== null ? Number(entry.stock) : null,
          };
        }
      });
    }
    if (Array.isArray(p.sizeVariants) && p.sizeVariants.length > 0) {
      state.sizes = [...p.sizeVariants];
      renderSizeChips();
      updatePresetPillButtons();
    } else {
      renderSizePricingTable();
    }

    // Features
    if (Array.isArray(p.features) && p.features.length >= 4) {
      p.features.forEach((f, i) => {
        const toggle = document.getElementById(`featBadge${i}Toggle`);
        const label = document.getElementById(`featBadge${i}Label`);
        if (toggle) toggle.checked = f.enabled !== false;
        if (label) label.value = f.label || '';
      });
    }

    // Homepage Product Section Toggles sync
    state.selectedSectionSlots.clear();
    if (Array.isArray(state.homepageSections)) {
      state.homepageSections.forEach((sec) => {
        if (Array.isArray(sec.productIds)) {
          const hasProd = sec.productIds.some((item) => {
            const pid = item && item._id ? item._id.toString() : (item ? item.toString() : '');
            return pid === String(p._id);
          });
          if (hasProd) {
            state.selectedSectionSlots.add(sec.slotNumber);
          }
        }
      });
      renderHomepageSectionToggles();
    }

    // SEO & Slug Pre-filling
    const slugInput = document.getElementById('prodSlugInput');
    if (slugInput) {
      slugInput.value = p.slug || '';
      state.manualSlug = Boolean(p.slug);
    }
    const metaTitleInput = document.getElementById('prodMetaTitleInput');
    const metaDescInput = document.getElementById('prodMetaDescInput');
    const keywordsInput = document.getElementById('prodKeywordsInput');
    const canonicalUrlInput = document.getElementById('prodCanonicalUrlInput');
    const indexToggle = document.getElementById('prodIndexToggle');

    if (p.seo) {
      if (metaTitleInput) metaTitleInput.value = p.seo.metaTitle || '';
      if (metaDescInput) metaDescInput.value = p.seo.metaDescription || '';
      if (keywordsInput) {
        keywordsInput.value = Array.isArray(p.seo.keywords)
          ? p.seo.keywords.join(', ')
          : (p.seo.keywords || '');
      }
      if (canonicalUrlInput) canonicalUrlInput.value = p.seo.canonicalUrl || '';
      if (indexToggle) indexToggle.checked = p.seo.noIndex !== true;
    } else {
      if (indexToggle) indexToggle.checked = true;
    }

    updateSeoPreviewAndCounters();
    updateSavingsBadge();
  }

  // ==========================================================================
  // 7. FORM SUBMISSION (MULTIPART FORMDATA)
  // ==========================================================================
  async function handleSubmit(e) {
    e.preventDefault();

    const title = document.getElementById('prodNameInput').value.trim();
    const categoryVal = document.getElementById('productCategorySelect').value;
    const subcategoryEl = document.getElementById('productSubcategorySelect');
    const subSubcategoryEl = document.getElementById('productSubSubcategorySelect');
    const subcategoryVal = subcategoryEl ? subcategoryEl.value : '';
    const subSubcategoryVal = subSubcategoryEl ? subSubcategoryEl.value : '';
    const price = parseFloat(document.getElementById('prodPriceInput').value);
    const originalPrice = parseFloat(document.getElementById('prodOriginalPriceInput').value) || null;
    const stock = parseInt(document.getElementById('prodStockInput').value, 10) || 50;
    const isTrending = document.getElementById('prodTrendingToggle').checked;
    const badge = document.getElementById('prodBadgeInput').value.trim() || (isTrending ? 'TRENDING' : '');
    const description = document.getElementById('prodDescInput').value.trim();

    if (!title) {
      window.hypeAlert({ title: 'Validation Error', message: 'Product title is required.' });
      document.getElementById('prodNameInput').focus();
      return;
    }

    if (isNaN(price) || price <= 0) {
      window.hypeAlert({ title: 'Validation Error', message: 'Please enter a valid selling price greater than 0.' });
      document.getElementById('prodPriceInput').focus();
      return;
    }

    const submitBtn = document.getElementById('btnSubmitProduct');
    const originalBtnText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = state.editId ? 'Saving Changes...' : 'Publishing Product...';

    // Collect 4 feature badges
    const features = [0, 1, 2, 3].map((i) => {
      const toggle = document.getElementById(`featBadge${i}Toggle`);
      const label = document.getElementById(`featBadge${i}Label`);
      const iconTypes = ['cotton', 'fit', 'wash', 'comfort'];
      return {
        enabled: toggle ? toggle.checked : true,
        label: label && label.value.trim() ? label.value.trim() : '',
        icon: iconTypes[i],
      };
    });

    const formData = new FormData();
    formData.append('name', title);
    formData.append('category', categoryVal);
    formData.append('subcategory', subcategoryVal || '');
    formData.append('subSubcategory', subSubcategoryVal || '');
    formData.append('price', price);
    if (originalPrice !== null) formData.append('originalPrice', originalPrice);
    formData.append('stock', stock);
    formData.append('isTrending', isTrending);
    formData.append('badge', badge);
    formData.append('description', description);
    const sizePricingPayload = state.sizes
      .map((sz) => {
        const e = state.sizePricingMap[sz] || {};
        const sellingPrice = e.sellingPrice !== undefined && e.sellingPrice !== null && e.sellingPrice !== '' ? Number(e.sellingPrice) : null;
        const mrp = e.mrp !== undefined && e.mrp !== null && e.mrp !== '' ? Number(e.mrp) : null;
        const stockVal = e.stock !== undefined && e.stock !== null && e.stock !== '' ? Number(e.stock) : null;
        if (sellingPrice === null && mrp === null && stockVal === null) return null;
        return { size: sz, sellingPrice, mrp, stock: stockVal };
      })
      .filter(Boolean);

    formData.append('colorVariants', JSON.stringify(state.colors));
    formData.append('sizeVariants', JSON.stringify(state.sizes));
    formData.append('sizePricing', JSON.stringify(sizePricingPayload));
    formData.append('features', JSON.stringify(features));

    // SEO Metadata & Slug
    const slug = document.getElementById('prodSlugInput') ? document.getElementById('prodSlugInput').value.trim() : '';
    const metaTitle = document.getElementById('prodMetaTitleInput') ? document.getElementById('prodMetaTitleInput').value.trim() : '';
    const metaDescription = document.getElementById('prodMetaDescInput') ? document.getElementById('prodMetaDescInput').value.trim() : '';
    const keywords = document.getElementById('prodKeywordsInput') ? document.getElementById('prodKeywordsInput').value.trim() : '';
    const canonicalUrl = document.getElementById('prodCanonicalUrlInput') ? document.getElementById('prodCanonicalUrlInput').value.trim() : '';
    const noIndex = document.getElementById('prodIndexToggle') ? !document.getElementById('prodIndexToggle').checked : false;

    if (slug) formData.append('slug', slug);
    formData.append(
      'seo',
      JSON.stringify({
        metaTitle,
        metaDescription,
        keywords,
        canonicalUrl,
        noIndex,
      })
    );

    const selectedSlots = Array.from(state.selectedSectionSlots);
    formData.append('homepageSectionSlots', JSON.stringify(selectedSlots));

    // Handle 4 Image slots (Files vs Existing URLs)
    const existingImages = [];
    state.slots.forEach((slot) => {
      if (slot instanceof File) {
        formData.append('images', slot);
      } else if (typeof slot === 'string' && slot.trim() && !slot.endsWith('assets/images/logo.png')) {
        existingImages.push(slot);
      }
    });
    formData.append('existingImages', JSON.stringify(existingImages));

    try {
      const url = state.editId
        ? `${API_BASE}/admin/products/${state.editId}`
        : `${API_BASE}/admin/products`;
      const method = state.editId ? 'PUT' : 'POST';
      const token = getAdminToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const res = await fetch(url, {
        method,
        headers,
        body: formData,
      });

      let data = {};
      try {
        data = await res.json();
      } catch (_) {
        data = {};
      }

      if (!res.ok || !data.success) {
        const errMsg =
          res.status === 413
            ? 'Image file is too large (max 10MB).'
            : (data.message || data.error || `Failed to save product (HTTP ${res.status}).`);
        throw new Error(errMsg);
      }

      const flashMsg = state.editId
        ? `Product "${title}" updated successfully in MongoDB!`
        : `Product "${title}" published and saved to MongoDB!`;
      localStorage.setItem('hype_admin_flash_toast', flashMsg);

      window.location.href = 'products.html';
    } catch (err) {
      const errMsg = err && err.message ? err.message : 'Failed to publish product. Please try again.';
      console.error('[ADD PRODUCT SUBMIT ERROR]:', errMsg);
      submitBtn.disabled = false;
      submitBtn.textContent = originalBtnText;
      showErrorToast(errMsg);
      alert(errMsg);
    }
  }

  // ==========================================================================
  // 8. DELETE PRODUCT (EDIT MODE ONLY)
  // ==========================================================================
  async function handleDelete() {
    if (!state.editId) return;

    const title = document.getElementById('prodNameInput').value.trim() || 'this product';
    const ok = await window.hypeConfirm({
      title: 'Delete Product',
      message: `Are you sure you want to permanently delete "${title}" from MongoDB?`,
      confirmText: 'Delete Permanently',
      isDanger: true,
    });
    if (!ok) return;

    try {
      const res = await fetch(`${API_BASE}/admin/products/${state.editId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getAdminToken()}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Delete failed.');
      }
    } catch (err) {
      console.warn('[DELETE PRODUCT BLIP]:', err.message);
    }

    localStorage.setItem('hype_admin_flash_toast', `Product "${title}" was deleted.`);
    window.location.href = 'products.html';
  }

  // ==========================================================================
  // 9. MOBILE SIDEBAR DRAWER & LOGOUT
  // ==========================================================================
  function initMobileDrawer() {
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');
    const backdrop = document.getElementById('adminBackdrop');
    const sidebar = document.getElementById('adminSidebar');

    if (mobileMenuBtn && sidebar && backdrop) {
      mobileMenuBtn.addEventListener('click', () => {
        sidebar.classList.add('open');
        backdrop.classList.add('active');
        document.body.style.overflow = 'hidden';
      });
    }

    function closeSidebar() {
      if (sidebar) sidebar.classList.remove('open');
      if (backdrop) backdrop.classList.remove('active');
      document.body.style.overflow = '';
    }

    if (sidebarCloseBtn) sidebarCloseBtn.addEventListener('click', closeSidebar);
    if (backdrop) backdrop.addEventListener('click', closeSidebar);

    const logoutBtn = document.getElementById('adminLogoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('hype_admin_token');
        localStorage.removeItem('hype_admin_user');
        window.location.href = 'login.html';
      });
    }

    // Expandable sidebar submenus handled solely by js/admin-sidebar.js
  }

  // ==========================================================================
  // 10. DOM INITIALIZATION
  // ==========================================================================
  document.addEventListener('DOMContentLoaded', async () => {
    const isAuth = await checkAdminAuth();
    if (!isAuth) return;

    initMobileDrawer();
    initImageSlots();
    renderColorChips();
    renderSizeChips();
    updatePresetPillButtons();

    // Event Listeners
    const form = document.getElementById('formProduct');
    if (form) form.addEventListener('submit', handleSubmit);

    const btnDelete = document.getElementById('btnDeleteProduct');
    if (btnDelete) btnDelete.addEventListener('click', handleDelete);

    const btnAddColor = document.getElementById('btnAddColor');
    if (btnAddColor) btnAddColor.addEventListener('click', addColor);

    const btnAddCustomSize = document.getElementById('btnAddCustomSize');
    if (btnAddCustomSize) btnAddCustomSize.addEventListener('click', addCustomSize);

    const priceInput = document.getElementById('prodPriceInput');
    const origPriceInput = document.getElementById('prodOriginalPriceInput');
    if (priceInput) priceInput.addEventListener('input', updateSavingsBadge);
    if (origPriceInput) origPriceInput.addEventListener('input', updateSavingsBadge);

    const trendingToggle = document.getElementById('prodTrendingToggle');
    if (trendingToggle) {
      trendingToggle.addEventListener('change', () => {
        const indicator = document.getElementById('trendingPillIndicator');
        if (indicator) {
          indicator.textContent = trendingToggle.checked ? 'TRENDING' : 'Standard';
        }
      });
    }

    // Live SEO & Slug Listeners
    const nameInput = document.getElementById('prodNameInput');
    const descInput = document.getElementById('prodDescInput');
    const slugInput = document.getElementById('prodSlugInput');
    const metaTitleInput = document.getElementById('prodMetaTitleInput');
    const metaDescInput = document.getElementById('prodMetaDescInput');
    const indexToggle = document.getElementById('prodIndexToggle');

    if (nameInput) {
      nameInput.addEventListener('input', () => {
        if (!state.manualSlug && slugInput) {
          slugInput.value = slugify(nameInput.value);
        }
        updateSeoPreviewAndCounters();
      });
    }

    if (slugInput) {
      slugInput.addEventListener('input', () => {
        state.manualSlug = Boolean(slugInput.value.trim());
        updateSeoPreviewAndCounters();
      });
    }

    if (metaTitleInput) metaTitleInput.addEventListener('input', updateSeoPreviewAndCounters);
    if (metaDescInput) metaDescInput.addEventListener('input', updateSeoPreviewAndCounters);
    if (descInput) descInput.addEventListener('input', updateSeoPreviewAndCounters);
    if (indexToggle) indexToggle.addEventListener('change', updateSeoPreviewAndCounters);

    ['prodPriceInput', 'prodMrpInput', 'prodStockInput'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', renderSizePricingTable);
    });
    renderSizePricingTable();

    // Load categories & homepage sections, then check edit mode
    await loadCategories();
    await loadHomepageSections();
    await checkEditMode();
  });

  // Global methods for inline handlers
  window.AddProductCtrl = {
    triggerSlotUpload,
    handleSlotFile,
    clearSlot,
    toggleSizePreset,
    addColor,
    removeColor,
    addCustomSize,
    removeSize,
    applyBasePricingToAllSizes,
  };
})();
