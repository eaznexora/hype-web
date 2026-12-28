/**
 * HYPE E-Commerce - Dedicated Inventory & Stock Controller
 * Dedicated Page Controller: admin/inventory.html
 */
(() => {
  'use strict';

  const API_BASE =
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? 'http://localhost:5000/api'
      : ((typeof window !== 'undefined' && window.location && (window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/'))) ? '/hype/api' : '/api');

  const RAW_PLACEHOLDER_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="%23475569" stroke-width="1.5"><rect width="24" height="24" fill="%230F172A"/><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>';
  const DARK_PLACEHOLDER_URI = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(RAW_PLACEHOLDER_SVG)}`;

  const state = {
    filter: 'all',
    searchQuery: '',
    products: [],
    kpis: {
      totalSKUs: 0,
      optimalCount: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      hiddenCount: 0,
      outOfStockOrHiddenCount: 0,
    },
  };

  function getAdminToken() {
    return localStorage.getItem('hype_admin_token');
  }

  function getAuthHeaders() {
    const token = getAdminToken();
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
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

  function resolveProductImage(path) {
    if (!path || typeof path !== 'string') return DARK_PLACEHOLDER_URI;
    const p = path.trim();
    if (p.startsWith('data:') || p.startsWith('http://') || p.startsWith('https://')) return p;
    if (p.startsWith('/')) return '..' + p;
    return '../' + p;
  }

  function formatCurrency(amount) {
    const num = Number(amount) || 0;
    return '₹' + num.toLocaleString('en-IN');
  }

  function showToast(message, type = 'success') {
    const existing = document.getElementById('adminToast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'adminToast';
    toast.style.position = 'fixed';
    toast.style.bottom = '24px';
    toast.style.right = '24px';
    toast.style.background = 'rgba(15, 23, 42, 0.95)';
    toast.style.border =
      type === 'error'
        ? '1px solid rgba(239, 68, 68, 0.6)'
        : '1px solid rgba(59, 130, 246, 0.5)';
    toast.style.boxShadow =
      type === 'error'
        ? '0 10px 30px rgba(0, 0, 0, 0.5), 0 0 20px rgba(239, 68, 68, 0.3)'
        : '0 10px 30px rgba(0, 0, 0, 0.5), 0 0 20px rgba(37, 99, 235, 0.3)';
    toast.style.color = '#FFFFFF';
    toast.style.padding = '12px 20px';
    toast.style.borderRadius = '12px';
    toast.style.fontSize = '13.5px';
    toast.style.fontWeight = '600';
    toast.style.zIndex = '999999';
    toast.style.display = 'flex';
    toast.style.alignItems = 'center';
    toast.style.gap = '10px';
    toast.style.backdropFilter = 'blur(12px)';
    toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';

    const iconSvg =
      type === 'error'
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`
        : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

    toast.innerHTML = `${iconSvg}<span>${escapeHtml(message)}</span>`;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 350);
    }, 3200);
  }

  /**
   * Main Fetch: loads inventory data & KPI summaries from /api/admin/inventory
   */
  async function fetchInventory() {
    const token = getAdminToken();
    if (!token) {
      window.location.replace('login.html');
      return;
    }

    try {
      const params = new URLSearchParams();
      if (state.filter && state.filter !== 'all') {
        params.set('status', state.filter);
      }
      if (state.searchQuery && state.searchQuery.trim()) {
        params.set('search', state.searchQuery.trim());
      }

      const res = await fetch(`${API_BASE}/admin/inventory?${params.toString()}`, {
        headers: getAuthHeaders(),
      });

      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('hype_admin_token');
        localStorage.removeItem('hype_admin_user');
        window.location.replace('login.html');
        return;
      }

      const data = await res.json();
      if (data.success) {
        state.products = Array.isArray(data.products) ? data.products : [];
        if (data.kpis) {
          state.kpis = data.kpis;
        }
        renderKPIs();
        renderInventoryTable();

        // Synchronize sidebar badge
        if (window.AdminSidebar && typeof window.AdminSidebar.fetchBadges === 'function') {
          window.AdminSidebar.fetchBadges();
        }
      } else {
        showToast(data.message || 'Error fetching inventory.', 'error');
      }
    } catch (err) {
      console.error('[Inventory Fetch Error]:', err);
      showToast('Network error loading inventory.', 'error');
    }
  }

  /**
   * Render KPI Summary Cards
   */
  function renderKPIs() {
    const kpiTotal = document.getElementById('kpiTotalSKUs');
    const kpiOptimal = document.getElementById('kpiOptimalStock');
    const kpiLow = document.getElementById('kpiLowStock');
    const kpiOutOfStock = document.getElementById('kpiOutOfStockOrHidden');

    if (kpiTotal) kpiTotal.textContent = String(state.kpis.totalSKUs || 0);
    if (kpiOptimal) kpiOptimal.textContent = String(state.kpis.optimalCount || 0);
    if (kpiLow) kpiLow.textContent = String(state.kpis.lowStockCount || 0);
    if (kpiOutOfStock) kpiOutOfStock.textContent = String(state.kpis.outOfStockOrHiddenCount || 0);
  }

  /**
   * Render Responsive Inventory Table
   */
  function renderInventoryTable() {
    const tbody = document.getElementById('inventoryTbody');
    const emptyState = document.getElementById('inventoryEmptyState');
    const emptyMsg = document.getElementById('inventoryEmptyMessage');

    if (!tbody) return;

    if (!state.products || state.products.length === 0) {
      tbody.innerHTML = '';
      if (emptyState) {
        emptyState.style.display = 'block';
        if (emptyMsg) {
          emptyMsg.textContent = state.searchQuery
            ? `No products matching "${state.searchQuery}".`
            : `There are currently no products in the "${state.filter}" category.`;
        }
      }
      return;
    }

    if (emptyState) emptyState.style.display = 'none';

    tbody.innerHTML = state.products
      .map((product) => {
        const prodId = product._id;
        const name = product.name || 'Untitled SKU';
        const slug = product.slug || '';
        const price = product.price || 0;
        const stock = Number(product.stock) || 0;
        const isVisible = product.isActive !== false && product.isVisible !== false;

        const categoryName = product.category?.name || 'Uncategorized';
        const firstImg = Array.isArray(product.images) && product.images.length > 0 ? product.images[0] : '';
        const imgSrc = resolveProductImage(firstImg);

        // Stock Health Badge
        let healthBadgeHtml = '';
        if (stock === 0) {
          healthBadgeHtml = `<span class="stock-badge stock-out"><span class="stock-dot"></span>Out of Stock</span>`;
        } else if (stock <= 10) {
          healthBadgeHtml = `<span class="stock-badge stock-low"><span class="stock-dot"></span>Low Stock</span>`;
        } else {
          healthBadgeHtml = `<span class="stock-badge stock-optimal"><span class="stock-dot"></span>Optimal</span>`;
        }

        // Storefront Status Pill
        const storefrontStatusHtml = isVisible
          ? `<span class="status-live-pill"><span style="width:5px; height:5px; border-radius:50%; background:#38BDF8;"></span>Live</span>`
          : `<span class="status-hidden-pill"><span style="width:5px; height:5px; border-radius:50%; background:#F87171;"></span>Hidden</span>`;

        // Toggle Action Button
        const toggleBtnHtml = isVisible
          ? `<button class="btn-icon" title="Hide from Storefront" onclick="window.InventoryAdmin.toggleVisibility('${prodId}', false, '${escapeHtml(name)}')" style="padding: 6px; border-radius: 8px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: #94A3B8; cursor: pointer;">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                <line x1="1" y1="1" x2="23" y2="23"></line>
              </svg>
            </button>`
          : `<button class="btn-icon" title="Show on Storefront" onclick="window.InventoryAdmin.toggleVisibility('${prodId}', true, '${escapeHtml(name)}')" style="padding: 6px; border-radius: 8px; background: rgba(34, 197, 94, 0.12); border: 1px solid rgba(34, 197, 94, 0.3); color: #4ADE80; cursor: pointer;">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
            </button>`;

        return `
          <tr data-product-id="${prodId}">
            <!-- 1. Product Thumbnail & Title -->
            <td>
              <div style="display: flex; align-items: center; gap: 12px;">
                <img src="${escapeHtml(imgSrc)}" class="sku-thumb" alt="${escapeHtml(name)}" onerror="this.src='${DARK_PLACEHOLDER_URI}'">
                <div>
                  <div style="font-weight: 600; color: #F8FAFC; font-size: 13.5px;">${escapeHtml(name)}</div>
                  <div style="font-size: 12px; color: #94A3B8; margin-top: 2px;">${formatCurrency(price)}</div>
                </div>
              </div>
            </td>

            <!-- 2. Category & Slug -->
            <td>
              <div>
                <span style="font-size: 11px; padding: 2px 8px; border-radius: 4px; background: rgba(255, 255, 255, 0.06); color: #CBD5E1; font-weight: 500;">
                  ${escapeHtml(categoryName)}
                </span>
                <div style="font-size: 11.5px; color: #64748B; font-family: 'JetBrains Mono', monospace; margin-top: 4px;">
                  /${escapeHtml(slug)}
                </div>
              </div>
            </td>

            <!-- 3. Stock Health Badge -->
            <td id="stockHealth-${prodId}">
              ${healthBadgeHtml}
            </td>

            <!-- 4. Direct Editable Stock Input -->
            <td>
              <div class="stock-input-group">
                <input 
                  type="number" 
                  min="0" 
                  class="stock-number-input" 
                  id="stockInput-${prodId}" 
                  value="${stock}" 
                  aria-label="Stock quantity for ${escapeHtml(name)}"
                  onkeydown="if(event.key==='Enter') window.InventoryAdmin.updateStock('${prodId}', this.value, this)"
                >
                <button 
                  class="stock-update-btn" 
                  id="stockBtn-${prodId}" 
                  title="Save Stock Quantity" 
                  onclick="window.InventoryAdmin.updateStock('${prodId}', document.getElementById('stockInput-${prodId}').value, this)"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </button>
              </div>
            </td>

            <!-- 5. Storefront Status -->
            <td id="storefrontStatus-${prodId}">
              ${storefrontStatusHtml}
            </td>

            <!-- 6. Actions (Hide/Unhide + Quick Edit) -->
            <td style="text-align: right;">
              <div style="display: inline-flex; align-items: center; gap: 8px;">
                <span id="toggleBtnContainer-${prodId}">
                  ${toggleBtnHtml}
                </span>
                <a href="products.html" class="btn-icon" title="Edit Catalog Product" style="padding: 6px; border-radius: 8px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: #94A3B8; text-decoration: none; display: inline-flex; align-items: center; justify-content: center;">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                  </svg>
                </a>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  /**
   * Direct Stock Quantity Updater (PATCH /api/admin/products/:id/stock)
   */
  async function updateStock(productId, rawQty, triggerElement) {
    const newQty = Math.max(0, parseInt(rawQty, 10) || 0);

    const btn = document.getElementById(`stockBtn-${productId}`);
    if (btn) {
      btn.disabled = true;
      btn.style.opacity = '0.6';
    }

    try {
      const res = await fetch(`${API_BASE}/admin/products/${productId}/stock`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ stock: newQty }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Stock updated to ${newQty}.`);

        // Flash update button in green
        if (btn) {
          btn.classList.add('success');
          setTimeout(() => btn.classList.remove('success'), 1200);
        }

        // Update local object
        const prod = state.products.find((p) => p._id === productId);
        if (prod) {
          prod.stock = newQty;
        }

        // Refresh live badges and KPIs
        const healthTd = document.getElementById(`stockHealth-${productId}`);
        if (healthTd) {
          if (newQty === 0) {
            healthTd.innerHTML = `<span class="stock-badge stock-out"><span class="stock-dot"></span>Out of Stock</span>`;
          } else if (newQty <= 10) {
            healthTd.innerHTML = `<span class="stock-badge stock-low"><span class="stock-dot"></span>Low Stock</span>`;
          } else {
            healthTd.innerHTML = `<span class="stock-badge stock-optimal"><span class="stock-dot"></span>Optimal</span>`;
          }
        }

        // Refresh KPI counts in background
        fetchInventory();
      } else {
        showToast(data.message || data.error || 'Failed to update stock.', 'error');
        fetchInventory();
      }
    } catch (err) {
      console.error('[Update Stock Error]:', err);
      showToast('Error updating stock.', 'error');
      fetchInventory();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.style.opacity = '1';
      }
    }
  }

  /**
   * Hide / Unhide Toggle (PATCH /api/admin/products/:id/visibility)
   */
  async function toggleVisibility(productId, targetState, productName) {
    if (!targetState) {
      const confirmFn =
        window.hypeConfirm ||
        (async (opts) => window.confirm(opts.message || 'Hide this product?'));

      const confirmed = await confirmFn({
        title: 'Hide from Storefront',
        message: `Are you sure you want to hide "${productName}" from the storefront? Customers will no longer be able to view or purchase this product.`,
        confirmText: 'Hide Product',
        isDanger: true,
      });

      if (!confirmed) return;
    }

    try {
      const res = await fetch(`${API_BASE}/admin/products/${productId}/visibility`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ isVisible: targetState, isActive: targetState }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Product is now ${targetState ? 'Visible' : 'Hidden'}.`);

        // Update local object
        const prod = state.products.find((p) => p._id === productId);
        if (prod) {
          prod.isActive = targetState;
          prod.isVisible = targetState;
        }

        // Refresh table & KPIs
        await fetchInventory();
      } else {
        showToast(data.message || data.error || 'Failed to update visibility.', 'error');
      }
    } catch (err) {
      console.error('[Toggle Visibility Error]:', err);
      showToast('Error updating product visibility.', 'error');
    }
  }

  /**
   * Wire Event Listeners
   */
  function wireEvents() {
    // Topbar Refresh Button
    const refreshBtn = document.getElementById('inventoryRefreshBtnTop');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        refreshBtn.classList.add('loading');
        await fetchInventory();
        refreshBtn.classList.remove('loading');
        showToast('Inventory refreshed.');
      });
    }

    // Filter Pills
    const filterPills = document.querySelectorAll('#inventoryFilterPills [data-inventory-filter]');
    filterPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        filterPills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.filter = pill.getAttribute('data-inventory-filter') || 'all';
        fetchInventory();
      });
    });

    // Real-Time Search with Debounce
    const searchInput = document.getElementById('inventorySearchInput');
    if (searchInput) {
      let debounceTimer;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          state.searchQuery = e.target.value.toLowerCase().trim();
          fetchInventory();
        }, 280);
      });
    }

    // Display admin user info if stored
    try {
      const stored = localStorage.getItem('hype_admin_user');
      if (stored) {
        const adminObj = JSON.parse(stored);
        const nameEl = document.getElementById('adminUserDisplayName');
        if (nameEl && (adminObj.name || adminObj.email)) {
          nameEl.textContent = adminObj.name || adminObj.email;
        }
      }
    } catch (_) {}
  }

  // Expose global methods
  window.InventoryAdmin = {
    fetchInventory,
    updateStock,
    toggleVisibility,
    refresh: fetchInventory,
  };

  // Mount on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      wireEvents();
      fetchInventory();
    });
  } else {
    wireEvents();
    fetchInventory();
  }
})();
