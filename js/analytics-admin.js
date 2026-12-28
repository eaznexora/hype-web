/**
 * HYPE Store Analytics Controller (js/analytics-admin.js)
 * Live Telemetry, Financial Velocity & Customer Funnel Visualization
 * Strictly connected to MongoDB Atlas `hype-ecommerce`
 */

(function () {
  'use strict';

  const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:5000/api'
    : ((window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/')) ? '/hype/api' : '/api');

  const state = {
    currentRange: '30d',
    currentMetric: 'revenue', // 'revenue' | 'orders'
    analyticsData: null,
    isLoading: false,
  };

  // ==========================================================================
  // 1. AUTH GUARD
  // ==========================================================================
  function getAdminToken() {
    return localStorage.getItem('hype_admin_token');
  }

  function checkAuth() {
    const token = getAdminToken();
    if (!token) {
      window.location.replace('login.html');
      return false;
    }

    try {
      const userCached = localStorage.getItem('hype_admin_user');
      if (userCached) {
        const u = JSON.parse(userCached);
        const nameEl = document.getElementById('adminUserDisplayName');
        if (nameEl && u.name) nameEl.textContent = u.name;
      }
    } catch (_) {}

    return true;
  }

  // ==========================================================================
  // 2. DATA FETCHING
  // ==========================================================================
  async function fetchAnalytics(range = state.currentRange) {
    if (!checkAuth()) return;
    state.isLoading = true;

    try {
      const res = await fetch(`${API_BASE}/admin/analytics?range=${encodeURIComponent(range)}`, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${getAdminToken()}`,
        },
      });

      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('hype_admin_token');
        localStorage.removeItem('hype_admin_user');
        window.location.replace('login.html');
        return;
      }

      const data = await res.json();
      const analytics = data.analytics || data;
      if (data.success && analytics) {
        state.analyticsData = analytics;
        renderAll(analytics);
      } else {
        showEmptyStates();
      }
    } catch (err) {
      console.error('[HYPE Analytics] Failed to fetch analytics data:', err);
      showEmptyStates();
    } finally {
      state.isLoading = false;
    }
  }

  // ==========================================================================
  // 3. RENDERING ENGINE
  // ==========================================================================
  function renderAll(analytics) {
    renderKPIs(analytics.kpis, analytics.customers);
    renderChart(analytics);
    renderTopProducts(analytics.topSellingProducts || analytics.topProducts || []);
    renderCategorySales(analytics.categorySales || []);
    renderPaymentMix(analytics.paymentMix || []);
    renderCustomerFunnel(analytics.customers || {});
  }

  // 3A. 4 Top KPI Cards
  function renderKPIs(kpis = {}, customers = {}) {
    const netRev = kpis.netRevenue !== undefined ? kpis.netRevenue : (kpis.totalRevenue || 0);
    const gmv = kpis.gmv || 0;
    const totalOrders = kpis.totalOrders || 0;
    const aov = kpis.aov || 0;
    const conversion = kpis.conversionRate || 0;

    const elNet = document.getElementById('kpiNetRevenue');
    if (elNet) elNet.textContent = `₹${netRev.toLocaleString('en-IN')}.00`;

    const elGmv = document.getElementById('kpiGmvValue');
    if (elGmv) elGmv.textContent = `₹${gmv.toLocaleString('en-IN')}.00`;

    const elOrders = document.getElementById('kpiTotalOrders');
    if (elOrders) elOrders.textContent = totalOrders.toString();

    const elDelivered = document.getElementById('kpiOrdersDeliveredSub');
    if (elDelivered) elDelivered.textContent = `${kpis.deliveredOrders || 0} Delivered`;

    const elPending = document.getElementById('kpiOrdersPendingSub');
    if (elPending) elPending.textContent = `${kpis.pendingOrders || 0} Pending / Proc`;

    const elAOV = document.getElementById('kpiAOV');
    if (elAOV) elAOV.textContent = `₹${aov.toLocaleString('en-IN')}.00`;

    const elConv = document.getElementById('kpiConversion');
    if (elConv) elConv.textContent = `${conversion.toFixed(1)}%`;

    const elCartContext = document.getElementById('kpiCartContextSub');
    if (elCartContext) {
      const cartsCount = (customers.activeCarts || 0) + (customers.abandonedCarts2h || 0);
      elCartContext.textContent = `${totalOrders} orders / ${cartsCount} open carts`;
    }
  }

  // 3B. Dynamic Trend Chart
  function renderChart(analytics = state.analyticsData) {
    const chartCanvas = document.getElementById('analyticsChartBox');
    const periodLabel = document.getElementById('chartPeriodLabel');
    const periodVal = document.getElementById('chartPeriodValue');
    if (!chartCanvas || !analytics) return;

    const isRevenue = state.currentMetric === 'revenue';
    const rangeName = {
      '7d': 'Last 7 Days',
      '30d': 'Last 30 Days',
      '90d': 'Last 90 Days',
      'all': 'All Time',
    }[state.currentRange] || state.currentRange.toUpperCase();

    if (periodLabel) {
      periodLabel.textContent = `NET PERIOD ${isRevenue ? 'REVENUE' : 'ORDER VOLUME'} (${rangeName.toUpperCase()})`;
    }

    if (periodVal) {
      if (isRevenue) {
        periodVal.textContent = `₹${(analytics.kpis.netRevenue || 0).toLocaleString('en-IN')}.00`;
      } else {
        periodVal.textContent = `${analytics.kpis.totalOrders || 0} Orders`;
      }
    }

    const timeSeries = Array.isArray(analytics.timeSeries) ? analytics.timeSeries : [];
    if (timeSeries.length === 0) {
      chartCanvas.innerHTML = `
        <div style="width:100%; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; color:#64748B; font-size:13px; gap:8px;">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
          <span>No store telemetry recorded in this timeframe</span>
        </div>
      `;
      return;
    }

    // Determine values
    const data = timeSeries.map((d) => {
      const val = isRevenue ? (d.revenue || 0) : (d.ordersCount || 0);
      let shortLabel = d.date;
      try {
        const parsed = new Date(d.date + 'T00:00:00');
        shortLabel = parsed.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      } catch (_) {}
      return {
        date: d.date,
        label: shortLabel,
        value: val,
      };
    });

    const maxVal = Math.max(...data.map((d) => d.value), 0);

    if (maxVal === 0) {
      chartCanvas.innerHTML = `
        <div style="width:100%; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; color:#64748B; font-size:13px; gap:8px;">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
          <span>No ${isRevenue ? 'revenue' : 'orders'} recorded during ${rangeName}</span>
        </div>
      `;
      return;
    }

    // Slice to at most 18 points on desktop for clean spacing
    const displayData = data.length > 20 ? data.slice(-20) : data;

    const barsHtml = displayData
      .map((d) => {
        const heightPct = maxVal > 0 ? Math.max(6, Math.round((d.value / maxVal) * 100)) : 6;
        const valText = isRevenue
          ? d.value >= 1000
            ? `₹${(d.value / 1000).toFixed(1)}k`
            : `₹${d.value}`
          : d.value.toString();

        const fullText = isRevenue
          ? `${d.date}: ₹${d.value.toLocaleString('en-IN')}`
          : `${d.date}: ${d.value} Orders`;

        const barGradient = d.value > 0
          ? 'linear-gradient(180deg, #3B82F6 0%, rgba(37,99,235,0.45) 100%)'
          : 'rgba(255, 255, 255, 0.05)';
        const borderColor = d.value > 0 ? 'rgba(59,130,246,0.6)' : 'rgba(255, 255, 255, 0.08)';

        return `
          <div class="chart-bar-col">
            <div class="chart-tooltip">${fullText}</div>
            <div class="chart-bar-val">${d.value > 0 ? valText : ''}</div>
            <div class="chart-bar-track" style="height:${heightPct}%; background:${barGradient}; border:1px solid ${borderColor};"></div>
            <div class="chart-bar-label">${d.label}</div>
          </div>
        `;
      })
      .join('');

    chartCanvas.innerHTML = barsHtml;
  }

  // 3C. Top Selling Products
  function renderTopProducts(products = []) {
    const tbody = document.getElementById('topProductsTbody');
    if (!tbody) return;

    if (products.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="4" style="text-align:center; padding:32px 16px; color:#64748B; font-size:13px;">
            No product sales recorded in this timeframe.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = products
      .map((p) => {
        const imgPath = p.image
          ? (p.image.startsWith('..') ? p.image : `../${p.image}`)
          : '../assets/images/logo.png';

        const stock = p.currentStock !== undefined ? p.currentStock : 0;
        let stockPill = '<span class="badge-pill badge-in-stock">Optimal</span>';
        if (stock <= 0) {
          stockPill = '<span class="badge-pill badge-out-stock">Out of Stock</span>';
        } else if (stock <= 20) {
          stockPill = '<span class="badge-pill badge-low-stock">Low Stock</span>';
        }

        return `
          <tr>
            <td>
              <div class="prod-thumb-cell">
                <img src="${imgPath}" alt="${escapeHtml(p.title)}" class="top-prod-thumb" onerror="this.onerror=null;this.src='../assets/images/logo.png';this.classList.add('hype-logo-fallback');">
                <div>
                  <div class="prod-cell-name" title="${escapeHtml(p.title)}" style="font-weight:600; color:#F8FAFC;">${escapeHtml(p.title)}</div>
                  <div style="font-size:11px; color:#64748B;">${stock} units available</div>
                </div>
              </div>
            </td>
            <td><strong>${p.unitsSold}</strong></td>
            <td><strong style="color:#60A5FA;">₹${(p.revenue || 0).toLocaleString('en-IN')}</strong></td>
            <td style="text-align: right;">${stockPill}</td>
          </tr>
        `;
      })
      .join('');
  }

  // 3D. Category Sales Progress Bars
  function renderCategorySales(categories = []) {
    const container = document.getElementById('categorySalesList');
    if (!container) return;

    if (categories.length === 0) {
      container.innerHTML = `
        <div style="text-align:center; padding:32px 16px; color:#64748B; font-size:13px;">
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
      'linear-gradient(90deg, #EC4899 0%, #F43F5E 100%)',
    ];

    container.innerHTML = categories
      .map((c, idx) => {
        const pct = c.sharePercent || 0;
        const color = palette[idx % palette.length];
        return `
          <div class="category-stat-row">
            <div class="category-stat-header">
              <span style="font-weight:600; color:#E2E8F0;">${escapeHtml(c.category || c.name)}</span>
              <div style="font-size:12px; color:#94A3B8;">
                <span style="color:#F8FAFC; font-weight:700; margin-right:8px;">₹${(c.revenue || 0).toLocaleString('en-IN')}</span>
                <span>(${pct}%)</span>
              </div>
            </div>
            <div class="category-stat-track">
              <div class="category-stat-fill" style="width: ${Math.min(100, pct)}%; background: ${color};"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // 3E. Payment Mix
  function renderPaymentMix(paymentMix = []) {
    const container = document.getElementById('paymentMixList');
    if (!container) return;

    if (paymentMix.length === 0) {
      container.innerHTML = `
        <div style="text-align:center; padding:28px 16px; color:#64748B; font-size:13px;">
          No payment transaction data recorded yet.
        </div>
      `;
      return;
    }

    const badgeConfig = {
      UPI: { class: 'upi', label: 'UPI / QR Payment', color: '#60A5FA' },
      Card: { class: 'card', label: 'Credit / Debit Card', color: '#A78BFA' },
      COD: { class: 'cod', label: 'Cash on Delivery (COD)', color: '#FBBF24' },
    };

    container.innerHTML = paymentMix
      .map((p) => {
        const conf = badgeConfig[p.method] || { class: 'upi', label: p.method, color: '#38BDF8' };
        return `
          <div class="payment-mix-row">
            <div style="display:flex; flex-direction:column; gap:2px;">
              <div class="payment-method-badge" style="color:${conf.color};">
                <span class="payment-pill ${conf.class}" style="margin-left:0; font-size:11px;">${p.method}</span>
                <span>${conf.label}</span>
              </div>
              <div style="font-size:11.5px; color:#64748B;">
                ${p.count} orders fulfilled (${p.sharePercent}% share)
              </div>
            </div>
            <div style="text-align:right;">
              <div style="font-family:'JetBrains Mono', monospace; font-size:14px; font-weight:700; color:#F8FAFC;">
                ₹${(p.volume || 0).toLocaleString('en-IN')}.00
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // 3F. Customer Funnel & Recovery
  function renderCustomerFunnel(customers = {}) {
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setVal('funnelTotalCustomers', (customers.totalCustomers || 0).toString());
    setVal('funnelRepeatBuyers', (customers.repeatBuyers || 0).toString());
    setVal('funnelActiveCarts', (customers.activeCarts || 0).toString());
    setVal('funnelAbandonedCarts', (customers.abandonedCarts2h || 0).toString());
    setVal('funnelRecoverableValue', `₹${(customers.recoverableValue || 0).toLocaleString('en-IN')}.00`);
  }

  function showEmptyStates() {
    renderKPIs({}, {});
    renderChart({ kpis: {}, timeSeries: [] });
    renderTopProducts([]);
    renderCategorySales([]);
    renderPaymentMix([]);
    renderCustomerFunnel({});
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

  function showToast(msg) {
    if (window.hypeToast) {
      window.hypeToast(msg);
      return;
    }
    const t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed; bottom:24px; right:24px; background:#1E293B; color:#F8FAFC; border:1px solid rgba(255,255,255,0.15); padding:10px 18px; border-radius:8px; font-size:13px; font-weight:600; box-shadow:0 8px 24px rgba(0,0,0,0.5); z-index:99999; animation:fadeIn 0.2s ease;';
    document.body.appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      t.style.transition = 'opacity 0.3s ease';
      setTimeout(() => t.remove(), 300);
    }, 2500);
  }

  // ==========================================================================
  // 4. EVENT LISTENERS
  // ==========================================================================
  function initListeners() {
    // Range selector pills
    const rangePills = document.querySelectorAll('#analyticsRangePills .timeframe-pill');
    rangePills.forEach((pill) => {
      pill.addEventListener('click', () => {
        rangePills.forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        const range = pill.getAttribute('data-range') || '30d';
        state.currentRange = range;
        fetchAnalytics(range);
      });
    });

    // Metric toggle buttons
    const metricBtns = document.querySelectorAll('#analyticsMetricTabs .metric-toggle-btn');
    metricBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        metricBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.currentMetric = btn.getAttribute('data-metric') || 'revenue';
        if (state.analyticsData) {
          renderChart(state.analyticsData);
        }
      });
    });

    // Refresh button
    const refreshBtn = document.getElementById('analyticsRefreshBtn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        const origHtml = refreshBtn.innerHTML;
        refreshBtn.disabled = true;
        refreshBtn.innerHTML = `
          <svg class="spin-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="2" x2="12" y2="6"></line><line x1="12" y1="18" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="6" y2="12"></line><line x1="18" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line></svg>
          <span>Refreshing...</span>
        `;
        try {
          await fetchAnalytics(state.currentRange);
          showToast('Analytics refreshed from database.');
        } finally {
          refreshBtn.disabled = false;
          refreshBtn.innerHTML = origHtml;
        }
      });
    }

    // Mobile menu toggle
    const mobileBtn = document.getElementById('mobileMenuBtn');
    const sidebar = document.getElementById('adminSidebar');
    const backdrop = document.getElementById('adminBackdrop');
    if (mobileBtn && sidebar && backdrop) {
      mobileBtn.addEventListener('click', () => {
        sidebar.classList.add('open');
        backdrop.classList.add('active');
      });
      backdrop.addEventListener('click', () => {
        sidebar.classList.remove('open');
        backdrop.classList.remove('active');
      });
    }
  }

  // ==========================================================================
  // 5. INITIALIZATION
  // ==========================================================================
  document.addEventListener('DOMContentLoaded', () => {
    if (!checkAuth()) return;
    initListeners();
    fetchAnalytics('30d');
  });

})();
