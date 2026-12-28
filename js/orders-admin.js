/**
 * HYPE E-Commerce - Order Management & Fulfillment Controller
 * Dedicated Page Controller: admin/orders.html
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

  const STATUS_CLASSES = {
    pending: 'status-pending',
    confirmed: 'status-confirmed',
    processing: 'status-processing',
    shipped: 'status-shipped',
    delivered: 'status-delivered',
    cancelled: 'status-cancelled',
  };

  const STATUS_DOT_COLORS = {
    pending: '#FBBF24',
    confirmed: '#60A5FA',
    processing: '#C084FC',
    shipped: '#38BDF8',
    delivered: '#4ADE80',
    cancelled: '#F87171',
  };

  const state = {
    filter: 'all',
    searchQuery: '',
    orders: [],
    kpis: {
      totalOrders: 0,
      pendingCount: 0,
      activeFulfillmentCount: 0,
      deliveredCount: 0,
      totalRevenue: 0,
    },
    selectedOrder: null,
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

  function cleanPhoneNumber(phone) {
    if (!phone) return '';
    let digits = String(phone).replace(/\D/g, '');
    if (digits.length === 10) {
      digits = '91' + digits;
    }
    return digits;
  }

  function formatCurrency(amount) {
    const num = Number(amount) || 0;
    return '₹' + num.toLocaleString('en-IN');
  }

  function formatDateIST(dateStr) {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '-';
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (_) {
      return '-';
    }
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
   * Main Fetch: loads orders & KPI summaries from /api/admin/orders
   */
  async function fetchOrders() {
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

      const res = await fetch(`${API_BASE}/admin/orders?${params.toString()}`, {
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
        state.orders = Array.isArray(data.orders) ? data.orders : [];
        if (data.kpis) {
          state.kpis = data.kpis;
        }
        renderKPIs();
        renderOrdersTable();

        // Synchronize sidebar badge
        if (window.AdminSidebar && typeof window.AdminSidebar.fetchBadges === 'function') {
          window.AdminSidebar.fetchBadges();
        }
      } else {
        showToast(data.message || 'Error fetching orders.', 'error');
      }
    } catch (err) {
      console.error('[Orders Fetch Error]:', err);
      showToast('Network error loading orders.', 'error');
    }
  }

  /**
   * Render KPI Summary Cards
   */
  function renderKPIs() {
    const kpiTotal = document.getElementById('kpiTotalOrders');
    const kpiPending = document.getElementById('kpiPendingOrders');
    const kpiFulfillment = document.getElementById('kpiActiveFulfillment');
    const kpiDelivered = document.getElementById('kpiDeliveredRevenue');

    if (kpiTotal) kpiTotal.textContent = String(state.kpis.totalOrders || 0);
    if (kpiPending) kpiPending.textContent = String(state.kpis.pendingCount || 0);
    if (kpiFulfillment) kpiFulfillment.textContent = String(state.kpis.activeFulfillmentCount || 0);
    if (kpiDelivered) kpiDelivered.textContent = formatCurrency(state.kpis.totalRevenue || 0);
  }

  /**
   * Render Responsive Orders Table
   */
  function renderOrdersTable() {
    const tbody = document.getElementById('ordersTbody');
    const emptyState = document.getElementById('ordersEmptyState');
    const emptyMsg = document.getElementById('ordersEmptyMessage');

    if (!tbody) return;

    if (!state.orders || state.orders.length === 0) {
      tbody.innerHTML = '';
      if (emptyState) {
        emptyState.style.display = 'block';
        if (emptyMsg) {
          emptyMsg.textContent = state.searchQuery
            ? `No orders matching "${state.searchQuery}".`
            : `There are currently no orders in the "${state.filter}" category.`;
        }
      }
      return;
    }

    if (emptyState) emptyState.style.display = 'none';

    tbody.innerHTML = state.orders
      .map((order) => {
        const orderId = order._id;
        const orderNum = order.orderNumber || orderId.slice(-6).toUpperCase();
        const customerName = order.customer?.name || order.shippingAddress?.fullName || 'Guest Customer';
        const customerPhone = order.customer?.phone || order.shippingAddress?.phone || '';
        const customerEmail = order.customer?.email || '';

        // Status normalization
        const currentStatus = (order.status || 'Pending').toLowerCase();
        const displayStatus = (order.status || 'Pending').charAt(0).toUpperCase() + (order.status || 'Pending').slice(1).toLowerCase();
        const dotColor = STATUS_DOT_COLORS[currentStatus] || '#FBBF24';

        // Payment method styling
        const paymentMethod = (order.paymentMethod || 'COD').toUpperCase();
        let paymentPillClass = 'cod';
        if (paymentMethod === 'UPI') paymentPillClass = 'upi';
        else if (paymentMethod === 'CARD') paymentPillClass = 'card';

        const paymentStatus = order.paymentStatus ? order.paymentStatus.toUpperCase() : 'PENDING';

        // Items preview
        const items = Array.isArray(order.items) ? order.items : [];
        const totalItemsCount = items.reduce((sum, it) => sum + (it.quantity || 1), 0);
        const thumbs = items.slice(0, 3).map((it) => {
          const imgSrc = resolveProductImage(it.image);
          return `<img src="${escapeHtml(imgSrc)}" class="order-item-thumb" alt="${escapeHtml(it.title || 'Product')}" onerror="this.src='${DARK_PLACEHOLDER_URI}'" title="${escapeHtml(it.title || '')} (${it.quantity || 1})">`;
        }).join('');
        const moreBadge = items.length > 3 ? `<span class="order-items-more">+${items.length - 3}</span>` : '';

        return `
          <tr data-order-id="${orderId}">
            <!-- 1. Order ID & Payment Pill -->
            <td>
              <div style="display: flex; align-items: center; gap: 6px;">
                <a href="javascript:void(0)" class="order-id-badge" onclick="window.OrdersAdmin.openDetails('${orderId}')">
                  #${escapeHtml(orderNum)}
                </a>
                <span class="payment-pill ${paymentPillClass}">${escapeHtml(paymentMethod)}</span>
              </div>
            </td>

            <!-- 2. Customer Profile -->
            <td>
              <div>
                <div style="font-weight: 600; color: #F8FAFC; font-size: 13.5px;">${escapeHtml(customerName)}</div>
                <div style="display: flex; align-items: center; gap: 8px; margin-top: 2px;">
                  ${customerPhone ? `<a href="tel:+${cleanPhoneNumber(customerPhone)}" style="color: #60A5FA; font-size: 11.5px; text-decoration: none;" title="Call Customer">${escapeHtml(customerPhone)}</a>` : ''}
                  ${customerEmail ? `<span style="color: #64748B; font-size: 11.5px;" title="${escapeHtml(customerEmail)}">${escapeHtml(customerEmail)}</span>` : ''}
                </div>
              </div>
            </td>

            <!-- 3. Items Preview -->
            <td>
              <div class="order-items-strip">
                ${thumbs}
                ${moreBadge}
                <span style="font-size: 12px; color: #94A3B8; margin-left: 4px;">${totalItemsCount} ${totalItemsCount === 1 ? 'item' : 'items'}</span>
              </div>
            </td>

            <!-- 4. Total Amount -->
            <td>
              <div>
                <div style="font-weight: 700; color: #4ADE80; font-size: 13.5px;">${formatCurrency(order.totalAmount)}</div>
                <span style="font-size: 10.5px; color: ${paymentStatus === 'PAID' ? '#34D399' : '#94A3B8'}; text-transform: uppercase; font-weight: 600;">${escapeHtml(paymentStatus)}</span>
              </div>
            </td>

            <!-- 5. Created Date IST -->
            <td>
              <div style="font-size: 12px; color: #94A3B8;">${formatDateIST(order.createdAt)}</div>
            </td>

            <!-- 6. Status Dropdown Selector -->
            <td>
              <div class="order-select-wrapper">
                <span class="select-dot-indicator" style="background: ${dotColor}; box-shadow: 0 0 6px ${dotColor};"></span>
                <select class="order-status-select" data-custom-enhanced="true" onchange="window.OrdersAdmin.updateOrderStatus('${orderId}', this.value, this)">
                  <option value="Pending" ${currentStatus === 'pending' ? 'selected' : ''}>Pending</option>
                  <option value="Confirmed" ${currentStatus === 'confirmed' ? 'selected' : ''}>Confirmed</option>
                  <option value="Processing" ${currentStatus === 'processing' ? 'selected' : ''}>Processing</option>
                  <option value="Shipped" ${currentStatus === 'shipped' ? 'selected' : ''}>Shipped</option>
                  <option value="Delivered" ${currentStatus === 'delivered' ? 'selected' : ''}>Delivered</option>
                  <option value="Cancelled" ${currentStatus === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                </select>
                <svg class="select-arrow-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
              </div>
            </td>

            <!-- 7. Row Actions -->
            <td style="text-align: right;">
              <div style="display: inline-flex; align-items: center; gap: 8px;">
                <a href="../invoice.html?orderId=${encodeURIComponent(orderId)}&role=admin" target="_blank" class="btn-icon" title="View Tax Invoice" aria-label="Tax Invoice" style="padding: 6px; border-radius: 8px; background: rgba(255, 234, 189, 0.08); border: 1px solid rgba(255, 234, 189, 0.25); color: #FFEABD; text-decoration: none; display: inline-flex; align-items: center; justify-content: center;">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"></path>
                  </svg>
                </a>
                <button class="btn-icon" title="View Order Details" onclick="window.OrdersAdmin.openDetails('${orderId}')" aria-label="View Details" style="padding: 6px; border-radius: 8px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); color: #94A3B8; cursor: pointer;">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                    <circle cx="12" cy="12" r="3"></circle>
                  </svg>
                </button>
                <button class="btn-icon" title="Delete Order" onclick="window.OrdersAdmin.deleteOrder('${orderId}', '${orderNum}')" aria-label="Delete Order" style="padding: 6px; border-radius: 8px; background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.2); color: #EF4444; cursor: pointer;">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  </svg>
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  /**
   * Live status updater: updates status immediately via PATCH
   */
  async function updateOrderStatus(orderId, newStatus, selectElement) {
    try {
      const res = await fetch(`${API_BASE}/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Order status updated to ${newStatus}.`);

        // Update dot indicator color
        if (selectElement) {
          const wrapper = selectElement.closest('.order-select-wrapper');
          if (wrapper) {
            const dot = wrapper.querySelector('.select-dot-indicator');
            const color = STATUS_DOT_COLORS[newStatus.toLowerCase()] || '#FBBF24';
            if (dot) {
              dot.style.background = color;
              dot.style.boxShadow = `0 0 6px ${color}`;
            }
          }
        }

        // Update local object
        const order = state.orders.find((o) => o._id === orderId);
        if (order) {
          order.status = newStatus;
          order.orderStatus = newStatus;
        }

        // Refresh KPIs & sidebar badge in background
        fetchOrders();
      } else {
        showToast(data.message || 'Failed to update order status.', 'error');
        fetchOrders(); // Rollback UI
      }
    } catch (err) {
      console.error('[Update Order Status Error]:', err);
      showToast('Error updating status.', 'error');
      fetchOrders();
    }
  }

  /**
   * Open Order Details & Fulfillment Modal
   */
  function openDetails(orderId) {
    const order = state.orders.find((o) => o._id === orderId);
    if (!order) {
      showToast('Order not found.', 'error');
      return;
    }
    state.selectedOrder = order;

    const modal = document.getElementById('orderDetailsModal');
    if (!modal) return;

    // Header info
    const orderNum = order.orderNumber || order._id.slice(-6).toUpperCase();
    const modalOrderId = document.getElementById('modalOrderId');
    const modalOrderDate = document.getElementById('modalOrderDate');
    const modalStatusBadge = document.getElementById('modalStatusBadge');
    const modalStatusText = document.getElementById('modalStatusText');

    if (modalOrderId) modalOrderId.textContent = `#${orderNum}`;
    if (modalOrderDate) modalOrderDate.textContent = formatDateIST(order.createdAt);

    const normStatus = (order.status || 'Pending').toLowerCase();
    const displayStatus = (order.status || 'Pending').charAt(0).toUpperCase() + (order.status || 'Pending').slice(1).toLowerCase();
    if (modalStatusBadge) {
      modalStatusBadge.className = `order-status-badge ${STATUS_CLASSES[normStatus] || 'status-pending'}`;
    }
    if (modalStatusText) modalStatusText.textContent = displayStatus;

    // Contact buttons
    const phone = order.customer?.phone || order.shippingAddress?.phone || '';
    const cleanPhone = cleanPhoneNumber(phone);
    const customerName = order.customer?.name || order.shippingAddress?.fullName || 'Customer';

    const waBtn = document.getElementById('modalWhatsAppBtn');
    const callBtn = document.getElementById('modalCallBtn');
    const invoiceBtn = document.getElementById('modalInvoiceBtn');

    if (invoiceBtn) {
      invoiceBtn.href = `../invoice.html?orderId=${encodeURIComponent(orderId)}&role=admin`;
    }

    if (waBtn) {
      if (cleanPhone) {
        waBtn.style.display = 'inline-flex';
        waBtn.href = `https://wa.me/${cleanPhone}?text=Hi%20${encodeURIComponent(customerName)},%20this%20is%20HYPE%20Store%20regarding%20your%20order%20%23${orderNum}.`;
      } else {
        waBtn.style.display = 'none';
      }
    }

    if (callBtn) {
      if (cleanPhone) {
        callBtn.style.display = 'inline-flex';
        callBtn.href = `tel:+${cleanPhone}`;
      } else {
        callBtn.style.display = 'none';
      }
    }

    // Customer info card
    const cName = document.getElementById('modalCustomerName');
    const cEmail = document.getElementById('modalCustomerEmail');
    const cPhone = document.getElementById('modalCustomerPhone');
    const payMethod = document.getElementById('modalPaymentMethod');
    const payStatus = document.getElementById('modalPaymentStatus');

    if (cName) cName.textContent = customerName;
    if (cEmail) cEmail.textContent = order.customer?.email || 'No email provided';
    if (cPhone) cPhone.textContent = phone ? `Phone: ${phone}` : 'No phone provided';

    const method = (order.paymentMethod || 'COD').toUpperCase();
    if (payMethod) {
      payMethod.textContent = method;
      payMethod.className = `payment-pill ${method === 'UPI' ? 'upi' : method === 'CARD' ? 'card' : 'cod'}`;
    }
    if (payStatus) {
      payStatus.textContent = (order.paymentStatus || 'Pending').toUpperCase();
      payStatus.style.color = (order.paymentStatus || '').toLowerCase() === 'paid' ? '#34D399' : '#FBBF24';
    }

    // Shipping address card
    const sName = document.getElementById('modalShippingName');
    const sAddress = document.getElementById('modalShippingAddress');
    const sContact = document.getElementById('modalShippingContact');

    const addr = order.shippingAddress || {};
    if (sName) sName.textContent = addr.fullName || customerName;
    if (sAddress) {
      const parts = [
        addr.line1,
        addr.line2,
        addr.city,
        addr.state,
        addr.pincode ? `PIN: ${addr.pincode}` : '',
      ].filter(Boolean);
      sAddress.textContent = parts.length > 0 ? parts.join(', ') : 'No delivery address recorded.';
    }
    if (sContact) sContact.textContent = addr.phone ? `Delivery Contact: ${addr.phone}` : '';

    // Fulfillment controls
    const modalStatusSelect = document.getElementById('modalStatusSelect');
    const modalTrackingInput = document.getElementById('modalTrackingInput');
    const modalAdminNotesInput = document.getElementById('modalAdminNotesInput');

    if (modalStatusSelect) modalStatusSelect.value = displayStatus;
    if (modalTrackingInput) modalTrackingInput.value = order.trackingId || '';
    if (modalAdminNotesInput) modalAdminNotesInput.value = order.adminNotes || '';

    // Items list
    const itemsContainer = document.getElementById('modalItemsList');
    const itemsCountEl = document.getElementById('modalItemsCount');
    const items = Array.isArray(order.items) ? order.items : [];

    if (itemsCountEl) itemsCountEl.textContent = String(items.length);

    if (itemsContainer) {
      itemsContainer.innerHTML = items
        .map((item) => {
          const imgSrc = resolveProductImage(item.image);
          const title = item.title || item.name || 'Product';
          const size = item.size || 'Standard';
          const color = item.color || 'Default';
          const qty = item.quantity || 1;
          const price = item.price || 0;
          const total = price * qty;

          return `
            <div class="order-modal-item-row">
              <img src="${escapeHtml(imgSrc)}" class="order-item-thumb" style="width: 48px; height: 48px; border-radius: 8px;" alt="${escapeHtml(title)}" onerror="this.src='${DARK_PLACEHOLDER_URI}'">
              <div style="flex: 1; min-width: 0;">
                <div style="font-weight: 600; color: #F8FAFC; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(title)}</div>
                <div style="font-size: 12px; color: #94A3B8; margin-top: 2px;">Size: <span style="color: #E2E8F0;">${escapeHtml(size)}</span> &middot; Color: <span style="color: #E2E8F0;">${escapeHtml(color)}</span></div>
              </div>
              <div style="text-align: right;">
                <div style="font-weight: 700; color: #F8FAFC; font-size: 13.5px;">${formatCurrency(total)}</div>
                <div style="font-size: 11.5px; color: #64748B;">${qty} &times; ${formatCurrency(price)}</div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // Price calculations
    const subtotalEl = document.getElementById('modalSubtotal');
    const discountRow = document.getElementById('modalDiscountRow');
    const discountEl = document.getElementById('modalDiscount');
    const couponEl = document.getElementById('modalCouponCode');
    const shippingEl = document.getElementById('modalShippingFee');
    const grandTotalEl = document.getElementById('modalGrandTotal');

    const subtotal = order.subtotal || order.totalAmount;
    const discount = order.discount || 0;
    const shippingFee = order.shippingFee || order.deliveryFee || 0;
    const totalAmount = order.totalAmount || (subtotal - discount + shippingFee);

    if (subtotalEl) subtotalEl.textContent = formatCurrency(subtotal);
    if (discountRow) {
      if (discount > 0) {
        discountRow.style.display = 'flex';
        if (discountEl) discountEl.textContent = `-${formatCurrency(discount)}`;
        if (couponEl) couponEl.textContent = order.couponCode ? `(${order.couponCode})` : '';
      } else {
        discountRow.style.display = 'none';
      }
    }
    if (shippingEl) shippingEl.textContent = shippingFee > 0 ? formatCurrency(shippingFee) : 'Free';
    if (grandTotalEl) grandTotalEl.textContent = formatCurrency(totalAmount);

    // Show modal with animation
    modal.style.display = 'flex';
    requestAnimationFrame(() => modal.classList.add('active'));
    document.body.style.overflow = 'hidden';
  }

  /**
   * Close Order Details Modal
   */
  function closeDetails() {
    const modal = document.getElementById('orderDetailsModal');
    if (!modal) return;
    modal.classList.remove('active');
    setTimeout(() => {
      modal.style.display = 'none';
      document.body.style.overflow = '';
      state.selectedOrder = null;
    }, 200);
  }

  /**
   * Save Fulfillment (Tracking ID, Status, Admin Notes) from inside modal
   */
  async function saveFulfillment() {
    if (!state.selectedOrder) return;
    const orderId = state.selectedOrder._id;

    const status = document.getElementById('modalStatusSelect')?.value || 'Pending';
    const trackingId = document.getElementById('modalTrackingInput')?.value.trim() || '';
    const adminNotes = document.getElementById('modalAdminNotesInput')?.value.trim() || '';

    const btn = document.getElementById('modalSaveFulfillmentBtn');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span>Saving...</span>`;
    }

    try {
      const res = await fetch(`${API_BASE}/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ status, trackingId, adminNotes }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast('Fulfillment & tracking details updated.');
        closeDetails();
        await fetchOrders();
      } else {
        showToast(data.message || 'Failed to update fulfillment.', 'error');
      }
    } catch (err) {
      console.error('[Save Fulfillment Error]:', err);
      showToast('Error saving fulfillment details.', 'error');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<span>Update Fulfillment</span>`;
      }
    }
  }

  /**
   * Delete Order permanently with hypeConfirm
   */
  async function deleteOrder(orderId, orderNum) {
    const confirmFn =
      window.hypeConfirm ||
      (async (opts) => window.confirm(opts.message || 'Delete this order permanently?'));

    const confirmed = await confirmFn({
      title: 'Delete Order',
      message: `Are you sure you want to permanently delete order #${orderNum}? This action cannot be undone.`,
      confirmText: 'Delete Order',
      isDanger: true,
    });

    if (!confirmed) return;

    try {
      const res = await fetch(`${API_BASE}/admin/orders/${orderId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || `Order #${orderNum} deleted.`);
        await fetchOrders();
      } else {
        showToast(data.message || 'Failed to delete order.', 'error');
      }
    } catch (err) {
      console.error('[Delete Order Error]:', err);
      showToast('Error deleting order.', 'error');
    }
  }

  /**
   * Wire Event Listeners
   */
  function wireEvents() {
    // Topbar Refresh Button
    const refreshBtn = document.getElementById('ordersRefreshBtnTop');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        refreshBtn.classList.add('loading');
        await fetchOrders();
        refreshBtn.classList.remove('loading');
        showToast('Orders list refreshed.');
      });
    }

    // Filter Pills
    const filterPills = document.querySelectorAll('#orderFilterPills [data-order-filter]');
    filterPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        filterPills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.filter = pill.getAttribute('data-order-filter') || 'all';
        fetchOrders();
      });
    });

    // Real-Time Search with Debounce
    const searchInput = document.getElementById('orderSearchInput');
    if (searchInput) {
      let debounceTimer;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          state.searchQuery = e.target.value.toLowerCase().trim();
          fetchOrders();
        }, 280);
      });
    }

    // Modal Close Button
    const closeBtn = document.getElementById('closeOrderDetailsModalBtn');
    if (closeBtn) {
      closeBtn.addEventListener('click', closeDetails);
    }

    // Modal Backdrop Click
    const modal = document.getElementById('orderDetailsModal');
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeDetails();
      });
    }

    // Escape Key to Close Modal
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const modal = document.getElementById('orderDetailsModal');
        if (modal && modal.classList.contains('active')) {
          closeDetails();
        }
      }
    });

    // Save Fulfillment Button inside modal
    const saveFulfillmentBtn = document.getElementById('modalSaveFulfillmentBtn');
    if (saveFulfillmentBtn) {
      saveFulfillmentBtn.addEventListener('click', saveFulfillment);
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
  window.OrdersAdmin = {
    fetchOrders,
    updateOrderStatus,
    openDetails,
    closeDetails,
    deleteOrder,
  };

  // Mount on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      wireEvents();
      fetchOrders();
    });
  } else {
    wireEvents();
    fetchOrders();
  }
})();
