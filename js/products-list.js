/**
 * HYPE E-COMMERCE - ALL PRODUCTS CATALOG CONTROLLER
 * File: js/products-list.js
 * Description: Manages catalog KPIs, live debounced multi-filters, status tabs,
 * bulk actions, interactive visibility toggles, and responsive products table.
 */

(() => {
  'use strict';

  const API_BASE =
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? 'http://localhost:5000/api'
      : ((typeof window !== 'undefined' && window.location && (window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/'))) ? '/hype/api' : '/api');

  function getAdminToken() {
    return localStorage.getItem('hype_admin_token') || '';
  }

  // Application State
  const state = {
    products: [],
    categories: [],
    selectedIds: new Set(),
    filters: {
      search: '',
      category: 'all',
      stockStatus: 'all',
      sortBy: 'newest',
      tab: 'all', // 'all' | 'active' | 'hidden' | 'trending'
    },
    pagination: {
      currentPage: 1,
      pageSize: 15,
    },
    isLoading: false,
  };

  // Helper: Escape HTML
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Helper: Confirmation Dialog
  async function confirmModal(opts) {
    if (typeof window.hypeConfirm === 'function') {
      return await window.hypeConfirm(opts);
    }
    return window.confirm(opts.message || 'Are you sure?');
  }

  // Helper: Glassmorphic Toast Notification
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
    toast.style.boxShadow = '0 10px 30px rgba(0,0,0,0.5), 0 0 20px rgba(37,99,235,0.4)';
    toast.style.fontSize = '13.5px';
    toast.style.fontWeight = '600';
    toast.style.fontFamily = 'Manrope, sans-serif';
    toast.style.display = 'flex';
    toast.style.alignItems = 'center';
    toast.style.gap = '10px';
    toast.style.backdropFilter = 'blur(12px)';
    toast.style.animation = 'fadeInToast 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards';

    const iconSvg =
      type === 'error'
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`
        : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;

    toast.innerHTML = `${iconSvg}<span>${escapeHtml(message)}</span>`;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s ease';
      setTimeout(() => toast.remove(), 320);
    }, 3500);
  }

  // Format SKU / Short Identifier
  function formatSKU(p) {
    if (p.sku && typeof p.sku === 'string' && p.sku.trim()) {
      return p.sku.trim().toUpperCase();
    }
    const catCode =
      p.category && p.category.slug
        ? p.category.slug.replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase()
        : 'CAT';
    const idCode = (p._id || p.id || '0000').slice(-4).toUpperCase();
    return `HYP-${catCode}-${idCode}`;
  }

  // Resolve Category Breadcrumb Display Name (L1 › L2 › L3)
  function resolveCatRefName(refVal) {
    if (!refVal) return '';
    if (typeof refVal === 'object' && refVal.name) return refVal.name;
    const match = state.categories.find(
      (c) => String(c._id) === String(refVal) || c.slug === refVal || c.name === refVal
    );
    return match ? match.name : (typeof refVal === 'string' && !/^[a-f0-9]{24}$/i.test(refVal) ? refVal : '');
  }

  function getCategoryName(p) {
    if (!p) return 'Uncategorized';
    const parts = [
      resolveCatRefName(p.category),
      resolveCatRefName(p.subcategory),
      resolveCatRefName(p.subSubcategory),
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(' › ') : 'Uncategorized';
  }

  // Resolve Primary Thumbnail Image
  function getThumbnailUrl(p) {
    let raw = '';
    if (Array.isArray(p.images) && p.images.length > 0) {
      raw = p.images[0];
    } else if (typeof p.image === 'string' && p.image) {
      raw = p.image;
    }
    if (!raw) return '../assets/images/logo.png';
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    if (raw.startsWith('..')) return raw;
    if (raw.startsWith('assets/')) return `../${raw}`;
    if (raw.startsWith('/assets/')) return `..${raw}`;
    return `../${raw}`;
  }

  // ==========================================================================
  // 1. AUTHENTICATION CHECK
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
      // Allow local development continuity if backend unreachable temporarily
      return true;
    }
  }

  // ==========================================================================
  // 2. FETCH CATEGORIES (Populate Dropdown)
  // ==========================================================================
  async function fetchCategories() {
    try {
      let cats = [];
      const res = await fetch(`${API_BASE}/admin/categories`, {
        headers: { Authorization: `Bearer ${getAdminToken()}` },
      });
      if (res.ok) {
        const data = await res.json();
        cats = data.categories || data.data || [];
      } else {
        const pubRes = await fetch(`${API_BASE}/categories`);
        if (pubRes.ok) {
          const pubData = await pubRes.json();
          cats = pubData.categories || pubData.data || [];
        }
      }

      state.categories = cats;
      const catSelect = document.getElementById('filterCategory');
      if (catSelect) {
        catSelect.innerHTML = '<option value="all">All Categories</option>';
        const childrenByParent = new Map();
        cats.forEach((c) => {
          const pKey = c.parent ? String(c.parent) : '__root__';
          if (!childrenByParent.has(pKey)) childrenByParent.set(pKey, []);
          childrenByParent.get(pKey).push(c);
        });
        const appendFilterOpts = (parentKey, prefixText) => {
          const kids = childrenByParent.get(parentKey) || [];
          kids.forEach((c) => {
            const opt = document.createElement('option');
            opt.value = c.slug || c._id;
            opt.textContent = `${prefixText}${c.name}`;
            catSelect.appendChild(opt);
            appendFilterOpts(String(c._id), `${prefixText}\u00A0\u00A0\u21B3 `);
          });
        };
        appendFilterOpts('__root__', '');

        if (window.refreshCustomSelect) {
          window.refreshCustomSelect(catSelect);
        }
      }
    } catch (err) {
      console.warn('[FETCH CATEGORIES BLIP]:', err);
    }
  }

  // ==========================================================================
  // 3. FETCH PRODUCTS (Main Catalog Loader)
  // ==========================================================================
  async function fetchProducts() {
    state.isLoading = true;
    renderLoadingState();

    try {
      const res = await fetch(`${API_BASE}/admin/products`, {
        headers: { Authorization: `Bearer ${getAdminToken()}` },
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      const list = data.products || data.data || [];
      state.products = Array.isArray(list) ? list : [];

      updateKPIs();
      updateTabCounts();
      applyFiltersAndRender();
    } catch (err) {
      console.error('[FETCH PRODUCTS ERROR]:', err);
      renderErrorState(err.message || 'Failed to retrieve products catalog.');
    } finally {
      state.isLoading = false;
    }
  }

  // ==========================================================================
  // 4. UPDATE TOP KPI SUMMARY ROW
  // ==========================================================================
  function updateKPIs() {
    const total = state.products.length;
    const active = state.products.filter((p) => p.isActive !== false).length;
    const lowStock = state.products.filter((p) => {
      const s = Number(p.stock);
      return s > 0 && s <= 5;
    }).length;
    const outOfStock = state.products.filter((p) => Number(p.stock) === 0).length;

    const elTotal = document.getElementById('kpiTotalProducts');
    const elActive = document.getElementById('kpiActiveProducts');
    const elLow = document.getElementById('kpiLowStock');
    const elOut = document.getElementById('kpiOutOfStock');
    const elActivePercent = document.getElementById('kpiActivePercent');

    if (elTotal) elTotal.textContent = total.toLocaleString('en-IN');
    if (elActive) elActive.textContent = active.toLocaleString('en-IN');
    if (elLow) elLow.textContent = lowStock.toLocaleString('en-IN');
    if (elOut) elOut.textContent = outOfStock.toLocaleString('en-IN');

    if (elActivePercent) {
      const pct = total > 0 ? Math.round((active / total) * 100) : 100;
      elActivePercent.textContent = `${pct}%`;
    }
  }

  // ==========================================================================
  // 5. UPDATE STATUS TAB COUNTS
  // ==========================================================================
  function updateTabCounts() {
    const total = state.products.length;
    const active = state.products.filter((p) => p.isActive !== false).length;
    const hidden = state.products.filter((p) => p.isActive === false).length;
    const trending = state.products.filter((p) =>
      Boolean(p.isTrending || (p.badge && p.badge.includes('Trending')))
    ).length;

    const elAll = document.getElementById('tabCountAll');
    const elActive = document.getElementById('tabCountActive');
    const elHidden = document.getElementById('tabCountHidden');
    const elTrending = document.getElementById('tabCountTrending');

    if (elAll) elAll.textContent = total;
    if (elActive) elActive.textContent = active;
    if (elHidden) elHidden.textContent = hidden;
    if (elTrending) elTrending.textContent = trending;
  }

  // ==========================================================================
  // 6. FILTERING, SORTING & PAGINATION PIPELINE
  // ==========================================================================
  function getFilteredProducts() {
    let result = [...state.products];
    const { search, category, stockStatus, sortBy, tab } = state.filters;

    // 1. Status Tab filter
    if (tab === 'active') {
      result = result.filter((p) => p.isActive !== false);
    } else if (tab === 'hidden') {
      result = result.filter((p) => p.isActive === false);
    } else if (tab === 'trending') {
      result = result.filter((p) =>
        Boolean(p.isTrending || (p.badge && p.badge.includes('Trending')))
      );
    }

    // 2. Text Search (Product Name)
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter((p) => {
        const nameMatch = (p.name || p.title || '').toLowerCase().includes(q);
        const slugMatch = (p.slug || '').toLowerCase().includes(q);
        return nameMatch || slugMatch;
      });
    }

    // 3. Hierarchy-Aware Category Filter (matches category, subcategory, subSubcategory, and descendants)
    if (category && category !== 'all') {
      const targetCat = state.categories.find(
        (c) => c.slug === category || String(c._id) === String(category) || c.name === category
      );
      const matchSet = new Set([String(category)]);
      if (targetCat) {
        matchSet.add(String(targetCat._id));
        matchSet.add(String(targetCat.slug));
        state.categories.forEach((c) => {
          const ancs = Array.isArray(c.ancestors) ? c.ancestors.map(String) : [];
          if (ancs.includes(String(targetCat._id)) || String(c.parent || '') === String(targetCat._id)) {
            matchSet.add(String(c._id));
            matchSet.add(String(c.slug));
          }
        });
      }

      const refMatches = (ref) => {
        if (!ref) return false;
        if (typeof ref === 'object') {
          return matchSet.has(String(ref._id)) || matchSet.has(String(ref.slug)) || matchSet.has(String(ref.name));
        }
        return matchSet.has(String(ref));
      };

      result = result.filter((p) => refMatches(p.category) || refMatches(p.subcategory) || refMatches(p.subSubcategory));
    }

    // 4. Stock Status Filter
    if (stockStatus === 'in-stock') {
      result = result.filter((p) => Number(p.stock) > 5);
    } else if (stockStatus === 'low-stock') {
      result = result.filter((p) => {
        const s = Number(p.stock);
        return s > 0 && s <= 5;
      });
    } else if (stockStatus === 'out-of-stock') {
      result = result.filter((p) => Number(p.stock) === 0);
    }

    // 5. Sorting
    result.sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          return (a.name || '').localeCompare(b.name || '');
        case 'name-desc':
          return (b.name || '').localeCompare(a.name || '');
        case 'price-asc':
          return (a.price || 0) - (b.price || 0);
        case 'price-desc':
          return (b.price || 0) - (a.price || 0);
        case 'stock-asc':
          return (a.stock || 0) - (b.stock || 0);
        case 'newest':
        default:
          return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      }
    });

    return result;
  }

  function applyFiltersAndRender() {
    const filtered = getFilteredProducts();
    const { pageSize } = state.pagination;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));

    // Clamp current page
    if (state.pagination.currentPage > totalPages) {
      state.pagination.currentPage = totalPages;
    }
    if (state.pagination.currentPage < 1) {
      state.pagination.currentPage = 1;
    }

    const { currentPage } = state.pagination;
    const startIdx = (currentPage - 1) * pageSize;
    const endIdx = startIdx + pageSize;
    const pageSlice = filtered.slice(startIdx, endIdx);

    renderTableRows(pageSlice, filtered.length, startIdx, endIdx);
    updatePaginationControls(filtered.length, totalPages, startIdx, endIdx);
    updateBulkControlsUI();
  }

  // ==========================================================================
  // 7. RENDER TABLE ROWS
  // ==========================================================================
  function renderTableRows(pageProducts, totalFiltered, startIdx, endIdx) {
    const tbody = document.getElementById('productsTableBody');
    if (!tbody) return;

    if (totalFiltered === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 56px 20px;">
            <div style="display:flex; flex-direction:column; align-items:center; gap:12px; color:#94A3B8;">
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <div style="font-size:15px; font-weight:700; color:#F8FAFC;">No products match your filters</div>
              <div style="font-size:13px; max-width:320px;">Try adjusting your search query, selecting another category, or resetting filters.</div>
              <button type="button" class="btn-glass" id="emptyStateResetBtn" style="margin-top:6px; font-size:12.5px;">
                Reset Filters
              </button>
            </div>
          </td>
        </tr>
      `;
      const btn = document.getElementById('emptyStateResetBtn');
      if (btn) btn.addEventListener('click', resetFilters);
      return;
    }

    const rowsHtml = pageProducts
      .map((p) => {
        const id = p._id || p.id;
        const isChecked = state.selectedIds.has(id);
        const thumbUrl = getThumbnailUrl(p);
        const catName = getCategoryName(p);
        const stockNum = Number(p.stock !== undefined ? p.stock : 50);
        const isActive = p.isActive !== false;
        const isTrending = Boolean(p.isTrending || (p.badge && p.badge.includes('Trending')));

        // Stock Indicator
        let stockHtml = '';
        if (stockNum > 5) {
          stockHtml = `
            <span class="stock-indicator-wrap" style="color: #34D399;">
              <span class="stock-dot stock-high"></span>
              <span>${stockNum}</span>
            </span>
          `;
        } else if (stockNum > 0 && stockNum <= 5) {
          stockHtml = `
            <span class="stock-indicator-wrap" style="color: #FBBF24;">
              <span class="stock-dot stock-low"></span>
              <span>${stockNum} (Low)</span>
            </span>
          `;
        } else {
          stockHtml = `
            <span class="stock-indicator-wrap" style="color: #F87171;">
              <span class="stock-dot stock-out"></span>
              <span>0 (Out)</span>
            </span>
          `;
        }

        // Status Toggle Pill
        const statusHtml = isActive
          ? `<button type="button" class="status-pill-toggle status-active" data-action="toggle-status" data-id="${id}" title="Click to hide from store">
              <span class="stock-dot stock-high"></span>
              <span>Active</span>
            </button>`
          : `<button type="button" class="status-pill-toggle status-hidden" data-action="toggle-status" data-id="${id}" title="Click to publish on store">
              <span class="stock-dot" style="background:#94A3B8;"></span>
              <span>Hidden</span>
            </button>`;

        // Discount calculation
        const priceNum = Number(p.price || 0);
        const origNum = p.originalPrice ? Number(p.originalPrice) : null;
        let discountHtml = '<span style="color:#64748B;">—</span>';
        if (origNum && origNum > priceNum) {
          const discountPct = Math.round(((origNum - priceNum) / origNum) * 100);
          if (discountPct > 0) {
            discountHtml = `<span class="discount-badge-cell">${discountPct}% OFF</span>`;
          }
        }

        // Price display
        const priceHtml = `
          <div class="price-display-wrap">
            <span class="price-main">₹${priceNum.toLocaleString('en-IN')}</span>
            ${origNum && origNum > priceNum ? `<span class="price-slashed">₹${origNum.toLocaleString('en-IN')}</span>` : ''}
          </div>
        `;

        return `
          <tr data-product-id="${id}">
            <td class="table-checkbox-cell">
              <input type="checkbox" class="custom-table-checkbox row-select-checkbox" data-id="${id}" ${isChecked ? 'checked' : ''}>
            </td>
            <td>
              <div class="product-info-cell">
                <img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(p.name)}" class="product-info-thumb" loading="lazy" onerror="this.onerror=null;this.src='../assets/images/logo.png';this.classList.add('hype-logo-fallback');">
                <div class="product-info-details">
                  <span class="product-info-name" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</span>
                  ${
                    isTrending
                      ? `<div class="product-info-badges"><span class="badge-pill badge-trending" style="font-size:10px; padding:1px 6px;">🔥 Trending</span></div>`
                      : ''
                  }
                </div>
              </div>
            </td>
            <td>
              <span class="cat-pill-badge">${escapeHtml(catName)}</span>
            </td>
            <td>
              ${stockHtml}
            </td>
            <td>
              ${statusHtml}
            </td>
            <td>
              ${discountHtml}
            </td>
            <td>
              ${priceHtml}
            </td>
            <td style="text-align: right; padding-right: 18px;">
              <div class="actions-cell-group" style="justify-content: flex-end;">
                <!-- View Live PDP -->
                <a href="../products.html?slug=${encodeURIComponent(p.slug || id)}" target="_blank" class="table-action-btn view-btn" title="View Storefront PDP">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                    <polyline points="15 3 21 3 21 9"></polyline>
                    <line x1="10" y1="14" x2="21" y2="3"></line>
                  </svg>
                </a>

                <!-- Edit Product -->
                <a href="add-product.html?id=${id}" class="table-action-btn edit-btn" title="Edit Product in 8-Point Editor">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                  </svg>
                </a>

                <!-- Delete Product -->
                <button type="button" class="table-action-btn delete-btn" data-action="delete" data-id="${id}" data-name="${escapeHtml(p.name)}" title="Delete Product">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    <line x1="10" y1="11" x2="10" y2="17"></line>
                    <line x1="14" y1="11" x2="14" y2="17"></line>
                  </svg>
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.innerHTML = rowsHtml;

    // Synchronize the header select-all checkbox state
    const thSelectAll = document.getElementById('thSelectAll');
    if (thSelectAll) {
      const allOnPageChecked =
        pageProducts.length > 0 && pageProducts.every((p) => state.selectedIds.has(p._id || p.id));
      thSelectAll.checked = allOnPageChecked;
    }
  }

  // ==========================================================================
  // 8. UPDATE PAGINATION CONTROLS
  // ==========================================================================
  function updatePaginationControls(totalCount, totalPages, startIdx, endIdx) {
    const infoEl = document.getElementById('paginationInfo');
    const pageDisplay = document.getElementById('pageNumberDisplay');
    const prevBtn = document.getElementById('btnPrevPage');
    const nextBtn = document.getElementById('btnNextPage');

    const { currentPage } = state.pagination;

    if (infoEl) {
      if (totalCount === 0) {
        infoEl.textContent = 'Showing 0 products';
      } else {
        const actualEnd = Math.min(endIdx, totalCount);
        infoEl.textContent = `Showing ${startIdx + 1}–${actualEnd} of ${totalCount.toLocaleString('en-IN')} products`;
      }
    }

    if (pageDisplay) {
      pageDisplay.textContent = `Page ${currentPage} of ${totalPages}`;
    }

    if (prevBtn) {
      prevBtn.disabled = currentPage <= 1;
    }

    if (nextBtn) {
      nextBtn.disabled = currentPage >= totalPages;
    }
  }

  // ==========================================================================
  // 9. BULK ACTIONS UI SYNC
  // ==========================================================================
  function updateBulkControlsUI() {
    const count = state.selectedIds.size;
    const textEl = document.getElementById('bulkSelectedText');
    const extractBtn = document.getElementById('btnBulkExtractCsv');
    const toggleBtn = document.getElementById('btnBulkToggleVisibility');
    const deleteBtn = document.getElementById('btnBulkDelete');

    if (textEl) {
      textEl.style.display = count > 0 ? 'inline-block' : 'none';
      textEl.textContent = `${count} selected`;
    }

    if (extractBtn) {
      extractBtn.style.display = count > 0 ? 'inline-flex' : 'none';
      extractBtn.disabled = count === 0;
    }

    if (toggleBtn) {
      toggleBtn.style.display = count > 0 ? 'inline-flex' : 'none';
    }

    if (deleteBtn) {
      deleteBtn.style.display = count > 0 ? 'inline-flex' : 'none';
    }
  }

  // ==========================================================================
  // 10. INTERACTIVE ACTIONS (Toggle, Delete, Bulk)
  // ==========================================================================

  // A. Toggle Active Status for a Single Product
  async function toggleProductStatus(id) {
    const product = state.products.find((p) => (p._id || p.id) === id);
    if (!product) return;

    const oldState = product.isActive !== false;
    const newState = !oldState;

    // Optimistic UI update
    product.isActive = newState;
    updateKPIs();
    updateTabCounts();
    applyFiltersAndRender();

    try {
      const res = await fetch(`${API_BASE}/admin/products/${encodeURIComponent(id)}/toggle-active`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAdminToken()}`,
        },
        body: JSON.stringify({ isActive: newState }),
      });

      if (!res.ok) {
        throw new Error('Failed to update status on server.');
      }

      const data = await res.json();
      showToast(data.message || `Product "${product.name}" is now ${newState ? 'Active' : 'Hidden'}.`, 'success');
    } catch (err) {
      // Rollback on failure
      product.isActive = oldState;
      updateKPIs();
      updateTabCounts();
      applyFiltersAndRender();
      showToast(err.message || 'Error updating product visibility.', 'error');
    }
  }

  // B. Delete Single Product
  async function deleteProduct(id, name) {
    const confirmed = await confirmModal({
      title: 'Delete Product',
      message: `Are you sure you want to permanently delete "${name}" from your catalog? This action cannot be undone.`,
      confirmText: 'Delete Product',
      isDanger: true,
    });

    if (!confirmed) return;

    try {
      const res = await fetch(`${API_BASE}/admin/products/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${getAdminToken()}` },
      });

      if (!res.ok) {
        throw new Error('Failed to delete product from server.');
      }

      state.products = state.products.filter((p) => (p._id || p.id) !== id);
      state.selectedIds.delete(id);

      updateKPIs();
      updateTabCounts();
      applyFiltersAndRender();
      showToast(`Product "${name}" deleted successfully.`, 'success');
    } catch (err) {
      showToast(err.message || 'Error deleting product.', 'error');
    }
  }

  // C. Bulk Toggle Visibility
  async function bulkToggleVisibility() {
    const ids = Array.from(state.selectedIds);
    if (ids.length === 0) return;

    // Determine target state based on the first selected item
    const first = state.products.find((p) => (p._id || p.id) === ids[0]);
    const targetState = first ? first.isActive === false : true;

    try {
      const res = await fetch(`${API_BASE}/admin/products/bulk-toggle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAdminToken()}`,
        },
        body: JSON.stringify({ ids, isActive: targetState }),
      });

      if (!res.ok) {
        // Fallback: loop PATCH if bulk endpoint not available
        await Promise.all(
          ids.map((id) =>
            fetch(`${API_BASE}/admin/products/${encodeURIComponent(id)}/toggle-active`, {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${getAdminToken()}`,
              },
              body: JSON.stringify({ isActive: targetState }),
            })
          )
        );
      }

      state.products.forEach((p) => {
        if (state.selectedIds.has(p._id || p.id)) {
          p.isActive = targetState;
        }
      });

      state.selectedIds.clear();
      updateKPIs();
      updateTabCounts();
      applyFiltersAndRender();
      showToast(`Updated visibility for ${ids.length} products to ${targetState ? 'Active' : 'Hidden'}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Error during bulk visibility update.', 'error');
    }
  }

  // D. Bulk Delete
  async function bulkDeleteProducts() {
    const ids = Array.from(state.selectedIds);
    if (ids.length === 0) return;

    const confirmed = await confirmModal({
      title: 'Bulk Delete Products',
      message: `Are you sure you want to permanently delete all ${ids.length} selected products? This action cannot be reversed.`,
      confirmText: `Delete ${ids.length} Products`,
      isDanger: true,
    });

    if (!confirmed) return;

    try {
      const res = await fetch(`${API_BASE}/admin/products/bulk-delete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAdminToken()}`,
        },
        body: JSON.stringify({ ids }),
      });

      if (!res.ok) {
        // Fallback: loop DELETE
        await Promise.all(
          ids.map((id) =>
            fetch(`${API_BASE}/admin/products/${encodeURIComponent(id)}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${getAdminToken()}` },
            })
          )
        );
      }

      state.products = state.products.filter((p) => !state.selectedIds.has(p._id || p.id));
      state.selectedIds.clear();

      updateKPIs();
      updateTabCounts();
      applyFiltersAndRender();
      showToast(`Successfully deleted ${ids.length} products.`, 'success');
    } catch (err) {
      showToast(err.message || 'Error during bulk deletion.', 'error');
    }
  }

  // D2. Bulk Extract CSV (Export Selected Products)
  async function bulkExtractCsv() {
    const ids = Array.from(state.selectedIds);
    if (ids.length === 0) return;

    const extractBtn = document.getElementById('btnBulkExtractCsv');
    const origHtml = extractBtn ? extractBtn.innerHTML : '';
    try {
      if (extractBtn) {
        extractBtn.disabled = true;
        extractBtn.style.opacity = '0.65';
      }

      const res = await fetch(`${API_BASE}/admin/products/export-csv`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAdminToken()}`,
        },
        body: JSON.stringify({ productIds: ids }),
      });

      if (!res.ok) {
        let errMsg = `Export failed (HTTP ${res.status})`;
        try {
          const errData = await res.json();
          errMsg = errData.error || errData.message || errMsg;
        } catch (_) {}
        throw new Error(errMsg);
      }

      const blob = await res.blob();
      const disposition = res.headers.get('content-disposition') || '';
      const fnMatch = disposition.match(/filename="?([^";]+)"?/i);
      const filename = (fnMatch && fnMatch[1]) || 'hype-selected-products-export.csv';

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      showToast(`Exported ${ids.length} product${ids.length === 1 ? '' : 's'} to CSV`, 'success');
    } catch (err) {
      console.error('[BULK EXTRACT CSV ERROR]:', err);
      showToast(err.message || 'Error exporting selected products to CSV.', 'error');
    } finally {
      if (extractBtn) {
        extractBtn.disabled = state.selectedIds.size === 0;
        extractBtn.style.opacity = '1';
        if (origHtml) extractBtn.innerHTML = origHtml;
      }
    }
  }

  // E. Reset All Filters
  function resetFilters() {
    state.filters.search = '';
    state.filters.category = 'all';
    state.filters.stockStatus = 'all';
    state.filters.sortBy = 'newest';
    state.filters.tab = 'all';
    state.pagination.currentPage = 1;

    // Reset Search Input
    const searchInput = document.getElementById('productSearchInput');
    if (searchInput) searchInput.value = '';

    // Reset Select Elements
    const catSelect = document.getElementById('filterCategory');
    const stockSelect = document.getElementById('filterStockStatus');
    const sortSelect = document.getElementById('filterSortBy');

    if (catSelect) {
      catSelect.value = 'all';
      if (window.refreshCustomSelect) window.refreshCustomSelect(catSelect);
    }
    if (stockSelect) {
      stockSelect.value = 'all';
      if (window.refreshCustomSelect) window.refreshCustomSelect(stockSelect);
    }
    if (sortSelect) {
      sortSelect.value = 'newest';
      if (window.refreshCustomSelect) window.refreshCustomSelect(sortSelect);
    }

    // Reset Active Tab button
    document.querySelectorAll('.catalog-tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === 'all');
    });

    applyFiltersAndRender();
    showToast('Filters reset to default.', 'success');
  }

  // ==========================================================================
  // 11. EVENT LISTENERS SETUP
  // ==========================================================================
  function wireEvents() {
    // 1. Search input with debounce
    const searchInput = document.getElementById('productSearchInput');
    if (searchInput) {
      let debounceTimer;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          state.filters.search = e.target.value;
          state.pagination.currentPage = 1;
          applyFiltersAndRender();
        }, 250);
      });
    }

    // 2. Category Filter change
    const catSelect = document.getElementById('filterCategory');
    if (catSelect) {
      catSelect.addEventListener('change', (e) => {
        state.filters.category = e.target.value;
        state.pagination.currentPage = 1;
        applyFiltersAndRender();
      });
    }

    // 3. Stock Status Filter change
    const stockSelect = document.getElementById('filterStockStatus');
    if (stockSelect) {
      stockSelect.addEventListener('change', (e) => {
        state.filters.stockStatus = e.target.value;
        state.pagination.currentPage = 1;
        applyFiltersAndRender();
      });
    }

    // 4. Sort By Filter change
    const sortSelect = document.getElementById('filterSortBy');
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        state.filters.sortBy = e.target.value;
        state.pagination.currentPage = 1;
        applyFiltersAndRender();
      });
    }

    // 5. Reset Filters button
    const resetBtn = document.getElementById('btnResetFilters');
    if (resetBtn) {
      resetBtn.addEventListener('click', resetFilters);
    }

    // 6. Status Tabs click delegation
    const tabsGroup = document.getElementById('statusTabsGroup');
    if (tabsGroup) {
      tabsGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('.catalog-tab-btn');
        if (!btn) return;
        const tab = btn.getAttribute('data-tab');
        if (!tab) return;

        tabsGroup.querySelectorAll('.catalog-tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');

        state.filters.tab = tab;
        state.pagination.currentPage = 1;
        applyFiltersAndRender();
      });
    }

    // 7. Select All Checkbox (Header)
    const thSelectAll = document.getElementById('thSelectAll');
    if (thSelectAll) {
      thSelectAll.addEventListener('change', (e) => {
        const isChecked = e.target.checked;
        const filtered = getFilteredProducts();
        const { pageSize, currentPage } = state.pagination;
        const startIdx = (currentPage - 1) * pageSize;
        const pageSlice = filtered.slice(startIdx, startIdx + pageSize);

        pageSlice.forEach((p) => {
          const id = p._id || p.id;
          if (isChecked) {
            state.selectedIds.add(id);
          } else {
            state.selectedIds.delete(id);
          }
        });

        applyFiltersAndRender();
      });
    }

    // 8. Table Click Delegation (Row checkbox, status toggle, delete)
    const tbody = document.getElementById('productsTableBody');
    if (tbody) {
      tbody.addEventListener('click', (e) => {
        // A. Status Toggle Pill
        const toggleBtn = e.target.closest('[data-action="toggle-status"]');
        if (toggleBtn) {
          e.preventDefault();
          const id = toggleBtn.getAttribute('data-id');
          if (id) toggleProductStatus(id);
          return;
        }

        // B. Delete Product Button
        const delBtn = e.target.closest('[data-action="delete"]');
        if (delBtn) {
          e.preventDefault();
          const id = delBtn.getAttribute('data-id');
          const name = delBtn.getAttribute('data-name') || 'this product';
          if (id) deleteProduct(id, name);
          return;
        }
      });

      tbody.addEventListener('change', (e) => {
        // C. Individual Row Checkbox Change
        if (e.target.classList.contains('row-select-checkbox')) {
          const id = e.target.getAttribute('data-id');
          if (!id) return;
          if (e.target.checked) {
            state.selectedIds.add(id);
          } else {
            state.selectedIds.delete(id);
          }
          updateBulkControlsUI();

          // Sync header select-all
          const thSelectAll = document.getElementById('thSelectAll');
          if (thSelectAll) {
            const filtered = getFilteredProducts();
            const { pageSize, currentPage } = state.pagination;
            const startIdx = (currentPage - 1) * pageSize;
            const pageSlice = filtered.slice(startIdx, startIdx + pageSize);
            thSelectAll.checked =
              pageSlice.length > 0 && pageSlice.every((p) => state.selectedIds.has(p._id || p.id));
          }
        }
      });
    }

    // 9. Bulk Actions Buttons
    const btnBulkExtract = document.getElementById('btnBulkExtractCsv');
    if (btnBulkExtract) {
      btnBulkExtract.addEventListener('click', bulkExtractCsv);
    }

    const btnBulkToggle = document.getElementById('btnBulkToggleVisibility');
    if (btnBulkToggle) {
      btnBulkToggle.addEventListener('click', bulkToggleVisibility);
    }

    const btnBulkDelete = document.getElementById('btnBulkDelete');
    if (btnBulkDelete) {
      btnBulkDelete.addEventListener('click', bulkDeleteProducts);
    }

    // 10. Pagination Navigation Buttons
    const prevBtn = document.getElementById('btnPrevPage');
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        if (state.pagination.currentPage > 1) {
          state.pagination.currentPage -= 1;
          applyFiltersAndRender();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }

    const nextBtn = document.getElementById('btnNextPage');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        const filtered = getFilteredProducts();
        const totalPages = Math.max(1, Math.ceil(filtered.length / state.pagination.pageSize));
        if (state.pagination.currentPage < totalPages) {
          state.pagination.currentPage += 1;
          applyFiltersAndRender();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  }

  // Loading & Error States
  function renderLoadingState() {
    const tbody = document.getElementById('productsTableBody');
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 48px; color: #94A3B8;">
            <div style="display:flex; align-items:center; justify-content:center; gap:10px;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3B82F6" stroke-width="2.5" class="spin-icon">
                <line x1="12" y1="2" x2="12" y2="6"></line>
                <line x1="12" y1="18" x2="12" y2="22"></line>
                <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
                <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
                <line x1="2" y1="12" x2="6" y2="12"></line>
                <line x1="18" y1="12" x2="22" y2="12"></line>
                <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
                <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
              </svg>
              <span>Synchronizing HYPE catalog products...</span>
            </div>
          </td>
        </tr>
      `;
    }
  }

  function renderErrorState(msg) {
    const tbody = document.getElementById('productsTableBody');
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 48px; color: #F87171;">
            <div style="display:flex; flex-direction:column; align-items:center; gap:10px;">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <span>${escapeHtml(msg)}</span>
              <button type="button" class="btn-glass" id="retryFetchBtn" style="margin-top:6px; font-size:12.5px;">
                Retry Catalog Sync
              </button>
            </div>
          </td>
        </tr>
      `;
      const btn = document.getElementById('retryFetchBtn');
      if (btn) btn.addEventListener('click', fetchProducts);
    }
  }

  // ==========================================================================
  // INITIALIZATION
  // ==========================================================================
  async function init() {
    wireEvents();
    const isAuthed = await checkAuth();
    if (!isAuthed) return;

    // Check flash toast from edit/add/delete product
    const flash = localStorage.getItem('hype_admin_flash_toast');
    if (flash) {
      localStorage.removeItem('hype_admin_flash_toast');
      showToast(flash, 'success');
    }

    await fetchCategories();
    await fetchProducts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
