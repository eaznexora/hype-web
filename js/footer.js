/**
 * HYPE Signature Responsive Footer Component (js/footer.js)
 * Pure Vanilla ES6+ - Self-Injecting, Path-Aware, Modal & Newsletter Enabled
 * Tapered Lens Dividers, Transparent Background, Eaz Nexora Credit
 */

(function () {
  'use strict';

  function getPathPrefix() {
    const isPagesDir = typeof window !== 'undefined' && window.location && window.location.pathname.includes('/pages/');
    return isPagesDir ? '../' : '';
  }

  function getApiBaseUrl() {
    if (typeof window !== 'undefined' && window.location && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return 'http://localhost:5000/api';
    }
    return '/hype/api';
  }

  function getFooterHtml(prefix) {
    return `
      <!-- SIGNATURE HYPE RESPONSIVE FOOTER -->
      <footer class="hype-footer">
        <div class="tapered-line-horizontal footer-top-line"></div>

        <div class="hype-footer-inner">
          <!-- 5-ZONE DESKTOP GRID -->
          <div class="hype-footer-grid">
            <!-- Zone 1: Brand & Newsletter Column -->
            <div class="hype-footer-col footer-col-brand">
              <div class="footer-brand-box">
                <a href="${prefix}index.html" class="footer-brand-link" title="HYPE Homepage">
                  <img src="${prefix}assets/images/logo.png" alt="HYPE" class="footer-brand-logo" onerror="this.onerror=null; this.src='${prefix}assets/images/logo.png';">
                </a>
                <div class="footer-tagline">WEAR YOUR OWN HYPE.</div>
              </div>

              <div class="footer-newsletter-box">
                <h3 class="footer-newsletter-title">Stay in the Loop</h3>
                <p class="footer-newsletter-sub">Get early access to new drops, exclusive offers and more.</p>

                <form class="footer-newsletter-form hype-footer-newsletter" id="footerNewsletterForm" novalidate>
                  <div class="footer-pill-input-box">
                    <span class="footer-input-icon">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="2" y="4" width="20" height="16" rx="2"></rect>
                        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>
                      </svg>
                    </span>
                    <input type="email" class="footer-newsletter-input" id="footerNewsletterEmail" placeholder="Enter your email address" required autocomplete="email">
                    <button type="submit" class="footer-subscribe-btn" id="footerSubscribeBtn">
                      <span>SUBSCRIBE</span>
                      <span class="subscribe-arrow">&rarr;</span>
                    </button>
                  </div>
                  <div class="footer-newsletter-msg" id="footerNewsletterMsg"></div>
                </form>
              </div>
            </div>

            <!-- Tapered Vertical Divider 1 -->
            <div class="tapered-line-vertical desktop-divider"></div>

            <!-- Zone 2: SHOP Column (Desktop) -->
            <div class="hype-footer-col desktop-footer-links-col">
              <h4 class="footer-col-header">SHOP</h4>
              <ul class="footer-links-list">
                <li><a href="${prefix}products.html" class="footer-link">New Arrivals</a></li>
                <li><a href="${prefix}categories.html?cat=men" class="footer-link">Men</a></li>
                <li><a href="${prefix}categories.html?cat=women" class="footer-link">Women</a></li>
                <li><a href="${prefix}categories.html?cat=sneakers" class="footer-link">Sneakers</a></li>
                <li><a href="${prefix}categories.html?cat=accessories" class="footer-link">Accessories</a></li>
              </ul>
            </div>

            <!-- Tapered Vertical Divider 2 -->
            <div class="tapered-line-vertical desktop-divider"></div>

            <!-- Zone 3: HELP Column (Desktop) -->
            <div class="hype-footer-col desktop-footer-links-col">
              <h4 class="footer-col-header">HELP</h4>
              <ul class="footer-links-list">
                <li><a href="#contact" class="footer-link" data-footer-modal="contact">Contact Us</a></li>
                <li><a href="#faqs" class="footer-link" data-footer-modal="faqs">FAQs</a></li>
                <li><a href="#shipping" class="footer-link" data-footer-modal="shipping">Shipping &amp; Returns</a></li>
                <li><a href="${prefix}profile.html#orders" class="footer-link" data-orders-link>Track Your Order</a></li>
                <li><a href="#sizeguide" class="footer-link" data-footer-modal="sizeguide">Size Guide</a></li>
              </ul>
            </div>

            <!-- Tapered Vertical Divider 3 -->
            <div class="tapered-line-vertical desktop-divider"></div>

            <!-- Zone 4: ABOUT Column (Desktop) -->
            <div class="hype-footer-col desktop-footer-links-col">
              <h4 class="footer-col-header">ABOUT</h4>
              <ul class="footer-links-list">
                <li><a href="#privacy" class="footer-link" data-footer-modal="privacy">Privacy Policy</a></li>
                <li><a href="#terms" class="footer-link" data-footer-modal="terms">Terms &amp; Conditions</a></li>
              </ul>
            </div>

            <!-- Tapered Vertical Divider 4 -->
            <div class="tapered-line-vertical desktop-divider"></div>

            <!-- Zone 5: FOLLOW THE HYPE Column (Desktop - Single Horizontal Row, Non-Wrapping) -->
            <div class="hype-footer-col desktop-social-col">
              <h4 class="footer-social-header">FOLLOW THE HYPE</h4>
              <div class="footer-social-row">
                <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="Instagram">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
                  </svg>
                </a>
                <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="Facebook">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path>
                  </svg>
                </a>
                <a href="https://tiktok.com" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="TikTok">
                  <svg viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.78a8.28 8.28 0 0 0 4.9 1.57v-3.66h-1z"/>
                  </svg>
                </a>
                <a href="https://youtube.com" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="YouTube">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z"></path>
                    <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" fill="currentColor"></polygon>
                  </svg>
                </a>
              </div>
            </div>
          </div>

          <!-- MOBILE-ADAPTIVE 3-COLUMN LINKS ROW (< 1024px) -->
          <div class="mobile-links-row">
            <div class="mobile-links-col">
              <h4 class="footer-col-header">SHOP</h4>
              <ul class="footer-links-list">
                <li><a href="${prefix}products.html" class="footer-link">New Arrivals</a></li>
                <li><a href="${prefix}categories.html?cat=men" class="footer-link">Men</a></li>
                <li><a href="${prefix}categories.html?cat=women" class="footer-link">Women</a></li>
                <li><a href="${prefix}categories.html?cat=sneakers" class="footer-link">Sneakers</a></li>
                <li><a href="${prefix}categories.html?cat=accessories" class="footer-link">Accessories</a></li>
              </ul>
            </div>

            <div class="tapered-line-vertical mobile-links-divider"></div>

            <div class="mobile-links-col">
              <h4 class="footer-col-header">HELP</h4>
              <ul class="footer-links-list">
                <li><a href="#contact" class="footer-link" data-footer-modal="contact">Contact Us</a></li>
                <li><a href="#faqs" class="footer-link" data-footer-modal="faqs">FAQs</a></li>
                <li><a href="#shipping" class="footer-link" data-footer-modal="shipping">Shipping &amp; Returns</a></li>
                <li><a href="${prefix}profile.html#orders" class="footer-link" data-orders-link>Track Your Order</a></li>
                <li><a href="#sizeguide" class="footer-link" data-footer-modal="sizeguide">Size Guide</a></li>
              </ul>
            </div>

            <div class="tapered-line-vertical mobile-links-divider"></div>

            <div class="mobile-links-col">
              <h4 class="footer-col-header">ABOUT</h4>
              <ul class="footer-links-list">
                <li><a href="#privacy" class="footer-link" data-footer-modal="privacy">Privacy Policy</a></li>
                <li><a href="#terms" class="footer-link" data-footer-modal="terms">Terms &amp; Conditions</a></li>
              </ul>
            </div>
          </div>

          <!-- MOBILE-ADAPTIVE CENTERED SOCIAL ROW (< 1024px) -->
          <div class="footer-mobile-social-section">
            <div class="social-header-flanked">
              <div class="tapered-flank-line"></div>
              <span>FOLLOW THE HYPE</span>
              <div class="tapered-flank-line"></div>
            </div>
            <div class="footer-social-row">
              <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="Instagram">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
                </svg>
              </a>
              <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="Facebook">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path>
                </svg>
              </a>
              <a href="https://tiktok.com" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="TikTok">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.78a8.28 8.28 0 0 0 4.9 1.57v-3.66h-1z"/>
                </svg>
              </a>
              <a href="https://youtube.com" target="_blank" rel="noopener noreferrer" class="footer-social-btn" aria-label="YouTube">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z"></path>
                  <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" fill="currentColor"></polygon>
                </svg>
              </a>
            </div>
          </div>

          <!-- Tapered Bottom Horizontal Divider -->
          <div class="tapered-line-horizontal footer-bottom-line"></div>

          <!-- BOTTOM LEGAL & AGENCY CREDIT BAR (No Payment Icons, Includes Eaz Nexora Credit) -->
          <div class="footer-bottom-bar">
            <div class="footer-copyright">&copy; 2026 HYPE. ALL RIGHTS RESERVED.</div>
            <div class="footer-credit-box">
              <span>CRAFTED BY </span>
              <a href="https://eaznexora.com" target="_blank" rel="noopener noreferrer" class="footer-credit-link">EAZ NEXORA</a>
            </div>
          </div>
        </div>
      </footer>
    `;
  }

  // ==========================================================================
  // MODAL DATA REGISTRY
  // ==========================================================================
  const MODAL_CONTENT = {
    contact: {
      title: 'Contact HYPE Concierge',
      render: () => `
        <div style="margin-bottom: 18px;">
          <p style="color: #94A3B8; font-size: 13.5px; line-height: 1.5; margin-bottom: 12px;">
            Have questions about a drop, custom order, or need personalized sizing advice? Reach our 24/7 dedicated concierge below.
          </p>
          <div style="display: flex; gap: 16px; margin-bottom: 20px; flex-wrap: wrap;">
            <div style="background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); padding: 10px 14px; border-radius: 8px; flex: 1; min-width: 180px;">
              <span style="font-size: 11px; text-transform: uppercase; color: #E8C58E; font-weight: 700; letter-spacing: 0.05em;">VIP Support</span>
              <div style="color: #F8FAFC; font-weight: 600; font-size: 13px; margin-top: 2px;">vip@hype-store.com</div>
            </div>
            <div style="background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); padding: 10px 14px; border-radius: 8px; flex: 1; min-width: 180px;">
              <span style="font-size: 11px; text-transform: uppercase; color: #34D399; font-weight: 700; letter-spacing: 0.05em;">Direct WhatsApp</span>
              <div style="color: #F8FAFC; font-weight: 600; font-size: 13px; margin-top: 2px;">+91 98200 12345</div>
            </div>
          </div>
        </div>

        <form id="footerInquiryForm" style="display: flex; flex-direction: column;">
          <div class="inquiry-form-group">
            <label class="inquiry-form-label">Full Name *</label>
            <input type="text" name="name" class="inquiry-form-input" placeholder="e.g. Aryan Sharma" required>
          </div>
          <div class="inquiry-form-group">
            <label class="inquiry-form-label">Email Address *</label>
            <input type="email" name="email" class="inquiry-form-input" placeholder="e.g. aryan@hype.com" required>
          </div>
          <div class="inquiry-form-group">
            <label class="inquiry-form-label">Phone (Optional)</label>
            <input type="tel" name="phone" class="inquiry-form-input" placeholder="10-digit mobile number">
          </div>
          <div class="inquiry-form-group">
            <label class="inquiry-form-label">Subject</label>
            <input type="text" name="subject" class="inquiry-form-input" placeholder="e.g. Drop Inquiry / Order Assistance" value="Drop Inquiry">
          </div>
          <div class="inquiry-form-group">
            <label class="inquiry-form-label">Your Message *</label>
            <textarea name="message" class="inquiry-form-textarea" placeholder="How can our concierge assist your HYPE experience?" required></textarea>
          </div>
          <button type="submit" class="inquiry-submit-btn" id="footerInquirySubmitBtn">SEND INQUIRY &rarr;</button>
          <div class="inquiry-form-msg" id="footerInquiryMsg"></div>
        </form>
      `
    },
    faqs: {
      title: 'Frequently Asked Questions',
      render: () => `
        <div style="display: flex; flex-direction: column; gap: 14px;">
          <div style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); padding: 14px 16px; border-radius: 10px;">
            <h4 style="font-size: 14px; font-weight: 700; color: #E8C58E; margin-bottom: 6px;">When do new drops release?</h4>
            <p style="font-size: 13px; color: #94A3B8; margin: 0; line-height: 1.5;">
              Fresh Drops occur every Friday at 8:00 PM IST in strictly limited batches. Newsletter subscribers receive priority access 15 minutes before public drop.
            </p>
          </div>
          <div style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); padding: 14px 16px; border-radius: 10px;">
            <h4 style="font-size: 14px; font-weight: 700; color: #E8C58E; margin-bottom: 6px;">Are all HYPE products authentic?</h4>
            <p style="font-size: 13px; color: #94A3B8; margin: 0; line-height: 1.5;">
              Every single piece is 100% genuine, certified, and engineered from custom heavyweight combed cottons and verified materials with anti-counterfeit tags.
            </p>
          </div>
          <div style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); padding: 14px 16px; border-radius: 10px;">
            <h4 style="font-size: 14px; font-weight: 700; color: #E8C58E; margin-bottom: 6px;">How long does shipping take?</h4>
            <p style="font-size: 13px; color: #94A3B8; margin: 0; line-height: 1.5;">
              Orders are dispatched within 24 hours. Metro deliveries arrive in 2–3 business days; all other pin codes across India arrive in 3–5 business days.
            </p>
          </div>
          <div style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); padding: 14px 16px; border-radius: 10px;">
            <h4 style="font-size: 14px; font-weight: 700; color: #E8C58E; margin-bottom: 6px;">Can I exchange or return my items?</h4>
            <p style="font-size: 13px; color: #94A3B8; margin: 0; line-height: 1.5;">
              Yes. We offer a 7-day hassle-free doorstep exchange and return policy for unworn items with original tags and packaging intact.
            </p>
          </div>
          <div style="background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); padding: 14px 16px; border-radius: 10px;">
            <h4 style="font-size: 14px; font-weight: 700; color: #E8C58E; margin-bottom: 6px;">What payment methods are supported?</h4>
            <p style="font-size: 13px; color: #94A3B8; margin: 0; line-height: 1.5;">
              We support instant UPI (Google Pay, PhonePe, Paytm), All Credit &amp; Debit Cards (Visa, Mastercard, RuPay), Net Banking, and Cash on Delivery (COD).
            </p>
          </div>
        </div>
      `
    },
    shipping: {
      title: 'Shipping & Returns Policy',
      render: () => `
        <div style="display: flex; flex-direction: column; gap: 16px;">
          <div>
            <h4 style="font-size: 14.5px; font-weight: 700; color: #E8C58E; margin-bottom: 6px;">Pan-India Express Dispatch</h4>
            <p style="font-size: 13px; color: #94A3B8; line-height: 1.6; margin: 0;">
              All orders placed before 3:00 PM IST are processed and handed to our premium air-courier partners (Blue Dart, Delhivery Express) the same business day. You will receive real-time SMS and WhatsApp tracking updates as soon as your shipment takes flight.
            </p>
          </div>
          <div style="background: rgba(232, 197, 142, 0.08); border: 1px solid rgba(232, 197, 142, 0.2); padding: 12px 16px; border-radius: 8px;">
            <strong style="color: #E8C58E; font-size: 13px;">Free Express Shipping:</strong>
            <span style="color: #E2E8F0; font-size: 12.5px;"> All orders above ₹1,999 enjoy complimentary express delivery across all 28 states and union territories.</span>
          </div>
          <div>
            <h4 style="font-size: 14.5px; font-weight: 700; color: #E8C58E; margin-bottom: 6px;">7-Day Seamless Return &amp; Exchange</h4>
            <p style="font-size: 13px; color: #94A3B8; line-height: 1.6; margin: 0;">
              Need a different size or fit? Request an exchange or return directly from your <a href="profile.html#orders" style="color: #60A5FA; text-decoration: underline;">Customer Profile</a> within 7 days of delivery. Our courier will pick up the package from your doorstep at zero extra charge.
            </p>
          </div>
        </div>
      `
    },
    sizeguide: {
      title: 'HYPE Sizing & Fit Guide',
      render: () => `
        <div>
          <p style="font-size: 13px; color: #94A3B8; margin-bottom: 16px; line-height: 1.5;">
            Most HYPE tees and hoodies feature our signature boxy oversized streetwear silhouette. For a standard relaxed fit, order your regular size. For a fitted look, order one size down.
          </p>
          <div style="overflow-x: auto; margin-bottom: 18px;">
            <table style="width: 100%; border-collapse: collapse; font-size: 12.5px; text-align: left;">
              <thead>
                <tr style="border-bottom: 1px solid rgba(255,255,255,0.12); color: #E8C58E;">
                  <th style="padding: 8px 10px;">Size</th>
                  <th style="padding: 8px 10px;">Chest (in)</th>
                  <th style="padding: 8px 10px;">Length (in)</th>
                  <th style="padding: 8px 10px;">Shoulder (in)</th>
                </tr>
              </thead>
              <tbody>
                <tr style="border-bottom: 1px solid rgba(255,255,255,0.06);">
                  <td style="padding: 8px 10px; font-weight: 700; color: #F8FAFC;">S</td>
                  <td style="padding: 8px 10px;">40 - 42</td>
                  <td style="padding: 8px 10px;">28.5</td>
                  <td style="padding: 8px 10px;">20.5</td>
                </tr>
                <tr style="border-bottom: 1px solid rgba(255,255,255,0.06);">
                  <td style="padding: 8px 10px; font-weight: 700; color: #F8FAFC;">M</td>
                  <td style="padding: 8px 10px;">43 - 45</td>
                  <td style="padding: 8px 10px;">29.5</td>
                  <td style="padding: 8px 10px;">21.5</td>
                </tr>
                <tr style="border-bottom: 1px solid rgba(255,255,255,0.06);">
                  <td style="padding: 8px 10px; font-weight: 700; color: #F8FAFC;">L</td>
                  <td style="padding: 8px 10px;">46 - 48</td>
                  <td style="padding: 8px 10px;">30.5</td>
                  <td style="padding: 8px 10px;">22.5</td>
                </tr>
                <tr style="border-bottom: 1px solid rgba(255,255,255,0.06);">
                  <td style="padding: 8px 10px; font-weight: 700; color: #F8FAFC;">XL</td>
                  <td style="padding: 8px 10px;">49 - 51</td>
                  <td style="padding: 8px 10px;">31.5</td>
                  <td style="padding: 8px 10px;">23.5</td>
                </tr>
                <tr>
                  <td style="padding: 8px 10px; font-weight: 700; color: #F8FAFC;">XXL</td>
                  <td style="padding: 8px 10px;">52 - 54</td>
                  <td style="padding: 8px 10px;">32.5</td>
                  <td style="padding: 8px 10px;">24.5</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      `
    },
    privacy: {
      title: 'Privacy Policy',
      render: () => `
        <div style="display: flex; flex-direction: column; gap: 12px; font-size: 13px; line-height: 1.6; color: #CBD5E1;">
          <p style="margin: 0;">
            At HYPE, your personal data and privacy are held to sovereign security standards. We collect only what is necessary to fulfill orders, prevent fraud, and deliver drop notifications.
          </p>
          <h5 style="color: #E8C58E; font-size: 13px; margin: 6px 0 2px;">Data Encryption</h5>
          <p style="margin: 0;">
            All transactions and customer profiles are secured using 256-bit SSL encryption. We never store raw payment card data on our servers.
          </p>
          <h5 style="color: #E8C58E; font-size: 13px; margin: 6px 0 2px;">Zero Third-Party Selling</h5>
          <p style="margin: 0;">
            Your email, phone number, and shipping addresses will never be sold, leased, or shared with third-party advertisers. Ever.
          </p>
        </div>
      `
    },
    terms: {
      title: 'Terms & Conditions',
      render: () => `
        <div style="display: flex; flex-direction: column; gap: 12px; font-size: 13px; line-height: 1.6; color: #CBD5E1;">
          <p style="margin: 0;">
            By accessing HYPE or placing an order, you agree to our standard terms of service.
          </p>
          <h5 style="color: #E8C58E; font-size: 13px; margin: 6px 0 2px;">Limited Drop Allocations</h5>
          <p style="margin: 0;">
            Due to high demand and strict limited batch releases, adding an item to your cart does not reserve it until checkout payment is completed.
          </p>
          <h5 style="color: #E8C58E; font-size: 13px; margin: 6px 0 2px;">Authenticity &amp; Fair Use</h5>
          <p style="margin: 0;">
            Automated checkout bots and scalping systems are monitored and permanently barred from future drops to preserve fair access for genuine collectors.
          </p>
        </div>
      `
    }
  };

  function ensureInfoModalContainer() {
    let backdrop = document.getElementById('hypeFooterInfoModal');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'hypeFooterInfoModal';
      backdrop.className = 'footer-info-modal-backdrop';
      backdrop.innerHTML = `
        <div class="footer-info-modal-card">
          <div class="footer-info-modal-header">
            <h3 class="footer-info-modal-title" id="footerInfoModalTitle">Information</h3>
            <button type="button" class="footer-info-modal-close" id="footerInfoModalClose" aria-label="Close modal">&times;</button>
          </div>
          <div class="footer-info-modal-body" id="footerInfoModalBody"></div>
        </div>
      `;
      document.body.appendChild(backdrop);

      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop || e.target.closest('#footerInfoModalClose')) {
          closeFooterInfoModal();
        }
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && backdrop.classList.contains('active')) {
          closeFooterInfoModal();
        }
      });
    }
    return backdrop;
  }

  function openFooterInfoModal(modalKey) {
    const item = MODAL_CONTENT[modalKey];
    if (!item) return;

    const backdrop = ensureInfoModalContainer();
    const titleEl = document.getElementById('footerInfoModalTitle');
    const bodyEl = document.getElementById('footerInfoModalBody');

    if (titleEl) titleEl.textContent = item.title;
    if (bodyEl) bodyEl.innerHTML = item.render();

    backdrop.classList.add('active');
    document.body.style.overflow = 'hidden';

    // If contact modal, wire quick inquiry submission
    if (modalKey === 'contact') {
      const inquiryForm = document.getElementById('footerInquiryForm');
      if (inquiryForm) {
        // Auto pre-fill if customer is logged in
        try {
          const storedUser = JSON.parse(localStorage.getItem('hype_user_data') || 'null');
          if (storedUser) {
            const nameInput = inquiryForm.querySelector('input[name="name"]');
            const emailInput = inquiryForm.querySelector('input[name="email"]');
            const phoneInput = inquiryForm.querySelector('input[name="phone"]');
            if (nameInput && !nameInput.value && storedUser.name) nameInput.value = storedUser.name;
            if (emailInput && !emailInput.value && storedUser.email) emailInput.value = storedUser.email;
            if (phoneInput && !phoneInput.value && storedUser.phone) phoneInput.value = storedUser.phone;
          }
        } catch (_) {}

        inquiryForm.addEventListener('submit', async function (e) {
          e.preventDefault();
          const submitBtn = document.getElementById('footerInquirySubmitBtn');
          const msgEl = document.getElementById('footerInquiryMsg');

          const formData = new FormData(inquiryForm);
          const token = localStorage.getItem('hype_user_token');
          let userData = null;
          try {
            userData = JSON.parse(localStorage.getItem('hype_user_data') || 'null');
          } catch (_) {}

          const payload = {
            name: formData.get('name') || (userData ? userData.name : ''),
            email: formData.get('email') || (userData ? userData.email : ''),
            phone: formData.get('phone') || (userData ? userData.phone : ''),
            subject: formData.get('subject') || 'General Inquiry',
            message: formData.get('message') || '',
            userData: userData,
          };

          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'SENDING INQUIRY...';
          }
          if (msgEl) msgEl.style.display = 'none';

          try {
            const headers = { 'Content-Type': 'application/json' };
            if (token) {
              headers['Authorization'] = `Bearer ${token}`;
            }

            const res = await fetch(`${getApiBaseUrl()}/contact/inquiry`, {
              method: 'POST',
              headers,
              body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.success) {
              if (msgEl) {
                msgEl.className = 'inquiry-form-msg success';
                msgEl.textContent = data.message || 'Thank you! Your message has been received.';
                msgEl.style.display = 'block';
              }
              inquiryForm.reset();
            } else {
              if (msgEl) {
                msgEl.className = 'inquiry-form-msg error';
                msgEl.textContent = data.error || 'Failed to submit inquiry. Please try again.';
                msgEl.style.display = 'block';
              }
            }
          } catch (err) {
            if (msgEl) {
              msgEl.className = 'inquiry-form-msg error';
              msgEl.textContent = 'Network error. Please try again.';
              msgEl.style.display = 'block';
            }
          } finally {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.innerHTML = 'SEND INQUIRY &rarr;';
            }
          }
        });
      }
    }
  }

  function closeFooterInfoModal() {
    const backdrop = document.getElementById('hypeFooterInfoModal');
    if (backdrop && backdrop.classList.contains('active')) {
      backdrop.classList.remove('active');
      document.body.style.overflow = '';
    }
  }

  // ==========================================================================
  // EVENT LISTENERS & INITIALIZATION
  // ==========================================================================
  let isInteractivityInitialized = false;

  function initFooterInteractivity() {
    if (isInteractivityInitialized) return;
    isInteractivityInitialized = true;

    // 1. Delegated Newsletter Form Submission
    document.addEventListener('submit', async function (e) {
      const form = e.target.closest('#footerNewsletterForm, .footer-newsletter-form');
      if (!form) return;
      e.preventDefault();

      const emailInput = form.querySelector('.footer-newsletter-input, input[type="email"]');
      const submitBtn = form.querySelector('.footer-subscribe-btn, button[type="submit"]');
      const msgEl = form.querySelector('.footer-newsletter-msg') || form.parentElement.querySelector('.footer-newsletter-msg');

      if (!emailInput) return;
      const email = emailInput.value.trim().toLowerCase();

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        if (msgEl) {
          msgEl.className = 'footer-newsletter-msg error';
          msgEl.textContent = 'Please enter a valid email address.';
          msgEl.style.display = 'block';
        }
        emailInput.focus();
        return;
      }

      const originalBtnHtml = submitBtn ? submitBtn.innerHTML : 'SUBSCRIBE';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>SUBSCRIBING...</span>';
      }
      if (msgEl) msgEl.style.display = 'none';

      try {
        const token = localStorage.getItem('hype_user_token');
        let userData = null;
        try {
          userData = JSON.parse(localStorage.getItem('hype_user_data') || 'null');
        } catch (_) {}

        const headers = { 'Content-Type': 'application/json' };
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }

        const res = await fetch(`${getApiBaseUrl()}/newsletter/subscribe`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ email, source: 'footer', userData })
        });

        const data = await res.json().catch(() => ({}));

        if (res.ok && data.success) {
          if (msgEl) {
            msgEl.className = 'footer-newsletter-msg success';
            msgEl.textContent = data.message || "Welcome to HYPE! You're subscribed for early drop access.";
            msgEl.style.display = 'block';
          }
          emailInput.value = '';
        } else {
          if (msgEl) {
            msgEl.className = 'footer-newsletter-msg error';
            msgEl.textContent = data.error || 'Subscription failed. Please try again.';
            msgEl.style.display = 'block';
          }
        }
      } catch (err) {
        if (msgEl) {
          msgEl.className = 'footer-newsletter-msg error';
          msgEl.textContent = 'Network error. Please try again.';
          msgEl.style.display = 'block';
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnHtml;
        }
      }
    });

    // 2. Track Your Order Router
    document.addEventListener('click', function (e) {
      const orderTrigger = e.target.closest('[data-orders-link]');
      if (orderTrigger) {
        e.preventDefault();
        const prefix = getPathPrefix();
        const token = localStorage.getItem('hype_user_token');
        if (token) {
          window.location.href = `${prefix}profile.html#orders`;
        } else {
          window.location.href = `${prefix}login.html?redirect=${encodeURIComponent(prefix + 'profile.html#orders')}`;
        }
      }
    });

    // 3. Delegated click listener for [data-footer-modal]
    document.addEventListener('click', function (e) {
      const trigger = e.target.closest('[data-footer-modal]');
      if (trigger) {
        e.preventDefault();
        const modalKey = trigger.getAttribute('data-footer-modal');
        openFooterInfoModal(modalKey);
      }
    });

    // 4. Hydrate dynamic footer social links from /api/public/settings
    try {
      const apiBase =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
          ? 'http://localhost:5000/api'
          : '/hype/api';
      fetch(`${apiBase}/public/settings`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data || !data.success || !data.socialLinks) return;
          const map = {
            Instagram: data.socialLinks.instagram,
            Facebook: data.socialLinks.facebook,
            TikTok: data.socialLinks.tiktok,
            YouTube: data.socialLinks.youtube,
          };
          Object.entries(map).forEach(([label, url]) => {
            if (url && typeof url === 'string' && url.trim()) {
              document.querySelectorAll(`.footer-social-btn[aria-label="${label}"]`).forEach((a) => {
                a.href = url.trim();
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
              });
            }
          });
        })
        .catch(() => {});
    } catch (_) {}
  }

  function mountHypeFooter() {
    // Avoid double rendering if footer already exists
    if (document.querySelector('.hype-footer')) return;

    const prefix = getPathPrefix();
    const html = getFooterHtml(prefix);

    const mountEl = document.getElementById('hypeFooterMount');
    if (mountEl) {
      mountEl.innerHTML = html;
      initFooterInteractivity();
      return;
    }

    // Auto-inject at end of main content wrapper
    const container = document.querySelector('.main-wrapper') ||
                      document.querySelector('.categories-container') ||
                      document.querySelector('.product-page-wrapper') ||
                      document.querySelector('.profile-page-wrapper') ||
                      document.querySelector('.checkout-main-content') ||
                      document.querySelector('.auth-container') ||
                      document.body;

    if (container) {
      const wrapper = document.createElement('div');
      wrapper.id = 'hypeFooterMount';
      wrapper.innerHTML = html;
      container.appendChild(wrapper);
      initFooterInteractivity();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountHypeFooter);
  } else {
    mountHypeFooter();
  }

  window.openFooterInfoModal = openFooterInfoModal;
  window.closeFooterInfoModal = closeFooterInfoModal;
})();
