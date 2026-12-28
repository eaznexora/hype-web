/**
 * HYPE E-Commerce — 100% Dynamic localStorage Cart Engine (js/cart.js)
 * Manages cart state in `localStorage.getItem('hype_cart')`, renders both desktop &
 * mobile railing cart drawers, manages item quantity increments/decrements, deletion,
 * PDP "Add to Cart" and "Buy Now" workflows, product card quick-add buttons,
 * and seamless navigation to dedicated checkout.html.
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'hype_cart';
  const isPages = window.location.pathname.includes('/pages/');

  // Helper: Format asset path based on page folder location
  function formatAsset(path) {
    if (!path) return isPages ? '../assets/images/logo.png' : 'assets/images/logo.png';
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
      return path;
    }
    const clean = path.replace(/^\.\.\//, '').replace(/^\//, '');
    return isPages ? `../${clean}` : clean;
  }

  // Helper: Format INR currency
  function formatINR(val) {
    return '₹' + Number(val || 0).toLocaleString('en-IN');
  }

  // 1. Toast Notification Pill
  let toastTimer = null;
  function showCartToast(message, isSuccess = true) {
    let toast = document.getElementById('hypeCartToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'hypeCartToast';
      toast.className = 'hype-cart-toast';
      document.body.appendChild(toast);
    }

    const iconSvg = isSuccess
      ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFEABD" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>`
      : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F87171" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`;

    toast.innerHTML = `
      <div style="display: flex; align-items: center; gap: 9px;">
        ${iconSvg}
        <span>${message}</span>
      </div>
    `;

    toast.classList.add('active');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('active');
    }, 2400);
  }

  // 2. Cart Storage Accessors
  function getCart() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const items = raw ? JSON.parse(raw) : [];
      return Array.isArray(items) ? items : [];
    } catch (_) {
      return [];
    }
  }

  const SESSION_KEY = 'hype_cart_session_id';

  function getCartSessionId() {
    try {
      let sid = localStorage.getItem(SESSION_KEY);
      if (!sid) {
        sid = 'cs_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
        localStorage.setItem(SESSION_KEY, sid);
      }
      return sid;
    } catch (_) {
      return 'cs_' + Date.now();
    }
  }

  function resetCartSessionId() {
    try {
      const newSid = 'cs_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
      localStorage.setItem(SESSION_KEY, newSid);
      return newSid;
    } catch (_) {
      return 'cs_' + Date.now();
    }
  }

  // Real-Time Cart Activity Telemetry Sync (Debounced 800ms)
  let syncDebounceTimer = null;
  function syncCartActivity(stage = 'cart', extraData = {}) {
    clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(async () => {
      try {
        const sessionId = getCartSessionId();
        const items = getCart();
        const totals = getCartTotals();

        let customer = (extraData && extraData.customer) || {};
        try {
          const rawUser = localStorage.getItem('hype_user_data');
          if (rawUser) {
            const u = JSON.parse(rawUser);
            if (!customer.name && u.name) customer.name = u.name;
            if (!customer.email && u.email) customer.email = u.email;
            if (!customer.phone && u.phone) customer.phone = u.phone;
          }
        } catch (_) { }

        const token = localStorage.getItem('hype_user_token');
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const payload = {
          sessionId,
          stage: stage || 'cart',
          items,
          cartTotal: totals.grandTotal,
          customer,
          shippingAddress: (extraData && extraData.shippingAddress) || {},
        };

        const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
          ? 'http://localhost:5000/api'
          : ((window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/')) ? '/hype/api' : '/api');

        await fetch(`${API_BASE}/cart-activity/sync`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
      } catch (_) {
        // Silent fail for background telemetry
      }
    }, 800);
  }

  function saveCart(cart) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    renderAll();
    window.dispatchEvent(new CustomEvent('cart:updated', { detail: { cart } }));
    syncCartActivity('cart');
  }

  // 3. Totals Calculation
  function getCartTotals() {
    const cart = getCart();
    let totalQty = 0;
    let subtotal = 0;
    let totalMrp = 0;

    cart.forEach((it) => {
      const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
      const price = Math.max(0, Number(it.price) || 0);
      const mrp = Math.max(price, Number(it.mrp) || price);

      totalQty += qty;
      subtotal += price * qty;
      totalMrp += mrp * qty;
    });

    const savings = Math.max(0, totalMrp - subtotal);
    const savingsPercent = totalMrp > 0 ? Math.round((savings / totalMrp) * 100) : 0;
    const delivery = subtotal >= 1000 || subtotal === 0 ? 0 : 99;
    const grandTotal = subtotal > 0 ? subtotal + delivery : 0;

    return {
      totalQty,
      subtotal,
      totalMrp,
      savings,
      savingsPercent,
      delivery,
      grandTotal,
    };
  }

  // 4. Cart Operations
  function addToCart(product, openDrawer = false) {
    if (!product || !product.title) return;

    const cart = getCart();
    const size = product.size ? String(product.size).trim() : 'M';
    const color = product.color ? String(product.color).trim() : 'Standard';
    const price = Math.max(0, Number(product.price) || 0);
    const mrp = Math.max(price, Number(product.mrp) || price);
    const qtyToAdd = Math.max(1, parseInt(product.quantity, 10) || 1);

    // Match existing item by Product ID / Slug + Size + Colour
    const existingIndex = cart.findIndex((it) => {
      const idMatch = (product.productId && it.productId && it.productId === product.productId) ||
        (product.slug && it.slug && it.slug === product.slug);
      return idMatch && it.size === size && it.color === color;
    });

    if (existingIndex > -1) {
      cart[existingIndex].quantity += qtyToAdd;
    } else {
      cart.push({
        productId: product.productId || `prod_${Date.now()}`,
        title: product.title.trim(),
        slug: product.slug || '',
        price,
        mrp,
        image: product.image || 'assets/images/logo.png',
        size,
        color,
        quantity: qtyToAdd,
      });
    }

    saveCart(cart);
    showCartToast(`Added to Cart • ${product.title}`);

    if (openDrawer) {
      setTimeout(() => {
        openCartDrawer();
      }, 50);
    }
  }

  function updateQuantity(itemRef, delta) {
    const cart = getCart();
    let idx = -1;
    if (typeof itemRef === 'number') {
      idx = itemRef;
    } else if (itemRef && typeof itemRef === 'object') {
      idx = cart.findIndex((it) => {
        const idMatch = (itemRef.productId && it.productId && it.productId === itemRef.productId) ||
          (itemRef.slug && it.slug && it.slug === itemRef.slug);
        const sizeMatch = !itemRef.size || it.size === itemRef.size;
        const colorMatch = !itemRef.color || it.color === itemRef.color;
        return idMatch && sizeMatch && colorMatch;
      });
    }

    if (idx < 0 || !cart[idx]) return;

    cart[idx].quantity += delta;
    if (cart[idx].quantity <= 0) {
      cart.splice(idx, 1);
    }
    saveCart(cart);
  }

  function removeFromCart(itemRef) {
    const cart = getCart();
    let idx = -1;
    if (typeof itemRef === 'number') {
      idx = itemRef;
    } else if (itemRef && typeof itemRef === 'object') {
      idx = cart.findIndex((it) => {
        const idMatch = (itemRef.productId && it.productId && it.productId === itemRef.productId) ||
          (itemRef.slug && it.slug && it.slug === itemRef.slug);
        const sizeMatch = !itemRef.size || it.size === itemRef.size;
        const colorMatch = !itemRef.color || it.color === itemRef.color;
        return idMatch && sizeMatch && colorMatch;
      });
    }

    if (idx < 0 || !cart[idx]) return;
    const removedItem = cart[idx];
    cart.splice(idx, 1);
    saveCart(cart);
    showCartToast(`Removed ${removedItem.title} from cart`);
  }

  function clearCart() {
    saveCart([]);
    showCartToast('Cart cleared');
  }

  // 5. Update Header & Railing Badges
  function updateBadges() {
    const totals = getCartTotals();
    const count = totals.totalQty || 0;

    // 1. Desktop Drawer Header Count (e.g., "(2)")
    document.querySelectorAll('.cart-drawer-count').forEach((el) => {
      el.textContent = `(${count})`;
    });

    // 2. Mobile Drawer Header Count (e.g., "2 Items")
    document.querySelectorAll('.cart-items-count').forEach((el) => {
      el.textContent = `${count} Item${count === 1 ? '' : 's'}`;
    });

    // 3. Desktop Floating Header Cart Icon Badge
    const desktopCartBtns = document.querySelectorAll('#desktopCartBtn, .desktop-action-btn#desktopCartBtn, .cart-btn');
    desktopCartBtns.forEach((desktopCartBtn) => {
      let badge = desktopCartBtn.querySelector('[data-cart-badge], .desktop-cart-badge, .cart-count-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'cart-count-badge desktop-cart-badge';
        badge.setAttribute('data-cart-badge', '');
        desktopCartBtn.appendChild(badge);
      }
      desktopCartBtn.style.position = 'relative';
      badge.textContent = count;
      badge.style.display = count > 0 ? 'inline-flex' : 'none';
    });

    // 4. Mobile Rail Cart Icon Badge
    const railCartBtns = document.querySelectorAll('#railCartBtn, .rail-item#railCartBtn');
    railCartBtns.forEach((railCartBtn) => {
      let badge = railCartBtn.querySelector('[data-cart-badge], .rail-cart-badge, .cart-count-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'cart-count-badge rail-cart-badge';
        badge.setAttribute('data-cart-badge', '');
        railCartBtn.appendChild(badge);
      }
      railCartBtn.style.position = 'relative';
      badge.textContent = count;
      badge.style.display = count > 0 ? 'inline-flex' : 'none';
    });

    // 5. Any other explicit [data-cart-badge] or .cart-count-badge in DOM
    document.querySelectorAll('[data-cart-badge], .cart-count-badge').forEach((badge) => {
      badge.textContent = count;
      badge.style.display = count > 0 ? 'inline-flex' : 'none';
    });
  }

  // 6. Render Desktop Cart Drawer
  function renderDesktopDrawer() {
    const listContainer = document.querySelector('.cart-drawer-items-list');
    const summaryContainer = document.querySelector('.cart-drawer-summary');
    if (!listContainer) return;

    const cart = getCart();
    const totals = getCartTotals();
    const checkoutUrl = isPages ? 'checkout.html' : 'checkout.html';
    const storeUrl = isPages ? 'index.html' : 'index.html';

    if (cart.length === 0) {
      listContainer.innerHTML = `
        <div class="cart-empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="1.6">
            <circle cx="9" cy="21" r="1"></circle>
            <circle cx="20" cy="21" r="1"></circle>
            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
          </svg>
          <h4>Your cart is empty</h4>
          <p>Explore our fresh drops and limited streetwear collections.</p>
          <a href="${storeUrl}" class="cart-explore-btn" onclick="if(window.toggleDesktopCart) toggleDesktopCart(false)">Explore Drops &rarr;</a>
        </div>
      `;

      if (summaryContainer) {
        summaryContainer.innerHTML = `
          <div class="cart-summary-title">Order Summary</div>
          <div class="cart-summary-rows">
            <div class="cart-summary-row">
              <span>Total Items</span>
              <span class="cart-summary-val">0 Items</span>
            </div>
            <div class="cart-summary-row">
              <span>Subtotal</span>
              <span class="cart-summary-val">₹0</span>
            </div>
            <div class="cart-summary-row">
              <span>Delivery</span>
              <span class="cart-summary-val">₹0</span>
            </div>
          </div>
          <hr class="cart-summary-divider">
          <div class="cart-summary-total">
            <span>Total</span>
            <span>₹0</span>
          </div>
          <button class="cart-checkout-btn disabled" disabled style="opacity: 0.5; cursor: not-allowed;">
            <span>Cart is Empty</span>
          </button>
        `;
      }
      return;
    }

    // Render Cart Items
    const productsPageUrl = isPages ? 'products.html' : 'products.html';

    listContainer.innerHTML = cart
      .map((item, index) => {
        const itemImg = formatAsset(item.image);
        const hasDiscount = item.mrp && item.mrp > item.price;
        const discountPct = hasDiscount ? Math.round(((item.mrp - item.price) / item.mrp) * 100) : 0;
        const pLink = item.slug ? `${productsPageUrl}?slug=${encodeURIComponent(item.slug)}` : productsPageUrl;

        return `
          <div class="cart-drawer-item" data-index="${index}" data-product-id="${item.productId}" data-size="${item.size}" data-color="${item.color}">
            <img src="${itemImg}" alt="${item.title}" class="cart-drawer-img" onerror="this.onerror=null;this.src='${formatAsset('assets/images/logo.png')}';this.classList.add('hype-logo-fallback-sm');">
            <div class="cart-drawer-info">
              <a href="${pLink}" class="cart-drawer-item-title" title="${item.title}">${item.title}</a>
              <div class="cart-drawer-price-row">
                <span class="cart-drawer-price">${formatINR(item.price)}</span>
                ${hasDiscount ? `<span class="cart-drawer-old-price">${formatINR(item.mrp)}</span>` : ''}
                ${hasDiscount ? `<span class="cart-item-save-badge">Save ${discountPct}%</span>` : ''}
              </div>
              <div class="cart-drawer-meta">Size: ${item.size} | Colour: ${item.color}</div>
              <div class="cart-drawer-bottom-actions">
                <div class="cart-qty-control">
                  <button type="button" class="cart-qty-btn cart-qty-minus cart-action-minus" data-cart-action="minus" data-index="${index}" data-product-id="${item.productId}" data-size="${item.size}" data-color="${item.color}" title="Decrease quantity">-</button>
                  <span class="cart-qty-value">${item.quantity}</span>
                  <button type="button" class="cart-qty-btn cart-qty-plus cart-action-plus" data-cart-action="plus" data-index="${index}" data-product-id="${item.productId}" data-size="${item.size}" data-color="${item.color}" title="Increase quantity">+</button>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                  <button type="button" class="cart-icon-btn cart-item-wishlist cart-action-wishlist" data-cart-action="wishlist" data-product-id="${item.productId}" data-index="${index}" title="Save to Wishlist">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                  </button>
                  <button type="button" class="cart-icon-btn delete-btn cart-item-delete cart-action-remove" data-cart-action="delete" data-index="${index}" data-product-id="${item.productId}" data-size="${item.size}" data-color="${item.color}" title="Remove item">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    // Render Order Summary
    if (summaryContainer) {
      summaryContainer.innerHTML = `
        <div class="cart-summary-title">Order Summary</div>
        <div class="cart-summary-rows">
          <div class="cart-summary-row">
            <span>Total Items</span>
            <span class="cart-summary-val">${totals.totalQty} Items</span>
          </div>
          <div class="cart-summary-row">
            <span>Subtotal</span>
            <span class="cart-summary-val">${formatINR(totals.subtotal)}</span>
          </div>
          ${totals.savings > 0 ? `
            <div class="cart-summary-row discount">
              <span>MRP Savings</span>
              <span class="cart-summary-val">-${formatINR(totals.savings)}</span>
            </div>
          ` : ''}
          <div class="cart-summary-row">
            <span>Delivery</span>
            <span class="cart-summary-val" style="color: ${totals.delivery === 0 ? '#34D399' : '#FFFFFF'}; font-weight: 700;">
              ${totals.delivery === 0 ? 'FREE' : '₹99'}
            </span>
          </div>
        </div>
        <hr class="cart-summary-divider">
        <div class="cart-summary-total">
          <span>Total</span>
          <span>${formatINR(totals.grandTotal)}</span>
        </div>
        <a href="${checkoutUrl}" class="cart-checkout-btn" style="text-decoration: none;">
          <span>Proceed to Checkout</span>
          <span>&rarr;</span>
        </a>
      `;
    }
  }

  // 7. Render Mobile Railing Cart Drawer
  function renderMobileDrawer() {
    const listContainer = document.querySelector('.cart-mobile-items');
    const summaryContainer = document.querySelector('.cart-mobile-summary');
    if (!listContainer) return;

    const cart = getCart();
    const totals = getCartTotals();
    const checkoutUrl = isPages ? 'checkout.html' : 'checkout.html';
    const storeUrl = isPages ? 'index.html' : 'index.html';

    if (cart.length === 0) {
      listContainer.innerHTML = `
        <div class="cart-empty-state" style="padding: 30px 16px;">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#64748B" stroke-width="1.6">
            <circle cx="9" cy="21" r="1"></circle>
            <circle cx="20" cy="21" r="1"></circle>
            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
          </svg>
          <h4 style="font-size: 15px; margin: 10px 0 4px; color: #FFFFFF;">Your cart is empty</h4>
          <p style="font-size: 12px; margin: 0 0 14px; color: #94A3B8;">Discover fresh drops & limited streetwear.</p>
          <a href="${storeUrl}" class="cart-explore-btn" onclick="if(window.toggleMobileCartRailing) toggleMobileCartRailing(false)">Explore Drops &rarr;</a>
        </div>
      `;

      if (summaryContainer) {
        summaryContainer.innerHTML = `
          <div class="cart-summary-title">Order Summary</div>
          <div class="cart-summary-rows">
            <div class="cart-summary-row">
              <span>Total Items</span>
              <span class="cart-summary-val">0 Items</span>
            </div>
            <div class="cart-summary-row">
              <span>Total</span>
              <span class="cart-summary-val">₹0</span>
            </div>
          </div>
        `;
      }

      // Update mobile checkout button
      const mobileCheckoutBtn = document.querySelector('.cart-mobile-checkout');
      if (mobileCheckoutBtn) {
        mobileCheckoutBtn.disabled = true;
        mobileCheckoutBtn.style.opacity = '0.5';
        mobileCheckoutBtn.style.cursor = 'not-allowed';
        mobileCheckoutBtn.textContent = 'Cart is Empty';
      }
      return;
    }

    // Render Mobile Cart Items
    const productsPageUrl = isPages ? 'products.html' : 'products.html';

    listContainer.innerHTML = cart
      .map((item, index) => {
        const itemImg = formatAsset(item.image);
        const hasDiscount = item.mrp && item.mrp > item.price;
        const discountPct = hasDiscount ? Math.round(((item.mrp - item.price) / item.mrp) * 100) : 0;
        const pLink = item.slug ? `${productsPageUrl}?slug=${encodeURIComponent(item.slug)}` : productsPageUrl;

        return `
          <div class="cart-mobile-item" data-index="${index}" data-product-id="${item.productId}" data-size="${item.size}" data-color="${item.color}">
            <img src="${itemImg}" alt="${item.title}" class="cart-mobile-item-img" onerror="this.onerror=null;this.src='${formatAsset('assets/images/logo.png')}';this.classList.add('hype-logo-fallback-sm');">
            <div class="cart-mobile-item-details">
              <a href="${pLink}" class="cart-mobile-item-name" title="${item.title}">${item.title}</a>
              <div class="cart-mobile-price-row">
                <span class="cart-mobile-price">${formatINR(item.price)}</span>
                ${hasDiscount ? `<span class="cart-mobile-price-old">${formatINR(item.mrp)}</span>` : ''}
                ${hasDiscount ? `<span class="cart-item-save-badge">Save ${discountPct}%</span>` : ''}
              </div>
              <div style="font-size: 11px; color: #94A3B8; margin-bottom: 4px;">Size: ${item.size} | Colour: ${item.color}</div>
              <div class="cart-mobile-bottom-row">
                <div class="cart-mobile-qty">
                  <button type="button" class="cart-mobile-qty-btn cart-qty-minus cart-action-minus" data-cart-action="minus" data-index="${index}" data-product-id="${item.productId}" data-size="${item.size}" data-color="${item.color}">-</button>
                  <span class="cart-mobile-qty-val">${item.quantity}</span>
                  <button type="button" class="cart-mobile-qty-btn cart-qty-plus cart-action-plus" data-cart-action="plus" data-index="${index}" data-product-id="${item.productId}" data-size="${item.size}" data-color="${item.color}">+</button>
                </div>
                <div class="cart-mobile-actions">
                  <button type="button" class="cart-icon-btn cart-item-wishlist cart-action-wishlist" data-cart-action="wishlist" data-product-id="${item.productId}" data-index="${index}" title="Save to Wishlist">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
                  </button>
                  <button type="button" class="cart-icon-btn delete-btn cart-item-delete cart-action-remove" data-cart-action="delete" data-index="${index}" data-product-id="${item.productId}" data-size="${item.size}" data-color="${item.color}" title="Remove item">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    // Render Mobile Order Summary
    if (summaryContainer) {
      summaryContainer.innerHTML = `
        <div class="cart-summary-title">Order Summary</div>
        <div class="cart-summary-rows">
          <div class="cart-summary-row">
            <span>Subtotal (${totals.totalQty} items)</span>
            <span class="cart-summary-val">${formatINR(totals.subtotal)}</span>
          </div>
          ${totals.savings > 0 ? `
            <div class="cart-summary-row discount">
              <span>Savings</span>
              <span class="cart-summary-val">-${formatINR(totals.savings)}</span>
            </div>
          ` : ''}
          <div class="cart-summary-row">
            <span>Delivery</span>
            <span class="cart-summary-val" style="color: ${totals.delivery === 0 ? '#34D399' : '#FFFFFF'}; font-weight: 700;">
              ${totals.delivery === 0 ? 'FREE' : '₹99'}
            </span>
          </div>
        </div>
        <hr class="cart-summary-divider">
        <div class="cart-summary-total">
          <span>Total</span>
          <span>${formatINR(totals.grandTotal)}</span>
        </div>
      `;
    }

    // Update mobile checkout button
    const mobileCheckoutBtn = document.querySelector('.cart-mobile-checkout');
    if (mobileCheckoutBtn) {
      mobileCheckoutBtn.disabled = false;
      mobileCheckoutBtn.style.opacity = '1';
      mobileCheckoutBtn.style.cursor = 'pointer';
      mobileCheckoutBtn.textContent = 'Proceed to Checkout →';
      mobileCheckoutBtn.onclick = () => {
        window.location.href = checkoutUrl;
      };
    }
  }

  // 8. Wishlist Action from Cart Drawer
  async function handleCartWishlist(productId, btn) {
    const token = localStorage.getItem('hype_user_token');
    const returnUrl = window.location.href;
    const loginUrl = (isPages ? 'login.html' : 'login.html') + '?redirect=' + encodeURIComponent(returnUrl) + '&action=wishlist';

    if (!token) {
      if (productId) {
        sessionStorage.setItem('hype_pending_wishlist', productId);
      }
      window.location.href = loginUrl;
      return;
    }

    if (!productId) {
      window.location.href = (isPages ? 'profile.html' : 'profile.html') + '#wishlist';
      return;
    }

    const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? 'http://localhost:5000/api'
      : ((window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/')) ? '/hype/api' : '/api');

    try {
      if (btn) {
        btn.style.opacity = '0.5';
        btn.style.pointerEvents = 'none';
      }
      const res = await fetch(`${API_BASE}/auth/wishlist/toggle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ productId }),
      });
      const data = await res.json();
      if (data.success) {
        showCartToast(data.inWishlist ? 'Saved to your Wishlist ♥' : 'Removed from Wishlist');
        const svg = btn ? btn.querySelector('svg') : null;
        if (svg) {
          if (data.inWishlist) {
            svg.setAttribute('fill', '#FFEABD');
            svg.setAttribute('stroke', '#FFEABD');
          } else {
            svg.setAttribute('fill', 'none');
            svg.setAttribute('stroke', 'currentColor');
          }
        }
      } else {
        showCartToast(data.error || 'Failed to update wishlist', false);
      }
    } catch (_) {
      showCartToast('Network error updating wishlist', false);
    } finally {
      if (btn) {
        btn.style.opacity = '1';
        btn.style.pointerEvents = 'auto';
      }
    }
  }

  // 9. Render All Drawers & Badges
  function renderAll() {
    updateBadges();
    renderDesktopDrawer();
    renderMobileDrawer();
  }

  // Helper: Open / Close Desktop & Mobile Cart Drawers
  function isDesktopCartOpen() {
    const overlay = document.getElementById('desktopCartOverlay');
    const backdrop = document.getElementById('desktopCartBackdrop');
    const drawer = document.querySelector('.desktop-cart-drawer');
    return Boolean(
      (overlay && (overlay.classList.contains('active') || overlay.classList.contains('open'))) ||
      (backdrop && (backdrop.classList.contains('active') || backdrop.classList.contains('open'))) ||
      (drawer && (drawer.classList.contains('active') || drawer.classList.contains('open')))
    );
  }

  function openDesktopCart() {
    if (typeof window.toggleDesktopCart === 'function') {
      window.toggleDesktopCart(true);
    } else {
      const overlay = document.getElementById('desktopCartOverlay');
      if (overlay) overlay.classList.add('active');
      const drawer = document.querySelector('.desktop-cart-drawer');
      if (drawer) drawer.classList.add('active');
    }
    renderDesktopDrawer();
  }

  function closeDesktopCart() {
    if (typeof window.toggleDesktopCart === 'function') {
      window.toggleDesktopCart(false);
    } else {
      const overlay = document.getElementById('desktopCartOverlay');
      if (overlay) overlay.classList.remove('active');
      const drawer = document.querySelector('.desktop-cart-drawer');
      if (drawer) drawer.classList.remove('active');
    }
  }

  function openCartDrawer() {
    if (window.innerWidth >= 1024) {
      openDesktopCart();
    } else {
      if (typeof window.toggleMobileCartRailing === 'function') {
        window.toggleMobileCartRailing(true);
      }
      renderMobileDrawer();
    }
  }

  // Helper: Detect if any mobile railing drawer or modal overlay is currently open
  function isAnyMobileDrawerOpen() {
    const railing = document.querySelector('.mobile-railing');
    if (railing && !railing.classList.contains('drawer-closing')) {
      if (
        railing.classList.contains('cart-expanded') ||
        railing.classList.contains('menu-expanded') ||
        railing.classList.contains('search-expanded') ||
        railing.classList.contains('profile-expanded')
      ) {
        return true;
      }
    }
    const mobileDrawer = document.querySelector('.mobile-cart-drawer.open, .mobile-cart-drawer.active, #mobileCartDrawer.open, #mobileCartDrawer.active');
    if (mobileDrawer) return true;
    if (document.body.classList.contains('cart-drawer-open')) return true;
    const backdrop = document.getElementById('mobileRailingBackdrop');
    if (backdrop && backdrop.classList.contains('active')) return true;
    const pdpDesc = document.getElementById('pdpDescModal');
    if (pdpDesc && pdpDesc.classList.contains('active')) return true;
    const pdpLightbox = document.getElementById('pdpLightboxModal');
    if (pdpLightbox && pdpLightbox.classList.contains('active')) return true;
    return false;
  }

  // Helper: Close all open mobile drawers cleanly and reset active gold highlights
  function closeAllMobileDrawers(immediate = false) {
    if (typeof window.closeAllMobileDrawers === 'function') {
      window.closeAllMobileDrawers(immediate);
    }
    if (typeof window.toggleMobileCartRailing === 'function') {
      window.toggleMobileCartRailing(false, immediate);
    }
    if (typeof window.toggleMobileMenuRailing === 'function') {
      window.toggleMobileMenuRailing(false, immediate);
    }
    if (typeof window.toggleMobileSearchRailing === 'function') {
      window.toggleMobileSearchRailing(false, immediate);
    }
    if (typeof window.toggleMobileProfileRailing === 'function') {
      window.toggleMobileProfileRailing(false, immediate);
    }
    if (typeof window.closePdpModal === 'function') {
      window.closePdpModal('pdpDescModal');
      window.closePdpModal('pdpLightboxModal');
    }

    const railing = document.querySelector('.mobile-railing');
    if (railing) {
      railing.classList.remove('search-expanded', 'profile-expanded', 'cart-expanded', 'menu-expanded', 'drawer-closing');
    }
    const cartBtn = document.getElementById('railCartBtn');
    if (cartBtn) cartBtn.classList.remove('active');
    const menuBtn = document.getElementById('railMenuBtn');
    if (menuBtn) menuBtn.classList.remove('active');
    const searchBtn = document.getElementById('railSearchBtn');
    if (searchBtn) searchBtn.classList.remove('active');
    const allBtn = document.getElementById('railAllBtn');
    if (allBtn) allBtn.classList.remove('active');
    const backdrop = document.getElementById('mobileRailingBackdrop');
    if (backdrop) backdrop.classList.remove('active');
    document.body.style.overflow = '';
  }

  // 10. Bulletproof Global Event Delegation: Cart Actions & Buttons (Capture Phase)
  function handleCartGlobalClick(e) {
    // 0. EXEMPT PROFILE CLICKS IMMEDIATELY:
    // Never intercept, stopPropagation, or preventDefault on profile triggers or dropdowns
    if (e.target.closest('#desktopProfileBtn, #railProfileBtn, #desktopProfileDropdown, #desktopProfileOverlay, .profile-btn, [data-profile-trigger]')) {
      return;
    }

    // 1. Mobile Railing Back Button (#railBackBtn / [title="Back"])
    // If any drawer or overlay is open, close it cleanly first and stay on the PDP!
    const backTrigger = e.target.closest('#railBackBtn, .rail-back-btn, .mobile-railing a[title="Back"], .rail-top a[title="Back"], [data-rail-back]');
    if (backTrigger) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      if (isAnyMobileDrawerOpen()) {
        closeAllMobileDrawers();
        return;
      }

      // No drawers open -> Perform normal back navigation
      if (window.history.length > 1) {
        window.history.back();
      } else {
        const isPages = window.location.pathname.includes('/pages/');
        window.location.href = isPages ? 'index.html' : 'index.html';
      }
      return;
    }

    // 2. Mobile Railing Cart Button (#railCartBtn)
    const railCartTrigger = e.target.closest('#railCartBtn, [data-open-mobile-cart]');
    if (railCartTrigger) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const railing = document.querySelector('.mobile-railing');
      const isCartOpen = railing && railing.classList.contains('cart-expanded');
      if (typeof window.toggleMobileCartRailing === 'function') {
        window.toggleMobileCartRailing(!isCartOpen);
      } else {
        if (isCartOpen) {
          closeAllMobileDrawers();
        } else {
          openCartDrawer();
        }
      }
      return;
    }

    // Desktop Cart Trigger Button (#desktopCartBtn, .cart-btn, [data-open-cart])
    const cartTrigger = e.target.closest('#desktopCartBtn, .cart-btn, [data-open-cart]');
    if (cartTrigger) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (window.innerWidth >= 1024) {
        if (isDesktopCartOpen()) {
          closeDesktopCart();
        } else {
          openDesktopCart();
        }
      } else {
        if (typeof window.toggleMobileCartRailing === 'function') {
          window.toggleMobileCartRailing();
        }
      }
      return;
    }

    // Cart Close Button (#desktopCartDrawerClose, [data-close-cart], .cart-drawer-close)
    const closeBtn = e.target.closest('#desktopCartDrawerClose, [data-close-cart], .cart-drawer-close, .desktop-cart-close');
    if (closeBtn) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      closeDesktopCart();
      if (typeof window.toggleMobileCartRailing === 'function') {
        window.toggleMobileCartRailing(false);
      }
      const cartBtn = document.getElementById('railCartBtn');
      if (cartBtn) cartBtn.classList.remove('active');
      return;
    }

    // Minus Quantity Button
    const minusBtn = e.target.closest('[data-cart-action="minus"], .cart-qty-minus, .cart-action-minus');
    if (minusBtn) {
      e.preventDefault();
      e.stopPropagation();
      const idx = minusBtn.dataset.index !== undefined ? parseInt(minusBtn.dataset.index, 10) : -1;
      const productId = minusBtn.dataset.productId;
      const size = minusBtn.dataset.size;
      const color = minusBtn.dataset.color;
      if (productId && (size || color)) {
        updateQuantity({ productId, size, color }, -1);
      } else {
        updateQuantity(idx, -1);
      }
      return;
    }

    // Plus Quantity Button
    const plusBtn = e.target.closest('[data-cart-action="plus"], .cart-qty-plus, .cart-action-plus');
    if (plusBtn) {
      e.preventDefault();
      e.stopPropagation();
      const idx = plusBtn.dataset.index !== undefined ? parseInt(plusBtn.dataset.index, 10) : -1;
      const productId = plusBtn.dataset.productId;
      const size = plusBtn.dataset.size;
      const color = plusBtn.dataset.color;
      if (productId && (size || color)) {
        updateQuantity({ productId, size, color }, 1);
      } else {
        updateQuantity(idx, 1);
      }
      return;
    }

    // Remove Single Item Button
    const deleteBtn = e.target.closest('[data-cart-action="delete"], .cart-item-delete, .cart-action-remove');
    if (deleteBtn) {
      e.preventDefault();
      e.stopPropagation();
      const idx = deleteBtn.dataset.index !== undefined ? parseInt(deleteBtn.dataset.index, 10) : -1;
      const productId = deleteBtn.dataset.productId;
      const size = deleteBtn.dataset.size;
      const color = deleteBtn.dataset.color;
      if (productId && (size || color)) {
        removeFromCart({ productId, size, color });
      } else {
        removeFromCart(idx);
      }
      return;
    }

    // Wishlist Button in Cart Drawer
    const wishBtn = e.target.closest('[data-cart-action="wishlist"], .cart-item-wishlist, .cart-action-wishlist');
    if (wishBtn) {
      e.preventDefault();
      e.stopPropagation();
      const productId = wishBtn.dataset.productId;
      handleCartWishlist(productId, wishBtn);
      return;
    }

    // Delete All Button (Strictly guarded)
    const clearBtn = e.target.closest('#clearCartBtn, [data-cart-action="clear"]');
    if (clearBtn) {
      // 1. Explicit Guard: NEVER fire if header Profile or Cart triggers were clicked
      if (e.target.closest('#desktopCartBtn, #railCartBtn, #desktopProfileBtn, #railProfileBtn, .desktop-action-btn, .rail-item')) {
        return;
      }

      // 2. Explicit Guard: Cart drawer/dropdown MUST currently be open
      const isDrawerOpen = isDesktopCartOpen() || isAnyMobileDrawerOpen();
      if (!isDrawerOpen) {
        return;
      }

      // 3. Explicit Guard: NEVER fire if cart is already empty
      const cart = getCart();
      if (!cart || cart.length === 0) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      if (typeof window.hypeConfirm === 'function') {
        window.hypeConfirm({
          title: 'Empty Cart',
          message: 'Are you sure you want to remove all items from your cart?',
          confirmText: 'Empty Cart',
          cancelText: 'Cancel',
          danger: true,
        }).then((confirmed) => {
          if (confirmed) clearCart();
        });
      } else {
        clearCart();
      }
      return;
    }

    // Product Card Quick-Add "+" Button
    const quickAddBtn = e.target.closest('.add-to-cart-btn');
    if (quickAddBtn) {
      e.preventDefault();
      e.stopPropagation();

      const card = quickAddBtn.closest('.product-card');
      if (!card) return;

      const titleEl = card.querySelector('.product-name a, .product-name');
      const priceEl = card.querySelector('.price-current');
      const mrpEl = card.querySelector('.price-old');
      const imgEl = card.querySelector('.product-image-box img, .product-card img');
      const slug = card.dataset.slug || (titleEl && titleEl.getAttribute('href') ? titleEl.getAttribute('href').split('slug=')[1] : '');

      const title = titleEl ? titleEl.textContent.trim() : 'HYPE Essential';
      const rawPrice = priceEl ? priceEl.textContent.replace(/[^0-9]/g, '') : '1299';
      const price = parseInt(rawPrice, 10) || 1299;
      const rawMrp = mrpEl ? mrpEl.textContent.replace(/[^0-9]/g, '') : '';
      const mrp = rawMrp ? parseInt(rawMrp, 10) : price;
      const image = imgEl ? imgEl.getAttribute('src') || '' : '';
      const productId = quickAddBtn.dataset.productId || (card && (card.dataset.productId || card.dataset.id)) || slug || `prod_${Date.now()}`;

      const defaultSize = card.dataset.defaultSize || 'M';

      addToCart({
        productId,
        title,
        slug,
        price,
        mrp,
        image,
        size: defaultSize,
        color: 'Standard',
        quantity: 1,
      });
      return;
    }

    // PDP Desktop & Mobile "Add to Cart" Button
    const pdpAddCartBtn = e.target.closest('#pdpAddToCartBtn, .btn-add-cart, .btn-add-to-cart, .pdp-add-cart-btn, #mobileAddToCartBtn, .mobile-add-cart-btn');
    if (pdpAddCartBtn) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      handlePdpAddToCart(false);
      return;
    }

    // PDP Desktop & Mobile "Buy Now" Button
    const pdpBuyNowBtn = e.target.closest('#pdpBuyNowBtn, .btn-buy-now, .pdp-buy-now-btn, .mobile-buy-btn, #mobileBuyNowBtn');
    if (pdpBuyNowBtn) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      handlePdpAddToCart(true);
      return;
    }
  }

  // Register in capture phase (true) so header or dropdown stopPropagation cannot block cart actions
  document.addEventListener('click', handleCartGlobalClick, true);

  // Helper: Read active product specifications on PDP (resolving per-size price/MRP/stock) and add to cart
  function handlePdpAddToCart(isBuyNow = false) {
    const titleEl = document.querySelector('.pdp-title');
    const priceEl = document.querySelector('.price-main');
    const mrpEl = document.querySelector('.price-strike');
    const mainImg = document.querySelector('.pdp-main-img');
    const activeSizeBtn = document.querySelector('.size-btn.active');
    const activeColorLabel = document.getElementById('selectedColorName');
    const activeColorBtn = document.querySelector('.color-swatch-btn.active');

    const pdpProd = window.currentPdpProduct || null;
    const size = activeSizeBtn ? activeSizeBtn.dataset.size || activeSizeBtn.textContent.trim() : 'M';

    let resolvedPrice = null;
    let resolvedMrp = null;
    let resolvedStock = null;
    if (pdpProd) {
      const spList = Array.isArray(pdpProd.sizePricing) ? pdpProd.sizePricing : [];
      const match = spList.find((e) => e && e.size && String(e.size).trim().toLowerCase() === size.toLowerCase());
      resolvedPrice = match && match.sellingPrice !== null && match.sellingPrice !== undefined ? Number(match.sellingPrice) : Number(pdpProd.price || 0);
      resolvedMrp = match && match.mrp !== null && match.mrp !== undefined ? Number(match.mrp) : (pdpProd.originalPrice ? Number(pdpProd.originalPrice) : resolvedPrice);
      resolvedStock = match && match.stock !== null && match.stock !== undefined ? Number(match.stock) : Number(pdpProd.stock !== undefined ? pdpProd.stock : 50);
      if (resolvedStock <= 0) {
        showCartToast(`Size ${size} is currently out of stock.`);
        return;
      }
    }

    const title = titleEl ? titleEl.textContent.trim() : (pdpProd ? pdpProd.name : 'HYPE Streetwear Piece');
    const domPrice = priceEl ? parseInt(priceEl.textContent.replace(/[^0-9]/g, ''), 10) : 0;
    const price = resolvedPrice !== null ? resolvedPrice : (domPrice || 1299);

    let mrp = price;
    if (resolvedMrp !== null) {
      mrp = Math.max(price, resolvedMrp);
    } else if (mrpEl && mrpEl.textContent.trim()) {
      const rawMrp = mrpEl.textContent.replace(/[^0-9]/g, '');
      if (rawMrp) mrp = parseInt(rawMrp, 10);
    }

    const image = mainImg ? mainImg.getAttribute('src') : (pdpProd && pdpProd.images ? pdpProd.images[0] : '');
    const color = activeColorLabel && activeColorLabel.textContent.trim()
      ? activeColorLabel.textContent.trim()
      : (activeColorBtn ? activeColorBtn.dataset.color || 'Standard' : 'Standard');

    const urlParams = new URLSearchParams(window.location.search);
    const slug = (window.currentPdpProduct && window.currentPdpProduct.slug) || urlParams.get('slug') || '';
    const productId = (window.currentPdpProduct && (window.currentPdpProduct._id || window.currentPdpProduct.id)) || slug || `pdp_${Date.now()}`;

    // 1. Buy Now: Isolate directly to sessionStorage without modifying localStorage hype_cart
    if (isBuyNow) {
      const buyNowItem = {
        productId,
        title,
        slug,
        image,
        price,
        mrp,
        size,
        color,
        quantity: 1,
      };
      sessionStorage.setItem('hype_buy_now_item', JSON.stringify([buyNowItem]));
      const checkoutUrl = (isPages ? 'checkout.html' : 'checkout.html') + '?mode=buynow';
      window.location.href = checkoutUrl;
      return;
    }

    // 2. Normal Add to Cart & open drawer
    addToCart(
      {
        productId,
        title,
        slug,
        price,
        mrp,
        image,
        size,
        color,
        quantity: 1,
      },
      true // open drawer
    );
  }

  // 10. Expose Public API on window.HypeCart & window.hypeCart
  const cartApi = {
    getCart,
    saveCart,
    addToCart,
    addItem: addToCart,
    updateQuantity,
    updateQty: updateQuantity,
    removeFromCart,
    removeItem: removeFromCart,
    clearCart,
    getTotals: getCartTotals,
    updateBadges,
    render: renderAll,
    showToast: showCartToast,
    handleWishlistClick: handleCartWishlist,
    openDesktopCart,
    closeDesktopCart,
    isDesktopCartOpen,
    openCartDrawer,
    closeAllMobileDrawers,
    isAnyMobileDrawerOpen,
    getSessionId: getCartSessionId,
    resetSessionId: resetCartSessionId,
    syncActivity: syncCartActivity,
    syncCartActivity,
    getCartSessionId,
  };

  window.HypeCart = cartApi;
  window.hypeCart = cartApi;
  window.openDesktopCart = openDesktopCart;
  window.closeDesktopCart = closeDesktopCart;
  window.isDesktopCartOpen = isDesktopCartOpen;
  window.openCartDrawer = openCartDrawer;
  window.closeAllMobileDrawers = closeAllMobileDrawers;
  window.isAnyMobileDrawerOpen = isAnyMobileDrawerOpen;
  window.handleWishlistClick = handleCartWishlist;
  window.getCartSessionId = getCartSessionId;

  // 11. Initial Run & Event Listeners
  function handleInitialLoad() {
    renderAll();
    if (getCart().length > 0) {
      syncCartActivity('cart');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', handleInitialLoad);
  } else {
    handleInitialLoad();
  }

  window.addEventListener('load', updateBadges);

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY || !e.key) {
      renderAll();
    }
  });
})();
