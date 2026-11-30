const fs = require('fs');
const path = require('path');

const cssPath = path.join(__dirname, '..', 'css', 'pages', 'style.css');
const css = fs.readFileSync(cssPath, 'utf8');
const marker = '/* ==========================================================================\n   SIGNATURE HYPE RESPONSIVE FOOTER';
const splitIdx = css.indexOf(marker);

if (splitIdx === -1) {
  console.error('Marker not found in style.css');
  process.exit(1);
}

const baseCss = css.substring(0, splitIdx);

const newFooterCss = `/* ==========================================================================
   SIGNATURE HYPE RESPONSIVE FOOTER (Desktop & Mobile)
   Transparent Ambient Backdrop, Tapered Diamond/Lens Dividers, Single Component
   ========================================================================== */

.hype-footer {
  position: relative;
  width: 100%;
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  color: #F8FAFC;
  font-family: 'Manrope', -apple-system, BlinkMacSystemFont, sans-serif;
  box-sizing: border-box;
  overflow: hidden;
  margin-top: 48px;
  z-index: 10;
}

.hype-footer::before,
.hype-footer::after {
  display: none !important;
}

/* ==========================================================================
   TAPERED DIAMOND / LENS DIVIDERS (Horizontal, Vertical & Mobile Flanks)
   Center-swelling gradient lines fading seamlessly to transparent points
   ========================================================================== */

.tapered-line-horizontal {
  width: 100%;
  height: 2px;
  background: radial-gradient(ellipse at center, rgba(232, 197, 142, 0.45) 0%, rgba(255, 255, 255, 0.2) 45%, transparent 85%);
  clip-path: polygon(0% 50%, 50% 0%, 100% 50%, 50% 100%);
  margin: 0 auto;
}

.footer-top-line {
  margin-bottom: 0;
}

.footer-bottom-line {
  margin-top: 24px;
  margin-bottom: 24px;
}

.tapered-line-vertical {
  width: 2px;
  height: auto;
  min-height: 140px;
  background: radial-gradient(ellipse at center, rgba(232, 197, 142, 0.42) 0%, rgba(255, 255, 255, 0.18) 50%, transparent 88%);
  clip-path: polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%);
  margin: 0 16px;
  flex-shrink: 0;
  align-self: stretch;
}

.tapered-flank-line {
  width: 48px;
  height: 2px;
  background: radial-gradient(ellipse at center, rgba(232, 197, 142, 0.6) 0%, rgba(255, 255, 255, 0.25) 45%, transparent 85%);
  clip-path: polygon(0% 50%, 50% 0%, 100% 50%, 50% 100%);
  flex-shrink: 0;
}

.hype-footer-inner {
  max-width: 1440px;
  margin: 0 auto;
  padding: 48px 40px 32px;
  position: relative;
  z-index: 1;
}

/* 5-Zone Desktop Flex Layout (>= 1024px) */
.hype-footer-grid {
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  gap: 0;
  margin-bottom: 32px;
}

.footer-col-brand {
  flex: 2.4;
  min-width: 340px;
  max-width: 400px;
  padding-right: 28px;
  box-sizing: border-box;
}

.desktop-footer-links-col {
  flex: 1;
  min-width: 0;
  padding: 0 16px;
  box-sizing: border-box;
}

.desktop-social-col {
  flex: 1.3;
  min-width: 200px;
  padding-left: 16px;
  box-sizing: border-box;
}

/* Brand & Tagline */
.footer-brand-box {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.footer-brand-link {
  display: inline-block;
  text-decoration: none;
}

.footer-brand-logo,
.hype-footer .footer-brand-logo {
  height: 76px !important;
  width: auto !important;
  max-width: 280px !important;
  object-fit: contain;
  display: block;
  image-rendering: -webkit-optimize-contrast;
  margin-left: -21px !important;
}

.footer-tagline {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.28em;
  color: #CBD5E1;
  text-transform: uppercase;
  margin-top: 12px;
  margin-bottom: 22px;
}

.footer-accent-line {
  display: none !important;
}

/* Newsletter Block */
.footer-newsletter-box {
  width: 100%;
}

.footer-newsletter-title {
  font-family: 'Urbanist', -apple-system, sans-serif;
  font-size: 22px;
  font-weight: 800;
  color: #FFFFFF;
  line-height: 1.25;
  margin-bottom: 6px;
  letter-spacing: -0.01em;
}

.footer-newsletter-sub {
  font-size: 13px;
  color: #94A3B8;
  line-height: 1.5;
  margin-bottom: 18px;
  max-width: 380px;
}

.footer-newsletter-form,
form.hype-footer-newsletter {
  position: relative;
  max-width: 440px;
  width: 100%;
}

.footer-pill-input-box {
  display: flex;
  align-items: center;
  background: rgba(11, 17, 32, 0.75);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 9999px;
  padding: 4px 4px 4px 14px;
  transition: all 0.2s ease;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-sizing: border-box;
  width: 100%;
}

.footer-pill-input-box:focus-within {
  border-color: rgba(232, 197, 142, 0.6);
  box-shadow: 0 0 16px rgba(232, 197, 142, 0.22);
  background: rgba(15, 23, 42, 0.95);
}

.footer-input-icon {
  width: 18px;
  height: 18px;
  color: #94A3B8;
  margin-right: 8px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.footer-newsletter-input {
  flex: 1 1 auto;
  min-width: 0;
  width: 100%;
  background: transparent;
  border: none;
  outline: none;
  color: #F8FAFC;
  font-family: inherit;
  font-size: 13px;
  padding: 10px 10px 10px 8px;
  text-overflow: ellipsis;
}

.footer-newsletter-input::placeholder {
  color: #64748B;
}

.footer-subscribe-btn {
  background: #E8C58E;
  color: #0B1120;
  border: none;
  border-radius: 9999px;
  font-family: 'Urbanist', -apple-system, sans-serif;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  padding: 10px 18px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
  flex-shrink: 0;
  white-space: nowrap;
  box-shadow: 0 4px 14px rgba(232, 197, 142, 0.25);
}

.footer-subscribe-btn:hover {
  background: #F3D9AF;
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(232, 197, 142, 0.4);
}

.footer-subscribe-btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.footer-newsletter-msg {
  font-size: 12px;
  margin-top: 8px;
  padding-left: 14px;
  display: none;
  line-height: 1.4;
}

.footer-newsletter-msg.success {
  display: block;
  color: #4ADE80;
}

.footer-newsletter-msg.error {
  display: block;
  color: #F87171;
}

/* Nav Column Headers & Links */
.footer-col-header {
  font-family: 'Urbanist', -apple-system, sans-serif;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.14em;
  color: #E8C58E;
  text-transform: uppercase;
  margin-bottom: 20px;
  line-height: 1.2;
}

.footer-links-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.footer-link {
  color: #94A3B8;
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  transition: all 0.18s ease;
  display: inline-block;
  line-height: 1.4;
}

.footer-link:hover {
  color: #FFFFFF;
  transform: translateX(3px);
}

/* Social Column (FOLLOW THE HYPE - Desktop) */
.footer-social-header {
  font-family: 'Urbanist', -apple-system, sans-serif;
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: #F8FAFC;
  text-transform: uppercase;
  margin-bottom: 20px;
  line-height: 1.2;
}

.footer-social-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: nowrap !important;
}

.footer-social-btn {
  width: 42px;
  height: 42px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #E2E8F0;
  text-decoration: none;
  transition: all 0.2s ease;
  flex-shrink: 0;
}

.footer-social-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(232, 197, 142, 0.5);
  color: #E8C58E;
  transform: translateY(-2px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.4);
}

.footer-social-btn svg {
  width: 18px;
  height: 18px;
}

/* Bottom Legal & Agency Credit Bar (No Payment Icons, Tapered Separation) */
.footer-bottom-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
  padding-top: 4px;
}

.footer-copyright {
  font-size: 11px;
  letter-spacing: 0.15em;
  color: #94A3B8;
  font-weight: 600;
  text-transform: uppercase;
}

.footer-credit-box {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: 'Urbanist', -apple-system, sans-serif;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #94A3B8;
  text-transform: uppercase;
}

.footer-credit-link {
  color: #E8C58E;
  text-decoration: none;
  font-weight: 800;
  transition: all 0.2s ease;
}

.footer-credit-link:hover {
  color: #F3D9AF;
  text-shadow: 0 0 10px rgba(232, 197, 142, 0.45);
}

/* ==========================================================================
   MOBILE RESPONSIVE LAYOUT (< 1024px)
   ========================================================================== */

@media (max-width: 1023px) {
  .hype-footer {
    margin-top: 36px;
    border-radius: 0;
  }

  .hype-footer-inner {
    padding: 32px 16px 24px;
  }

  .hype-footer-grid {
    display: flex;
    flex-direction: column;
    gap: 24px;
    margin-bottom: 20px;
  }

  .footer-col-brand {
    padding-right: 0 !important;
    min-width: 0 !important;
    max-width: 100% !important;
  }

  /* Desktop-only columns and dividers hidden on mobile */
  .desktop-divider,
  .desktop-footer-links-col,
  .desktop-social-col {
    display: none !important;
  }

  /* Mobile Centered Brand Box */
  .footer-brand-box {
    text-align: center;
    align-items: center;
  }

  .footer-brand-logo,
  .hype-footer .footer-brand-logo {
    height: 82px !important;
    width: auto !important;
    max-width: 290px !important;
    object-fit: contain;
    margin: 0 auto !important;
    display: block;
    image-rendering: -webkit-optimize-contrast;
  }

  .footer-tagline {
    margin-top: 12px;
    margin-bottom: 22px !important;
  }

  .footer-accent-line {
    display: none !important;
  }

  /* Mobile Newsletter Box */
  .footer-newsletter-box {
    text-align: left;
  }

  .footer-newsletter-title {
    font-size: 20px;
  }

  .footer-newsletter-form,
  form.hype-footer-newsletter {
    max-width: 100%;
  }

  /* Mobile 3-Column Links Row (SHOP, HELP, ABOUT) with Tapered Dividers */
  .mobile-links-row {
    display: flex !important;
    align-items: stretch;
    justify-content: space-between;
    gap: 0;
    padding: 20px 0;
    margin: 0;
  }

  .mobile-links-col {
    flex: 1;
    min-width: 0;
    padding: 0 8px;
    box-sizing: border-box;
  }

  .mobile-links-col:first-child {
    padding-left: 0;
  }

  .mobile-links-col:last-child {
    padding-right: 0;
  }

  .mobile-links-divider {
    min-height: 120px;
    margin: 0 6px;
  }

  .mobile-links-col .footer-col-header {
    font-size: 11.5px;
    margin-bottom: 12px;
  }

  .mobile-links-col .footer-links-list {
    gap: 9px;
  }

  .mobile-links-col .footer-link {
    font-size: 12px;
  }

  /* Mobile Centered Social Section with Tapered Flanks */
  .footer-mobile-social-section {
    display: flex !important;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    margin: 16px 0;
  }

  .social-header-flanked {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    width: 100%;
  }

  .social-header-flanked span {
    font-family: 'Urbanist', -apple-system, sans-serif;
    font-size: 11.5px;
    font-weight: 800;
    letter-spacing: 0.16em;
    color: #F8FAFC;
    text-transform: uppercase;
  }

  .footer-mobile-social-section .footer-social-row {
    justify-content: center;
    gap: 12px;
    flex-wrap: nowrap !important;
  }

  /* Mobile Bottom Bar */
  .footer-bottom-bar {
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    padding-top: 6px;
  }

  .footer-copyright {
    font-size: 9.5px;
    letter-spacing: 0.08em;
  }

  .footer-credit-box {
    font-size: 9.5px;
    letter-spacing: 0.08em;
  }
}

/* Mobile Railing Clearance Overrides (Right-Handed & Left-Handed Modes) */
@media (max-width: 1023px) {
  body:not(.left-handed-mode) .hype-footer.standalone-footer {
    margin-right: 85px !important;
    margin-left: 0 !important;
    width: calc(100% - 85px) !important;
  }

  .left-handed-mode .hype-footer.standalone-footer {
    margin-left: 85px !important;
    margin-right: 0 !important;
    width: calc(100% - 85px) !important;
  }
}

/* Desktop Hide Mobile-Only Blocks */
@media (min-width: 1024px) {
  .mobile-links-row,
  .footer-mobile-social-section {
    display: none !important;
  }
}

/* ==========================================================================
   FOOTER INFORMATIONAL MODALS (Contact Us, FAQs, Shipping, Size Guide, Legal)
   Dark-Glassmorphic Editorial Architecture
   ========================================================================== */

.footer-info-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100000;
  background: rgba(5, 9, 20, 0.82);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.25s ease;
}

.footer-info-modal-backdrop.active {
  opacity: 1;
  pointer-events: auto;
}

.footer-info-modal-card {
  background: rgba(11, 18, 33, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 18px;
  width: 100%;
  max-width: 620px;
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.65);
  transform: translateY(14px) scale(0.98);
  transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  overflow: hidden;
}

.footer-info-modal-backdrop.active .footer-info-modal-card {
  transform: translateY(0) scale(1);
}

.footer-info-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 24px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.footer-info-modal-title {
  font-family: 'Urbanist', -apple-system, sans-serif;
  font-size: 18px;
  font-weight: 800;
  color: #F8FAFC;
  margin: 0;
}

.footer-info-modal-close {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #94A3B8;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.15s ease;
}

.footer-info-modal-close:hover {
  background: rgba(255, 255, 255, 0.15);
  color: #FFFFFF;
}

.footer-info-modal-body {
  padding: 24px;
  overflow-y: auto;
  color: #CBD5E1;
  font-size: 13.5px;
  line-height: 1.65;
}

/* Contact Us Inquiry Form inside Modal */
.inquiry-form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;
}

.inquiry-form-label {
  font-size: 12px;
  font-weight: 600;
  color: #94A3B8;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.inquiry-form-input,
.inquiry-form-textarea {
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 8px;
  padding: 10px 14px;
  color: #F8FAFC;
  font-family: inherit;
  font-size: 13px;
  outline: none;
  transition: border-color 0.15s ease;
}

.inquiry-form-input:focus,
.inquiry-form-textarea:focus {
  border-color: rgba(232, 197, 142, 0.6);
  background: rgba(20, 30, 55, 0.95);
}

.inquiry-form-textarea {
  min-height: 90px;
  resize: vertical;
}

.inquiry-submit-btn {
  background: #E8C58E;
  color: #0B1120;
  border: none;
  border-radius: 8px;
  font-family: 'Urbanist', -apple-system, sans-serif;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.05em;
  padding: 12px 20px;
  cursor: pointer;
  width: 100%;
  margin-top: 8px;
  transition: all 0.2s ease;
}

.inquiry-submit-btn:hover {
  background: #F3D9AF;
}

.inquiry-form-msg {
  font-size: 12px;
  margin-top: 10px;
  padding: 8px 12px;
  border-radius: 6px;
  display: none;
}
.inquiry-form-msg.success {
  display: block;
  background: rgba(34, 197, 94, 0.12);
  color: #4ADE80;
  border: 1px solid rgba(34, 197, 94, 0.25);
}
.inquiry-form-msg.error {
  display: block;
  background: rgba(239, 68, 68, 0.12);
  color: #F87171;
  border: 1px solid rgba(239, 68, 68, 0.25);
}
`;

fs.writeFileSync(cssPath, baseCss + newFooterCss, 'utf8');
console.log('Successfully updated css/pages/style.css with enlarged HYPE crown logo (76px desktop / 82px mobile)!');
