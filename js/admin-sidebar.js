/**
 * HYPE E-COMMERCE - UNIFIED ADMIN SIDEBAR COMPONENT
 * File: js/admin-sidebar.js
 * Description: Single source of truth for the admin sidebar, mobile drawer,
 * SVG icons, smooth chevron rotations, and navigation routing across all admin pages.
 */

(() => {
  'use strict';

  const API_BASE =
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? 'http://localhost:5000/api'
      : ((typeof window !== 'undefined' && window.location && (window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/'))) ? '/hype/api' : '/api');

  /**
   * Determine the current page identity and active state
   */
  function getCurrentPageContext() {
    const pathname = (window.location.pathname || '').toLowerCase();
    const hash = (window.location.hash || '').replace('#', '').toLowerCase().trim();

    let page = 'dashboard';
    if (pathname.includes('categories.html')) {
      page = 'categories';
    } else if (pathname.includes('products.html')) {
      page = 'products';
    } else if (pathname.includes('add-product.html')) {
      page = 'add-product';
    } else if (pathname.includes('bulk-upload.html')) {
      page = 'bulk-upload';
    } else if (pathname.includes('homepage-sections.html')) {
      page = 'homepage-sections';
    } else if (pathname.includes('homepage-banners.html')) {
      page = 'homepage-banners';
    } else if (pathname.includes('homepage-layout.html')) {
      page = 'homepage-layout';
    } else if (pathname.includes('attention-banners.html')) {
      page = 'attention-banners';
    } else if (pathname.includes('cart-activity.html')) {
      page = 'cart-activity';
    } else if (pathname.includes('orders.html')) {
      page = 'orders';
    } else if (pathname.includes('inventory.html')) {
      page = 'inventory';
    } else if (pathname.includes('analytics.html')) {
      page = 'analytics';
    } else if (pathname.includes('users.html')) {
      page = 'users';
    } else if (pathname.includes('inquiries.html')) {
      page = 'inquiries';
    } else if (pathname.includes('reviews.html')) {
      page = 'reviews';
    } else if (pathname.includes('settings.html')) {
      page = 'settings';
    } else {
      page = 'dashboard';
    }

    const isDashboard = page === 'dashboard';

    // In dashboard, active view can be determined by hash or default to 'dashboard'
    let activeItem = page;
    if (isDashboard) {
      if (hash && [
        'dashboard',
        'products',
        'orders',
        'cart-activity',
        'users',
        'inquiries',
        'inventory',
        'analytics',
        'settings',
      ].includes(hash)) {
        activeItem = hash;
      } else {
        activeItem = 'dashboard';
      }
    }

    const isProductsGroupActive =
      page === 'products' ||
      page === 'add-product' ||
      page === 'bulk-upload' ||
      page === 'homepage-sections' ||
      (isDashboard && activeItem === 'products');

    const isBannersGroupActive =
      page === 'homepage-banners' || page === 'attention-banners' || page === 'homepage-layout';

    return {
      page,
      isDashboard,
      activeItem,
      isProductsGroupActive,
      isBannersGroupActive,
    };
  }

  /**
   * Build the complete unified sidebar HTML
   */
  function buildSidebarHTML() {
    const ctx = getCurrentPageContext();
    const isDash = ctx.isDashboard;

    // Helper for href on dashboard views vs standalone pages
    const viewHref = (viewName) => (isDash ? `#${viewName}` : `dashboard.html#${viewName}`);

    return `
      <div>
        <!-- Brand Header -->
        <div class="sidebar-header">
          <div class="sidebar-brand">
            <img src="../assets/images/logo.png" alt="HYPE" class="brand-logo-img">
            <span class="brand-badge">ADMIN</span>
          </div>
          <button class="sidebar-close-btn" id="sidebarCloseBtn" aria-label="Close Sidebar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <!-- Navigation Menu -->
        <nav class="sidebar-nav">
          <div class="nav-section-title">MAIN</div>

          <!-- 1. Dashboard -->
          <a href="${viewHref('dashboard')}" class="nav-item ${ctx.activeItem === 'dashboard' ? 'active' : ''}" data-view="dashboard">
            <div class="nav-item-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect></svg>
              <span>Dashboard</span>
            </div>
          </a>

          <!-- 2. Categories -->
          <a href="categories.html" class="nav-item ${ctx.activeItem === 'categories' ? 'active' : ''}">
            <div class="nav-item-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
              <span>Categories</span>
            </div>
            <span class="nav-badge" id="sidebarCatBadge">10</span>
          </a>

          <!-- 3. Products (Expandable Accordion) -->
          <div class="nav-group ${ctx.isProductsGroupActive ? 'expanded open' : ''}" id="navGroupProducts">
            <a href="#" class="nav-item nav-item-expandable nav-group-toggle" data-accordion="true" id="navGroupProductsToggle" aria-expanded="${ctx.isProductsGroupActive}">
              <div class="nav-item-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>
                <span>Products</span>
              </div>
              <span class="submenu-arrow">
                <svg class="submenu-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </span>
            </a>
            <div class="nav-submenu" style="${ctx.isProductsGroupActive ? 'display: flex;' : 'display: none;'}">
              <a href="products.html" class="nav-sub-item ${ctx.activeItem === 'products' ? 'active' : ''}">All Products</a>
              <a href="add-product.html" class="nav-sub-item ${ctx.activeItem === 'add-product' ? 'active' : ''}" id="quickAddProductBtn">Add Product</a>
              <a href="bulk-upload.html" class="nav-sub-item ${ctx.activeItem === 'bulk-upload' ? 'active' : ''}" id="quickBulkUploadBtn">Bulk Upload</a>
              <a href="homepage-sections.html" class="nav-sub-item ${ctx.activeItem === 'homepage-sections' ? 'active' : ''}">Homepage Sections</a>
            </div>
          </div>

          <!-- 4. Orders -->
          <a href="orders.html" class="nav-item ${ctx.activeItem === 'orders' ? 'active' : ''}">
            <div class="nav-item-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
              <span>Orders</span>
            </div>
            <span class="nav-badge active-badge" id="sidebarOrderBadge" style="display: none;">0</span>
          </a>

          <!-- 5. Cart Activity -->
          <a href="cart-activity.html" class="nav-item ${ctx.activeItem === 'cart-activity' ? 'active' : ''}">
            <div class="nav-item-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
              <span>Cart Activity</span>
            </div>
            <span class="nav-badge" id="sidebarCartBadge" style="display: none;">0</span>
          </a>

          <div class="nav-section-title" style="margin-top: 14px;">MANAGEMENT</div>

          <!-- 7. Users / Customers -->
          <a href="users.html" class="nav-item ${ctx.activeItem === 'users' ? 'active' : ''}">
            <div class="nav-item-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
              <span>Users</span>
            </div>
          </a>

          <!-- 8. Subscribers -->
          <a href="inquiries.html" class="nav-item ${ctx.activeItem === 'inquiries' ? 'active' : ''}">
            <div class="nav-item-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path></svg>
              <span>Subscribers</span>
            </div>
            <span class="nav-badge" id="sidebarInquiriesBadge" style="display: none; background: rgba(232, 197, 142, 0.18); color: #E8C58E; border: 1px solid rgba(232, 197, 142, 0.35);">0</span>
          </a>

          <!-- 8B. Product Reviews -->
          <a href="reviews.html" class="nav-item ${ctx.activeItem === 'reviews' ? 'active' : ''}">
            <div class="nav-item-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
              <span>Reviews</span>
            </div>
          </a>

          <!-- 9. Inventory -->
          <a href="inventory.html" class="nav-item ${ctx.activeItem === 'inventory' ? 'active' : ''}">
            <div class="nav-item-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
              <span>Inventory</span>
            </div>
            <span class="nav-badge warn-badge" id="sidebarInventoryBadge" style="display: none;">0 Low</span>
          </a>

          <!-- 10. Analytics -->
          <a href="analytics.html" class="nav-item ${ctx.activeItem === 'analytics' ? 'active' : ''}">
            <div class="nav-item-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
              <span>Analytics</span>
            </div>
          </a>

          <!-- 11. Banners (Expandable Accordion) -->
          <div class="nav-group ${ctx.isBannersGroupActive ? 'expanded open' : ''}" id="navGroupBanners">
            <a href="#" class="nav-item nav-item-expandable nav-group-toggle" data-accordion="true" id="navGroupBannersToggle" aria-expanded="${ctx.isBannersGroupActive}">
              <div class="nav-item-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
                <span>Banners</span>
              </div>
              <span class="submenu-arrow">
                <svg class="submenu-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </span>
            </a>
            <div class="nav-submenu" style="${ctx.isBannersGroupActive ? 'display: flex;' : 'display: none;'}">
              <a href="homepage-layout.html" class="nav-sub-item ${ctx.activeItem === 'homepage-layout' ? 'active' : ''}">Homepage Layout</a>
              <a href="homepage-banners.html" class="nav-sub-item ${ctx.activeItem === 'homepage-banners' ? 'active' : ''}">Homepage Banner</a>
              <a href="attention-banners.html" class="nav-sub-item ${ctx.activeItem === 'attention-banners' ? 'active' : ''}">Attention Banners</a>
            </div>
          </div>

          <!-- 12. Settings -->
          <a href="settings.html" class="nav-item ${ctx.activeItem === 'settings' ? 'active' : ''}" data-section="settings">
            <div class="nav-item-left">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
              <span>Settings</span>
            </div>
          </a>
        </nav>
      </div>

      <!-- Pinned Bottom Sidebar Footer -->
      <div class="sidebar-footer">
        <a href="../index.html" target="_blank" class="sidebar-action-btn">
          <span>Live Store</span>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
        </a>
        <button class="sidebar-action-btn logout-btn" id="adminLogoutBtn">
          <span>Sign Out</span>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
        </button>
      </div>
    `;
  }

  /**
   * Render or mount the sidebar DOM
   */
  function renderSidebar() {
    let sidebar = document.getElementById('adminSidebar');
    if (!sidebar) {
      const layout = document.querySelector('.admin-layout');
      if (layout) {
        sidebar = document.createElement('aside');
        sidebar.className = 'admin-sidebar';
        sidebar.id = 'adminSidebar';
        layout.insertBefore(sidebar, layout.firstChild);
      } else {
        return;
      }
    }

    sidebar.innerHTML = buildSidebarHTML();

    // Enforce subadmin section permissions & redirect if on a restricted page
    try {
      const token = localStorage.getItem('hype_admin_token') || '';
      let jwtPayload = {};
      if (token.split('.').length === 3) {
        try {
          jwtPayload = JSON.parse(atob(token.split('.')[1]));
        } catch (_) {}
      }
      const adminUser = JSON.parse(localStorage.getItem('hype_admin_user') || '{}');
      const effectiveRole = jwtPayload.adminRole || adminUser.adminRole || adminUser.role;
      const perms = Array.isArray(jwtPayload.permissions)
        ? jwtPayload.permissions
        : (Array.isArray(adminUser.permissions) ? adminUser.permissions : []);

      if (effectiveRole === 'subadmin') {
        const sectionUrlMap = {
          dashboard: 'dashboard.html',
          categories: 'categories.html',
          products: 'products.html',
          orders: 'orders.html',
          'cart-activity': 'cart-activity.html',
          users: 'users.html',
          inquiries: 'inquiries.html',
          reviews: 'reviews.html',
          inventory: 'inventory.html',
          analytics: 'analytics.html',
          banners: 'homepage-banners.html',
          settings: 'settings.html',
        };
        const ctx = getCurrentPageContext();
        let currentSection = ctx.page;
        if (['add-product', 'bulk-upload', 'homepage-sections'].includes(currentSection)) currentSection = 'products';
        if (['homepage-banners', 'attention-banners', 'homepage-layout'].includes(currentSection)) currentSection = 'banners';

        if (!perms.includes(currentSection) && perms.length > 0) {
          const firstAllowed = perms.find((p) => sectionUrlMap[p]);
          if (firstAllowed && sectionUrlMap[firstAllowed]) {
            window.location.replace(sectionUrlMap[firstAllowed]);
            return;
          }
        }

        // Hide disallowed sidebar links
        const linkSectionMap = [
          { selector: 'a[data-view="dashboard"]', section: 'dashboard' },
          { selector: 'a[href="categories.html"]', section: 'categories' },
          { selector: '#navGroupProducts', section: 'products' },
          { selector: 'a[href="orders.html"]', section: 'orders' },
          { selector: 'a[href="cart-activity.html"]', section: 'cart-activity' },
          { selector: 'a[href="users.html"]', section: 'users' },
          { selector: 'a[href="inquiries.html"]', section: 'inquiries' },
          { selector: 'a[href="reviews.html"]', section: 'reviews' },
          { selector: 'a[href="inventory.html"]', section: 'inventory' },
          { selector: 'a[href="analytics.html"]', section: 'analytics' },
          { selector: '#navGroupBanners', section: 'banners' },
          { selector: 'a[href="settings.html"]', section: 'settings' },
        ];
        linkSectionMap.forEach(({ selector, section }) => {
          if (!perms.includes(section)) {
            const el = sidebar.querySelector(selector);
            if (el) el.style.display = 'none';
          }
        });
      }
    } catch (_) {}

    // Ensure backdrop exists
    let backdrop = document.getElementById('adminBackdrop') || document.getElementById('sidebarOverlay');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.className = 'admin-backdrop';
      backdrop.id = 'adminBackdrop';
      if (sidebar.nextSibling) {
        sidebar.parentNode.insertBefore(backdrop, sidebar.nextSibling);
      } else {
        sidebar.parentNode.appendChild(backdrop);
      }
    }

    wireSidebarInteractions();
    fetchSidebarBadges();
  }

  /**
   * Wire all events for drawer, accordions, and sign-out
   */
  function wireSidebarInteractions() {
    const sidebar = document.getElementById('adminSidebar');
    const backdrop = document.getElementById('adminBackdrop') || document.getElementById('sidebarOverlay');
    const mobileBtn = document.getElementById('mobileMenuBtn');
    const closeBtn = document.getElementById('sidebarCloseBtn');
    const logoutBtn = document.getElementById('adminLogoutBtn');

    if (!sidebar) return;

    // 1. Mobile Drawer Control Functions
    function openDrawer() {
      sidebar.classList.add('open');
      if (backdrop) {
        backdrop.classList.add('active');
        backdrop.classList.add('open');
      }
      document.body.style.overflow = 'hidden';
    }

    function closeDrawer() {
      sidebar.classList.remove('open');
      if (backdrop) {
        backdrop.classList.remove('active');
        backdrop.classList.remove('open');
      }
      document.body.style.overflow = '';
    }

    if (mobileBtn && !mobileBtn.dataset.wiredSidebar) {
      mobileBtn.dataset.wiredSidebar = 'true';
      mobileBtn.addEventListener('click', (e) => {
        e.preventDefault();
        openDrawer();
      });
    }

    if (closeBtn && !closeBtn.dataset.wiredSidebar) {
      closeBtn.dataset.wiredSidebar = 'true';
      closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        closeDrawer();
      });
    }

    if (backdrop && !backdrop.dataset.wiredSidebar) {
      backdrop.dataset.wiredSidebar = 'true';
      backdrop.addEventListener('click', () => closeDrawer());
    }

    // Keyboard escape listener
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sidebar.classList.contains('open')) {
        closeDrawer();
      }
    });

    // Close drawer when clicking any nav link on mobile screens
    sidebar.querySelectorAll('a.nav-item, a.nav-sub-item').forEach((link) => {
      link.addEventListener('click', (e) => {
        if (link.classList.contains('nav-item-expandable')) return;
        if (window.innerWidth < 1024) {
          closeDrawer();
        }
      });
    });

    // 2. Expandable Accordion Groups (Single Event-Delegated Handler)
    if (!sidebar.dataset.wiredAccordion) {
      sidebar.dataset.wiredAccordion = 'true';
      sidebar.addEventListener('click', (e) => {
        const toggle = e.target.closest('.nav-group-toggle, .nav-item-expandable, [data-accordion]');
        if (toggle && sidebar.contains(toggle)) {
          e.preventDefault();
          e.stopPropagation();
          const parentGroup = toggle.closest('.nav-group');
          if (!parentGroup) return;

          const isExpanded = parentGroup.classList.contains('expanded') || parentGroup.classList.contains('open');
          const willExpand = !isExpanded;

          parentGroup.classList.toggle('expanded', willExpand);
          parentGroup.classList.toggle('open', willExpand);
          toggle.setAttribute('aria-expanded', willExpand ? 'true' : 'false');

          const submenu = parentGroup.querySelector('.nav-submenu');
          if (submenu) {
            submenu.style.display = willExpand ? 'flex' : 'none';
          }
        }
      });
    }

    // 3. View Switcher Integration on dashboard.html
    const ctx = getCurrentPageContext();
    if (ctx.isDashboard) {
      sidebar.querySelectorAll('[data-view]').forEach((item) => {
        item.addEventListener('click', (e) => {
          const view = item.getAttribute('data-view');
          if (view === 'cart-activity' || view === 'categories' || view === 'products' || view === 'orders' || view === 'inventory' || view === 'analytics' || view === 'users') {
            return;
          }
          if (view && window.HypeAdmin && typeof window.HypeAdmin.switchView === 'function') {
            e.preventDefault();
            window.HypeAdmin.switchView(view);
            updateActiveSidebarItem(view);
            if (window.innerWidth < 1024) closeDrawer();
          }
        });
      });

      // Synchronize active item when hash changes
      window.addEventListener('hashchange', () => {
        const hash = window.location.hash.replace('#', '').trim();
        if (hash) updateActiveSidebarItem(hash);
      });
    }

    // 4. Secure Admin Logout
    if (logoutBtn && !logoutBtn.dataset.wiredSidebar) {
      logoutBtn.dataset.wiredSidebar = 'true';
      logoutBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        const confirmFn = window.hypeConfirm || (async (opts) => window.confirm(opts.message || 'Sign Out?'));
        const ok = await confirmFn({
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

    // Expose helpers globally
    window.AdminSidebar = {
      open: openDrawer,
      close: closeDrawer,
      render: renderSidebar,
      setActive: updateActiveSidebarItem,
      fetchBadges: fetchSidebarBadges,
    };

    // Initial badge population
    fetchSidebarBadges();
  }

  /**
   * Dynamically highlight an item and its parent accordion
   */
  function updateActiveSidebarItem(itemName) {
    const sidebar = document.getElementById('adminSidebar');
    if (!sidebar) return;

    sidebar.querySelectorAll('.nav-item, .nav-sub-item').forEach((el) => {
      const dataView = el.getAttribute('data-view');
      const href = el.getAttribute('href') || '';

      const matches =
        dataView === itemName ||
        href.includes(`${itemName}.html`) ||
        href === `#${itemName}` ||
        href.endsWith(`#${itemName}`);

      if (matches) {
        el.classList.add('active');
        const parentGroup = el.closest('.nav-group');
        if (parentGroup) {
          parentGroup.classList.add('expanded');
          parentGroup.classList.add('open');
          const toggle = parentGroup.querySelector('.nav-item-expandable');
          if (toggle) toggle.setAttribute('aria-expanded', 'true');
          const submenu = parentGroup.querySelector('.nav-submenu');
          if (submenu) submenu.style.display = 'flex';
        }
      } else {
        el.classList.remove('active');
      }
    });
  }

  /**
   * Fetch live category and orders count badges
   */
  async function fetchSidebarBadges() {
    try {
      const res = await fetch(`${API_BASE}/categories`);
      if (res.ok) {
        const data = await res.json();
        const count = data.count || (data.data && data.data.length) || (data.categories && data.categories.length) || 10;
        const badge = document.getElementById('sidebarCatBadge');
        if (badge) badge.textContent = count;
      }
    } catch (_) {}

    // Cart Activity Live Abandoned Badge
    try {
      const adminToken = localStorage.getItem('hype_admin_token');
      if (adminToken) {
        const cartRes = await fetch(`${API_BASE}/admin/cart-activity?filter=abandoned`, {
          headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        if (cartRes.ok) {
          const cartData = await cartRes.json();
          const badge = document.getElementById('sidebarCartBadge');
          if (badge) {
            const count = (cartData.kpis && cartData.kpis.abandonedCount2h) !== undefined
              ? cartData.kpis.abandonedCount2h
              : (cartData.count || 0);
            badge.textContent = count;
            badge.style.display = count > 0 ? 'inline-block' : 'none';
          }
        }
      }
    } catch (_) {}

    // Orders Live Pending Badge
    try {
      const adminToken = localStorage.getItem('hype_admin_token');
      if (adminToken) {
        const orderRes = await fetch(`${API_BASE}/admin/orders?limit=1`, {
          headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        if (orderRes.ok) {
          const orderData = await orderRes.json();
          const badge = document.getElementById('sidebarOrderBadge');
          if (badge) {
            const count = (orderData.kpis && orderData.kpis.pendingCount) !== undefined
              ? orderData.kpis.pendingCount
              : 0;
            badge.textContent = count;
            badge.style.display = count > 0 ? 'inline-block' : 'none';
          }
        }
      }
    } catch (_) {}

    // Inventory Live Badge
    try {
      const adminToken = localStorage.getItem('hype_admin_token');
      if (adminToken) {
        const invRes = await fetch(`${API_BASE}/admin/inventory?limit=1`, {
          headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        if (invRes.ok) {
          const invData = await invRes.json();
          const badge = document.getElementById('sidebarInventoryBadge');
          if (badge) {
            const count = invData.kpis ? (invData.kpis.actionRequiredCount || 0) : 0;
            badge.textContent = `${count} Low`;
            badge.style.display = count > 0 ? 'inline-block' : 'none';
          }
        }
      }
    } catch (_) {}

    // Inquiries Live Unread Badge
    try {
      const adminToken = localStorage.getItem('hype_admin_token');
      if (adminToken) {
        const inqRes = await fetch(`${API_BASE}/admin/inquiries?filter=unread&limit=1`, {
          headers: { 'Authorization': `Bearer ${adminToken}` }
        });
        if (inqRes.ok) {
          const inqData = await inqRes.json();
          const badge = document.getElementById('sidebarInquiriesBadge');
          if (badge) {
            const count = (inqData.kpis && inqData.kpis.unreadCount !== undefined)
              ? inqData.kpis.unreadCount
              : (inqData.count || 0);
            badge.textContent = count;
            badge.style.display = count > 0 ? 'inline-block' : 'none';
          }
        }
      }
    } catch (_) {}
  }

  // Mount on immediate script execution if DOM is ready, otherwise on DOMContentLoaded
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderSidebar);
  } else {
    renderSidebar();
  }
})();
