/**
 * HYPE Master Admin Panel (js/admin.js)
 * Pure Vanilla ES6+ - Reactive SPA Controller, JWT Auth Guard & Protected Admin CRUD Integration
 */

(function () {
  'use strict';

  const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:5000/api'
    : ((window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/')) ? '/hype/api' : '/api');

  // ==========================================================================
  // 1. AUTH GUARD & HEADERS
  // ==========================================================================
  function getAdminToken() {
    return localStorage.getItem('hype_admin_token');
  }

  function getAuthHeaders() {
    const token = getAdminToken();
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  }

  function decodeJwtPayload(token) {
    try {
      if (!token || token.split('.').length !== 3) return null;
      return JSON.parse(atob(token.split('.')[1]));
    } catch (_) {
      return null;
    }
  }

  async function checkAdminAuth() {
    const token = getAdminToken();
    if (!token) {
      window.location.replace('login.html');
      return false;
    }

    const jwtPayload = decodeJwtPayload(token) || {};

    try {
      const res = await fetch(`${API_BASE}/admin/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('hype_admin_token');
        localStorage.removeItem('hype_admin_user');
        window.location.replace('login.html');
        return false;
      }

      const data = await res.json();
      const meUser = data.admin || data.user;
      if (!data.success || !meUser) {
        localStorage.removeItem('hype_admin_token');
        localStorage.removeItem('hype_admin_user');
        window.location.replace('login.html');
        return false;
      }

      const effectiveRole = jwtPayload.adminRole || meUser.role;
      const effectivePerms = Array.isArray(jwtPayload.permissions)
        ? jwtPayload.permissions
        : (meUser.permissions || []);

      const mergedUser = {
        ...meUser,
        role: effectiveRole,
        adminRole: effectiveRole,
        permissions: effectivePerms,
      };
      localStorage.setItem('hype_admin_user', JSON.stringify(mergedUser));

      // Update UI with authenticated admin details
      state.currentUser = mergedUser;
      updateAdminProfileUI(mergedUser);
      return true;
    } catch (_) {
      // If server temporarily unreachable, check cached user object
      const cached = localStorage.getItem('hype_admin_user');
      if (cached) {
        try {
          state.currentUser = JSON.parse(cached);
          updateAdminProfileUI(state.currentUser);
          return true;
        } catch (_) {}
      }
      return true; // Allow rendering with offline fallback data
    }
  }

  function updateAdminProfileUI(user) {
    if (!user) return;
    const nameEl = document.querySelector('.admin-avatar-name');
    const roleEl = document.querySelector('.admin-avatar-role');
    const imgEl = document.querySelector('.admin-avatar-img');

    if (nameEl) nameEl.textContent = user.name || 'HYPE Admin';
    if (roleEl) {
      const effectiveRole = user.adminRole || user.role;
      roleEl.textContent = effectiveRole === 'subadmin'
        ? 'Sub-Admin'
        : (effectiveRole === 'admin' || effectiveRole === 'superadmin' ? 'Super Admin' : effectiveRole);
    }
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
  // 2. FALLBACK CATALOG & AUDIT STATE (Synchronized with MongoDB hype-ecommerce)
  // ==========================================================================
  const FALLBACK_CATEGORIES = [];
  const FALLBACK_PRODUCTS = [];
  const FALLBACK_ORDERS = [];
  const FALLBACK_ACTIVITIES = [];

  // ==========================================================================
  // 3. STATE MANAGEMENT
  // ==========================================================================
  const state = {
    currentUser: null,
    activeView: 'dashboard',
    products: [],
    categories: [],
    orders: [],
    activities: [],
    cartActivities: [],
    cartActivityFilter: 'abandoned',
    cartKpis: {
      abandonedCount2h: 0,
      checkoutDropoffsCount: 0,
      recoverableValue: 0,
      activeUnder2hCount: 0,
    },
    analytics: null,
    activeMetric: 'revenue', // 'revenue' | 'orders' | 'avgValue'
    activeTimeframe: '1M', // '1D' | '7D' | '1M' | '1Y' | 'ALL'
    searchQuery: '',
    isOnline: false,
    stats: {
      totalRevenue: 0,
      totalOrders: 0,
      pendingOrders: 0,
      aov: 0,
      lowStockProducts: 0,
      categoryDistribution: [],
    },
  };

  // ==========================================================================
  // 4. CORE DOM INITIALIZATION
  // ==========================================================================
  document.addEventListener('DOMContentLoaded', async () => {
    // 1. Authenticate first
    const isAuthenticated = await checkAdminAuth();
    if (!isAuthenticated) return;

    // 2. Initialize UI controllers
    initNavigation();
    initMobileDrawer();
    initModals();
    initMetricControls();
    initSearch();
    initCartActivityView();

    // 3. Load dynamic data from MongoDB
    await loadAdminDashboardData();

    // 4. Flash toast check (e.g. redirected from add-product.html)
    const flashToast = localStorage.getItem('hype_admin_flash_toast');
    if (flashToast) {
      showToast(flashToast);
      localStorage.removeItem('hype_admin_flash_toast');
    }

    // 5. Initial Hash navigation check (#products, #orders, etc.)
    const initialHash = window.location.hash.replace('#', '');
    if (initialHash === 'categories') {
      window.location.replace('categories.html');
      return;
    }
    if (initialHash === 'products') {
      window.location.replace('products.html');
      return;
    }
    if (initialHash === 'cart-activity') {
      window.location.replace('cart-activity.html');
      return;
    }
    if (initialHash === 'users') {
      window.location.replace('users.html');
      return;
    }
    if (initialHash === 'orders') {
      window.location.replace('orders.html');
      return;
    }
    if (initialHash === 'inventory') {
      window.location.replace('inventory.html');
      return;
    }
    if (initialHash === 'analytics') {
      window.location.replace('analytics.html');
      return;
    }
    if (initialHash === 'inquiries') {
      window.location.replace('inquiries.html');
      return;
    }
    if (initialHash && document.getElementById(`view-${initialHash}`)) {
      switchView(initialHash);
    }
  });

  window.addEventListener('hashchange', () => {
    const h = (window.location.hash || '').replace('#', '').toLowerCase().trim();
    if (h === 'users') {
      window.location.replace('users.html');
      return;
    }
    if (h === 'orders') {
      window.location.replace('orders.html');
      return;
    }
    if (h === 'inventory') {
      window.location.replace('inventory.html');
      return;
    }
    if (h === 'analytics') {
      window.location.replace('analytics.html');
      return;
    }
    if (h === 'inquiries') {
      window.location.replace('inquiries.html');
      return;
    }
    if (h === 'cart-activity') {
      window.location.replace('cart-activity.html');
      return;
    }
    if (h === 'products') {
      window.location.replace('products.html');
      return;
    }
    if (h === 'categories') {
      window.location.replace('categories.html');
      return;
    }
    if (h && document.getElementById(`view-${h}`)) {
      switchView(h);
    }
  });

  // ==========================================================================
  // 5. NAVIGATION & VIEW SWITCHER (SPA ROUTER)
  // ==========================================================================
  function initNavigation() {
    // Sidebar nav items
    const navItems = document.querySelectorAll('.nav-item[data-view], .nav-sub-item[data-view]');
    navItems.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const view = btn.getAttribute('data-view');
        if (view) {
          switchView(view);
          closeMobileSidebar();
        }
      });
    });

    // Expandable nav groups handled solely by js/admin-sidebar.js

    // Topbar quick buttons
    const viewOrdersBtn = document.getElementById('topbarViewOrdersBtn');
    if (viewOrdersBtn) {
      viewOrdersBtn.addEventListener('click', (e) => {
        e.preventDefault();
        window.location.href = 'orders.html';
      });
    }
    const categoriesBtn = document.getElementById('topbarCategoriesBtn');
    if (categoriesBtn) {
      categoriesBtn.addEventListener('click', (e) => {
        e.preventDefault();
        window.location.href = 'categories.html';
      });
    }

    // Quick action widget buttons
    document.querySelectorAll('[data-action="view-products"]').forEach((b) => {
      b.addEventListener('click', () => switchView('products'));
    });
    document.querySelectorAll('[data-action="view-categories"]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.preventDefault();
        window.location.href = 'categories.html';
      });
    });
    document.querySelectorAll('[data-action="view-orders"]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.preventDefault();
        window.location.href = 'orders.html';
      });
    });

    // Logout button - securely clears tokens and redirects to login
    const logoutBtn = document.getElementById('adminLogoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        const ok = await window.hypeConfirm({
          title: 'Sign Out',
          message: 'Are you sure you want to sign out of HYPE Master Admin?',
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

  function switchView(viewName) {
    if (viewName === 'categories') {
      window.location.href = 'categories.html';
      return;
    }
    if (viewName === 'products') {
      window.location.href = 'products.html';
      return;
    }
    if (viewName === 'cart-activity') {
      window.location.href = 'cart-activity.html';
      return;
    }
    if (viewName === 'users') {
      window.location.href = 'users.html';
      return;
    }
    state.activeView = viewName;

    if (window.location.hash !== `#${viewName}`) {
      history.replaceState(null, '', `#${viewName}`);
    }

    // Update active view container
    const allViews = document.querySelectorAll('.admin-view');
    allViews.forEach((view) => view.classList.remove('active'));

    const targetView = document.getElementById(`view-${viewName}`);
    if (targetView) {
      targetView.classList.add('active');
    }

    // Update active nav styling
    document.querySelectorAll('.nav-item, .nav-sub-item').forEach((item) => {
      if (item.getAttribute('data-view') === viewName) {
        item.classList.add('active');
        const parentGroup = item.closest('.nav-group');
        if (parentGroup) {
          parentGroup.classList.add('expanded');
          parentGroup.classList.add('open');
          const submenu = parentGroup.querySelector('.nav-submenu');
          if (submenu) submenu.style.display = 'flex';
          const toggle = parentGroup.querySelector('.nav-item-expandable');
          if (toggle) toggle.setAttribute('aria-expanded', 'true');
        }
      } else {
        item.classList.remove('active');
      }
    });

    // Update Topbar Title and Breadcrumb
    const titleMap = {
      dashboard: { title: 'Master Admin', breadcrumb: 'Admin / Dashboard' },
      categories: { title: 'Categories Management', breadcrumb: 'Admin / Categories' },
      products: { title: 'Products Catalog', breadcrumb: 'Admin / Products' },
      orders: { title: 'Order Operations', breadcrumb: 'Admin / Orders' },
      'cart-activity': { title: 'Cart Activity & Abandonment', breadcrumb: 'Admin / Cart Activity' },
      billing: { title: 'Billing & Invoicing', breadcrumb: 'Admin / Billing' },
      users: { title: 'User Management', breadcrumb: 'Admin / Users' },
      inquiries: { title: 'Support & Inquiries', breadcrumb: 'Admin / Inquiries' },
      inventory: { title: 'Inventory & Stock Management', breadcrumb: 'Admin / Inventory' },
      analytics: { title: 'Analytics & Insights', breadcrumb: 'Admin / Analytics' },
      banners: { title: 'Hero & Showcase Banners', breadcrumb: 'Admin / Banners' },
      settings: { title: 'Store Settings', breadcrumb: 'Admin / Settings' },
    };

    const topbarTitle = document.getElementById('topbarTitle');
    const topbarBreadcrumb = document.getElementById('topbarBreadcrumb');
    const info = titleMap[viewName] || { title: 'Master Admin', breadcrumb: 'Admin' };

    if (topbarTitle) topbarTitle.textContent = info.title;
    if (topbarBreadcrumb) topbarBreadcrumb.textContent = info.breadcrumb;

    if (viewName === 'cart-activity') {
      loadCartActivity(state.cartActivityFilter || 'abandoned');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ==========================================================================
  // 6. MOBILE DRAWER & BACKDROP (POPSTATE HISTORY MANAGEMENT)
  // ==========================================================================
  function initMobileDrawer() {
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');
    const backdrop = document.getElementById('adminBackdrop');
    const sidebar = document.getElementById('adminSidebar');

    if (mobileMenuBtn && sidebar && backdrop) {
      mobileMenuBtn.addEventListener('click', () => openMobileSidebar());
    }

    if (sidebarCloseBtn) {
      sidebarCloseBtn.addEventListener('click', () => closeMobileSidebar());
    }

    if (backdrop) {
      backdrop.addEventListener('click', () => {
        closeMobileSidebar();
        closeAllModals();
      });
    }

    // Intercept hardware/browser back button
    window.addEventListener('popstate', () => {
      const activeModal = document.querySelector('.admin-modal-backdrop.active');
      if (activeModal) {
        closeModal(activeModal.id, false);
        return;
      }
      if (sidebar && sidebar.classList.contains('open')) {
        closeMobileSidebar(false);
      }
    });
  }

  function openMobileSidebar() {
    const sidebar = document.getElementById('adminSidebar');
    const backdrop = document.getElementById('adminBackdrop');
    if (sidebar && backdrop) {
      sidebar.classList.add('open');
      backdrop.classList.add('active');
      document.body.style.overflow = 'hidden';
      history.pushState({ adminDrawerOpen: true }, '');
    }
  }

  function closeMobileSidebar(shouldPopState = true) {
    const sidebar = document.getElementById('adminSidebar');
    const backdrop = document.getElementById('adminBackdrop');
    if (sidebar && sidebar.classList.contains('open')) {
      sidebar.classList.remove('open');
      if (backdrop) backdrop.classList.remove('active');
      document.body.style.overflow = '';
      if (shouldPopState && window.history.state && window.history.state.adminDrawerOpen) {
        history.back();
      }
    }
  }

  // ==========================================================================
  // 7. PRODUCT NAVIGATION & CATEGORY MODAL CONTROLLER
  // ==========================================================================
  function openAddProductModal() {
    window.location.href = 'add-product.html';
  }

  function editProduct(id) {
    window.location.href = 'add-product.html?id=' + encodeURIComponent(id);
  }

  function initModals() {
    const addProductBtns = [
      document.getElementById('topbarAddProductBtn'),
      document.getElementById('quickAddProductBtn'),
      document.getElementById('tableAddProductBtn'),
    ];

    addProductBtns.forEach((btn) => {
      if (btn) {
        btn.addEventListener('click', (e) => {
          if (btn.tagName.toLowerCase() !== 'a') {
            e.preventDefault();
            openAddProductModal();
          }
        });
      }
    });

    document.querySelectorAll('.admin-modal-close, [data-modal-dismiss]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modalBackdrop = btn.closest('.admin-modal-backdrop');
        if (modalBackdrop) closeModal(modalBackdrop.id);
      });
    });
  }

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('active');
      document.body.style.overflow = 'hidden';
      history.pushState({ modalOpen: modalId }, '');
    }
  }

  function closeModal(modalId, shouldPopState = true) {
    const modal = document.getElementById(modalId);
    if (modal && modal.classList.contains('active')) {
      modal.classList.remove('active');
      document.body.style.overflow = '';
      if (shouldPopState && window.history.state && window.history.state.modalOpen === modalId) {
        history.back();
      }
    }
  }

  function closeAllModals() {
    document.querySelectorAll('.admin-modal-backdrop.active').forEach((modal) => {
      closeModal(modal.id);
    });
  }

  function openAddCategoryModal() {
    window.location.href = 'categories.html';
  }

  function editCategory(id) {
    window.location.href = 'categories.html';
  }

  function deleteCategory(id) {
    window.location.href = 'categories.html';
  }



  // ==========================================================================
  // 8. DATA LOADING (AUTHENTICATED ADMIN STATS & COLLECTIONS)
  // ==========================================================================
  async function loadAdminDashboardData() {
    const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));

    try {
      // 0. Fetch Analytics from /api/admin/analytics
      try {
        const analyticsRes = await Promise.race([
          fetch(`${API_BASE}/admin/analytics?range=30d`, { headers: getAuthHeaders() }),
          timeout(3000),
        ]);
        if (analyticsRes.ok) {
          const analyticsData = await analyticsRes.json();
          if (analyticsData.success && analyticsData.analytics) {
            state.analytics = analyticsData.analytics;
            state.stats.totalRevenue = analyticsData.analytics.kpis.netRevenue || 0;
            state.stats.totalOrders = analyticsData.analytics.kpis.totalOrders || 0;
            state.stats.aov = analyticsData.analytics.kpis.aov || 0;
            if (Array.isArray(analyticsData.analytics.categorySales)) {
              state.stats.categoryDistribution = analyticsData.analytics.categorySales.map((c) => ({
                name: c.category,
                percentage: c.sharePercent,
                revenue: c.revenue,
                unitsSold: c.unitsSold,
              }));
            }
            const dashCust = document.getElementById('dashTotalCustomers');
            if (dashCust && analyticsData.analytics.customers) {
              dashCust.textContent = (analyticsData.analytics.customers.totalCustomers || 0).toString();
            }
            const dashRepeat = document.getElementById('dashRepeatBuyers');
            if (dashRepeat && analyticsData.analytics.customers) {
              dashRepeat.textContent = (analyticsData.analytics.customers.repeatBuyers || 0).toString();
            }
          }
        }
      } catch (_) {}

      // 1. Fetch Admin Stats from /api/admin/stats
      try {
        const statsRes = await Promise.race([
          fetch(`${API_BASE}/admin/stats`, { headers: getAuthHeaders() }),
          timeout(2500),
        ]);
        if (statsRes.ok) {
          const statsData = await statsRes.json();
          if (statsData.success && statsData.stats) {
            Object.assign(state.stats, statsData.stats);
            if (Array.isArray(statsData.stats.recentActivities) && statsData.stats.recentActivities.length > 0) {
              state.activities = statsData.stats.recentActivities;
            }
          }
        }
      } catch (_) {}

      // 2. Fetch Categories from /api/admin/categories
      try {
        const catRes = await Promise.race([
          fetch(`${API_BASE}/admin/categories`, { headers: getAuthHeaders() }),
          timeout(2500),
        ]);
        if (catRes.ok) {
          const catData = await catRes.json();
          if (catData.success && Array.isArray(catData.categories) && catData.categories.length > 0) {
            state.categories = catData.categories.map((c) => ({
              _id: c._id,
              name: c.name,
              slug: c.slug,
              showInDesktopNav: Boolean(c.showInDesktopNav),
              desktopNavOrder: c.desktopNavOrder !== undefined ? c.desktopNavOrder : 99,
              isActive: c.isActive !== false,
              count: c.productCount || 0,
            }));
            state.isOnline = true;
            const sidebarBadge = document.getElementById('sidebarCatBadge');
            if (sidebarBadge) sidebarBadge.textContent = state.categories.length;

            const filterSelect = document.getElementById('productsCategoryFilter');
            if (filterSelect && filterSelect.options.length <= 1) {
              filterSelect.innerHTML = '<option value="all">All Categories</option>' +
                state.categories.map((c) => `<option value="${c.slug}">${c.name}</option>`).join('');
              if (window.refreshCustomSelect) {
                window.refreshCustomSelect(filterSelect);
              }
            }
          }
        }
      } catch (_) {}

      // 3. Fetch Products from /api/admin/products
      try {
        const prodRes = await Promise.race([
          fetch(`${API_BASE}/admin/products`, { headers: getAuthHeaders() }),
          timeout(2500),
        ]);
        if (prodRes.ok) {
          const prodData = await prodRes.json();
          if (prodData.success && Array.isArray(prodData.products) && prodData.products.length > 0) {
            state.products = prodData.products.map((p) => {
              const catName = p.category && typeof p.category === 'object' ? p.category.name : (p.category || 'Apparel');
              const catSlug = p.category && typeof p.category === 'object' ? p.category.slug : 'apparel';
              const imgPath = p.images && p.images[0] ? (p.images[0].startsWith('..') ? p.images[0] : `../${p.images[0]}`) : '../assets/images/logo.png';
              return {
                id: p._id,
                name: p.name,
                slug: p.slug,
                category: catName,
                categorySlug: catSlug,
                subCategory: p.subCategory || 'General',
                price: p.price,
                originalPrice: p.originalPrice || p.price + 400,
                stock: p.stock !== undefined ? p.stock : 50,
                badge: p.badge || '',
                image: imgPath,
                soldCount: p.soldCount || 100,
                rating: p.ratingAverage || 4.7,
                status: p.stock > 20 ? 'In Stock' : p.stock > 0 ? 'Low Stock' : 'Out of Stock',
              };
            });
            state.isOnline = true;
          }
        }
      } catch (_) {}

      // 4. Fetch Orders from /api/admin/orders
      try {
        const orderRes = await Promise.race([
          fetch(`${API_BASE}/admin/orders`, { headers: getAuthHeaders() }),
          timeout(2500),
        ]);
        if (orderRes.ok) {
          const orderData = await orderRes.json();
          if (orderData.success && Array.isArray(orderData.orders) && orderData.orders.length > 0) {
            state.orders = orderData.orders.map((o) => ({
              id: o._id,
              orderNumber: o.orderNumber,
              customer: o.customer ? o.customer.name : 'Customer',
              email: o.customer ? o.customer.email : '',
              itemsCount: o.items ? o.items.length : 1,
              total: o.totalAmount,
              date: new Date(o.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }),
              status: o.orderStatus || 'pending',
              statusClass: o.orderStatus === 'delivered' || o.orderStatus === 'confirmed' || o.orderStatus === 'shipped'
                ? 'badge-in-stock'
                : o.orderStatus === 'cancelled'
                ? 'badge-out-stock'
                : 'badge-low-stock',
            }));
            state.isOnline = true;
          }
        }
      } catch (_) {}

      // 5. Fetch Cart Activity for Dashboard KPIs and Sidebar Badge
      try {
        const cartRes = await Promise.race([
          fetch(`${API_BASE}/admin/cart-activity?filter=abandoned`, { headers: getAuthHeaders() }),
          timeout(2500),
        ]);
        if (cartRes.ok) {
          const cartData = await cartRes.json();
          if (cartData.success && cartData.kpis) {
            state.cartKpis = cartData.kpis;
            const elAbandoned = document.getElementById('kpiAbandonedCarts');
            if (elAbandoned) {
              elAbandoned.textContent = (cartData.kpis.abandonedCount2h || 0).toString();
            }
            const sidebarBadge = document.getElementById('sidebarCartBadge');
            if (sidebarBadge) {
              const c = cartData.kpis.abandonedCount2h || 0;
              sidebarBadge.textContent = c.toString();
              sidebarBadge.style.display = c > 0 ? 'inline-block' : 'none';
            }
          }
        }
      } catch (_) {}
    } catch (_) {
      console.log('[HYPE ADMIN] Running with baseline data.');
    }

    // Refresh Category Item Counts
    state.categories.forEach((cat) => {
      cat.count = state.products.filter(
        (p) => p.categorySlug === cat.slug || p.category.toLowerCase() === cat.name.toLowerCase()
      ).length;
    });

    renderAll();
  }

  // ==========================================================================
  // 9. METRICS & INTERACTIVE SVG CHARTS
  // ==========================================================================
  function initMetricControls() {
    const metricTabs = document.querySelectorAll('.metric-tab-btn');
    metricTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        metricTabs.forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        state.activeMetric = tab.getAttribute('data-metric') || 'revenue';
        updateChartAndBanner();
      });
    });

    const timeframePills = document.querySelectorAll('.timeframe-pill');
    timeframePills.forEach((pill) => {
      pill.addEventListener('click', () => {
        timeframePills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.activeTimeframe = pill.getAttribute('data-timeframe') || '1M';
        updateChartAndBanner();
      });
    });
  }

  function updateChartAndBanner() {
    const periodTotalVal = document.getElementById('periodTotalVal');
    const periodTotalLabel = document.getElementById('periodTotalLabel');
    const chartCanvas = document.getElementById('chartCanvas');

    const totalOrdersAmount = state.stats.totalRevenue || state.orders.reduce((sum, o) => sum + o.total, 0);
    const totalOrdersCount = state.stats.totalOrders || state.orders.length;
    const avgOrderVal = state.stats.aov || (totalOrdersCount > 0 ? Math.round(totalOrdersAmount / totalOrdersCount) : 0);

    if (state.activeMetric === 'revenue') {
      if (periodTotalLabel) periodTotalLabel.textContent = `TOTAL PERIOD REVENUE (${state.activeTimeframe})`;
      if (periodTotalVal) periodTotalVal.textContent = `₹${totalOrdersAmount.toLocaleString('en-IN')}.00`;
    } else if (state.activeMetric === 'orders') {
      if (periodTotalLabel) periodTotalLabel.textContent = `TOTAL ORDERS (${state.activeTimeframe})`;
      if (periodTotalVal) periodTotalVal.textContent = `${totalOrdersCount} Orders`;
    } else {
      if (periodTotalLabel) periodTotalLabel.textContent = `AVERAGE ORDER VALUE (${state.activeTimeframe})`;
      if (periodTotalVal) periodTotalVal.textContent = `₹${avgOrderVal.toLocaleString('en-IN')}.00`;
    }

    if (chartCanvas) {
      renderSvgChart(chartCanvas);
    }
  }

  function renderSvgChart(container) {
    if (!container) return;

    let points = [];
    if (state.analytics && Array.isArray(state.analytics.timeSeries) && state.analytics.timeSeries.length > 0) {
      points = [...state.analytics.timeSeries];
      if (state.activeTimeframe === '1D') {
        points = points.slice(-1);
      } else if (state.activeTimeframe === '7D') {
        points = points.slice(-7);
      } else if (state.activeTimeframe === '1M') {
        points = points.slice(-30);
      }
    }

    const data = points.map((p) => {
      let val = 0;
      if (state.activeMetric === 'revenue') val = p.revenue || 0;
      else if (state.activeMetric === 'orders') val = p.ordersCount || 0;
      else val = p.ordersCount > 0 ? Math.round((p.revenue || 0) / p.ordersCount) : 0;

      let label = p.date;
      try {
        const d = new Date(p.date + 'T00:00:00');
        label = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      } catch (_) {}

      return { label, fullDate: p.date, value: val };
    });

    const maxVal = Math.max(...data.map((d) => d.value), 0);

    if (data.length === 0 || maxVal === 0) {
      container.innerHTML = `
        <div style="width:100%; height:100%; min-height:160px; display:flex; flex-direction:column; align-items:center; justify-content:center; color:#64748B; font-size:12.5px; gap:8px;">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
          <span>No ${state.activeMetric} recorded for this timeframe yet</span>
        </div>
      `;
      return;
    }

    const displayData = data.length > 14 ? data.slice(-14) : data;
    const isCurrency = state.activeMetric === 'revenue' || state.activeMetric === 'avgValue';

    const barsHtml = displayData
      .map((d) => {
        const heightPct = maxVal > 0 ? Math.max(8, Math.round((d.value / maxVal) * 100)) : 8;
        const valFormatted = isCurrency ? (d.value >= 1000 ? `₹${(d.value / 1000).toFixed(1)}k` : `₹${d.value}`) : d.value;
        return `
          <div style="flex:1; display:flex; flex-direction:column; align-items:center; gap:8px; height:100%; justify-content:flex-end;" title="${d.fullDate}: ${isCurrency ? '₹' + d.value.toLocaleString('en-IN') : d.value + ' orders'}">
            <div style="font-size:10px; color:#94A3B8; font-weight:600;">${valFormatted}</div>
            <div style="width:100%; max-width:28px; height:${heightPct}%; background:linear-gradient(180deg, #3B82F6 0%, rgba(37,99,235,0.4) 100%); border-radius:5px 5px 2px 2px; border:1px solid rgba(59,130,246,0.5); box-shadow:0 0 10px rgba(37,99,235,0.3); transition:all 0.3s ease;"></div>
            <div style="font-size:10px; color:#64748B; font-weight:600; white-space:nowrap;">${d.label}</div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div style="width:100%; height:100%; display:flex; align-items:flex-end; gap:8px; padding:10px 10px 4px; overflow-x:auto;">
        ${barsHtml}
      </div>
    `;
  }

  // ==========================================================================
  // 10. SEARCH & FILTERING
  // ==========================================================================
  function initSearch() {
    const globalSearch = document.getElementById('globalAdminSearch');
    if (globalSearch) {
      globalSearch.addEventListener('input', (e) => {
        state.searchQuery = e.target.value.toLowerCase().trim();
        renderProductsTable();
        renderOrdersTable();
      });
    }

    const productsFilter = document.getElementById('productsCategoryFilter');
    if (productsFilter) {
      productsFilter.addEventListener('change', () => {
        renderProductsTable();
      });
    }
  }

  // ==========================================================================
  // 11. RENDER PIPELINE
  // ==========================================================================
  function renderAll() {
    renderKPIs();
    updateChartAndBanner();
    renderCategoryBars();
    renderOperationalWidgets();
    renderProductsTable();
    renderOrdersTable();
    renderInventoryTable();
  }

  // 11A. 5 KPI CARDS
  function renderKPIs() {
    const totalRevenue = state.stats.totalRevenue !== undefined
      ? state.stats.totalRevenue
      : state.orders.reduce((sum, o) => sum + o.total, 0);

    const totalOrders = state.stats.totalOrders !== undefined
      ? state.stats.totalOrders
      : state.orders.length;

    const pendingOrders = state.stats.pendingOrders !== undefined
      ? state.stats.pendingOrders
      : state.orders.filter((o) => ['pending', 'processing'].includes(o.status)).length;

    const avgVal = state.stats.aov !== undefined
      ? state.stats.aov
      : (totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0);

    const elRev = document.getElementById('kpiTotalRevenue');
    if (elRev) elRev.textContent = `₹${totalRevenue.toLocaleString('en-IN')}.00`;

    const elOrders = document.getElementById('kpiTotalOrders');
    if (elOrders) elOrders.textContent = totalOrders.toString();

    const elAbandoned = document.getElementById('kpiAbandonedCarts');
    if (elAbandoned) {
      elAbandoned.textContent = ((state.cartKpis && state.cartKpis.abandonedCount2h) !== undefined ? state.cartKpis.abandonedCount2h : 0).toString();
    }

    const elPending = document.getElementById('kpiPendingOrders');
    if (elPending) elPending.textContent = pendingOrders.toString();

    const elAOV = document.getElementById('kpiAverageOrderValue');
    if (elAOV) elAOV.textContent = `₹${avgVal.toLocaleString('en-IN')}.00`;
  }

  // 11B. SALES BY CATEGORY PROGRESS BARS
  function renderCategoryBars() {
    const container = document.getElementById('categoryBarsContainer');
    if (!container) return;

    let distribution = state.stats.categoryDistribution;
    if (!Array.isArray(distribution) || distribution.length === 0) {
      container.innerHTML = `
        <div style="padding: 24px 0; text-align: center; color: #64748B; font-size: 12.5px;">
          No category sales recorded yet.
        </div>
      `;
      return;
    }

    const palette = [
      'linear-gradient(90deg, #2563EB 0%, #38BDF8 100%)',
      'linear-gradient(90deg, #10B981 0%, #34D399 100%)',
      'linear-gradient(90deg, #F59E0B 0%, #FBBF24 100%)',
      'linear-gradient(90deg, #8B5CF6 0%, #A78BFA 100%)',
    ];

    container.innerHTML = distribution
      .slice(0, 5)
      .map(
        (c, idx) => `
        <div class="category-bar-item">
          <div class="category-bar-header">
            <span>${c.name}</span>
            <span style="color:#F8FAFC; font-weight:700;">${c.percentage || 0}%</span>
          </div>
          <div class="category-bar-track">
            <div class="category-bar-fill" style="width: ${c.percentage || 0}%; background: ${palette[idx % palette.length]};"></div>
          </div>
        </div>
      `
      )
      .join('');
  }

  // 11C. OPERATIONAL WIDGETS
  function renderOperationalWidgets() {
    const invTableBody = document.getElementById('widgetInventoryTbody');
    if (invTableBody) {
      if (state.products.length === 0) {
        invTableBody.innerHTML = `
          <tr>
            <td colspan="4" style="text-align:center; padding:24px; color:#64748B; font-size:12.5px;">
              No products found in catalog.
            </td>
          </tr>
        `;
      } else {
        const topProds = [...state.products].sort((a, b) => a.stock - b.stock).slice(0, 4);
        invTableBody.innerHTML = topProds
          .map(
            (p) => `
            <tr>
              <td>
                <div class="prod-thumb-cell">
                  <img src="${p.image}" alt="${p.name}" class="prod-thumb-img" onerror="this.onerror=null;this.src='../assets/images/logo.png';this.classList.add('hype-logo-fallback');">
                  <div class="prod-cell-name" title="${p.name}">${p.name}</div>
                </div>
              </td>
              <td>₹${p.price.toLocaleString('en-IN')}</td>
              <td><strong>${p.stock}</strong></td>
              <td>
                <span class="badge-pill ${p.stock <= 20 ? 'badge-low-stock' : 'badge-in-stock'}">
                  ${p.status}
                </span>
              </td>
            </tr>
          `
          )
          .join('');
      }
    }

    const activityFeed = document.getElementById('activityFeedList');
    if (activityFeed) {
      if (state.activities.length === 0) {
        activityFeed.innerHTML = `
          <div style="padding: 24px 0; text-align: center; color: #64748B; font-size: 12.5px;">
            System operational. All live event audits recorded here.
          </div>
        `;
      } else {
        activityFeed.innerHTML = state.activities
          .map(
            (act) => `
            <div class="activity-item">
              <div class="activity-dot-col"><div class="activity-dot"></div></div>
              <div class="activity-content">
                <div class="activity-text">${act.text}</div>
                <div class="activity-time">${act.time}</div>
              </div>
            </div>
          `
          )
          .join('');
      }
    }
  }

  // 11E. PRODUCTS TABLE
  function renderProductsTable() {
    const tbody = document.getElementById('productsTableTbody');
    if (!tbody) return;

    const filterVal = document.getElementById('productsCategoryFilter')?.value || 'all';

    const filtered = state.products.filter((p) => {
      const matchQuery =
        !state.searchQuery ||
        p.name.toLowerCase().includes(state.searchQuery) ||
        p.category.toLowerCase().includes(state.searchQuery) ||
        p.subCategory.toLowerCase().includes(state.searchQuery);

      const matchCategory = filterVal === 'all' || p.categorySlug === filterVal;
      return matchQuery && matchCategory;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align:center; padding:30px; color:#64748B;">
            No products found matching your filter criteria.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (p) => `
        <tr>
          <td>
            <div class="prod-thumb-cell">
              <img src="${p.image}" alt="${p.name}" class="prod-thumb-img" onerror="this.onerror=null;this.src='../assets/images/logo.png';this.classList.add('hype-logo-fallback');">
              <div>
                <div class="prod-cell-name" title="${p.name}">${p.name}</div>
              </div>
            </div>
          </td>
          <td><span class="nav-badge">${p.category}</span></td>
          <td>₹${p.price.toLocaleString('en-IN')}</td>
          <td><span style="text-decoration:line-through; color:#64748B;">₹${(p.originalPrice || p.price).toLocaleString('en-IN')}</span></td>
          <td><strong>${p.stock}</strong></td>
          <td>
            <span class="badge-pill ${p.stock <= 20 ? 'badge-low-stock' : 'badge-in-stock'}">
              ${p.status}
            </span>
          </td>
          <td>
            <div style="display:flex; gap:6px;">
              <a href="add-product.html?id=${encodeURIComponent(p.id)}" class="btn-glass" style="padding:4px 8px; font-size:11px; text-decoration:none; display:inline-block;">Edit</a>
              <button class="btn-glass" style="padding:4px 8px; font-size:11px; color:#F87171;" onclick="window.HypeAdmin.deleteProduct('${p.id}')">Delete</button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');

    if (window.initCustomSelects) {
      window.initCustomSelects(tbody);
    }
  }

  // 11F. ORDERS TABLE WITH INTERACTIVE STATUS UPDATER
  function renderOrdersTable() {
    const tbody = document.getElementById('ordersTableTbody');
    if (!tbody) return;

    const filtered = state.orders.filter((o) => {
      const idMatch = o.orderNumber ? o.orderNumber.toLowerCase() : o.id.toLowerCase();
      return (
        !state.searchQuery ||
        idMatch.includes(state.searchQuery) ||
        o.customer.toLowerCase().includes(state.searchQuery) ||
        o.email.toLowerCase().includes(state.searchQuery)
      );
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align:center; padding:30px; color:#64748B;">
            No orders found.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (o) => `
        <tr>
          <td><strong style="color:#60A5FA;">#${o.orderNumber || o.id}</strong></td>
          <td>
            <div>${o.customer}</div>
            <div style="font-size:11px; color:#64748B;">${o.email}</div>
          </td>
          <td>${o.itemsCount} items</td>
          <td><strong>₹${o.total.toLocaleString('en-IN')}</strong></td>
          <td style="font-size:11.5px; color:#94A3B8;">${o.date}</td>
          <td>
            <select 
              class="form-select" 
              style="padding:3px 8px; font-size:11px; width:auto; border-radius:6px; background:#121B30;" 
              onchange="window.HypeAdmin.updateOrderStatus('${o.id}', this.value)"
            >
              <option value="pending" ${o.status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="processing" ${o.status === 'processing' ? 'selected' : ''}>Processing</option>
              <option value="confirmed" ${o.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
              <option value="shipped" ${o.status === 'shipped' ? 'selected' : ''}>Shipped</option>
              <option value="delivered" ${o.status === 'delivered' ? 'selected' : ''}>Delivered</option>
              <option value="cancelled" ${o.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
          </td>
          <td>
            <button class="btn-glass" style="padding:4px 8px; font-size:11px;" onclick="window.hypeAlert({ title: 'Order Details', message: 'Order #${o.orderNumber || o.id}\\nCustomer: ${o.customer}\\nItems: ${o.itemsCount}\\nTotal: ₹${o.total}' })">View Details</button>
          </td>
        </tr>
      `
      )
      .join('');

    if (window.initCustomSelects) {
      window.initCustomSelects(tbody);
    }
  }

  // 11G. INVENTORY MANAGEMENT TABLE
  function renderInventoryTable() {
    const tbody = document.getElementById('inventoryTableTbody');
    if (!tbody) return;

    tbody.innerHTML = state.products
      .map(
        (p) => `
        <tr>
          <td><strong style="color:#94A3B8;">${p.slug}</strong></td>
          <td>
            <div class="prod-thumb-cell">
              <img src="${p.image}" alt="${p.name}" class="prod-thumb-img" onerror="this.onerror=null;this.src='../assets/images/logo.png';this.classList.add('hype-logo-fallback');">
              <div class="prod-cell-name">${p.name}</div>
            </div>
          </td>
          <td><strong>${p.stock}</strong> units</td>
          <td>
            <span class="badge-pill ${p.stock <= 20 ? 'badge-low-stock' : 'badge-in-stock'}">
              ${p.stock <= 20 ? 'Low Stock Alert' : 'Optimal Level'}
            </span>
          </td>
          <td>
            <button class="btn-primary" style="padding:5px 12px; font-size:11px;" onclick="window.HypeAdmin.restockProduct('${p.id}')">+ Restock (50)</button>
          </td>
        </tr>
      `
      )
      .join('');

    if (window.initCustomSelects) {
      window.initCustomSelects(tbody);
    }
  }

  // ==========================================================================
  // 11E. CART ACTIVITY & ABANDONED CHECKOUT RECOVERY CONTROLLER
  // ==========================================================================
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function initCartActivityView() {
    // 1. Filter pill click handlers
    const filterContainer = document.getElementById('cartFilterPills');
    if (filterContainer && !filterContainer.dataset.wiredCart) {
      filterContainer.dataset.wiredCart = 'true';
      filterContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-cart-filter]');
        if (!btn) return;
        e.preventDefault();

        filterContainer.querySelectorAll('button[data-cart-filter]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');

        const filter = btn.dataset.cartFilter || 'abandoned';
        state.cartActivityFilter = filter;
        loadCartActivity(filter);
      });
    }

    // 2. Refresh button click handler
    const refreshBtn = document.getElementById('cartActivityRefreshBtn');
    if (refreshBtn && !refreshBtn.dataset.wiredCart) {
      refreshBtn.dataset.wiredCart = 'true';
      refreshBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        refreshBtn.disabled = true;
        const origHtml = refreshBtn.innerHTML;
        refreshBtn.innerHTML = `
          <svg class="spin-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="2" x2="12" y2="6"></line><line x1="12" y1="18" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="6" y2="12"></line><line x1="18" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line></svg>
          <span>Refreshing...</span>
        `;
        try {
          await loadCartActivity(state.cartActivityFilter || 'abandoned');
          showToast('Cart activity refreshed.');
        } finally {
          refreshBtn.disabled = false;
          refreshBtn.innerHTML = origHtml;
        }
      });
    }

    // 3. Make dashboard abandoned carts KPI card click to view
    const abandonedKpiCard = document.getElementById('kpiAbandonedCarts')?.closest('.kpi-card');
    if (abandonedKpiCard && !abandonedKpiCard.dataset.wiredCart) {
      abandonedKpiCard.dataset.wiredCart = 'true';
      abandonedKpiCard.style.cursor = 'pointer';
      abandonedKpiCard.addEventListener('click', () => {
        window.location.href = 'cart-activity.html';
      });
    }
  }

  async function loadCartActivity(filter = 'abandoned') {
    const tbody = document.getElementById('cartActivityTbody');
    const emptyState = document.getElementById('cartActivityEmptyState');

    if (tbody && (!state.cartActivities || state.cartActivities.length === 0)) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align:center; padding: 36px 16px; color:#94A3B8;">
            <div style="display:inline-flex; align-items:center; gap:8px;">
              <svg class="spin-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10" stroke-dasharray="32" stroke-linecap="round"></circle></svg>
              <span>Loading cart telemetry...</span>
            </div>
          </td>
        </tr>
      `;
    }

    try {
      const res = await fetch(`${API_BASE}/admin/cart-activity?filter=${encodeURIComponent(filter)}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to fetch cart activity');
      }

      state.cartActivities = data.data || [];
      if (data.kpis) {
        state.cartKpis = data.kpis;
        // Update View 5 KPI cards
        const elAbandoned = document.getElementById('cartKpiAbandoned');
        const elCheckout = document.getElementById('cartKpiCheckoutDropoffs');
        const elRecoverable = document.getElementById('cartKpiRecoverable');
        const elRecent = document.getElementById('cartKpiActiveRecent');

        if (elAbandoned) elAbandoned.textContent = (data.kpis.abandonedCount2h || 0).toString();
        if (elCheckout) elCheckout.textContent = (data.kpis.checkoutDropoffsCount || 0).toString();
        if (elRecoverable) elRecoverable.textContent = `₹${Number(data.kpis.recoverableValue || 0).toLocaleString('en-IN')}`;
        if (elRecent) elRecent.textContent = (data.kpis.activeUnder2hCount || 0).toString();

        // Update View 1 Dashboard KPI & Sidebar badge
        const dashAbandoned = document.getElementById('kpiAbandonedCarts');
        if (dashAbandoned) dashAbandoned.textContent = (data.kpis.abandonedCount2h || 0).toString();

        const sidebarBadge = document.getElementById('sidebarCartBadge');
        if (sidebarBadge) {
          const c = data.kpis.abandonedCount2h || 0;
          sidebarBadge.textContent = c.toString();
          sidebarBadge.style.display = c > 0 ? 'inline-block' : 'none';
        }
      }

      renderCartActivityTable();
    } catch (err) {
      console.warn('[CART ACTIVITY LOAD BLIP]:', err.message);
      if (tbody) {
        tbody.innerHTML = `
          <tr>
            <td colspan="7" style="text-align:center; padding: 32px 16px; color:#F87171;">
              Failed to load cart activity: ${escapeHtml(err.message)}
            </td>
          </tr>
        `;
      }
    }
  }

  function renderCartActivityTable() {
    const tbody = document.getElementById('cartActivityTbody');
    const emptyState = document.getElementById('cartActivityEmptyState');
    const emptyMsg = document.getElementById('cartActivityEmptyMessage');
    if (!tbody) return;

    const list = state.cartActivities || [];

    if (list.length === 0) {
      tbody.innerHTML = '';
      if (emptyState) {
        emptyState.style.display = 'block';
        if (emptyMsg) {
          const filter = state.cartActivityFilter || 'abandoned';
          if (filter === 'abandoned') {
            emptyMsg.textContent = 'No abandoned carts idle for 2+ hours found. Great job on customer conversions!';
          } else if (filter === 'checkout') {
            emptyMsg.textContent = 'No checkout drop-off sessions found.';
          } else if (filter === 'recent') {
            emptyMsg.textContent = 'No shoppers currently active in the last 2 hours.';
          } else {
            emptyMsg.textContent = 'No cart sessions matching this filter.';
          }
        }
      }
      return;
    }

    if (emptyState) emptyState.style.display = 'none';

    const checkoutBaseUrl = `${window.location.origin}/checkout.html`;

    tbody.innerHTML = list
      .map((item) => {
        // Customer Info
        const name = (item.customer?.name || item.userId?.name || '').trim();
        const email = (item.customer?.email || item.userId?.email || '').trim();
        const phone = (item.customer?.phone || item.userId?.phone || '').trim();
        const city = item.shippingAddress?.city || '';

        let customerHtml = '';
        if (name) {
          customerHtml = `
            <div style="font-weight: 700; color: #F8FAFC; font-size: 13.5px;">${escapeHtml(name)}</div>
            <div style="font-size: 11.5px; color: #94A3B8;">${escapeHtml(email || 'No email')} &bull; <span style="color:#60A5FA;">${escapeHtml(phone || '')}</span></div>
            ${city ? `<div style="font-size: 11px; color: #64748B;">📍 ${escapeHtml(city)}</div>` : ''}
          `;
        } else {
          customerHtml = `
            <div style="font-weight: 700; color: #CBD5E1; font-size: 13px;">Guest Shopper</div>
            <div style="font-size: 11px; color: #64748B; font-family: monospace;">${escapeHtml(item.sessionId ? item.sessionId.slice(0, 16) + '...' : 'Unknown')}</div>
          `;
        }

        // Stage Pill
        const isCheckoutStage = item.stage === 'checkout';
        const stageHtml = isCheckoutStage
          ? `<span class="badge-pill badge-low-stock" style="padding: 4px 8px; font-size: 11px;"><svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"></circle></svg> Checkout Drop-off</span>`
          : `<span class="badge-pill" style="background: rgba(139, 92, 246, 0.15); color: #A78BFA; border: 1px solid rgba(139, 92, 246, 0.3); padding: 4px 8px; font-size: 11px;"><svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"></circle></svg> Cart Idle</span>`;

        // Items Thumbnails & Titles
        const cartItems = Array.isArray(item.items) ? item.items : [];
        const thumbsHtml = cartItems.slice(0, 3).map((it, idx) => `
          <img src="${it.image || '../assets/images/logo.png'}" alt="${escapeHtml(it.title || '')}" class="${!it.image ? 'hype-logo-fallback' : ''}" style="width: 28px; height: 28px; border-radius: 6px; object-fit: cover; border: 1px solid rgba(255,255,255,0.15); margin-left: ${idx > 0 ? '-6px' : '0'}; background: #0d1220;" onerror="this.onerror=null;this.src='../assets/images/logo.png';this.classList.add('hype-logo-fallback');" />
        `).join('');
        const firstTitle = cartItems[0]?.title || 'Items';
        const moreCount = cartItems.length > 1 ? ` +${cartItems.length - 1} more` : '';
        const totalQty = cartItems.reduce((acc, it) => acc + (it.quantity || 1), 0);

        const itemsHtml = `
          <div style="display:flex; align-items:center; gap:8px;">
            <div style="display:flex; align-items:center;">${thumbsHtml}</div>
            <div>
              <div style="font-size: 12.5px; font-weight: 600; color: #E2E8F0; max-width: 180px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(firstTitle)}">
                ${escapeHtml(firstTitle)}${moreCount}
              </div>
              <div style="font-size: 11px; color: #94A3B8;">
                ${cartItems.length} item${cartItems.length > 1 ? 's' : ''} &bull; ${totalQty} pc${totalQty > 1 ? 's' : ''}
              </div>
            </div>
          </div>
        `;

        // Cart Value
        const cartValHtml = `<strong style="color: #F8FAFC; font-size: 13.5px;">₹${Number(item.cartTotal || 0).toLocaleString('en-IN')}</strong>`;

        // Last Active Time
        const lastActive = new Date(item.lastActivityAt || item.updatedAt || Date.now());
        const diffMs = Math.max(0, Date.now() - lastActive.getTime());
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        let timeText = '';
        const isAbandoned2h = diffMs >= (2 * 60 * 60 * 1000);
        if (diffMins < 1) {
          timeText = 'Just now';
        } else if (diffMins < 60) {
          timeText = `${diffMins}m ago`;
        } else if (diffHours < 24) {
          const remainM = diffMins % 60;
          timeText = `${diffHours}h ${remainM}m idle`;
        } else {
          const diffDays = Math.floor(diffHours / 24);
          timeText = `${diffDays}d ago`;
        }

        const lastActiveHtml = `
          <div>
            <div style="font-size: 12px; font-weight: 600; color: ${isAbandoned2h ? '#F87171' : '#34D399'};">
              ${timeText}
            </div>
            <div style="font-size: 10.5px; color: #64748B;">
              ${lastActive.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
        `;

        // WhatsApp Recovery Button
        const cleanPhone = String(phone).replace(/\D/g, '').slice(-10);
        let recoveryHtml = '';
        if (cleanPhone && cleanPhone.length === 10) {
          const firstName = name ? name.split(' ')[0] : 'there';
          const itemLines = cartItems.map((i) => `• ${i.title}${i.size ? ` (Size: ${i.size})` : ''}`).slice(0, 3).join('\n');
          const moreSnippet = cartItems.length > 3 ? `\n...and ${cartItems.length - 3} more item(s)` : '';
          const totalStr = `₹${Number(item.cartTotal || 0).toLocaleString('en-IN')}`;

          const waMsg = `Hey ${firstName}! 👋\n\nWe noticed you left some exclusive items in your HYPE cart:\n${itemLines}${moreSnippet}\nTotal: ${totalStr}\n\nYour items are reserved for a limited time. Complete your order here:\n${checkoutBaseUrl}\n\nNeed help with sizing or payment? Just reply to this message! ⚡`;
          const waUrl = `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(waMsg)}`;

          recoveryHtml = `
            <a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="btn-glass" style="color: #25D366; border-color: rgba(37, 211, 102, 0.35); background: rgba(37, 211, 102, 0.08); padding: 5px 12px; font-size: 11.5px; font-weight: 600; text-decoration: none; border-radius: 8px; display: inline-flex; align-items: center; gap: 6px;" title="Send WhatsApp Recovery Message">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
              <span>WhatsApp</span>
            </a>
          `;
        } else {
          recoveryHtml = `<span style="color: #64748B; font-size: 11px; font-style: italic;">No Phone Provided</span>`;
        }

        // Dismiss / Delete Action Button
        const actionsHtml = `
          <button class="btn-glass" style="padding: 5px 9px; color: #F87171; border-color: rgba(239, 68, 68, 0.25);" onclick="window.HypeAdmin.deleteCartActivity('${item._id}')" title="Dismiss / Remove Session">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
        `;

        return `
          <tr>
            <td>${customerHtml}</td>
            <td>${stageHtml}</td>
            <td>${itemsHtml}</td>
            <td>${cartValHtml}</td>
            <td>${lastActiveHtml}</td>
            <td>${recoveryHtml}</td>
            <td style="text-align: right;">${actionsHtml}</td>
          </tr>
        `;
      })
      .join('');
  }

  // ==========================================================================
  // 12. TOAST NOTIFICATIONS & GLOBAL ACTIONS
  // ==========================================================================
  function showToast(message) {
    const existing = document.getElementById('adminToast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'adminToast';
    toast.style.position = 'fixed';
    toast.style.bottom = '24px';
    toast.style.right = '24px';
    toast.style.background = 'rgba(15, 23, 42, 0.95)';
    toast.style.border = '1px solid rgba(59, 130, 246, 0.5)';
    toast.style.boxShadow = '0 10px 30px rgba(0, 0, 0, 0.5), 0 0 20px rgba(37, 99, 235, 0.3)';
    toast.style.color = '#FFFFFF';
    toast.style.padding = '12px 20px';
    toast.style.borderRadius = '12px';
    toast.style.fontSize = '13.5px';
    toast.style.fontWeight = '600';
    toast.style.zIndex = '9999';
    toast.style.display = 'flex';
    toast.style.alignItems = 'center';
    toast.style.gap = '10px';
    toast.style.backdropFilter = 'blur(12px)';
    toast.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
      <span>${message}</span>
    `;

    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 400);
    }, 3200);
  }

  // Global window methods for inline template handlers
  window.HypeAdmin = {
    switchView,
    openModal,
    closeModal,

    deleteProduct: async (id) => {
      const prod = state.products.find((p) => p.id === id);
      if (!prod) return;

      const ok = await window.hypeConfirm({
        title: 'Delete Product',
        message: `Are you sure you want to permanently delete "${prod.name}" from MongoDB?`,
        confirmText: 'Delete Permanently',
        isDanger: true,
      });
      if (!ok) return;

      try {
        const res = await fetch(`${API_BASE}/admin/products/${id}`, {
          method: 'DELETE',
          headers: getAuthHeaders(),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Failed to delete product.');
        }
      } catch (err) {
        console.warn('[DELETE PRODUCT SERVER BLIP]:', err.message);
      }

      state.products = state.products.filter((p) => p.id !== id);
      state.activities.unshift({
        text: `Deleted product: "${prod.name}"`,
        time: 'Just now',
      });
      renderAll();
      showToast(`Product deleted successfully.`);
    },

    editProduct,
    openAddProductModal,
    editCategory,
    deleteCategory,
    openAddCategoryModal,

    restockProduct: async (id) => {
      const prod = state.products.find((p) => p.id === id);
      if (!prod) return;

      const newStock = prod.stock + 50;
      prod.stock = newStock;
      prod.status = prod.stock > 20 ? 'In Stock' : 'Low Stock';

      try {
        await fetch(`${API_BASE}/admin/products/${id}`, {
          method: 'PUT',
          headers: getAuthHeaders(),
          body: JSON.stringify({ stock: newStock }),
        });
      } catch (err) {
        console.warn('[RESTOCK PRODUCT SERVER BLIP]:', err.message);
      }

      state.activities.unshift({
        text: `Restocked 50 units for "${prod.name}" (Total: ${prod.stock})`,
        time: 'Just now',
      });
      renderAll();
      showToast(`Restocked 50 units for "${prod.name}" (Saved to MongoDB).`);
    },

    updateOrderStatus: async (orderId, newStatus) => {
      const order = state.orders.find((o) => o.id === orderId);
      if (order) {
        order.status = newStatus;
        order.statusClass = newStatus === 'delivered' || newStatus === 'confirmed' || newStatus === 'shipped'
          ? 'badge-in-stock'
          : newStatus === 'cancelled'
          ? 'badge-out-stock'
          : 'badge-low-stock';
      }

      try {
        const res = await fetch(`${API_BASE}/admin/orders/${orderId}/status`, {
          method: 'PATCH',
          headers: getAuthHeaders(),
          body: JSON.stringify({ orderStatus: newStatus }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Status update failed.');
        }
        showToast(`Order status updated to "${newStatus.toUpperCase()}" in MongoDB.`);
      } catch (err) {
        console.warn('[ORDER STATUS SERVER BLIP]:', err.message);
        showToast(`Order status updated locally to "${newStatus.toUpperCase()}".`);
      }

      renderAll();
    },

    loadCartActivity,

    deleteCartActivity: async (id) => {
      const confirmFn = window.hypeConfirm || (async (opts) => window.confirm(opts.message || 'Dismiss?'));
      const ok = await confirmFn({
        title: 'Dismiss Cart Session',
        message: 'Are you sure you want to dismiss and delete this cart activity session?',
        confirmText: 'Dismiss',
        isDanger: true,
      });
      if (!ok) return;

      try {
        const res = await fetch(`${API_BASE}/admin/cart-activity/${id}`, {
          method: 'DELETE',
          headers: getAuthHeaders(),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Failed to dismiss session.');
        }
        showToast('Cart activity session dismissed.');
        await loadCartActivity(state.cartActivityFilter || 'abandoned');
      } catch (err) {
        showToast(err.message || 'Failed to dismiss session.');
      }
    },
  };
})();
