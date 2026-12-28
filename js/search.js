// Navigation Interactivity: Search Modal, Mobile Railing Expansion & Profile Drawer

let previousActiveRailItem = null;

function getAssetPath(relPath) {
    const isPagesDir = typeof window !== 'undefined' && window.location && window.location.pathname.indexOf('/pages/') !== -1;
    return (isPagesDir ? '../assets/' : 'assets/') + relPath;
}

// ==========================================
// CENTRAL OVERLAY & BROWSER HISTORY CONTROLLER
// ==========================================
let overlayHistoryActive = false;
let isPoppingForClose = false;
let overlayCloseTimer = null;

function isShippingModalOpen() {
    const el = document.getElementById('shippingModalBackdrop');
    return el ? el.classList.contains('active') : false;
}

function isCheckoutModalOpen() {
    const el = document.getElementById('checkoutModalBackdrop');
    return el ? el.classList.contains('active') : false;
}

function isDesktopSearchOpen() {
    const el = document.getElementById('desktopSearchModal');
    return el ? el.classList.contains('active') : false;
}

function isDesktopProfileOpen() {
    const el = document.getElementById('desktopProfileOverlay');
    return el ? el.classList.contains('active') : false;
}

function isDesktopCartOpen() {
    const el = document.getElementById('desktopCartOverlay');
    return el ? el.classList.contains('active') : false;
}

function isMobileRailingOpen() {
    const railing = document.querySelector('.mobile-railing');
    if (railing && !railing.classList.contains('drawer-closing')) {
        return railing.classList.contains('search-expanded') ||
               railing.classList.contains('profile-expanded') ||
               railing.classList.contains('cart-expanded') ||
               railing.classList.contains('menu-expanded');
    }
    return false;
}

function isPdpDescModalOpen() {
    const el = document.getElementById('pdpDescModal');
    return el && el.classList.contains('active');
}

function isPdpLightboxOpen() {
    const el = document.getElementById('pdpLightboxModal');
    return el && el.classList.contains('active');
}

function isAnyOverlayOpen() {
    return isShippingModalOpen() ||
           isCheckoutModalOpen() ||
           isDesktopSearchOpen() ||
           isDesktopProfileOpen() ||
           isDesktopCartOpen() ||
           isMobileRailingOpen() ||
           isPdpDescModalOpen() ||
           isPdpLightboxOpen();
}

function notifyOverlayOpened(modalId) {
    if (overlayCloseTimer) {
        clearTimeout(overlayCloseTimer);
        overlayCloseTimer = null;
    }

    if (!overlayHistoryActive) {
        try {
            history.pushState({ modalOpen: true, modalId: modalId || 'overlay' }, '');
            overlayHistoryActive = true;
        } catch (e) {
            console.warn('history.pushState failed:', e);
        }
    } else {
        try {
            history.replaceState({ modalOpen: true, modalId: modalId || 'overlay' }, '');
        } catch (e) {
            console.warn('history.replaceState failed:', e);
        }
    }
}

function notifyOverlayClosed() {
    // Only schedule programmatic history cleanup if an overlay history entry exists
    if (!overlayHistoryActive) return;

    if (overlayCloseTimer) {
        clearTimeout(overlayCloseTimer);
    }

    // 50ms buffer allows synchronous transitions (e.g., Cart -> Checkout or step 1 -> step 2)
    // without prematurely popping history when one overlay closes and another opens.
    overlayCloseTimer = setTimeout(() => {
        overlayCloseTimer = null;
        if (!isAnyOverlayOpen() && overlayHistoryActive) {
            isPoppingForClose = true;
            overlayHistoryActive = false;
            try {
                history.back();
            } catch (e) {
                isPoppingForClose = false;
            }
        }
    }, 50);
}

function closeAllOverlays(immediate) {
    toggleShippingModal(false);
    toggleCheckoutModal(false);
    toggleDesktopSearch(false);
    toggleDesktopProfile(false);
    toggleDesktopCart(false);
    const descModal = document.getElementById('pdpDescModal');
    if (descModal) descModal.classList.remove('active');
    const lightboxModal = document.getElementById('pdpLightboxModal');
    if (lightboxModal) lightboxModal.classList.remove('active');
    document.body.style.overflow = '';
    if (typeof closeAllMobileDrawers === 'function') {
        closeAllMobileDrawers(immediate);
    }
}

// Intercept browser back button / swipe back gesture
window.addEventListener('popstate', () => {
    // 1. If popstate was triggered by our own programmatic history.back() cleanup, ignore
    if (isPoppingForClose) {
        isPoppingForClose = false;
        return;
    }

    if (overlayCloseTimer) {
        clearTimeout(overlayCloseTimer);
        overlayCloseTimer = null;
    }

    // 2. Stepper navigation: If Shipping Details (Step 2) is active, step back to Order Summary (Step 1)
    if (isShippingModalOpen()) {
        toggleShippingModal(false);
        toggleCheckoutModal(true);
        // Re-push state for Step 1 so subsequent Back action closes the modal
        try {
            history.pushState({ modalOpen: true, modalId: 'checkoutModal' }, '');
            overlayHistoryActive = true;
        } catch (_) {}
        return;
    }

    // 3. If any modal or drawer is open, dismiss it and stay on page
    if (isAnyOverlayOpen() || overlayHistoryActive) {
        overlayHistoryActive = false;
        closeAllOverlays();
    }
});

// Clean up any stale history state left over from page refresh
if (typeof window !== 'undefined' && window.history && window.history.state) {
    if (window.history.state.modalOpen) {
        try {
            window.history.replaceState(null, '');
        } catch (_) {}
    }
}

// ==========================================
// 1. DESKTOP SEARCH MODAL (>= 1024px)
// ==========================================
function toggleDesktopSearch(open) {
    const modal = document.getElementById('desktopSearchModal');
    if (!modal) return;

    const shouldOpen = (open !== undefined) ? open : !modal.classList.contains('active');

    if (shouldOpen) {
        toggleDesktopProfile(false);
        toggleDesktopCart(false);
        toggleCheckoutModal(false);
        modal.classList.add('active');
        const input = document.getElementById('desktopSearchInput');
        if (input && typeof input.focus === 'function') setTimeout(() => input.focus(), 150);
        document.body.style.overflow = 'hidden';
        notifyOverlayOpened('desktopSearch');
    } else {
        modal.classList.remove('active');
        document.body.style.overflow = '';
        notifyOverlayClosed();
    }
}

// ==========================================
// 2. DESKTOP PROFILE DRAWER (>= 1024px)
// ==========================================
// Helper: Check customer auth and update drawer UI
function updateProfileDrawerUI() {
    try {
        const raw = localStorage.getItem('hype_user_data');
        if (!raw) return;
        const user = JSON.parse(raw);
        if (!user) return;

        // Desktop Drawer
        const desktopDrawer = document.getElementById('desktopProfileOverlay');
        if (desktopDrawer) {
            const titleEl = desktopDrawer.querySelector('.profile-greeting-title');
            if (titleEl) {
                const firstName = user.name ? user.name.split(' ')[0] : 'Member';
                titleEl.innerHTML = `Hi, ${firstName}!<br>Welcome Back <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FBBF24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-left: 2px;"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;
            }
            const items = desktopDrawer.querySelectorAll('.profile-info-item span');
            if (items.length >= 3) {
                items[0].textContent = user.name || 'HYPE Member';
                items[1].textContent = user.email || '';
                items[2].textContent = user.phone ? `+91 ${user.phone}` : 'No phone linked';
            }
        }

        // Mobile Drawer
        const mobileDrawer = document.querySelector('.mobile-railing');
        if (mobileDrawer) {
            const titleEl = mobileDrawer.querySelector('.profile-greeting-title');
            if (titleEl) {
                const firstName = user.name ? user.name.split(' ')[0] : 'Member';
                titleEl.innerHTML = `Hi, ${firstName}!<br>Welcome Back`;
            }
            const items = mobileDrawer.querySelectorAll('.profile-info-item span');
            if (items.length >= 3) {
                items[0].textContent = user.name || 'HYPE Member';
                items[1].textContent = user.email || '';
                items[2].textContent = user.phone ? `+91 ${user.phone}` : 'No phone linked';
            }
        }
    } catch (_) {}
}

// Helper: Inline Profile Edit inside Drawer
function openDrawerProfileEdit(container) {
    if (!container) return;
    const infoList = container.querySelector('.profile-info-list');
    const existingForm = container.querySelector('.drawer-edit-form');
    if (existingForm) {
        existingForm.remove();
        if (infoList) infoList.style.display = 'flex';
        return;
    }
    if (!infoList) return;

    let user = {};
    try {
        user = JSON.parse(localStorage.getItem('hype_user_data') || '{}');
    } catch (_) {}

    const form = document.createElement('form');
    form.className = 'drawer-edit-form';
    form.style.cssText = 'display: flex; flex-direction: column; gap: 8px; margin-top: 10px; background: rgba(18, 25, 40, 0.7); border: 1px solid rgba(92, 98, 131, 0.35); border-radius: 12px; padding: 12px;';
    form.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 3px;">
            <label style="font-size: 11px; color: #94A3B8; text-transform: uppercase; font-weight: 600;">Full Name</label>
            <input type="text" name="name" value="${user.name || ''}" required style="background: rgba(11, 17, 32, 0.85); border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; color: #FFFFFF; font-size: 13px; padding: 6px 10px; height: 34px; width: 100%; box-sizing: border-box; outline: none;">
        </div>
        <div style="display: flex; flex-direction: column; gap: 3px;">
            <label style="font-size: 11px; color: #94A3B8; text-transform: uppercase; font-weight: 600;">Email</label>
            <input type="email" name="email" value="${user.email || ''}" required style="background: rgba(11, 17, 32, 0.85); border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; color: #FFFFFF; font-size: 13px; padding: 6px 10px; height: 34px; width: 100%; box-sizing: border-box; outline: none;">
        </div>
        <div style="display: flex; flex-direction: column; gap: 3px;">
            <label style="font-size: 11px; color: #94A3B8; text-transform: uppercase; font-weight: 600;">Mobile Number (+91)</label>
            <div style="display: flex; gap: 6px;">
                <span style="display: inline-flex; align-items: center; justify-content: center; background: rgba(35, 44, 69, 0.6); border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; padding: 0 8px; font-size: 12px; font-weight: 700; color: #FFEABD;">+91</span>
                <input type="tel" name="phone" maxlength="10" placeholder="10-digit number" value="${user.phone || ''}" style="flex: 1; background: rgba(11, 17, 32, 0.85); border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; color: #FFFFFF; font-size: 13px; padding: 6px 10px; height: 34px; box-sizing: border-box; outline: none;">
            </div>
        </div>
        <div class="drawer-edit-error" style="color: #F87171; font-size: 11.5px; display: none;"></div>
        <div style="display: flex; gap: 8px; margin-top: 4px;">
            <button type="button" class="drawer-edit-cancel" style="flex: 1; height: 32px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; color: #CBD5E1; font-size: 12px; font-weight: 600; cursor: pointer;">Cancel</button>
            <button type="submit" class="drawer-edit-save" style="flex: 1; height: 32px; background: linear-gradient(135deg, #FFEABD 0%, #E6C887 100%); border: none; border-radius: 8px; color: #0C1324; font-size: 12px; font-weight: 700; cursor: pointer;">Save</button>
        </div>
    `;

    infoList.style.display = 'none';
    infoList.parentNode.insertBefore(form, infoList.nextSibling);

    const cancelBtn = form.querySelector('.drawer-edit-cancel');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            form.remove();
            infoList.style.display = 'flex';
        });
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const saveBtn = form.querySelector('.drawer-edit-save');
        const errEl = form.querySelector('.drawer-edit-error');
        if (errEl) errEl.style.display = 'none';

        const name = form.name.value.trim();
        const email = form.email.value.trim();
        let phone = form.phone.value.trim().replace(/[\s\-\+]/g, '');
        if (phone.length === 12 && phone.startsWith('91')) phone = phone.slice(2);
        else if (phone.length === 11 && phone.startsWith('0')) phone = phone.slice(1);

        if (phone && !/^[6-9]\d{9}$/.test(phone)) {
            if (errEl) {
                errEl.textContent = 'Please enter a valid 10-digit Indian mobile number.';
                errEl.style.display = 'block';
            }
            return;
        }

        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';
        }

        try {
            const token = localStorage.getItem('hype_user_token');
            const res = await fetch((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5000/api/auth/profile' : '/hype/api/auth/profile', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ name, email, phone })
            });
            const data = await res.json();
            if (data.success && data.user) {
                localStorage.setItem('hype_user_data', JSON.stringify(data.user));
                updateProfileDrawerUI();
                form.remove();
                infoList.style.display = 'flex';
            } else {
                if (errEl) {
                    errEl.textContent = data.error || 'Failed to update profile.';
                    errEl.style.display = 'block';
                }
                if (saveBtn) {
                    saveBtn.disabled = false;
                    saveBtn.textContent = 'Save';
                }
            }
        } catch (err) {
            if (errEl) {
                errEl.textContent = 'Network error while updating profile.';
                errEl.style.display = 'block';
            }
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.textContent = 'Save';
            }
        }
    });
}

function toggleDesktopProfile(open) {
    const overlay = document.getElementById('desktopProfileOverlay') || document.getElementById('desktopProfileDropdown');
    const profileBtn = document.getElementById('desktopProfileBtn');

    if (open === false) {
        if (overlay) overlay.classList.remove('active', 'open');
        if (profileBtn) {
            profileBtn.innerHTML = '<img src="' + getAssetPath('icons/profile.svg') + '" alt="Profile">';
            profileBtn.setAttribute('title', 'Profile');
        }
        document.body.style.overflow = '';
        notifyOverlayClosed();
        return;
    }

    // Auth-gate: Redirect to login if customer is not logged in
    if (!localStorage.getItem('hype_user_token')) {
        const isPages = window.location.pathname.includes('/pages/');
        const target = isPages ? 'profile.html' : 'profile.html';
        window.location.href = (isPages ? 'login.html' : 'login.html') + '?redirect=' + encodeURIComponent(target);
        return;
    }

    if (!overlay) {
        const isPages = window.location.pathname.includes('/pages/');
        window.location.href = isPages ? 'profile.html' : 'profile.html';
        return;
    }

    const shouldOpen = (open !== undefined) ? open : !overlay.classList.contains('active');

    if (shouldOpen) {
        updateProfileDrawerUI();
        toggleDesktopSearch(false);
        toggleDesktopCart(false);
        if (typeof window.closeDesktopCart === 'function') {
            window.closeDesktopCart();
        }
        const cartOverlay = document.getElementById('desktopCartOverlay');
        if (cartOverlay) cartOverlay.classList.remove('active', 'open');
        const cartDropdown = document.getElementById('desktopCartDropdown');
        if (cartDropdown) cartDropdown.classList.remove('active', 'open');

        overlay.classList.add('active');
        if (overlay.classList.contains('desktop-profile-dropdown')) {
            overlay.classList.add('open');
        }
        if (profileBtn) {
            profileBtn.innerHTML = '<span style="font-size: 20px; font-weight: bold; color: #FFFFFF; line-height: 1;">✕</span>';
            profileBtn.setAttribute('title', 'Close Profile');
        }
        document.body.style.overflow = 'hidden';
        notifyOverlayOpened('desktopProfile');
    } else {
        overlay.classList.remove('active', 'open');
        if (profileBtn) {
            profileBtn.innerHTML = '<img src="' + getAssetPath('icons/profile.svg') + '" alt="Profile">';
            profileBtn.setAttribute('title', 'Profile');
        }
        document.body.style.overflow = '';
        notifyOverlayClosed();
    }
}

// ==========================================
// 3. MOBILE RAILING SEARCH EXPANSION (< 1024px)
// ==========================================
function toggleMobileSearchRailing(open, immediate) {
    const railing = document.querySelector('.mobile-railing');
    const backdrop = document.getElementById('mobileRailingBackdrop');
    const searchBtn = document.getElementById('railSearchBtn');
    if (!railing) return;

    const shouldOpen = (open !== undefined) ? open : !railing.classList.contains('search-expanded');

    if (shouldOpen) {
        // If mobile profile, cart, or menu is currently open, switch immediately without collapsing container
        if (railing.classList.contains('profile-expanded')) {
            toggleMobileProfileRailing(false, true);
        }
        if (railing.classList.contains('cart-expanded')) {
            toggleMobileCartRailing(false, true);
        }
        if (railing.classList.contains('menu-expanded')) {
            toggleMobileMenuRailing(false, true);
        }

        const currentActive = railing.querySelector('.rail-item.active');
        if (currentActive && currentActive !== searchBtn) {
            previousActiveRailItem = currentActive;
            currentActive.classList.remove('active');
        }

        if (searchBtn) searchBtn.classList.add('active');

        railing.classList.remove('drawer-closing');
        railing.classList.add('search-expanded');
        if (backdrop) backdrop.classList.add('active');

        const input = document.getElementById('mobileSearchInput');
        if (input && typeof input.focus === 'function') setTimeout(() => input.focus(), 150);
        document.body.style.overflow = 'hidden';
        notifyOverlayOpened('mobileSearch');
    } else {
        if (!railing.classList.contains('search-expanded')) return;

        if (immediate) {
            railing.classList.remove('search-expanded', 'drawer-closing');
            if (searchBtn) searchBtn.classList.remove('active');
            notifyOverlayClosed();
            return;
        }

        // Smooth Side Fade Out
        railing.classList.add('drawer-closing');
        if (backdrop && !railing.classList.contains('profile-expanded') && !railing.classList.contains('cart-expanded') && !railing.classList.contains('menu-expanded')) {
            backdrop.classList.remove('active');
        }

        setTimeout(() => {
            railing.classList.remove('search-expanded', 'drawer-closing');
            if (searchBtn) searchBtn.classList.remove('active');

            if (previousActiveRailItem && !railing.classList.contains('profile-expanded') && !railing.classList.contains('cart-expanded') && !railing.classList.contains('menu-expanded')) {
                previousActiveRailItem.classList.add('active');
            }
            document.body.style.overflow = '';
            notifyOverlayClosed();
        }, 200);
    }
}

// ==========================================
// 4. MOBILE RAILING PROFILE EXPANSION (< 1024px)
// ==========================================
function toggleMobileProfileRailing(open, immediate) {
    const railing = document.querySelector('.mobile-railing');
    const backdrop = document.getElementById('mobileRailingBackdrop');
    const profileBtn = document.getElementById('railProfileBtn');
    if (!railing) return;

    const shouldOpen = (open !== undefined) ? open : !railing.classList.contains('profile-expanded');

    if (shouldOpen) {
        // Auth-gate: Redirect to login if customer is not logged in
        if (!localStorage.getItem('hype_user_token')) {
            const isPages = window.location.pathname.includes('/pages/');
            const target = isPages ? 'profile.html' : 'profile.html';
            window.location.href = (isPages ? 'login.html' : 'login.html') + '?redirect=' + encodeURIComponent(target);
            return;
        }

        updateProfileDrawerUI();
        if (railing.classList.contains('search-expanded')) toggleMobileSearchRailing(false, true);
        if (railing.classList.contains('cart-expanded')) toggleMobileCartRailing(false, true);
        if (railing.classList.contains('menu-expanded')) toggleMobileMenuRailing(false, true);

        const currentActive = railing.querySelector('.rail-item.active');
        if (currentActive && currentActive !== profileBtn) {
            previousActiveRailItem = currentActive;
            currentActive.classList.remove('active');
        }

        railing.classList.remove('drawer-closing');
        railing.classList.add('profile-expanded');
        if (backdrop) backdrop.classList.add('active');

        if (profileBtn) {
            profileBtn.innerHTML = '<span style="font-size: 22px; font-weight: bold; color: #FFFFFF; line-height: 1;">✕</span>';
            profileBtn.setAttribute('title', 'Close Profile');
        }
        document.body.style.overflow = 'hidden';
        notifyOverlayOpened('mobileProfile');
        if (typeof window.syncHandednessButtons === 'function') {
            window.syncHandednessButtons();
        }
    } else {
        if (!railing.classList.contains('profile-expanded')) return;

        if (immediate) {
            railing.classList.remove('profile-expanded', 'drawer-closing');
            if (profileBtn) {
                profileBtn.innerHTML = '<img src="' + getAssetPath('icons/profile.svg') + '" style="width: 35px; height: 35px;" alt="Profile">';
                profileBtn.setAttribute('title', 'Profile');
            }
            notifyOverlayClosed();
            return;
        }

        // Smooth Side Fade Out
        railing.classList.add('drawer-closing');
        if (backdrop && !railing.classList.contains('search-expanded') && !railing.classList.contains('cart-expanded') && !railing.classList.contains('menu-expanded')) {
            backdrop.classList.remove('active');
        }

        setTimeout(() => {
            railing.classList.remove('profile-expanded', 'drawer-closing');
            if (profileBtn) {
                profileBtn.innerHTML = '<img src="' + getAssetPath('icons/profile.svg') + '" style="width: 35px; height: 35px;" alt="Profile">';
                profileBtn.setAttribute('title', 'Profile');
            }

            if (previousActiveRailItem && !railing.classList.contains('search-expanded') && !railing.classList.contains('cart-expanded') && !railing.classList.contains('menu-expanded')) {
                previousActiveRailItem.classList.add('active');
            }
            document.body.style.overflow = '';
            notifyOverlayClosed();
        }, 200);
    }
}

// ==========================================
// 5. DESKTOP CART OVERLAY (>= 1024px)
// ==========================================
function toggleDesktopCart(open) {
    const overlay = document.getElementById('desktopCartOverlay');
    const cartBtn = document.getElementById('desktopCartBtn');
    if (!overlay) return;

    const shouldOpen = (open !== undefined) ? open : !overlay.classList.contains('active');

    if (shouldOpen) {
        toggleDesktopSearch(false);
        toggleDesktopProfile(false);
        overlay.classList.add('active');
        if (cartBtn) {
            cartBtn.innerHTML = '<span style="font-size: 20px; font-weight: bold; color: #FFFFFF; line-height: 1;">✕</span>';
            cartBtn.setAttribute('title', 'Close Cart');
        }
        document.body.style.overflow = 'hidden';
        notifyOverlayOpened('desktopCart');
        if (window.HypeCart?.render) {
            window.HypeCart.render();
        } else if (window.hypeCart?.render) {
            window.hypeCart.render();
        }
    } else {
        overlay.classList.remove('active');
        if (cartBtn) {
            cartBtn.innerHTML = '<img src="' + getAssetPath('icons/cart.svg') + '" alt="Cart"><span class="cart-count-badge desktop-cart-badge" data-cart-badge style="display:none;">0</span>';
            cartBtn.setAttribute('title', 'Cart');
        }
        document.body.style.overflow = '';
        notifyOverlayClosed();
        if (window.HypeCart?.updateBadges) {
            window.HypeCart.updateBadges();
        } else if (window.hypeCart?.updateBadges) {
            window.hypeCart.updateBadges();
        }
    }
}

// ==========================================
// 6. MOBILE RAILING CART EXPANSION (< 1024px)
// ==========================================
function toggleMobileCartRailing(open, immediate) {
    const railing = document.querySelector('.mobile-railing');
    const backdrop = document.getElementById('mobileRailingBackdrop');
    const cartBtn = document.getElementById('railCartBtn');
    if (!railing) return;

    const shouldOpen = (open !== undefined) ? open : !railing.classList.contains('cart-expanded');

    if (shouldOpen) {
        if (railing.classList.contains('search-expanded')) toggleMobileSearchRailing(false, true);
        if (railing.classList.contains('profile-expanded')) toggleMobileProfileRailing(false, true);
        if (railing.classList.contains('menu-expanded')) toggleMobileMenuRailing(false, true);

        const currentActive = railing.querySelector('.rail-item.active');
        if (currentActive && currentActive !== cartBtn) {
            previousActiveRailItem = currentActive;
            currentActive.classList.remove('active');
        }

        if (cartBtn) cartBtn.classList.add('active');

        railing.classList.remove('drawer-closing');
        railing.classList.add('cart-expanded');
        if (backdrop) backdrop.classList.add('active');
        document.body.style.overflow = 'hidden';
        notifyOverlayOpened('mobileCart');
        if (window.HypeCart?.render) {
            window.HypeCart.render();
        } else if (window.hypeCart?.render) {
            window.hypeCart.render();
        }
    } else {
        if (!railing.classList.contains('cart-expanded')) return;

        if (immediate) {
            railing.classList.remove('cart-expanded', 'drawer-closing');
            if (cartBtn) cartBtn.classList.remove('active');
            notifyOverlayClosed();
            if (window.HypeCart?.updateBadges) {
                window.HypeCart.updateBadges();
            }
            return;
        }

        // Smooth Side Fade Out
        railing.classList.add('drawer-closing');
        if (backdrop && !railing.classList.contains('search-expanded') && !railing.classList.contains('profile-expanded') && !railing.classList.contains('menu-expanded')) {
            backdrop.classList.remove('active');
        }

        setTimeout(() => {
            railing.classList.remove('cart-expanded', 'drawer-closing');
            if (cartBtn) cartBtn.classList.remove('active');

            if (previousActiveRailItem && !railing.classList.contains('search-expanded') && !railing.classList.contains('profile-expanded') && !railing.classList.contains('menu-expanded')) {
                previousActiveRailItem.classList.add('active');
            }
            document.body.style.overflow = '';
            notifyOverlayClosed();
            if (window.HypeCart?.updateBadges) {
                window.HypeCart.updateBadges();
            }
        }, 200);
    }
}

// ==========================================
// 6.5 MOBILE RAILING MENU / CATEGORIES EXPANSION (< 1024px)
// ==========================================
function toggleMobileMenuRailing(open, immediate) {
    const railing = document.querySelector('.mobile-railing');
    const backdrop = document.getElementById('mobileRailingBackdrop');
    const menuBtn = document.getElementById('railMenuBtn');
    const allBtn = document.getElementById('railAllBtn');
    if (!railing) return;

    const shouldOpen = (open !== undefined) ? open : !railing.classList.contains('menu-expanded');

    if (shouldOpen) {
        if (railing.classList.contains('search-expanded')) toggleMobileSearchRailing(false, true);
        if (railing.classList.contains('profile-expanded')) toggleMobileProfileRailing(false, true);
        if (railing.classList.contains('cart-expanded')) toggleMobileCartRailing(false, true);

        const currentActive = railing.querySelector('.rail-item.active');
        if (currentActive && currentActive !== allBtn) {
            previousActiveRailItem = currentActive;
            currentActive.classList.remove('active');
        }

        if (allBtn) allBtn.classList.add('active');

        if (menuBtn) {
            menuBtn.innerHTML = '<span style="font-size: 20px; font-weight: bold; color: #FFFFFF; line-height: 1;">✕</span>';
            menuBtn.setAttribute('title', 'Close Menu');
        }

        railing.classList.remove('drawer-closing');
        railing.classList.add('menu-expanded');
        if (backdrop) backdrop.classList.add('active');
        document.body.style.overflow = 'hidden';
        notifyOverlayOpened('mobileMenu');
    } else {
        if (!railing.classList.contains('menu-expanded')) return;

        if (immediate) {
            railing.classList.remove('menu-expanded', 'drawer-closing');
            if (menuBtn) {
                menuBtn.innerHTML = '<img src="' + getAssetPath('icons/menu.svg') + '" style="width: 25px; height: 19px;" alt="Menu">';
                menuBtn.setAttribute('title', 'Menu');
            }
            if (allBtn) allBtn.classList.remove('active');
            notifyOverlayClosed();
            return;
        }

        // Smooth Side Fade Out
        railing.classList.add('drawer-closing');
        if (backdrop && !railing.classList.contains('search-expanded') && !railing.classList.contains('profile-expanded') && !railing.classList.contains('cart-expanded')) {
            backdrop.classList.remove('active');
        }

        setTimeout(() => {
            railing.classList.remove('menu-expanded', 'drawer-closing');
            if (menuBtn) {
                menuBtn.innerHTML = '<img src="' + getAssetPath('icons/menu.svg') + '" style="width: 25px; height: 19px;" alt="Menu">';
                menuBtn.setAttribute('title', 'Menu');
            }
            if (allBtn) allBtn.classList.remove('active');

            if (previousActiveRailItem && !railing.classList.contains('search-expanded') && !railing.classList.contains('profile-expanded') && !railing.classList.contains('cart-expanded')) {
                previousActiveRailItem.classList.add('active');
            }
            document.body.style.overflow = '';
            notifyOverlayClosed();
        }, 200);
    }
}

// ==========================================
// 7. CLOSE ALL MOBILE DRAWERS
// ==========================================
function closeAllMobileDrawers(immediate) {
    const railing = document.querySelector('.mobile-railing');
    const backdrop = document.getElementById('mobileRailingBackdrop');
    if (!railing) return;

    const hasOpenDrawer = railing.classList.contains('search-expanded') ||
                          railing.classList.contains('profile-expanded') ||
                          railing.classList.contains('cart-expanded') ||
                          railing.classList.contains('menu-expanded');

    if (!hasOpenDrawer && !railing.classList.contains('drawer-closing')) return;

    if (immediate) {
        railing.classList.remove('search-expanded', 'profile-expanded', 'cart-expanded', 'menu-expanded', 'drawer-closing');
        if (backdrop) backdrop.classList.remove('active');
        const railProfileBtn = document.getElementById('railProfileBtn');
        if (railProfileBtn) {
            railProfileBtn.innerHTML = '<img src="' + getAssetPath('icons/profile.svg') + '" style="width: 35px; height: 35px;" alt="Profile">';
            railProfileBtn.setAttribute('title', 'Profile');
        }
        const railMenuBtn = document.getElementById('railMenuBtn');
        if (railMenuBtn) {
            railMenuBtn.innerHTML = '<img src="' + getAssetPath('icons/menu.svg') + '" style="width: 25px; height: 19px;" alt="Menu">';
            railMenuBtn.setAttribute('title', 'Menu');
        }
        const searchBtn = document.getElementById('railSearchBtn');
        if (searchBtn) searchBtn.classList.remove('active');
        const cartBtn = document.getElementById('railCartBtn');
        if (cartBtn) cartBtn.classList.remove('active');
        const allBtn = document.getElementById('railAllBtn');
        if (allBtn) allBtn.classList.remove('active');
        if (previousActiveRailItem) {
            previousActiveRailItem.classList.add('active');
        }
        document.body.style.overflow = '';
        notifyOverlayClosed();
        return;
    }

    railing.classList.add('drawer-closing');
    if (backdrop) backdrop.classList.remove('active');

    setTimeout(() => {
        railing.classList.remove('search-expanded', 'profile-expanded', 'cart-expanded', 'menu-expanded', 'drawer-closing');
        const railProfileBtn = document.getElementById('railProfileBtn');
        if (railProfileBtn) {
            railProfileBtn.innerHTML = '<img src="' + getAssetPath('icons/profile.svg') + '" style="width: 35px; height: 35px;" alt="Profile">';
            railProfileBtn.setAttribute('title', 'Profile');
        }
        const railMenuBtn = document.getElementById('railMenuBtn');
        if (railMenuBtn) {
            railMenuBtn.innerHTML = '<img src="' + getAssetPath('icons/menu.svg') + '" style="width: 25px; height: 19px;" alt="Menu">';
            railMenuBtn.setAttribute('title', 'Menu');
        }
        const searchBtn = document.getElementById('railSearchBtn');
        if (searchBtn) searchBtn.classList.remove('active');
        const cartBtn = document.getElementById('railCartBtn');
        if (cartBtn) cartBtn.classList.remove('active');
        const allBtn = document.getElementById('railAllBtn');
        if (allBtn) allBtn.classList.remove('active');
        if (previousActiveRailItem) {
            previousActiveRailItem.classList.add('active');
        }
        document.body.style.overflow = '';
        notifyOverlayClosed();
    }, 200);
}

// ==========================================
// 8. CHECKOUT & SHIPPING MODAL CONTROLLERS
// ==========================================
function toggleCheckoutModal(open) {
    if (open !== false) {
        const isPages = window.location.pathname.includes('/pages/');
        window.location.href = isPages ? 'checkout.html' : 'checkout.html';
        return;
    }
    const modal = document.getElementById('checkoutModalBackdrop');
    if (modal) modal.classList.remove('active');
}

function toggleShippingModal(open) {
    if (open !== false) {
        const isPages = window.location.pathname.includes('/pages/');
        window.location.href = isPages ? 'checkout.html' : 'checkout.html';
        return;
    }
    const modal = document.getElementById('shippingModalBackdrop');
    if (modal) modal.classList.remove('active');
}

function openShippingDetails() {
    const isPages = window.location.pathname.includes('/pages/');
    window.location.href = isPages ? 'checkout.html' : 'checkout.html';
}

function backToOrderSummary() {
    const isPages = window.location.pathname.includes('/pages/');
    window.location.href = isPages ? 'checkout.html' : 'checkout.html';
}

function continueToPayment() {
    const isPages = window.location.pathname.includes('/pages/');
    window.location.href = isPages ? 'checkout.html' : 'checkout.html';
}

function setCheckoutStep() {
    const isPages = window.location.pathname.includes('/pages/');
    window.location.href = isPages ? 'checkout.html' : 'checkout.html';
}

function nextCheckoutStep() {
    const isPages = window.location.pathname.includes('/pages/');
    window.location.href = isPages ? 'checkout.html' : 'checkout.html';
}

function prevCheckoutStep() {
    const isPages = window.location.pathname.includes('/pages/');
    window.location.href = isPages ? 'checkout.html' : 'checkout.html';
}

// 10. ADD MORE PRODUCTS ACTION
function addMoreProducts() {
    toggleCheckoutModal(false);
    toggleShippingModal(false);
    toggleDesktopCart(false);
    closeAllMobileDrawers(true);
    const currentPath = window.location.pathname;
    if (!currentPath.endsWith('products.html')) {
        window.location.href = 'products.html';
    }
}

// Expose on window for direct inline onclick and global support
window.toggleDesktopSearch = toggleDesktopSearch;
window.toggleDesktopProfile = toggleDesktopProfile;
window.toggleMobileSearchRailing = toggleMobileSearchRailing;
window.toggleMobileProfileRailing = toggleMobileProfileRailing;
window.isDesktopCartOpen = isDesktopCartOpen;
window.toggleDesktopCart = toggleDesktopCart;
window.openDesktopCart = function() { toggleDesktopCart(true); };
window.closeDesktopCart = function() { toggleDesktopCart(false); };
window.toggleMobileCartRailing = toggleMobileCartRailing;
window.toggleMobileMenuRailing = toggleMobileMenuRailing;
window.closeAllMobileDrawers = closeAllMobileDrawers;
window.closeMobileCart = function(immediate) { toggleMobileCartRailing(false, immediate); };
window.closeMobileMenu = function(immediate) { toggleMobileMenuRailing(false, immediate); };
window.closeMobileSearch = function(immediate) { toggleMobileSearchRailing(false, immediate); };
window.closeMobileProfile = function(immediate) { toggleMobileProfileRailing(false, immediate); };
window.isMobileRailingOpen = isMobileRailingOpen;
window.closeAllOverlays = closeAllOverlays;
window.toggleCheckoutModal = toggleCheckoutModal;
window.toggleShippingModal = toggleShippingModal;
window.openShippingDetails = openShippingDetails;
window.backToOrderSummary = backToOrderSummary;
window.continueToPayment = continueToPayment;
window.setCheckoutStep = setCheckoutStep;
window.nextCheckoutStep = nextCheckoutStep;
window.prevCheckoutStep = prevCheckoutStep;
window.addMoreProducts = addMoreProducts;
window.isAnyOverlayOpen = isAnyOverlayOpen;

// ==========================================
// MOBILE HANDEDNESS MODE (LEFT vs RIGHT)
// ==========================================
function syncHandednessButtons() {
    const isLeft = document.documentElement.classList.contains('left-handed-mode') ||
                   localStorage.getItem('hype_handedness') === 'left';

    if (isLeft) {
        document.documentElement.classList.add('left-handed-mode');
    } else {
        document.documentElement.classList.remove('left-handed-mode');
    }

    const swapIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" style="width: 18px; height: 18px; min-width: 18px; min-height: 18px; flex-shrink: 0;"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>';
    const targetLabel = isLeft ? 'Change to right-handed mode' : 'Change to left-handed mode';

    const buttons = document.querySelectorAll('[data-action="toggle-handedness"], .profile-handed-mode-btn, #toggleHandednessBtn, #mobileHandedModeBtn');
    buttons.forEach((btn) => {
        // Guard against Log Out buttons
        if (btn.classList.contains('profile-logout-btn') || /log\s*out/i.test(btn.textContent)) return;

        btn.setAttribute('data-action', 'toggle-handedness');
        btn.setAttribute('aria-label', targetLabel);
        btn.setAttribute('title', targetLabel);

        const labelSpan = btn.querySelector('.handedness-label, span');
        if (labelSpan) {
            labelSpan.textContent = targetLabel;
        } else {
            btn.innerHTML = swapIcon + '<span class="handedness-label">' + targetLabel + '</span>';
        }
    });
}

function toggleHypeHandedness() {
    const isCurrentlyLeft = document.documentElement.classList.contains('left-handed-mode');
    const newMode = isCurrentlyLeft ? 'right' : 'left';

    if (newMode === 'left') {
        document.documentElement.classList.add('left-handed-mode');
        try { localStorage.setItem('hype_handedness', 'left'); } catch (e) {}
    } else {
        document.documentElement.classList.remove('left-handed-mode');
        try { localStorage.setItem('hype_handedness', 'right'); } catch (e) {}
    }

    syncHandednessButtons();
    window.dispatchEvent(new CustomEvent('hype:handedness-changed', { detail: { handedness: newMode } }));
}

window.syncHandednessButtons = syncHandednessButtons;
window.toggleHypeHandedness = toggleHypeHandedness;

// Live delegated click listener for handedness toggle
document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-action="toggle-handedness"], .profile-handed-mode-btn, #toggleHandednessBtn, #mobileHandedModeBtn');
    if (trigger) {
        if (trigger.classList.contains('profile-logout-btn') || /log\s*out/i.test(trigger.textContent)) return;
        e.preventDefault();
        e.stopPropagation();
        toggleHypeHandedness();
    }
});

// ==========================================
// 7. EVENT LISTENERS INITIALIZATION
// ==========================================
// Sync --vvh CSS variable with window.visualViewport for mobile Chrome toolbar
(function () {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    let rafId = null;
    const syncVvh = () => {
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
            rafId = null;
            document.documentElement.style.setProperty('--vvh', `${window.visualViewport.height}px`);
        });
    };
    syncVvh();
    window.visualViewport.addEventListener('resize', syncVvh, { passive: true });
    window.visualViewport.addEventListener('scroll', syncVvh, { passive: true });
})();

document.addEventListener('DOMContentLoaded', () => {
    syncHandednessButtons();
    // 1. Desktop Search Input Click
    const desktopSearchBox = document.querySelector('.desktop-search-box');
    if (desktopSearchBox) {
        desktopSearchBox.addEventListener('click', () => toggleDesktopSearch(true));
        const innerInput = desktopSearchBox.querySelector('input');
        if (innerInput) {
            innerInput.setAttribute('placeholder', 'Search products...');
            innerInput.addEventListener('focus', (e) => {
                e.target.blur();
                toggleDesktopSearch(true);
            });
        }
    }

    // 2. Desktop Profile Button Initialization & Attribute Cleanup
    const desktopProfileBtn = document.getElementById('desktopProfileBtn');
    if (desktopProfileBtn) {
        desktopProfileBtn.removeAttribute('onclick');
    }

    // 3. Desktop Cart Button Click handled exclusively by js/cart.js in capture phase
    const desktopCartBtn = document.getElementById('desktopCartBtn');
    if (desktopCartBtn) {
        desktopCartBtn.removeAttribute('onclick');
    }

    // 4. Mobile Railing Search Button Click
    const railSearchBtn = document.getElementById('railSearchBtn');
    if (railSearchBtn) {
        railSearchBtn.removeAttribute('onclick');
        railSearchBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleMobileSearchRailing();
        });
    }

    // 5. Mobile Railing Profile Button Initialization & Attribute Cleanup
    const railProfileBtn = document.getElementById('railProfileBtn');
    if (railProfileBtn) {
        railProfileBtn.removeAttribute('onclick');
    }

    // Bulletproof Delegated Listener for Profile Triggers (Desktop & Mobile Railing)
    document.addEventListener('click', (e) => {
        const profileTrigger = e.target.closest('#desktopProfileBtn, #railProfileBtn, .desktop-profile-btn');
        if (!profileTrigger) return;

        e.preventDefault();
        e.stopPropagation();

        const isPages = window.location.pathname.includes('/pages/');
        const token = localStorage.getItem('hype_user_token');

        // If logged out: redirect to login with redirect parameter
        if (!token) {
            const redirectTarget = isPages ? 'profile.html' : 'profile.html';
            window.location.href = (isPages ? 'login.html' : 'login.html') + '?redirect=' + encodeURIComponent(redirectTarget);
            return;
        }

        // Check if mobile railing profile button or mobile viewport
        if (profileTrigger.id === 'railProfileBtn' || (window.innerWidth < 1024 && !profileTrigger.closest('.desktop-actions, .desktop-header, header'))) {
            if (typeof toggleMobileProfileRailing === 'function') {
                toggleMobileProfileRailing();
                return;
            }
        }

        // Desktop profile handling:
        // Ensure cart drawer/dropdown/overlay is closed so they never collide
        if (typeof toggleDesktopCart === 'function') {
            toggleDesktopCart(false);
        }
        if (typeof window.closeDesktopCart === 'function') {
            window.closeDesktopCart();
        }
        const cartOverlay = document.getElementById('desktopCartOverlay');
        if (cartOverlay) cartOverlay.classList.remove('active', 'open');
        const cartDropdown = document.getElementById('desktopCartDropdown');
        if (cartDropdown) cartDropdown.classList.remove('active', 'open');

        const profileOverlay = document.getElementById('desktopProfileOverlay') || document.getElementById('desktopProfileDropdown');
        if (profileOverlay) {
            toggleDesktopProfile();
        } else {
            // No profile overlay or dropdown on this page -> navigate directly to profile.html
            window.location.href = isPages ? 'profile.html' : 'profile.html';
        }
    });

    // 2.1 Profile Drawer Actions (Close, Edit Info, Menu Navigation)
    document.addEventListener('click', (e) => {
        const closeBtn = e.target.closest('#desktopProfileOverlay .profile-close-btn, .desktop-profile-drawer .profile-close-btn');
        if (closeBtn) {
            e.preventDefault();
            e.stopPropagation();
            toggleDesktopProfile(false);
            return;
        }

        const editLink = e.target.closest('.profile-edit-link');
        if (editLink) {
            e.preventDefault();
            e.stopPropagation();
            const drawerContainer = editLink.closest('.desktop-profile-drawer, .railing-profile-content');
            if (drawerContainer) {
                openDrawerProfileEdit(drawerContainer);
            }
            return;
        }

        const menuItem = e.target.closest('.profile-menu-item');
        if (menuItem) {
            e.preventDefault();
            e.stopPropagation();
            const tab = menuItem.getAttribute('data-tab') || (
                menuItem.textContent.toLowerCase().includes('wishlist') ? 'wishlist' :
                menuItem.textContent.toLowerCase().includes('order') ? 'orders' :
                menuItem.textContent.toLowerCase().includes('address') ? 'addresses' : ''
            );
            const isPages = window.location.pathname.includes('/pages/');
            const targetUrl = (isPages ? 'profile.html' : 'profile.html') + (tab ? '#' + tab : '');
            window.location.href = targetUrl;
            return;
        }
    });

    // 6. Mobile Railing Cart Button Click
    const railCartBtn = document.getElementById('railCartBtn');
    if (railCartBtn) {
        railCartBtn.removeAttribute('onclick');
        railCartBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleMobileCartRailing();
        });
    }

    // Immediate Cart Badge Synchronization on Header Ready
    if (window.HypeCart?.updateBadges) {
        window.HypeCart.updateBadges();
    } else if (window.hypeCart?.updateBadges) {
        window.hypeCart.updateBadges();
    }

    // 6.5. Mobile Railing Menu Button Click
    const railMenuBtn = document.getElementById('railMenuBtn');
    if (railMenuBtn) {
        railMenuBtn.removeAttribute('onclick');
        railMenuBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleMobileMenuRailing();
        });
    }

    // 6.6. Mobile Railing All Categories Button Click
    const railAllBtn = document.getElementById('railAllBtn');
    if (railAllBtn) {
        railAllBtn.removeAttribute('onclick');
        railAllBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleMobileMenuRailing();
        });
    }

    // 6.7. Mobile Railing Back Button Click (Closes open drawers before navigating)
    const railBackBtn = document.getElementById('railBackBtn') || document.querySelector('.rail-back-btn, .mobile-railing a[title="Back"]');
    if (railBackBtn) {
        railBackBtn.addEventListener('click', (e) => {
            if (isMobileRailingOpen()) {
                e.preventDefault();
                e.stopPropagation();
                closeAllMobileDrawers();
                return;
            }
            if (window.history.length > 1) {
                e.preventDefault();
                window.history.back();
            }
        }, true);
    }

    // 7. Mobile Dimmed Backdrop Click Closes All Drawers
    const mobileBackdrop = document.getElementById('mobileRailingBackdrop');
    if (mobileBackdrop) {
        mobileBackdrop.addEventListener('click', () => {
            closeAllMobileDrawers();
        });
    }

    // 8. ESC Key Closes All Modals & Drawers
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeAllOverlays();
        }
    });

    // 11. Product Card Click -> Product Details Page
    document.addEventListener('click', (e) => {
        const productTarget = e.target.closest('.product-image-box, .product-card .product-name');
        if (productTarget && !e.target.closest('.add-to-cart-btn')) {
            if (!productTarget.closest('a')) {
                window.location.href = 'products.html';
            }
        }
    });


    // 12. Checkout Redirection Fallback (for any direct .cart-checkout-btn not caught by cart.js)
    document.addEventListener('click', (e) => {
        const checkoutBtn = e.target.closest('.cart-checkout-btn, .cart-mobile-checkout');
        if (checkoutBtn && !checkoutBtn.disabled) {
            const isPages = window.location.pathname.includes('/pages/');
            window.location.href = isPages ? 'checkout.html' : 'checkout.html';
        }
    });

    // 15. Wishlist Gated Click Handler & Profile Drawer Actions
    document.addEventListener('click', async (e) => {
        const wishlistBtn = e.target.closest('.cart-icon-btn[title="Wishlist"], .wishlist-btn, [data-action="wishlist"]');
        if (wishlistBtn) {
            e.preventDefault();
            e.stopPropagation();

            const token = localStorage.getItem('hype_user_token');
            const isPages = window.location.pathname.includes('/pages/');

            // Find associated product ID or slug if available
            const card = wishlistBtn.closest('.product-card, .cart-drawer-item');
            const productId = wishlistBtn.dataset.productId || (card ? card.dataset.slug || card.dataset.productId : '') || '';

            if (!token) {
                if (productId) {
                    sessionStorage.setItem('hype_pending_wishlist', productId);
                }
                const returnUrl = window.location.href;
                const loginUrl = (isPages ? 'login.html' : 'login.html') + '?redirect=' + encodeURIComponent(returnUrl) + '&action=wishlist';
                window.location.href = loginUrl;
                return;
            }

            // If logged in and has productId, toggle on server
            if (productId) {
                const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
                    ? 'http://localhost:5000/api'
                    : '/hype/api';
                try {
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
                        if (window.hypeAlert) {
                            window.hypeAlert('Wishlist', data.message || (data.inWishlist ? 'Added to wishlist' : 'Removed from wishlist'));
                        }
                    }
                } catch (_) {}
            } else {
                window.location.href = (isPages ? 'profile.html' : 'profile.html') + '#wishlist';
            }
            return;
        }

        // Profile Drawer Logout Click Handler (delegates to shared customer-auth logout)
        const logoutBtn = e.target.closest('.profile-logout-btn, .profile-action-btn-item');
        if (logoutBtn && (logoutBtn.classList.contains('profile-logout-btn') || /\b(log\s*out|sign\s*out)\b/i.test(logoutBtn.textContent || ''))) {
            e.preventDefault();
            if (typeof window.hypeCustomerLogout === 'function') {
                window.hypeCustomerLogout();
            } else {
                ['hype_user_token', 'hype_user_data', 'hype_blocked_state', 'hype_pending_wishlist'].forEach((k) => {
                    try { localStorage.removeItem(k); } catch (_) {}
                    try { sessionStorage.removeItem(k); } catch (_) {}
                });
                const isPages = window.location.pathname.includes('/pages/');
                window.location.href = isPages ? '../index.html' : 'index.html';
            }
        }
    });

    // 10. Viewport Resize Safety
    window.addEventListener('resize', () => {
        if (window.innerWidth >= 1024) {
            toggleMobileSearchRailing(false);
            toggleMobileProfileRailing(false);
            toggleMobileCartRailing(false);
            toggleMobileMenuRailing(false);
        } else {
            toggleDesktopSearch(false);
            toggleDesktopProfile(false);
            toggleDesktopCart(false);
        }
    });

    // 15. Dynamic Product Details Page (PDP) Hydration
    initProductDetailPage();

    // 16. Dynamic Storefront Categories & Navbar Sync
    initStorefrontCategories();

    // 17. Dynamic Homepage Hero Banner Slider
    initHomepageHeroSlider();

    // 18. Dynamic Homepage Alternating Flow (Attention Banners + 4 Product Sections)
    initHomepageAlternatingFlow();

    // 19. Dynamic Homepage 4 Mini Promo Banners Row
    initHomepageMiniPromoBanners();

    // Final Sync: Ensure Live Badges Match Stored Cart
    if (window.HypeCart?.updateBadges) {
        window.HypeCart.updateBadges();
    } else if (window.hypeCart?.updateBadges) {
        window.hypeCart.updateBadges();
    }
});

// ==========================================
// 15. DYNAMIC PRODUCT DETAILS PAGE (PDP) HYDRATION
// ==========================================
// Helper to check if color is light for high-contrast checkmark stroke
function isColorLight(hexOrColor) {
    if (!hexOrColor) return false;
    let hex = hexOrColor.replace('#', '').trim();
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
    if (hex.length !== 6) {
        if (/white|cream|light|beige|yellow|ivory/i.test(hexOrColor)) return true;
        if (/black|dark|navy|brown|espresso|crimson/i.test(hexOrColor)) return false;
        return false;
    }
    const r = parseInt(hex.substr(0, 2), 16);
    const g = parseInt(hex.substr(2, 2), 16);
    const b = parseInt(hex.substr(4, 2), 16);
    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
    return brightness > 155;
}

// Helper to format and capitalize color names cleanly (e.g. "white" -> "White", "espresso" -> "Espresso")
function formatColorName(str) {
    if (!str || typeof str !== 'string') return '';
    return str
        .trim()
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
}

function extractRawImagePath(entry) {
    if (!entry) return '';
    if (typeof entry === 'string') return entry.trim();
    if (typeof entry === 'object') {
        const candidate = entry.url || entry.src || entry.path || entry.image || '';
        return typeof candidate === 'string' ? candidate.trim() : '';
    }
    return '';
}

function encodeSpecialPathChars(str) {
    if (!str || typeof str !== 'string') return '';
    // Avoid double-encoding strings that already carry percent-escapes
    if (/%[0-9A-Fa-f]{2}/.test(str)) {
        return str.replace(/ /g, '%20').replace(/'/g, '%27').replace(/"/g, '%22');
    }
    return str.replace(/ /g, '%20').replace(/'/g, '%27').replace(/"/g, '%22');
}

function resolveClientSizePricing(product, requestedSize) {
    const basePrice = Math.max(0, Number((product && product.price) || 0));
    const baseMrp = Math.max(0, Number((product && product.originalPrice) || 0));
    const baseStock = product && product.stock !== undefined && product.stock !== null ? Number(product.stock) : null;

    const list = Array.isArray(product && product.sizePricing) ? product.sizePricing : [];
    const target = String(requestedSize || '').trim().toLowerCase();
    const matched = target
        ? list.find((sp) => sp && String(sp.size || '').trim().toLowerCase() === target)
        : null;

    const sellingPrice = matched && matched.sellingPrice !== null && matched.sellingPrice !== undefined && !Number.isNaN(Number(matched.sellingPrice))
        ? Math.max(0, Number(matched.sellingPrice))
        : basePrice;
    const mrp = matched && matched.mrp !== null && matched.mrp !== undefined && !Number.isNaN(Number(matched.mrp))
        ? Math.max(0, Number(matched.mrp))
        : baseMrp;
    const stock = matched && matched.stock !== null && matched.stock !== undefined && !Number.isNaN(Number(matched.stock))
        ? Math.max(0, Number(matched.stock))
        : baseStock;

    return { sellingPrice, mrp, stock };
}

function formatCardPriceRange(product) {
    const basePrice = Math.max(0, Number((product && product.price) || 0));
    const baseOrig = Math.max(0, Number((product && product.originalPrice) || 0));
    const sizes = Array.isArray(product && product.sizeVariants) ? product.sizeVariants : [];
    const pricing = Array.isArray(product && product.sizePricing) ? product.sizePricing : [];
    const prices = [];

    if (sizes.length > 0 && pricing.length > 0) {
        sizes.forEach((s) => {
            const r = resolveClientSizePricing(product, s);
            prices.push({ size: s, price: r.sellingPrice, mrp: r.mrp });
        });
    } else if (pricing.length > 0) {
        pricing.forEach((sp) => {
            if (sp && sp.sellingPrice !== null && sp.sellingPrice !== undefined) {
                prices.push({ size: sp.size || '', price: Math.max(0, Number(sp.sellingPrice)), mrp: Math.max(0, Number(sp.mrp || baseOrig)) });
            }
        });
        if (prices.length === 0) prices.push({ size: '', price: basePrice, mrp: baseOrig });
    } else {
        prices.push({ size: sizes[0] || '', price: basePrice, mrp: baseOrig });
    }

    let minEntry = prices[0];
    let maxPrice = prices[0].price;
    prices.forEach((entry) => {
        if (entry.price < minEntry.price) minEntry = entry;
        if (entry.price > maxPrice) maxPrice = entry.price;
    });

    const hasRange = minEntry.price < maxPrice;
    const priceLabel = hasRange
        ? `From ₹${minEntry.price.toLocaleString('en-IN')}`
        : `₹${minEntry.price.toLocaleString('en-IN')}`;
    const showOrig = !hasRange && minEntry.mrp > minEntry.price;
    return {
        priceLabel,
        origHtml: showOrig ? `<span class="price-old">₹${minEntry.mrp.toLocaleString('en-IN')}</span>` : '',
        defaultSize: minEntry.size || sizes[0] || '',
    };
}

function applyPdpSizePricing(product, selectedSize) {
    if (!product) return;
    const resolved = resolveClientSizePricing(product, selectedSize);
    const priceMain = document.querySelector('.price-main');
    const priceStrike = document.querySelector('.price-strike');
    const priceSaveTag = document.querySelector('.price-save-tag');
    const priceRow = document.querySelector('.pdp-price-row');

    if (priceMain) {
        priceMain.textContent = `₹${resolved.sellingPrice.toLocaleString('en-IN')}`;
    }

    if (resolved.mrp > resolved.sellingPrice && resolved.sellingPrice > 0) {
        const savings = resolved.mrp - resolved.sellingPrice;
        const discountPct = Math.round((savings / resolved.mrp) * 100);
        if (priceStrike) {
            priceStrike.style.display = 'inline';
            priceStrike.textContent = `₹${resolved.mrp.toLocaleString('en-IN')}`;
        }
        if (priceSaveTag) {
            priceSaveTag.style.display = 'inline-block';
            priceSaveTag.textContent = `Save ₹${savings.toLocaleString('en-IN')} (${discountPct}% OFF)`;
        }
    } else {
        if (priceStrike) priceStrike.style.display = 'none';
        if (priceSaveTag) priceSaveTag.style.display = 'none';
    }

    let stockBadge = document.getElementById('pdpStockStatusBadge');
    if (!stockBadge && priceRow) {
        stockBadge = document.createElement('span');
        stockBadge.id = 'pdpStockStatusBadge';
        stockBadge.style.cssText = 'display:none; font-size:12px; font-weight:700; padding:4px 10px; border-radius:999px; margin-left:4px;';
        priceRow.appendChild(stockBadge);
    }

    const outOfStock = resolved.stock !== null && resolved.stock <= 0;
    if (stockBadge) {
        if (outOfStock) {
            stockBadge.textContent = 'Out of Stock';
            stockBadge.style.display = 'inline-flex';
            stockBadge.style.background = 'rgba(239, 68, 68, 0.16)';
            stockBadge.style.color = '#f87171';
            stockBadge.style.border = '1px solid rgba(239, 68, 68, 0.35)';
        } else if (resolved.stock !== null && resolved.stock <= 5) {
            stockBadge.textContent = `Only ${resolved.stock} left`;
            stockBadge.style.display = 'inline-flex';
            stockBadge.style.background = 'rgba(245, 158, 11, 0.15)';
            stockBadge.style.color = '#fbbf24';
            stockBadge.style.border = '1px solid rgba(245, 158, 11, 0.35)';
        } else {
            stockBadge.style.display = 'none';
        }
    }

    document.querySelectorAll('.btn-buy-now, .btn-add-cart').forEach((btn) => {
        btn.disabled = outOfStock;
        btn.style.opacity = outOfStock ? '0.5' : '';
        btn.style.cursor = outOfStock ? 'not-allowed' : '';
    });
}

function resolveProductImageUrl(entry) {
    const isPagesDir = typeof window !== 'undefined' && window.location && window.location.pathname.indexOf('/pages/') !== -1;
    const prefix = isPagesDir ? '../' : '';
    const trimmed = extractRawImagePath(entry);
    if (!trimmed) {
        return prefix + 'assets/images/logo.png';
    }
    if (trimmed.startsWith('//')) {
        return 'https:' + encodeSpecialPathChars(trimmed);
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
        return encodeSpecialPathChars(trimmed);
    }
    let clean = trimmed
        .replace(/^\/hype\//i, '')
        .replace(/^(?:\.\.\/)+/, '')
        .replace(/^\/+/, '');

    if (!clean.startsWith('assets/') && !clean.startsWith('uploads/')) {
        // Bare image filename vs nested assets subfolder
        clean = clean.indexOf('/') === -1
            ? 'assets/images/products/' + clean
            : 'assets/' + clean;
    }
    return prefix + encodeSpecialPathChars(clean);
}

function normalizeProductImagePath(path) {
    return resolveProductImageUrl(path);
}

// Helper: Inject Live Product SEO Tags onto PDP
function injectProductSeo(product) {
    if (!product) return;

    const seo = product.seo || {};
    const productName = product.name || product.title || 'HYPE Streetwear';
    const productDesc = product.description && product.description.trim()
        ? product.description.trim()
        : 'Wear Your Own Hype - Premium Streetwear and Exclusives.';

    // 1. Meta Title & Document Title
    const finalTitle = seo.metaTitle && seo.metaTitle.trim()
        ? seo.metaTitle.trim()
        : `${productName} | HYPE`;
    document.title = finalTitle;

    function setMeta(nameAttr, nameVal, content) {
        if (!content) return;
        let el = document.querySelector(`meta[${nameAttr}="${nameVal}"]`);
        if (!el) {
            el = document.createElement('meta');
            el.setAttribute(nameAttr, nameVal);
            document.head.appendChild(el);
        }
        el.setAttribute('content', content);
    }

    function setLink(rel, href) {
        if (!href) return;
        let el = document.querySelector(`link[rel="${rel}"]`);
        if (!el) {
            el = document.createElement('link');
            el.setAttribute('rel', rel);
            document.head.appendChild(el);
        }
        el.setAttribute('href', href);
    }

    // 2. Meta Description
    const finalDesc = seo.metaDescription && seo.metaDescription.trim()
        ? seo.metaDescription.trim()
        : productDesc;
    setMeta('name', 'description', finalDesc);

    // 3. Meta Keywords
    let finalKeywords = '';
    if (Array.isArray(seo.keywords) && seo.keywords.length > 0) {
        finalKeywords = seo.keywords.join(', ');
    } else if (typeof seo.keywords === 'string' && seo.keywords.trim()) {
        finalKeywords = seo.keywords.trim();
    } else {
        finalKeywords = `${productName}, HYPE streetwear, oversized tee, streetwear fashion, drops`;
    }
    setMeta('name', 'keywords', finalKeywords);

    // 4. Meta Robots (noIndex toggle)
    const robotsContent = seo.noIndex === true ? 'noindex, nofollow' : 'index, follow';
    setMeta('name', 'robots', robotsContent);

    // 5. Canonical URL
    const origin = (typeof window !== 'undefined' && window.location && window.location.origin) || 'https://hype.store';
    const canonicalHref = seo.canonicalUrl && seo.canonicalUrl.trim()
        ? seo.canonicalUrl.trim()
        : `${origin}/products.html?slug=${encodeURIComponent(product.slug || product._id)}`;
    setLink('canonical', canonicalHref);

    // 6. Open Graph & Twitter Cards
    const rawOgImage = seo.ogImage && seo.ogImage.trim()
        ? seo.ogImage.trim()
        : (product.images && product.images[0] ? product.images[0] : (product.image || 'assets/images/logo.png'));
    const fullOgImage = rawOgImage.startsWith('http')
        ? rawOgImage
        : `${origin}/${rawOgImage.replace(/^\.\.\//, '').replace(/^\//, '')}`;

    setMeta('property', 'og:title', finalTitle);
    setMeta('property', 'og:description', finalDesc);
    setMeta('property', 'og:image', fullOgImage);
    setMeta('property', 'og:url', canonicalHref);
    setMeta('property', 'og:type', 'product');
    setMeta('property', 'og:site_name', 'HYPE');

    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', finalTitle);
    setMeta('name', 'twitter:description', finalDesc);
    setMeta('name', 'twitter:image', fullOgImage);
}

async function initProductDetailPage() {
    const pdpWrapper = document.querySelector('.product-page-wrapper');
    if (!pdpWrapper) return;
    pdpWrapper.classList.add('pdp-loading');

    const urlParams = new URLSearchParams(window.location.search);
    const slug = urlParams.get('slug') || urlParams.get('product') || urlParams.get('id');

    let product = null;
    let relatedProducts = [];

    try {
        const pdpApiBase = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
            ? 'http://localhost:5000/api'
            : (window.HYPE_API_BASE || '/hype/api');
        const endpoint = slug
            ? `${pdpApiBase}/products/${encodeURIComponent(slug)}`
            : `${pdpApiBase}/products`;

        const res = await fetch(endpoint);
        if (res.ok) {
            const data = await res.json();
            if (data.success) {
                if (data.product) {
                    product = data.product;
                } else if (data.data && !Array.isArray(data.data)) {
                    product = data.data;
                } else if (Array.isArray(data.data) && data.data.length > 0) {
                    product = data.data[0];
                } else if (Array.isArray(data.products) && data.products.length > 0) {
                    product = data.products[0];
                }
                if (Array.isArray(data.related)) {
                    relatedProducts = data.related;
                }
            }
        }
    } catch (err) {
        console.warn('[PDP HYDRATION]: Local API offline or unreachable, retaining DOM content.', err);
    }

    if (!product) {
        pdpWrapper.classList.remove('pdp-loading');
        // Show "Product Not Found" UI when slug is invalid
        if (slug) {
            pdpWrapper.innerHTML = `
                <div style="text-align:center;padding:80px 20px;min-height:50vh;display:flex;flex-direction:column;align-items:center;justify-content:center;">
                    <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#555" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom:20px;opacity:.5;">
                        <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                        <line x1="8" y1="8" x2="14" y2="14"/><line x1="14" y1="8" x2="8" y2="14"/>
                    </svg>
                    <h2 style="font-family:'Oswald',sans-serif;font-size:1.6rem;color:#fff;margin:0 0 8px;">Product Not Found</h2>
                    <p style="color:#999;font-size:.95rem;max-width:360px;line-height:1.5;margin:0 0 24px;">The product you're looking for doesn't exist or has been removed.</p>
                    <a href="categories.html" style="display:inline-block;padding:12px 32px;background:linear-gradient(135deg,#FFD700,#FFA500);color:#0B1120;font-family:'Oswald',sans-serif;font-weight:700;font-size:.95rem;text-transform:uppercase;letter-spacing:1px;border-radius:8px;text-decoration:none;transition:transform .2s;">Browse All Drops</a>
                </div>
                <div id="hypeFooterMount"></div>`;
        }
        wirePdpInteractions();
        return;
    }

    // Expose hydrated product globally for cart.js and keep wrapper visible
    window.currentPdpProduct = product;
    pdpWrapper.style.opacity = '1';
    pdpWrapper.style.visibility = 'visible';

    // 1. Gallery Images (Hero & Thumbnails): collect valid URLs from product.images, variants/colorVariants, product.image, then HYPE logo
    const collectValidImgs = (arr) => (Array.isArray(arr) ? arr.map(extractRawImagePath).filter(Boolean) : []);
    const prodImgList = collectValidImgs(product.images);
    const variantImgList = [];
    if (Array.isArray(product.variants)) {
        product.variants.forEach((v) => {
            if (!v) return;
            collectValidImgs(v.images).forEach((s) => variantImgList.push(s));
            const single = extractRawImagePath(v.image);
            if (single) variantImgList.push(single);
        });
    }
    if (Array.isArray(product.colorVariants)) {
        product.colorVariants.forEach((v) => {
            if (!v) return;
            collectValidImgs(v.images).forEach((s) => variantImgList.push(s));
            const single = extractRawImagePath(v.image);
            if (single) variantImgList.push(single);
        });
    }

    const nonLogoProdImgs = prodImgList.filter((img) => !img.includes('assets/images/logo.png'));
    const nonLogoVarImgs = variantImgList.filter((img) => !img.includes('assets/images/logo.png'));
    const singleFallback = extractRawImagePath(product.image);

    const rawImages = nonLogoProdImgs.length > 0
        ? nonLogoProdImgs
        : nonLogoVarImgs.length > 0
            ? nonLogoVarImgs
            : prodImgList.length > 0
                ? prodImgList
                : (singleFallback ? [singleFallback] : ['assets/images/logo.png']);

    const images = Array.from(new Set(rawImages.map(resolveProductImageUrl)));

    const mainImg = document.querySelector('.pdp-main-img');
    const thumbnailsContainer = document.querySelector('.pdp-thumbnails');
    const dotsContainer = document.querySelector('.carousel-dots');
    const galleryContainer = document.querySelector('.pdp-gallery-container');

    if (mainImg && images.length > 0) {
        const logoFallback = resolveProductImageUrl('assets/images/logo.png');
        const isFirstLogo = images[0].includes('assets/images/logo.png');
        mainImg.classList.toggle('hype-logo-fallback', isFirstLogo);
        mainImg.onerror = () => {
            mainImg.onerror = null;
            mainImg.src = logoFallback;
            mainImg.classList.add('hype-logo-fallback');
        };
        mainImg.src = images[0];
        mainImg.alt = product.name || 'HYPE Product';
    }

    if (images.length > 1) {
        const logoFallback = resolveProductImageUrl('assets/images/logo.png');
        if (thumbnailsContainer) {
            thumbnailsContainer.style.display = '';
            thumbnailsContainer.innerHTML = images
                .map((img, i) => `<img src="${img}" class="thumb-img ${i === 0 ? 'active' : ''}" data-index="${i}" alt="Thumbnail ${i + 1}" onerror="this.onerror=null;this.src='${logoFallback}';this.classList.add('hype-logo-fallback-sm');">`)
                .join('');
        }
        if (dotsContainer) {
            dotsContainer.style.display = '';
            dotsContainer.innerHTML = images
                .map((_, i) => `<span class="dot ${i === 0 ? 'active' : ''}" data-index="${i}"></span>`)
                .join('');
        }
        if (galleryContainer && window.innerWidth >= 1024) {
            galleryContainer.style.display = 'grid';
        }
    } else {
        if (thumbnailsContainer) {
            thumbnailsContainer.innerHTML = '';
            thumbnailsContainer.style.display = 'none';
        }
        if (dotsContainer) {
            dotsContainer.innerHTML = '';
            dotsContainer.style.display = 'none';
        }
        if (mainImg) {
            mainImg.classList.remove('is-entering');
            mainImg.style.opacity = '1';
            mainImg.style.transform = 'scale(1)';
        }
        document.querySelectorAll('.pdp-crossfade-underlay').forEach((el) => el.remove());
        if (galleryContainer && window.innerWidth >= 1024) {
            galleryContainer.style.display = 'block';
        }
    }

    // 2. Trending Badge Status
    const isTrending = Boolean(product.isTrending || (product.badge && product.badge.includes('Trending')));
    const desktopBadge = document.querySelector('.pdp-desktop-badge');
    const mobileTrendingPill = document.querySelector('.pdp-mobile-bar .trending-pill');

    if (desktopBadge) {
        desktopBadge.style.display = isTrending ? 'inline-flex' : 'none';
    }
    if (mobileTrendingPill) {
        mobileTrendingPill.style.display = isTrending ? 'inline-flex' : 'none';
    }

    // 3. Product Title, Hierarchy Breadcrumb & Live SEO Injection
    const titleEl = document.querySelector('.pdp-title');
    if (titleEl && product.name) {
        titleEl.textContent = product.name;
    }

    const pdpBreadcrumb = document.getElementById('pdpBreadcrumb');
    if (pdpBreadcrumb) {
        const isPagesDir = window.location.pathname.indexOf('/pages/') !== -1;
        const homeHref = isPagesDir ? 'index.html' : 'index.html';
        const catPageHref = isPagesDir ? 'categories.html' : 'categories.html';
        const crumbs = [
            { label: 'Home', href: homeHref },
            { label: 'All Categories', href: catPageHref },
        ];
        if (product.category && product.category.name) {
            crumbs.push({
                label: product.category.name,
                href: `${catPageHref}?cat=${encodeURIComponent(product.category.slug || product.category._id)}`,
            });
        }
        if (product.subcategory && product.subcategory.name) {
            crumbs.push({
                label: product.subcategory.name,
                href: `${catPageHref}?cat=${encodeURIComponent(product.subcategory.slug || product.subcategory._id)}`,
            });
        }
        if (product.subSubcategory && product.subSubcategory.name) {
            crumbs.push({
                label: product.subSubcategory.name,
                href: `${catPageHref}?cat=${encodeURIComponent(product.subSubcategory.slug || product.subSubcategory._id)}`,
            });
        }
        crumbs.push({ label: product.name || 'Product', current: true });

        pdpBreadcrumb.innerHTML = crumbs
            .map((c, idx) => {
                const sep = idx > 0 ? '<span class="hype-breadcrumb-sep">/</span>' : '';
                if (c.current) {
                    return `${sep}<span class="hype-breadcrumb-current">${escapePdpHtml(c.label)}</span>`;
                }
                return `${sep}<a href="${c.href}" class="hype-breadcrumb-link">${escapePdpHtml(c.label)}</a>`;
            })
            .join('');
        pdpBreadcrumb.style.display = 'flex';
    }

    function escapePdpHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    injectProductSeo(product);

    // 4. Pricing & Savings Tag (per selected size with fallback to base pricing)
    window.currentPdpProduct = product;
    const initialSize = (Array.isArray(product.sizeVariants) && product.sizeVariants[0]) || '';
    applyPdpSizePricing(product, initialSize);

    // 5. Product Description with Clamping
    const descBox = document.querySelector('.pdp-description-box');
    const descText = product.description && product.description.trim()
        ? product.description.trim()
        : 'Premium streetwear essential crafted from heavyweight high-grade cotton. Features relaxed drop shoulders, durable ribbed collar, and soft breathable weave engineered for all-day comfort.';

    if (descBox) {
        if (descText.length > 140) {
            descBox.classList.add('clamped');
            descBox.innerHTML = `${descText.slice(0, 135)}... <span class="pdp-read-more-link" id="pdpReadMoreTrigger">Read more</span>`;
            const readMoreTrigger = document.getElementById('pdpReadMoreTrigger');
            if (readMoreTrigger) {
                readMoreTrigger.addEventListener('click', () => {
                    openPdpDescModal(descText, product.name);
                });
            }
        } else {
            descBox.classList.remove('clamped');
            descBox.textContent = descText;
        }
    }

    // 6. Colour Swatches (preserve main gallery photo if swatch has no dedicated image)
    const swatchesContainer = document.querySelector('.color-swatches-row');
    const colorLabel = document.getElementById('selectedColorName');
    if (swatchesContainer && Array.isArray(product.colorVariants) && product.colorVariants.length > 0) {
        swatchesContainer.innerHTML = product.colorVariants
            .map((c, i) => {
                const rawName = (c && c.name && String(c.name).trim() !== '[]') ? String(c.name).trim() : '';
                const labelText = rawName || 'Standard';
                const isLight = isColorLight((c && c.hex) || labelText);
                const stroke = isLight ? '#0B1120' : '#FFFFFF';
                const checkSvg = `<svg class="swatch-check-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
                const rawVarImg = (c && Array.isArray(c.images) && extractRawImagePath(c.images[0])) || (c && extractRawImagePath(c.image)) || '';
                const safeVarImg = (rawVarImg && !rawVarImg.includes('assets/images/logo.png')) ? resolveProductImageUrl(rawVarImg) : '';
                const imgAttr = safeVarImg ? `data-variant-img="${escapePdpHtml(safeVarImg)}"` : '';
                return `<button class="color-swatch-btn ${i === 0 ? 'active' : ''}" style="background: ${(c && c.hex) || '#111111'};" title="${escapePdpHtml(labelText)}" data-color="${escapePdpHtml(labelText)}" ${imgAttr}>${checkSvg}</button>`;
            })
            .join('');
        if (colorLabel && product.colorVariants[0]) {
            const firstRaw = (product.colorVariants[0].name && String(product.colorVariants[0].name).trim() !== '[]')
                ? product.colorVariants[0].name
                : 'Standard';
            colorLabel.textContent = formatColorName(firstRaw);
        }
    }

    // 7. Sizes
    const sizesContainer = document.querySelector('.size-grid');
    if (sizesContainer && Array.isArray(product.sizeVariants) && product.sizeVariants.length > 0) {
        sizesContainer.innerHTML = product.sizeVariants
            .map((s, i) => `<button class="size-btn ${i === 0 ? 'active' : ''}" data-size="${s}">${s}</button>`)
            .join('');
    }

    // 8. Feature Badges
    const featuresGrid = document.querySelector('.features-grid');
    if (featuresGrid && Array.isArray(product.features) && product.features.length > 0) {
        const enabledBadges = product.features.filter((f) => f.enabled !== false && f.label && f.label.trim());
        if (enabledBadges.length > 0) {
            const svgMap = {
                cotton: `<svg viewBox="0 0 24 24" fill="none" stroke="#FFEABD" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" /></svg>`,
                fit: `<svg viewBox="0 0 24 24" fill="none" stroke="#FFEABD" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 3v18M15 3v18" /></svg>`,
                wash: `<svg viewBox="0 0 24 24" fill="none" stroke="#FFEABD" stroke-width="2"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" /></svg>`,
                comfort: `<svg viewBox="0 0 24 24" fill="none" stroke="#FFEABD" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>`,
            };
            featuresGrid.innerHTML = enabledBadges
                .map((b) => {
                    const iconKey = b.icon || 'cotton';
                    const iconSvg = svgMap[iconKey] || svgMap.cotton;
                    return `
                    <div class="feature-card">
                        ${iconSvg}
                        <span>${b.label}</span>
                    </div>`;
                })
                .join('');
        }
    }

    // 9. Hydrate Related Products Grid on PDP if API returned related items
    const relatedGrid = pdpWrapper.querySelector('.products-section .products-grid');
    if (relatedGrid && Array.isArray(relatedProducts) && relatedProducts.length > 0) {
        const logoFallback = resolveProductImageUrl('assets/images/logo.png');
        const isPagesDir = window.location.pathname.indexOf('/pages/') !== -1;
        const productsPageHref = isPagesDir ? 'products.html' : 'products.html';
        relatedGrid.innerHTML = relatedProducts
            .map((rp) => {
                const rawRelImg = (Array.isArray(rp.images) && extractRawImagePath(rp.images[0])) || extractRawImagePath(rp.image) || 'assets/images/logo.png';
                const imgUrl = resolveProductImageUrl(rawRelImg);
                const isLogo = imgUrl.includes('assets/images/logo.png');
                const rpSlug = encodeURIComponent(rp.slug || rp._id || '');
                const rpCardPricing = formatCardPriceRange(rp);
                const rpPriceHtml = rpCardPricing.priceLabel;
                const rpOrig = rpCardPricing.origHtml;
                return `
                    <div class="product-card" data-slug="${escapePdpHtml(rp.slug || '')}" data-default-size="${escapePdpHtml(rpCardPricing.defaultSize)}">
                        <a href="${productsPageHref}?slug=${rpSlug}" class="product-image-box">
                            <img src="${imgUrl}" class="${isLogo ? 'hype-logo-fallback' : ''}" alt="${escapePdpHtml(rp.name)}" loading="lazy" onerror="this.onerror=null;this.src='${logoFallback}';this.classList.add('hype-logo-fallback');">
                        </a>
                        <div class="product-details">
                            <div class="product-name"><a href="${productsPageHref}?slug=${rpSlug}">${escapePdpHtml(rp.name)}</a></div>
                            <div class="product-rating-row">
                                <span class="star-badge"></span>
                                <span>${rp.ratingAverage !== undefined ? rp.ratingAverage : 4.8}</span>
                                <span class="rating-count">(${rp.ratingCount !== undefined ? rp.ratingCount : 24})</span>
                            </div>
                            <div class="product-action-row">
                                <div class="price-box-horizontal">
                                    <span class="price-current">${rpPriceHtml}</span>
                                    ${rpOrig}
                                </div>
                                <button class="add-to-cart-btn" data-product-id="${escapePdpHtml(rp._id || rp.id || '')}" title="Add to cart">
                                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M8 3.33334V12.6667" stroke="#000000" stroke-width="2" stroke-linecap="round"/>
                                        <path d="M3.33334 8H12.6667" stroke="#000000" stroke-width="2" stroke-linecap="round"/>
                                    </svg>
                                </button>
                            </div>
                        </div>
                    </div>
                `;
            })
            .join('');
    }

    wirePdpInteractions(images);
    initPdpReviews(product);
    pdpWrapper.classList.remove('pdp-loading');
}

let pdpGalleryAutoCycleController = null;

function stopPdpGalleryAutoCycle() {
    if (!pdpGalleryAutoCycleController) return;
    const ctrl = pdpGalleryAutoCycleController;
    ctrl.swapToken = (ctrl.swapToken || 0) + 1;
    if (ctrl.intervalId) clearInterval(ctrl.intervalId);
    if (ctrl.resumeTimeoutId) clearTimeout(ctrl.resumeTimeoutId);
    if (ctrl.swapTimeoutId) clearTimeout(ctrl.swapTimeoutId);
    if (ctrl.onVisibilityChange) {
        document.removeEventListener('visibilitychange', ctrl.onVisibilityChange);
    }
    document.querySelectorAll('.pdp-crossfade-underlay').forEach((el) => el.remove());
    pdpGalleryAutoCycleController = null;
}

function wirePdpInteractions(galleryImages = []) {
    stopPdpGalleryAutoCycle();

    const galleryContainer = document.querySelector('.pdp-gallery-container');
    const mainImageBox = document.querySelector('.pdp-main-image-box');
    const mainImg = document.querySelector('.pdp-main-img');
    const thumbnails = Array.from(document.querySelectorAll('.thumb-img'));
    const dots = Array.from(document.querySelectorAll('.carousel-dots .dot'));
    const effectiveGalleryCount = Array.isArray(galleryImages) && galleryImages.length > 0
        ? galleryImages.length
        : thumbnails.length;
    const isMultiImage = effectiveGalleryCount > 1 && thumbnails.length > 1;

    if (!isMultiImage && mainImg) {
        mainImg.classList.remove('is-entering');
        mainImg.style.opacity = '1';
        mainImg.style.transform = 'scale(1)';
        document.querySelectorAll('.pdp-crossfade-underlay').forEach((el) => el.remove());
    }

    const ctrl = {
        intervalId: null,
        resumeTimeoutId: null,
        swapTimeoutId: null,
        swapToken: 0,
        currentIndex: Math.max(0, thumbnails.findIndex((t) => t.classList.contains('active'))),
        isHovered: false,
        manualPauseUntil: 0,
        onVisibilityChange: null,
    };
    pdpGalleryAutoCycleController = ctrl;

    function isLightboxOpen() {
        const modal = document.getElementById('pdpLightboxModal');
        return Boolean(modal && modal.classList.contains('active'));
    }

    function normalizeComparableUrl(urlStr) {
        if (!urlStr) return '';
        try {
            return new URL(urlStr, window.location.href).href;
        } catch (_) {
            return String(urlStr);
        }
    }

    function preloadAndDecodeImage(src) {
        return new Promise((resolve) => {
            const loader = new Image();
            loader.onload = () => {
                if (typeof loader.decode === 'function') {
                    loader.decode().catch(() => {}).finally(resolve);
                } else {
                    resolve();
                }
            };
            loader.onerror = () => resolve();
            loader.src = src;
        });
    }

    async function crossfadeMainImage(targetSrc, isLogoFallback) {
        if (!mainImg || !targetSrc) return;
        const currentAbs = normalizeComparableUrl(mainImg.src || mainImg.getAttribute('src'));
        const targetAbs = normalizeComparableUrl(targetSrc);
        if (targetAbs && targetAbs === currentAbs) {
            mainImg.classList.toggle('hype-logo-fallback', Boolean(isLogoFallback));
            mainImg.classList.remove('is-entering');
            mainImg.style.opacity = '1';
            mainImg.style.transform = 'scale(1)';
            return;
        }

        if (!isMultiImage) {
            mainImg.classList.remove('is-entering');
            mainImg.classList.toggle('hype-logo-fallback', Boolean(isLogoFallback));
            mainImg.style.opacity = '1';
            mainImg.style.transform = 'scale(1)';
            mainImg.src = targetSrc;
            return;
        }

        const token = ++ctrl.swapToken;
        await preloadAndDecodeImage(targetSrc);
        if (token !== ctrl.swapToken || !mainImg.isConnected) return;

        const oldSrc = mainImg.src;
        const oldWasLogo = mainImg.classList.contains('hype-logo-fallback');

        if (ctrl.swapTimeoutId) clearTimeout(ctrl.swapTimeoutId);
        if (mainImageBox) {
            mainImageBox.querySelectorAll('.pdp-crossfade-underlay').forEach((el) => el.remove());
            if (oldSrc) {
                const underlay = document.createElement('img');
                underlay.className = `pdp-crossfade-underlay${oldWasLogo ? ' hype-logo-fallback' : ''}`;
                underlay.alt = '';
                underlay.setAttribute('aria-hidden', 'true');
                underlay.src = oldSrc;
                mainImageBox.insertBefore(underlay, mainImg);
                requestAnimationFrame(() => underlay.classList.add('is-fading-out'));
            }
        }

        mainImg.classList.add('is-entering');
        mainImg.classList.toggle('hype-logo-fallback', Boolean(isLogoFallback));
        mainImg.src = targetSrc;
        void mainImg.offsetWidth;

        requestAnimationFrame(() => {
            if (token !== ctrl.swapToken) return;
            mainImg.classList.remove('is-entering');
        });

        ctrl.swapTimeoutId = setTimeout(() => {
            if (mainImageBox) {
                mainImageBox.querySelectorAll('.pdp-crossfade-underlay').forEach((el) => el.remove());
            }
        }, 380);
    }

    function applySlideIndex(rawIdx) {
        if (!mainImg || !isMultiImage || thumbnails.length <= 1) return;
        const idx = ((rawIdx % thumbnails.length) + thumbnails.length) % thumbnails.length;
        const thumb = thumbnails[idx];
        ctrl.currentIndex = idx;

        thumbnails.forEach((t, i) => t.classList.toggle('active', i === idx));
        dots.forEach((d, i) => d.classList.toggle('active', i === idx));

        if (thumb) {
            crossfadeMainImage(thumb.src, thumb.classList.contains('hype-logo-fallback-sm'));
        }

        // Warm next slide in browser cache for instant subsequent crossfade
        const nextThumb = thumbnails[(idx + 1) % thumbnails.length];
        if (nextThumb && nextThumb.src) {
            const prefetch = new Image();
            prefetch.src = nextThumb.src;
        }
    }

    function clearCycleInterval() {
        if (ctrl.intervalId) {
            clearInterval(ctrl.intervalId);
            ctrl.intervalId = null;
        }
    }

    function canAutoCycle() {
        return Boolean(
            isMultiImage &&
            mainImg &&
            !ctrl.isHovered &&
            !document.hidden &&
            !isLightboxOpen() &&
            Date.now() >= ctrl.manualPauseUntil
        );
    }

    function startCycleInterval() {
        clearCycleInterval();
        if (!canAutoCycle()) return;
        ctrl.intervalId = setInterval(() => {
            if (!canAutoCycle()) {
                clearCycleInterval();
                return;
            }
            applySlideIndex(ctrl.currentIndex + 1);
        }, 2200);
    }

    function pauseForUserInteraction(ms = 4500) {
        if (!isMultiImage) return;
        ctrl.manualPauseUntil = Date.now() + ms;
        clearCycleInterval();
        if (ctrl.resumeTimeoutId) clearTimeout(ctrl.resumeTimeoutId);
        ctrl.resumeTimeoutId = setTimeout(() => {
            ctrl.manualPauseUntil = 0;
            startCycleInterval();
        }, ms);
    }

    ctrl.startIfReady = startCycleInterval;
    ctrl.pauseNow = clearCycleInterval;

    if (isMultiImage) {
        // Thumbnail click to swap image, update dots, and pause auto-cycle for 4.5s
        thumbnails.forEach((thumb, idx) => {
            thumb.addEventListener('click', () => {
                const parsedIdx = parseInt(thumb.getAttribute('data-index') || String(idx), 10);
                applySlideIndex(Number.isFinite(parsedIdx) ? parsedIdx : idx);
                pauseForUserInteraction(4500);
            });
        });

        // Mobile carousel dots click to jump image and pause auto-cycle for 4.5s
        dots.forEach((dot, idx) => {
            dot.addEventListener('click', () => {
                const parsedIdx = parseInt(dot.getAttribute('data-index') || String(idx), 10);
                applySlideIndex(Number.isFinite(parsedIdx) ? parsedIdx : idx);
                pauseForUserInteraction(4500);
            });
        });

        if (galleryContainer) {
            galleryContainer.addEventListener('mouseenter', () => {
                ctrl.isHovered = true;
                clearCycleInterval();
            });
            galleryContainer.addEventListener('mouseleave', () => {
                ctrl.isHovered = false;
                startCycleInterval();
            });
            galleryContainer.addEventListener('touchstart', () => {
                pauseForUserInteraction(4500);
            }, { passive: true });
        }

        // Mobile Horizontal Touch Swipe (Left = Next, Right = Prev) on Main Image Box
        if (mainImageBox) {
            let touchStartX = 0;
            let touchStartY = 0;
            mainImageBox.addEventListener('touchstart', (e) => {
                if (!e.touches || e.touches.length !== 1) return;
                touchStartX = e.touches[0].clientX;
                touchStartY = e.touches[0].clientY;
                pauseForUserInteraction(4500);
            }, { passive: true });

            mainImageBox.addEventListener('touchend', (e) => {
                if (!e.changedTouches || e.changedTouches.length === 0) return;
                const deltaX = e.changedTouches[0].clientX - touchStartX;
                const deltaY = e.changedTouches[0].clientY - touchStartY;
                if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY)) {
                    if (deltaX < -40) {
                        applySlideIndex(ctrl.currentIndex + 1);
                    } else if (deltaX > 40) {
                        applySlideIndex(ctrl.currentIndex - 1);
                    }
                    pauseForUserInteraction(4500);
                }
            }, { passive: true });
        }

        ctrl.onVisibilityChange = () => {
            if (document.hidden) {
                clearCycleInterval();
            } else {
                startCycleInterval();
            }
        };
        document.addEventListener('visibilitychange', ctrl.onVisibilityChange);

        startCycleInterval();
    }

    // Color Swatch Selection (only swap main image when swatch carries a valid non-empty variant photo)
    const colorLabel = document.getElementById('selectedColorName');
    document.querySelectorAll('.color-swatch-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.color-swatch-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            const colorName = btn.getAttribute('data-color') || btn.getAttribute('title');
            if (colorLabel && colorName) {
                colorLabel.textContent = formatColorName(colorName);
            }
            const varImg = btn.getAttribute('data-variant-img');
            if (mainImg && varImg && !varImg.includes('assets/images/logo.png')) {
                const targetAbs = normalizeComparableUrl(varImg);
                const matchIdx = thumbnails.findIndex((t) => normalizeComparableUrl(t.src) === targetAbs);
                if (isMultiImage && matchIdx >= 0) {
                    applySlideIndex(matchIdx);
                } else if (targetAbs !== normalizeComparableUrl(mainImg.src)) {
                    crossfadeMainImage(varImg, false);
                }
            }
            pauseForUserInteraction(4500);
        });
    });

    // Size Button Selection
    document.querySelectorAll('.size-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.size-btn').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            applyPdpSizePricing(window.currentPdpProduct, btn.dataset.size || btn.textContent.trim());
        });
    });

    // Zoom Button -> Lightbox
    const zoomBtn = document.querySelector('.zoom-btn');
    if (zoomBtn) {
        zoomBtn.addEventListener('click', () => {
            const currentImg = document.querySelector('.pdp-main-img');
            if (currentImg && currentImg.src) {
                openPdpLightbox(currentImg.src);
            }
        });
    }

    // Modal Close Listeners
    const descClose = document.getElementById('pdpDescModalClose');
    if (descClose) {
        descClose.addEventListener('click', () => closePdpModal('pdpDescModal'));
    }
    const descModal = document.getElementById('pdpDescModal');
    if (descModal) {
        descModal.addEventListener('click', (e) => {
            if (e.target === descModal) closePdpModal('pdpDescModal');
        });
    }

    const lightboxClose = document.getElementById('pdpLightboxClose');
    if (lightboxClose) {
        lightboxClose.addEventListener('click', () => closePdpModal('pdpLightboxModal'));
    }
    const lightboxModal = document.getElementById('pdpLightboxModal');
    if (lightboxModal) {
        lightboxModal.addEventListener('click', (e) => {
            if (e.target === lightboxModal) closePdpModal('pdpLightboxModal');
        });
    }
}

function openPdpDescModal(desc, title) {
    const modal = document.getElementById('pdpDescModal');
    const body = document.getElementById('pdpDescModalBody');
    const heading = document.querySelector('.pdp-desc-modal-title');
    if (modal && body) {
        body.textContent = desc;
        if (heading && title) heading.textContent = `${title} - Details`;
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
        notifyOverlayOpened('pdpDescModal');
    }
}

function openPdpLightbox(src) {
    if (pdpGalleryAutoCycleController && pdpGalleryAutoCycleController.pauseNow) {
        pdpGalleryAutoCycleController.pauseNow();
    }
    const modal = document.getElementById('pdpLightboxModal');
    const img = document.getElementById('pdpLightboxImg');
    if (modal && img) {
        img.src = src;
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
        notifyOverlayOpened('pdpLightboxModal');
    }
}

function closePdpModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal && modal.classList.contains('active')) {
        modal.classList.remove('active');
        document.body.style.overflow = '';
        notifyOverlayClosed();
        if (modalId === 'pdpLightboxModal' && pdpGalleryAutoCycleController && pdpGalleryAutoCycleController.startIfReady) {
            pdpGalleryAutoCycleController.startIfReady();
        }
    }
}

// ==========================================
// 15B. DYNAMIC PDP REVIEWS SYSTEM
// ==========================================
async function initPdpReviews(product) {
    const reviewsSection = document.getElementById('pdpReviewsSection');
    if (!reviewsSection || !product) return;

    const API_BASE =
        typeof window !== 'undefined' &&
        window.location &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
            ? 'http://localhost:5000/api'
            : '/hype/api';

    const productKey = encodeURIComponent(product.slug || product._id || '');
    if (!productKey) return;

    const metaStarEl = document.getElementById('pdpMetaStar');
    const metaCountEl = document.getElementById('pdpMetaReviewCount');
    const headingEl = document.getElementById('pdpReviewsHeading');
    const scoreEl = document.getElementById('pdpReviewScore');
    const starsEl = document.getElementById('pdpReviewStars');
    const subtextEl = document.getElementById('pdpReviewSubtext');
    const barsBox = document.getElementById('pdpRatingBars');
    const writeWrap = document.getElementById('pdpWriteReviewWrap');
    const listEl = document.getElementById('pdpReviewsList');

    function escapeRevHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getCustomerAuth() {
        const token = localStorage.getItem('hype_user_token') || '';
        let user = null;
        try {
            const raw = localStorage.getItem('hype_user_data');
            if (raw) user = JSON.parse(raw);
        } catch (_) {}
        return {
            token,
            user,
            userId: user && (user._id || user.id) ? String(user._id || user.id) : '',
        };
    }

    function renderStarString(rating) {
        const rounded = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
        return '★'.repeat(rounded) + '☆'.repeat(5 - rounded);
    }

    function formatReviewDate(isoStr) {
        if (!isoStr) return '';
        try {
            const d = new Date(isoStr);
            if (isNaN(d.getTime())) return '';
            return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
        } catch (_) {
            return '';
        }
    }

    function getInitials(name) {
        const parts = String(name || 'HY').trim().split(/\s+/).filter(Boolean);
        if (parts.length === 0) return 'HY';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    function applyReviewStats(stats) {
        const total = Number(stats && stats.totalReviews) || 0;
        const avg = total > 0 ? Number(stats.averageRating || 0) : 0;
        const breakdown = (stats && stats.breakdown) || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };

        if (metaStarEl) {
            metaStarEl.textContent = total > 0 ? `★ ${avg.toFixed(1)}` : '★ New';
        }
        if (metaCountEl) {
            metaCountEl.textContent = total === 1 ? '(1 Review)' : `(${total} Reviews)`;
        }
        if (headingEl) {
            headingEl.textContent = `Reviews (${total})`;
        }
        if (scoreEl) {
            scoreEl.textContent = avg.toFixed(1);
        }
        if (starsEl) {
            starsEl.textContent = renderStarString(avg);
        }
        if (subtextEl) {
            subtextEl.textContent = total === 0
                ? 'No reviews yet'
                : `Based on ${total} verified review${total === 1 ? '' : 's'}`;
        }
        if (barsBox) {
            [5, 4, 3, 2, 1].forEach((star) => {
                const row = barsBox.querySelector(`.bar-row[data-star="${star}"]`);
                if (!row) return;
                const count = Number(breakdown[star]) || 0;
                const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                const fill = row.querySelector('.progress-fill');
                const pctLabel = row.querySelector('.bar-pct');
                if (fill) fill.style.width = `${pct}%`;
                if (pctLabel) pctLabel.textContent = `${pct}%`;
            });
        }
    }

    let currentReviews = [];

    function renderReviewList(reviews) {
        if (!listEl) return;
        currentReviews = Array.isArray(reviews) ? reviews : [];
        if (currentReviews.length === 0) {
            listEl.innerHTML = `<div class="pdp-reviews-empty">No reviews yet &mdash; be the first to review!</div>`;
            return;
        }

        const { userId } = getCustomerAuth();
        listEl.innerHTML = currentReviews
            .map((r) => {
                const isAuthor = Boolean(r.isOwner || (userId && r.userId && String(r.userId) === userId));
                const revId = escapeRevHtml(r._id || '');
                const authorName = escapeRevHtml(r.userName || 'HYPE Customer');
                const dateLabel = escapeRevHtml(formatReviewDate(r.createdAt));
                const stars = renderStarString(r.rating);
                return `
                    <article class="pdp-review-card" data-review-id="${revId}">
                        <div class="pdp-review-card-top">
                            <div class="pdp-review-author-row">
                                <div class="pdp-review-avatar">${escapeRevHtml(getInitials(r.userName))}</div>
                                <div class="pdp-review-author-meta">
                                    <span class="pdp-review-author-name">${authorName}</span>
                                    <span class="pdp-review-date">${dateLabel}</span>
                                </div>
                            </div>
                            <span class="pdp-review-stars" aria-label="${Number(r.rating) || 5} out of 5 stars">${stars}</span>
                        </div>
                        <p class="pdp-review-comment">${escapeRevHtml(r.comment || '')}</p>
                        ${isAuthor ? `
                            <div class="pdp-review-card-actions">
                                <button type="button" class="pdp-review-delete-btn" data-action="delete-review" data-review-id="${revId}">Delete</button>
                            </div>
                        ` : ''}
                    </article>
                `;
            })
            .join('');
    }

    function renderWriteReviewBox() {
        if (!writeWrap) return;
        const { token, user } = getCustomerAuth();
        if (!token) {
            const loginUrl = `login.html?redirect=${encodeURIComponent(window.location.href)}`;
            writeWrap.innerHTML = `
                <div class="pdp-review-login-card">
                    <div class="pdp-review-login-copy">
                        <h4>Have this piece in your rotation?</h4>
                        <p>Sign in to rate and share your review with the community.</p>
                    </div>
                    <a href="${loginUrl}" class="pdp-review-login-btn">Log in to write a review</a>
                </div>
            `;
            return;
        }

        let selectedRating = 5;
        const firstName = user && user.name ? escapeRevHtml(String(user.name).split(/\s+/)[0]) : 'You';
        writeWrap.innerHTML = `
            <form class="pdp-write-review-card" id="pdpWriteReviewForm">
                <div class="pdp-write-review-header">
                    <h4 class="pdp-write-review-title">Write a Review as ${firstName}</h4>
                    <div class="pdp-star-picker" id="pdpStarPicker" role="radiogroup" aria-label="Select star rating">
                        ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="pdp-star-pick-btn active" data-rating="${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}
                    </div>
                </div>
                <textarea class="pdp-review-textarea" id="pdpReviewComment" maxlength="2000" placeholder="Share how it fits, feels, and wears..."></textarea>
                <div class="pdp-write-review-footer">
                    <span class="pdp-review-form-msg" id="pdpReviewFormMsg"></span>
                    <button type="submit" class="pdp-review-submit-btn" id="pdpReviewSubmitBtn">Submit Review</button>
                </div>
            </form>
        `;

        const starBtns = Array.from(writeWrap.querySelectorAll('.pdp-star-pick-btn'));
        const updateStarPicker = (val) => {
            selectedRating = val;
            starBtns.forEach((b) => {
                const bVal = Number(b.getAttribute('data-rating'));
                b.classList.toggle('active', bVal <= selectedRating);
            });
        };
        starBtns.forEach((b) => {
            b.addEventListener('click', () => {
                const val = Number(b.getAttribute('data-rating')) || 5;
                updateStarPicker(val);
            });
        });

        const form = document.getElementById('pdpWriteReviewForm');
        const commentInput = document.getElementById('pdpReviewComment');
        const submitBtn = document.getElementById('pdpReviewSubmitBtn');
        const msgEl = document.getElementById('pdpReviewFormMsg');

        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const comment = (commentInput ? commentInput.value : '').trim();
                if (comment.length < 2) {
                    const shortMsg = 'Please enter at least 2 characters in your review.';
                    if (msgEl) {
                        msgEl.className = 'pdp-review-form-msg error';
                        msgEl.textContent = shortMsg;
                    }
                    if (typeof window.hypeToast === 'function') window.hypeToast(shortMsg, 'error');
                    return;
                }

                const authNow = getCustomerAuth();
                if (!authNow.token) {
                    renderWriteReviewBox();
                    return;
                }

                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.textContent = 'Submitting...';
                }
                if (msgEl) {
                    msgEl.className = 'pdp-review-form-msg';
                    msgEl.textContent = '';
                }

                try {
                    const res = await fetch(`${API_BASE}/products/${productKey}/reviews`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${authNow.token}`,
                        },
                        body: JSON.stringify({ rating: selectedRating, comment }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (res.status === 401) {
                        localStorage.removeItem('hype_user_token');
                        renderWriteReviewBox();
                        return;
                    }
                    if (!res.ok || !data.success) {
                        throw new Error(data.error || data.message || 'Could not post review.');
                    }

                    if (commentInput) commentInput.value = '';
                    updateStarPicker(5);
                    const postedMsg = data.message || 'Thank you! Your review has been posted.';
                    if (msgEl) {
                        msgEl.className = 'pdp-review-form-msg success';
                        msgEl.textContent = postedMsg;
                    }
                    if (typeof window.hypeToast === 'function') {
                        window.hypeToast(postedMsg, 'success');
                    }

                    if (data.review) {
                        currentReviews = [data.review, ...currentReviews];
                        renderReviewList(currentReviews);
                    }
                    if (data.stats) {
                        applyReviewStats(data.stats);
                    } else {
                        await loadReviews();
                    }
                } catch (err) {
                    const errText = err.message || 'Failed to submit review.';
                    if (msgEl) {
                        msgEl.className = 'pdp-review-form-msg error';
                        msgEl.textContent = errText;
                    }
                    if (typeof window.hypeToast === 'function') {
                        window.hypeToast(errText, 'error');
                    }
                } finally {
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'Submit Review';
                    }
                }
            });
        }
    }

    async function handleDeleteReview(reviewId, btnEl) {
        const { token } = getCustomerAuth();
        if (!token || !reviewId) return;

        const confirmed = typeof window.hypeConfirm === 'function'
            ? await window.hypeConfirm({
                title: 'Delete Review',
                message: 'Delete your review permanently? This action cannot be undone.',
                confirmText: 'Delete',
                cancelText: 'Cancel',
                danger: true,
            })
            : true;
        if (!confirmed) return;

        if (btnEl) {
            btnEl.disabled = true;
            btnEl.textContent = 'Deleting...';
        }
        try {
            const res = await fetch(`${API_BASE}/reviews/${encodeURIComponent(reviewId)}`, {
                method: 'DELETE',
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Could not delete review.');
            }
            currentReviews = currentReviews.filter((r) => String(r._id) !== String(reviewId));
            renderReviewList(currentReviews);
            if (data.stats) applyReviewStats(data.stats);
            if (typeof window.hypeToast === 'function') {
                window.hypeToast(data.message || 'Your review has been deleted.', 'success');
            }
        } catch (err) {
            if (btnEl) {
                btnEl.disabled = false;
                btnEl.textContent = 'Delete';
            }
            if (typeof window.hypeToast === 'function') {
                window.hypeToast(err.message || 'Failed to delete review.', 'error');
            }
        }
    }

    if (listEl && !listEl.dataset.wiredReviewDelete) {
        listEl.dataset.wiredReviewDelete = 'true';
        listEl.addEventListener('click', (e) => {
            const delBtn = e.target.closest('[data-action="delete-review"]');
            if (!delBtn) return;
            const reviewId = delBtn.getAttribute('data-review-id');
            if (reviewId) handleDeleteReview(reviewId, delBtn);
        });
    }

    async function loadReviews() {
        const { token } = getCustomerAuth();
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        try {
            const res = await fetch(`${API_BASE}/products/${productKey}/reviews`, { headers });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (data && data.success) {
                applyReviewStats(data.stats || {});
                renderReviewList(data.reviews || []);
                return;
            }
        } catch (err) {
            console.warn('[PDP REVIEWS FETCH FALLBACK]:', err.message);
        }
        applyReviewStats({
            averageRating: Number(product.ratingCount) > 0 ? Number(product.ratingAverage || 0) : 0,
            totalReviews: Number(product.ratingCount) || 0,
            breakdown: product.ratingBreakdown || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        });
        renderReviewList([]);
    }

    renderWriteReviewBox();
    await loadReviews();
}

// ==========================================
// 16. DYNAMIC STOREFRONT CATEGORIES & NAVBAR SYNC
// ==========================================
async function initStorefrontCategories() {
    const desktopNav = document.querySelector('.desktop-nav');
    const mobileMenuList = document.querySelector('.mobile-menu-list');
    const categoryCardsGrid = document.getElementById('categoryCardsGrid');
    const filterDeck = document.querySelector('.category-filter-deck');

    // Only run if at least one category consumer exists on this page
    if (!desktopNav && !mobileMenuList && !categoryCardsGrid) return;

    const isPagesDir = typeof window !== 'undefined' && window.location && window.location.pathname.indexOf('/pages/') !== -1;
    const prefix = isPagesDir ? '../' : '';

    const API_BASE = (typeof window !== 'undefined' && window.location && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
        ? 'http://localhost:5000/api'
        : '/hype/api';

    let categoriesData = null;
    let allCatHeroBanner = null;
    try {
        const [catRes, heroRes] = await Promise.all([
            fetch(`${API_BASE}/categories`).catch(() => null),
            fetch(`${API_BASE}/banners?type=all-categories-hero`).catch(() => null),
        ]);
        if (catRes && catRes.ok) {
            categoriesData = await catRes.json();
        }
        if (heroRes && heroRes.ok) {
            const hData = await heroRes.json();
            if (hData.success && hData.data) {
                allCatHeroBanner = Array.isArray(hData.data) ? hData.data[0] : hData.data;
            }
        }
    } catch (err) {
        console.warn('[STOREFRONT CATEGORIES API OFFLINE/FALLBACK]:', err.message);
    }

    function clearNavSkeletonsWithFallback() {
        if (desktopNav) {
            desktopNav.querySelectorAll('.nav-skeleton').forEach((el) => el.remove());
            if (desktopNav.querySelectorAll('.desktop-nav-link').length <= 2) {
                desktopNav.insertAdjacentHTML('beforeend', `
                    <a href="categories.html?cat=men" class="desktop-nav-link">Men</a>
                    <a href="categories.html?cat=women" class="desktop-nav-link">Women</a>
                    <a href="categories.html?cat=sneakers" class="desktop-nav-link">Sneakers</a>
                    <a href="categories.html?cat=clothing" class="desktop-nav-link">Clothing</a>
                    <a href="categories.html?cat=accessories" class="desktop-nav-link">Accessories</a>
                `);
            }
        }
        if (mobileMenuList && mobileMenuList.querySelector('.nav-skeleton')) {
            mobileMenuList.innerHTML = `
                <a href="categories.html?cat=whats-new" class="mobile-menu-item"><div class="mobile-menu-item-left"><span class="menu-item-dot"></span><span>WHAT'S NEW</span></div><span class="mobile-menu-arrow">›</span></a>
                <a href="categories.html?cat=apparel" class="mobile-menu-item"><div class="mobile-menu-item-left"><span class="menu-item-dot"></span><span>APPAREL</span></div><span class="mobile-menu-arrow">›</span></a>
                <a href="categories.html?cat=sneakers" class="mobile-menu-item"><div class="mobile-menu-item-left"><span class="menu-item-dot"></span><span>SNEAKERS</span></div><span class="mobile-menu-arrow">›</span></a>
                <a href="categories.html?cat=accessories" class="mobile-menu-item"><div class="mobile-menu-item-left"><span class="menu-item-dot"></span><span>ACCESSORIES</span></div><span class="mobile-menu-arrow">›</span></a>
            `;
        }
    }

    if (!categoriesData || !categoriesData.success || (!categoriesData.all && !categoriesData.data)) {
        clearNavSkeletonsWithFallback();
        return; // Retain fallback markup gracefully
    }

    const allCategories = categoriesData.all || categoriesData.data || categoriesData.categories || [];
    const catById = new Map(allCategories.map((c) => [String(c._id), c]));

    function buildClientCategoryTree(flatList) {
        const compare = (a, b) => {
            const oa = Number.isFinite(Number(a.displayOrder)) ? Number(a.displayOrder) : 0;
            const ob = Number.isFinite(Number(b.displayOrder)) ? Number(b.displayOrder) : 0;
            if (oa !== ob) return oa - ob;
            return String(a.name || '').localeCompare(String(b.name || ''));
        };
        const sorted = [...flatList].sort(compare);
        const map = new Map();
        sorted.forEach((c) => {
            map.set(String(c._id), { ...c, level: Number(c.level) || (c.parent ? 2 : 1), children: [] });
        });
        const roots = [];
        sorted.forEach((c) => {
            const node = map.get(String(c._id));
            const pid = c.parent ? String(c.parent) : '';
            if (pid && map.has(pid) && pid !== String(c._id)) {
                map.get(pid).children.push(node);
            } else {
                roots.push(node);
            }
        });
        return roots;
    }

    const categoryTree = (Array.isArray(categoriesData.tree) && categoriesData.tree.length > 0)
        ? categoriesData.tree
        : buildClientCategoryTree(allCategories);

    const treeNodeBySlug = new Map();
    const treeNodeById = new Map();
    function indexTreeNodes(nodes) {
        (nodes || []).forEach((n) => {
            if (n.slug) treeNodeBySlug.set(n.slug.toLowerCase(), n);
            if (n._id) treeNodeById.set(String(n._id), n);
            if (Array.isArray(n.children) && n.children.length > 0) {
                indexTreeNodes(n.children);
            }
        });
    }
    indexTreeNodes(categoryTree);

    const desktopCategories = (categoriesData.desktopNav && categoriesData.desktopNav.length > 0)
        ? categoriesData.desktopNav.map((c) => treeNodeById.get(String(c._id)) || c)
        : categoryTree.filter((c) => c.showInDesktopNav).slice(0, 6);

    const allCategoriesMenuTree = Array.isArray(categoriesData.allCategoriesNav)
        ? categoriesData.allCategoriesNav.map((c) => treeNodeById.get(String(c._id)) || c)
        : categoryTree
            .filter((c) => c.showInAllCategories !== false)
            .sort((a, b) => {
                const oa = Number.isFinite(Number(a.allCategoriesOrder)) ? Number(a.allCategoriesOrder) : 999;
                const ob = Number.isFinite(Number(b.allCategoriesOrder)) ? Number(b.allCategoriesOrder) : 999;
                if (oa !== ob) return oa - ob;
                return String(a.name || '').localeCompare(String(b.name || ''));
            });

    const currentPath = window.location.pathname.toLowerCase();
    const isHome = currentPath.endsWith('index.html') || currentPath.endsWith('/') || currentPath === '' || currentPath.endsWith('/pages/') || currentPath.endsWith('/pages/index.html');
    const isCategoriesPage = currentPath.endsWith('categories.html');

    function getActiveCategorySlug() {
        const urlParams = new URLSearchParams(window.location.search);
        const catParam = urlParams.get('cat') || urlParams.get('category');
        if (catParam) return catParam.toLowerCase().trim();
        const hash = (window.location.hash || '').replace('#', '').toLowerCase().trim();
        if (hash) return hash;
        return 'all';
    }

    const currentCatSlug = getActiveCategorySlug();

    const homeUrl = 'index.html';
    const categoriesPageUrl = 'categories.html';
    const productsPageUrl = 'products.html';

    function escCatHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function getCategoryTrail(slug) {
        const node = slug && slug !== 'all' ? treeNodeBySlug.get(slug.toLowerCase()) : null;
        if (!node) return [];
        const trail = [];
        const seen = new Set();
        if (Array.isArray(node.ancestors) && node.ancestors.length > 0) {
            node.ancestors.forEach((aid) => {
                const anc = treeNodeById.get(String(aid)) || catById.get(String(aid));
                if (anc && !seen.has(String(anc._id))) {
                    seen.add(String(anc._id));
                    trail.push(anc);
                }
            });
        } else {
            const stack = [];
            let curPid = node.parent ? String(node.parent) : '';
            while (curPid && !seen.has(curPid)) {
                seen.add(curPid);
                const p = treeNodeById.get(curPid) || catById.get(curPid);
                if (!p) break;
                stack.unshift(p);
                curPid = p.parent ? String(p.parent) : '';
            }
            trail.push(...stack);
        }
        trail.push(node);
        return trail;
    }

    const activeTrailSlugs = new Set(getCategoryTrail(currentCatSlug).map((c) => (c.slug || '').toLowerCase()));

    // 1. Desktop Header Navbar: Home + All Categories + 6 Selected L1 Categories (21st.dev Cascading Dropdown + L3 Flyouts)
    const CHEVRON_DOWN_SVG = `<svg class="desktop-nav-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`;
    const CHEVRON_RIGHT_SVG = `<svg class="hype-subcat-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>`;

    if (desktopNav && (desktopCategories.length > 0 || categoryTree.length > 0)) {
        const isAllCategoriesActive = isCategoriesPage && (!currentCatSlug || currentCatSlug === 'all');

        const buildAllCatsMegaDropdown = () => {
            if (allCategoriesMenuTree.length === 0) {
                return `
                    <div class="hype-cat-dropdown" role="menu">
                        <a href="${categoriesPageUrl}" class="hype-dropdown-all-link" data-nav-cat="all">
                            <span>ALL PRODUCTS</span><span>&rsaquo;</span>
                        </a>
                    </div>
                `;
            }
            const itemsHtml = allCategoriesMenuTree.map((l1) => {
                const l2Kids = Array.isArray(l1.children) ? l1.children : [];
                const flyoutHtml = l2Kids.length > 0
                    ? `<div class="hype-flyout-panel">
                        <a href="${categoriesPageUrl}?cat=${encodeURIComponent(l1.slug)}" class="hype-dropdown-all-link" data-nav-cat="${escCatHtml(l1.slug)}">
                            <span>All ${escCatHtml(l1.name)}</span><span>&rsaquo;</span>
                        </a>
                        <div class="hype-subcat-list">
                            ${l2Kids.map((l2) => `<a href="${categoriesPageUrl}?cat=${encodeURIComponent(l2.slug)}" class="hype-subcat-link" data-nav-cat="${escCatHtml(l2.slug)}"><span>${escCatHtml(l2.name)}</span></a>`).join('')}
                        </div>
                    </div>`
                    : '';
                return `
                    <div class="hype-subcat-item ${l2Kids.length > 0 ? 'has-flyout' : ''}">
                        <a href="${categoriesPageUrl}?cat=${encodeURIComponent(l1.slug)}" class="hype-subcat-link" data-nav-cat="${escCatHtml(l1.slug)}">
                            <span>${escCatHtml(l1.name)}</span>
                            ${l2Kids.length > 0 ? CHEVRON_RIGHT_SVG : ''}
                        </a>
                        ${flyoutHtml}
                    </div>
                `;
            }).join('');
            return `
                <div class="hype-cat-dropdown" role="menu">
                    <a href="${categoriesPageUrl}" class="hype-dropdown-all-link" data-nav-cat="all">
                        <span>ALL PRODUCTS</span><span>&rsaquo;</span>
                    </a>
                    <div class="hype-subcat-list">${itemsHtml}</div>
                </div>
            `;
        };

        const buildDesktopCatItem = (c) => {
            const slug = (c.slug || '').toLowerCase();
            const isActive = isCategoriesPage && (currentCatSlug === slug || activeTrailSlugs.has(slug));
            const l2Children = Array.isArray(c.children) ? c.children : [];

            if (l2Children.length === 0) {
                return `<a href="${categoriesPageUrl}?cat=${encodeURIComponent(c.slug)}" class="desktop-nav-link ${isActive ? 'active' : ''}" data-nav-cat="${escCatHtml(c.slug)}">${escCatHtml(c.name)}</a>`;
            }

            const l2RowsHtml = l2Children.map((l2) => {
                const l3Children = Array.isArray(l2.children) ? l2.children : [];
                const flyoutHtml = l3Children.length > 0
                    ? `<div class="hype-flyout-panel" role="menu">
                        <a href="${categoriesPageUrl}?cat=${encodeURIComponent(l2.slug)}" class="hype-dropdown-all-link" data-nav-cat="${escCatHtml(l2.slug)}">
                            <span>ALL PRODUCTS</span><span>&rsaquo;</span>
                        </a>
                        <div class="hype-subcat-list">
                            ${l3Children.map((l3) => `
                                <a href="${categoriesPageUrl}?cat=${encodeURIComponent(l3.slug)}" class="hype-subcat-link" data-nav-cat="${escCatHtml(l3.slug)}">
                                    <span>${escCatHtml(l3.name)}</span>
                                </a>
                            `).join('')}
                        </div>
                    </div>`
                    : '';

                return `
                    <div class="hype-subcat-item ${l3Children.length > 0 ? 'has-flyout' : ''}">
                        <a href="${categoriesPageUrl}?cat=${encodeURIComponent(l2.slug)}" class="hype-subcat-link" data-nav-cat="${escCatHtml(l2.slug)}">
                            <span>${escCatHtml(l2.name)}</span>
                            ${l3Children.length > 0 ? CHEVRON_RIGHT_SVG : ''}
                        </a>
                        ${flyoutHtml}
                    </div>
                `;
            }).join('');

            return `
                <div class="desktop-nav-item has-dropdown" data-nav-item-slug="${escCatHtml(c.slug)}">
                    <a href="${categoriesPageUrl}?cat=${encodeURIComponent(c.slug)}" class="desktop-nav-link ${isActive ? 'active' : ''}" data-nav-cat="${escCatHtml(c.slug)}">
                        <span>${escCatHtml(c.name)}</span>${CHEVRON_DOWN_SVG}
                    </a>
                    <div class="hype-cat-dropdown" role="menu">
                        <a href="${categoriesPageUrl}?cat=${encodeURIComponent(c.slug)}" class="hype-dropdown-all-link" data-nav-cat="${escCatHtml(c.slug)}">
                            <span>ALL PRODUCTS</span><span>&rsaquo;</span>
                        </a>
                        <div class="hype-subcat-list">${l2RowsHtml}</div>
                    </div>
                </div>
            `;
        };

        const catLinks = desktopCategories.map(buildDesktopCatItem).join('\n');

        desktopNav.innerHTML = `
            <a href="${homeUrl}" class="desktop-nav-link ${isHome ? 'active' : ''}">Home</a>
            <div class="desktop-nav-item has-dropdown">
                <a href="${categoriesPageUrl}" class="desktop-nav-link ${isAllCategoriesActive ? 'active' : ''}" data-nav-cat="all">
                    <span>All Categories</span>${categoryTree.length > 0 ? CHEVRON_DOWN_SVG : ''}
                </a>
                ${buildAllCatsMegaDropdown()}
            </div>
            ${catLinks}
        `;

        const pendingCloseTimers = new Set();

        function closeAllCategoryMenus(blurFocused = true) {
            pendingCloseTimers.forEach((tid) => clearTimeout(tid));
            pendingCloseTimers.clear();
            desktopNav.querySelectorAll('.desktop-nav-item.is-open').forEach((el) => el.classList.remove('is-open'));
            desktopNav.querySelectorAll('.hype-subcat-item.is-flyout-open').forEach((el) => el.classList.remove('is-flyout-open'));
            if (blurFocused && document.activeElement && desktopNav.contains(document.activeElement)) {
                try {
                    document.activeElement.blur();
                } catch (_) {}
            }
        }

        // Hover-intent + strict auto-close for desktop dropdowns & L3 flyouts
        desktopNav.querySelectorAll('.desktop-nav-item').forEach((item) => {
            let closeTimer = null;
            const dropdown = item.querySelector('.hype-cat-dropdown');

            const clearItemTimer = () => {
                if (closeTimer) {
                    clearTimeout(closeTimer);
                    pendingCloseTimers.delete(closeTimer);
                    closeTimer = null;
                }
            };

            const positionDropdown = () => {
                if (!dropdown) return;
                dropdown.classList.remove('align-right', 'flip-flyout-left');
                const rect = item.getBoundingClientRect();
                const vw = window.innerWidth || 1280;
                if (rect.left + 270 > vw) {
                    dropdown.classList.add('align-right', 'flip-flyout-left');
                } else if (rect.left + 515 > vw) {
                    dropdown.classList.add('flip-flyout-left');
                }
            };

            const openItem = () => {
                clearItemTimer();
                desktopNav.querySelectorAll('.desktop-nav-item.is-open').forEach((other) => {
                    if (other !== item) {
                        other.classList.remove('is-open');
                        other.querySelectorAll('.is-flyout-open').forEach((sub) => sub.classList.remove('is-flyout-open'));
                    }
                });
                positionDropdown();
                item.classList.add('is-open');
            };

            const scheduleCloseItem = () => {
                clearItemTimer();
                closeTimer = setTimeout(() => {
                    pendingCloseTimers.delete(closeTimer);
                    closeTimer = null;
                    item.classList.remove('is-open');
                    item.querySelectorAll('.is-flyout-open').forEach((sub) => sub.classList.remove('is-flyout-open'));
                }, 140);
                pendingCloseTimers.add(closeTimer);
            };

            item.addEventListener('mouseenter', openItem);
            item.addEventListener('mouseleave', scheduleCloseItem);
            item.addEventListener('focusin', openItem);
            item.addEventListener('focusout', (e) => {
                if (!e.relatedTarget || !item.contains(e.relatedTarget)) {
                    scheduleCloseItem();
                }
            });

            item.querySelectorAll('.hype-subcat-item.has-flyout').forEach((subItem) => {
                let subCloseTimer = null;
                const openFlyout = () => {
                    if (subCloseTimer) {
                        clearTimeout(subCloseTimer);
                        pendingCloseTimers.delete(subCloseTimer);
                        subCloseTimer = null;
                    }
                    item.querySelectorAll('.hype-subcat-item.is-flyout-open').forEach((otherSub) => {
                        if (otherSub !== subItem) otherSub.classList.remove('is-flyout-open');
                    });
                    subItem.classList.add('is-flyout-open');
                };
                const scheduleCloseFlyout = () => {
                    if (subCloseTimer) {
                        clearTimeout(subCloseTimer);
                        pendingCloseTimers.delete(subCloseTimer);
                    }
                    subCloseTimer = setTimeout(() => {
                        pendingCloseTimers.delete(subCloseTimer);
                        subCloseTimer = null;
                        subItem.classList.remove('is-flyout-open');
                    }, 100);
                    pendingCloseTimers.add(subCloseTimer);
                };

                subItem.addEventListener('mouseenter', openFlyout);
                subItem.addEventListener('mouseleave', scheduleCloseFlyout);
                subItem.addEventListener('focusin', openFlyout);
            });
        });

        // Close immediately on clicking any nav/dropdown link, outside tap/click, or Escape key
        desktopNav.addEventListener('click', (e) => {
            if (e.target.closest('a')) {
                closeAllCategoryMenus(true);
            }
        });

        if (!window.__hypeCatNavGlobalListenersBound) {
            window.__hypeCatNavGlobalListenersBound = true;
            document.addEventListener('pointerdown', (e) => {
                const nav = document.querySelector('.desktop-nav');
                if (nav && !nav.contains(e.target)) {
                    nav.querySelectorAll('.desktop-nav-item.is-open').forEach((el) => el.classList.remove('is-open'));
                    nav.querySelectorAll('.hype-subcat-item.is-flyout-open').forEach((el) => el.classList.remove('is-flyout-open'));
                }
            }, { passive: true });

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    const nav = document.querySelector('.desktop-nav');
                    if (!nav) return;
                    nav.querySelectorAll('.desktop-nav-item.is-open').forEach((el) => el.classList.remove('is-open'));
                    nav.querySelectorAll('.hype-subcat-item.is-flyout-open').forEach((el) => el.classList.remove('is-flyout-open'));
                    if (document.activeElement && nav.contains(document.activeElement)) {
                        try { document.activeElement.blur(); } catch (_) {}
                    }
                }
            });
        }
    }

    // 2. Mobile Menu Drawer: Smooth 3-Level Nested Accordion
    const ACCORDION_CHEVRON_SVG = `<svg class="mobile-acc-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>`;

    if (mobileMenuList && categoryTree.length > 0) {
        mobileMenuList.innerHTML = categoryTree.map((l1) => {
            const l2Children = Array.isArray(l1.children) ? l1.children : [];
            if (l2Children.length === 0) {
                return `
                    <a href="${categoriesPageUrl}?cat=${encodeURIComponent(l1.slug)}" class="mobile-menu-item" data-nav-cat="${escCatHtml(l1.slug)}">
                        <div class="mobile-menu-item-left">
                            <span class="menu-item-dot"></span>
                            <span>${escCatHtml(l1.name.toUpperCase())}</span>
                        </div>
                        <span class="mobile-menu-arrow">&rsaquo;</span>
                    </a>
                `;
            }

            const l2Html = l2Children.map((l2) => {
                const l3Children = Array.isArray(l2.children) ? l2.children : [];
                if (l3Children.length === 0) {
                    return `
                        <a href="${categoriesPageUrl}?cat=${encodeURIComponent(l2.slug)}" class="mobile-acc-leaf-link" data-nav-cat="${escCatHtml(l2.slug)}">
                            <span>${escCatHtml(l2.name)}</span>
                            <span style="color:#64748B;">&rsaquo;</span>
                        </a>
                    `;
                }

                const l3Html = l3Children.map((l3) => `
                    <a href="${categoriesPageUrl}?cat=${encodeURIComponent(l3.slug)}" class="mobile-acc-leaf-link" data-nav-cat="${escCatHtml(l3.slug)}">
                        <span>${escCatHtml(l3.name)}</span>
                        <span style="color:#64748B;">&rsaquo;</span>
                    </a>
                `).join('');

                return `
                    <div class="mobile-acc-group level-2">
                        <button type="button" class="mobile-acc-trigger" aria-expanded="false">
                            <span>${escCatHtml(l2.name)}</span>
                            ${ACCORDION_CHEVRON_SVG}
                        </button>
                        <div class="mobile-acc-panel">
                            <div class="mobile-acc-inner level-3">
                                <a href="${categoriesPageUrl}?cat=${encodeURIComponent(l2.slug)}" class="mobile-acc-all-link" data-nav-cat="${escCatHtml(l2.slug)}">
                                    <span>View All ${escCatHtml(l2.name)}</span><span>&rarr;</span>
                                </a>
                                ${l3Html}
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            return `
                <div class="mobile-acc-group level-1">
                    <button type="button" class="mobile-acc-trigger" aria-expanded="false">
                        <div class="mobile-menu-item-left">
                            <span class="menu-item-dot"></span>
                            <span>${escCatHtml(l1.name.toUpperCase())}</span>
                        </div>
                        ${ACCORDION_CHEVRON_SVG}
                    </button>
                    <div class="mobile-acc-panel">
                        <div class="mobile-acc-inner">
                            <a href="${categoriesPageUrl}?cat=${encodeURIComponent(l1.slug)}" class="mobile-acc-all-link" data-nav-cat="${escCatHtml(l1.slug)}">
                                <span>View All ${escCatHtml(l1.name)}</span><span>&rarr;</span>
                            </a>
                            ${l2Html}
                        </div>
                    </div>
                </div>
            `;
        }).join('\n');

        // Bind accordion toggle handlers cleanly
        mobileMenuList.querySelectorAll('.mobile-acc-trigger').forEach((btn) => {
            btn.addEventListener('click', () => {
                const group = btn.closest('.mobile-acc-group');
                if (!group) return;
                const willOpen = !group.classList.contains('open');
                // Close sibling groups at the same level
                const parentContainer = group.parentElement;
                if (parentContainer) {
                    Array.from(parentContainer.children).forEach((sib) => {
                        if (sib !== group && sib.classList && sib.classList.contains('mobile-acc-group')) {
                            sib.classList.remove('open');
                            const sibBtn = sib.querySelector(':scope > .mobile-acc-trigger');
                            if (sibBtn) sibBtn.setAttribute('aria-expanded', 'false');
                        }
                    });
                }
                group.classList.toggle('open', willOpen);
                btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
            });
        });
    }

    // 3. Hierarchical Category Product & Collection View on categories.html
    const categoryProductsGrid = document.getElementById('categoryProductsGrid');
    const categoryProductsHeading = document.getElementById('categoryProductsHeading');
    const categoryProductsCount = document.getElementById('categoryProductsCount');
    const breadcrumbEl = document.getElementById('categoryBreadcrumb');
    const searchInput = document.getElementById('categoriesSearchInput');

    if (isCategoriesPage || categoryCardsGrid || categoryProductsGrid) {
        function renderHierarchyView(activeSlug) {
            const slug = (activeSlug || 'all').toLowerCase();
            const activeNode = slug !== 'all' ? treeNodeBySlug.get(slug) : null;
            const trail = getCategoryTrail(slug);

            // A. Render Breadcrumb Trail
            if (breadcrumbEl) {
                if (!activeNode) {
                    breadcrumbEl.style.display = 'none';
                    breadcrumbEl.innerHTML = '';
                } else {
                    const crumbs = [
                        { label: 'Home', href: homeUrl, navSlug: null },
                        { label: 'All Categories', href: categoriesPageUrl, navSlug: 'all' },
                        ...trail.map((item, idx) => ({
                            label: item.name,
                            href: `${categoriesPageUrl}?cat=${encodeURIComponent(item.slug)}`,
                            navSlug: item.slug,
                            current: idx === trail.length - 1,
                        })),
                    ];
                    breadcrumbEl.innerHTML = crumbs.map((cr, idx) => {
                        const sep = idx > 0 ? '<span class="hype-breadcrumb-sep">/</span>' : '';
                        if (cr.current) {
                            return `${sep}<span class="hype-breadcrumb-current">${escCatHtml(cr.label)}</span>`;
                        }
                        const dataAttr = cr.navSlug ? `data-nav-cat="${escCatHtml(cr.navSlug)}"` : '';
                        return `${sep}<a href="${cr.href}" class="hype-breadcrumb-link" ${dataAttr}>${escCatHtml(cr.label)}</a>`;
                    }).join('');
                    breadcrumbEl.style.display = 'flex';
                }
            }

            // B. Contextual Filter Deck Chips
            if (filterDeck) {
                if (!activeNode) {
                    filterDeck.innerHTML = `
                        <button class="deck-chip active" data-cat="all">All</button>
                        ${categoryTree.map((c) => `
                            <button class="deck-chip" data-cat="${escCatHtml(c.slug)}">${escCatHtml(c.name)}</button>
                        `).join('\n')}
                    `;
                } else {
                    const children = Array.isArray(activeNode.children) ? activeNode.children : [];
                    const parentNode = activeNode.parent ? (treeNodeById.get(String(activeNode.parent)) || catById.get(String(activeNode.parent))) : null;

                    if (children.length > 0) {
                        const backChip = parentNode
                            ? `<button class="deck-chip deck-chip-back" data-cat="${escCatHtml(parentNode.slug)}">&larr; ${escCatHtml(parentNode.name)}</button>`
                            : `<button class="deck-chip deck-chip-back" data-cat="all">&larr; All Categories</button>`;
                        filterDeck.innerHTML = `
                            ${backChip}
                            <button class="deck-chip active" data-cat="${escCatHtml(activeNode.slug)}">All ${escCatHtml(activeNode.name)}</button>
                            ${children.map((ch) => `
                                <button class="deck-chip" data-cat="${escCatHtml(ch.slug)}">${escCatHtml(ch.name)}</button>
                            `).join('\n')}
                        `;
                    } else if (parentNode) {
                        const siblings = Array.isArray(parentNode.children) ? parentNode.children : [];
                        filterDeck.innerHTML = `
                            <button class="deck-chip deck-chip-back" data-cat="${escCatHtml(parentNode.slug)}">&larr; All ${escCatHtml(parentNode.name)}</button>
                            ${siblings.map((sib) => `
                                <button class="deck-chip ${sib.slug.toLowerCase() === slug ? 'active' : ''}" data-cat="${escCatHtml(sib.slug)}">${escCatHtml(sib.name)}</button>
                            `).join('\n')}
                        `;
                    } else {
                        filterDeck.innerHTML = `
                            <button class="deck-chip deck-chip-back" data-cat="all">&larr; All Categories</button>
                            <button class="deck-chip active" data-cat="${escCatHtml(activeNode.slug)}">${escCatHtml(activeNode.name)}</button>
                        `;
                    }
                }
            }

            // C. Visual Category Cards Grid (Shows Level 1 on All, or Direct Children when browsing L1/L2)
            if (categoryCardsGrid) {
                const cardsToShow = !activeNode
                    ? categoryTree
                    : (Array.isArray(activeNode.children) ? activeNode.children : []);

                if (cardsToShow.length === 0) {
                    categoryCardsGrid.style.display = 'none';
                    categoryCardsGrid.innerHTML = '';
                } else {
                    categoryCardsGrid.style.display = '';
                    categoryCardsGrid.innerHTML = cardsToShow.map((c) => {
                        let img = c.cardImage || c.image || (activeNode ? activeNode.cardImage : '') || 'assets/images/logo.png';
                        if (img.startsWith('..')) img = img.replace(/^\.\.\//, '');
                        const finalImg = prefix + img;
                        const subCount = Array.isArray(c.children) ? c.children.length : 0;
                        const subLabel = c.description
                            ? c.description
                            : (subCount > 0 ? `${subCount} Subcollections` : (c.showInDesktopNav ? 'Featured' : 'Collection'));

                        return `
                            <a href="${categoriesPageUrl}?cat=${encodeURIComponent(c.slug)}" class="category-card-item" data-category="${escCatHtml(c.slug)}" data-name="${escCatHtml((c.name || '').toLowerCase())}">
                                <img src="${finalImg}" onerror="this.onerror=null;this.src='${prefix}assets/images/logo.png';this.classList.add('hype-logo-fallback');" class="category-card-bg" alt="${escCatHtml(c.name)}">
                                <div class="category-card-overlay"></div>
                                <div class="category-card-content">
                                    <span class="category-tag-sub">${escCatHtml(subLabel)}</span>
                                    <h2 class="category-title">${escCatHtml(c.name)}</h2>
                                    <span class="category-explore-link">Explore Now &rarr;</span>
                                </div>
                            </a>
                        `;
                    }).join('\n');
                }
            }
        }

        // Top Category Hero Banner Dynamic Hydration (walks own hero -> ancestor hero -> all-categories hero)
        function updateCategoryHeroBanner(catSlug) {
            const heroContainer = document.querySelector('.category-hero-banner');
            if (!heroContainer) return;

            let deskImg = '';
            let mobImg = '';
            let redirectUrl = '';
            let altText = 'HYPE Category Banner';

            if (!catSlug || catSlug === 'all') {
                if (allCatHeroBanner) {
                    if (allCatHeroBanner.isActive === false) {
                        heroContainer.style.display = 'none';
                        return;
                    }
                    deskImg = allCatHeroBanner.desktopImage || 'assets/images/banners/hero.png';
                    mobImg = allCatHeroBanner.mobileImage || deskImg;
                    redirectUrl = allCatHeroBanner.redirectUrl || '';
                } else {
                    deskImg = 'assets/images/banners/hero.png';
                    mobImg = 'assets/images/banners/hero-1.png';
                }
                altText = 'All Categories Feature Banner';
            } else {
                const trail = getCategoryTrail(catSlug);
                const heroOwner = [...trail].reverse().find((c) => c.heroDesktopImage || c.heroMobileImage);
                const foundCat = trail[trail.length - 1] || allCategories.find((c) => c.slug.toLowerCase() === catSlug.toLowerCase());

                if (heroOwner) {
                    deskImg = heroOwner.heroDesktopImage || heroOwner.heroMobileImage;
                    mobImg = heroOwner.heroMobileImage || heroOwner.heroDesktopImage;
                    altText = `${foundCat ? foundCat.name : heroOwner.name} Collection Banner`;
                } else if (allCatHeroBanner && allCatHeroBanner.isActive !== false) {
                    deskImg = allCatHeroBanner.desktopImage || 'assets/images/banners/hero.png';
                    mobImg = allCatHeroBanner.mobileImage || deskImg;
                    redirectUrl = allCatHeroBanner.redirectUrl || '';
                    altText = foundCat ? `${foundCat.name} Collection` : 'HYPE Category Banner';
                } else {
                    deskImg = 'assets/images/banners/hero.png';
                    mobImg = 'assets/images/banners/hero-1.png';
                }
            }

            if (deskImg.startsWith('..')) deskImg = deskImg.replace(/^\.\.\//, '');
            if (mobImg.startsWith('..')) mobImg = mobImg.replace(/^\.\.\//, '');

            const finalDesk = prefix + deskImg;
            const finalMob = prefix + mobImg;

            heroContainer.style.display = '';
            const pictureHtml = `
                <picture>
                    <source media="(min-width: 1024px)" srcset="${finalDesk}">
                    <img src="${finalMob}" onerror="this.src='${prefix}assets/images/banners/hero-1.png'" class="category-hero-img" alt="${escCatHtml(altText)}">
                </picture>
            `;

            if (redirectUrl && redirectUrl !== 'categories.html' && redirectUrl !== 'categories.html?cat=all') {
                let target = redirectUrl;
                if (isPagesDir && !target.startsWith('http') && !target.startsWith('../')) {
                    if (target.startsWith('pages/')) target = target.replace(/^pages\//, '');
                } else if (!isPagesDir && !target.startsWith('http') && target.startsWith('../')) {
                    target = target.replace(/^\.\.\//, '');
                }
                heroContainer.innerHTML = `<a href="${target}" style="display:block; width:100%; height:100%;">${pictureHtml}</a>`;
            } else {
                heroContainer.innerHTML = pictureHtml;
            }
        }

        let activeCatalogAbort = null;
        let catalogObserver = null;

        function renderSkeletonCards(count = 8) {
            return Array.from({ length: count }).map(() => `
                <div class="hype-skeleton-card" aria-hidden="true">
                    <div class="hype-skeleton-img"></div>
                    <div class="hype-skeleton-line"></div>
                    <div class="hype-skeleton-line short"></div>
                </div>
            `).join('');
        }

        function buildCatalogCardHtml(p, idx) {
            const rawImg = p.images && p.images[0] ? p.images[0] : (p.image || 'assets/images/logo.png');
            const imgPath = resolveProductImageUrl(rawImg);
            const rawHover = p.images && p.images[1] ? p.images[1] : '';
            const hoverPath = rawHover ? resolveProductImageUrl(rawHover) : '';
            const hasTrending = Boolean(p.isTrending) || (p.badge && p.badge.includes('Trending'));
            const badgeHtml = hasTrending
                ? '<span class="product-card-badge">🔥 Trending</span>'
                : (p.badge ? `<span class="product-card-badge">${p.badge}</span>` : '');
            const imgAttrs = idx < 4
                ? 'loading="eager" fetchpriority="high"'
                : 'loading="lazy" decoding="async"';
            const hoverAttr = hoverPath ? `data-hover-src="${hoverPath}"` : '';

            const catCardPricing = formatCardPriceRange(p);

            return `
                <div class="product-card hype-card-fade-in" data-slug="${p.slug}" data-default-size="${escCatHtml(catCardPricing.defaultSize)}">
                    <a href="${productsPageUrl}?slug=${encodeURIComponent(p.slug)}" class="product-image-box" style="position: relative;">
                        ${badgeHtml}
                        <img src="${imgPath}" ${hoverAttr} ${imgAttrs} alt="${escCatHtml(p.name)}" onerror="this.onerror=null;this.src='${prefix}assets/images/logo.png';this.classList.add('hype-logo-fallback');">
                    </a>
                    <div class="product-details">
                        <div class="product-name">
                            <a href="${productsPageUrl}?slug=${encodeURIComponent(p.slug)}">${escCatHtml(p.name)}</a>
                        </div>
                        <div class="product-rating-row">
                            <span class="star-badge"></span>
                            <span>${p.ratingAverage !== undefined ? p.ratingAverage : 4.8}</span>
                            <span class="rating-count">(${p.ratingCount !== undefined ? p.ratingCount : 42})</span>
                        </div>
                        <div class="product-action-row">
                            <div class="price-box-horizontal">
                                <span class="price-current">${catCardPricing.priceLabel}</span>
                                ${catCardPricing.origHtml}
                                </div>
                                <button class="add-to-cart-btn" data-product-id="${p._id || p.id}" title="Add to cart">
                                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M8 3.33334V12.6667" stroke="#000000" stroke-width="2" stroke-linecap="round"/>
                                        <path d="M3.33334 8H12.6667" stroke="#000000" stroke-width="2" stroke-linecap="round"/>
                                    </svg>
                                </button>
                            </div>
                        </div>
                    </div>
                `;
        }

        function bindHoverImages(container) {
            if (!container) return;
            container.querySelectorAll('img[data-hover-src]').forEach((img) => {
                if (img.dataset.hoverBound) return;
                img.dataset.hoverBound = '1';
                const primarySrc = img.getAttribute('src');
                const hoverSrc = img.getAttribute('data-hover-src');
                const card = img.closest('.product-card') || img;
                const swapIn = () => { if (hoverSrc) img.src = hoverSrc; };
                const swapOut = () => { if (primarySrc) img.src = primarySrc; };
                card.addEventListener('mouseenter', swapIn, { passive: true });
                card.addEventListener('touchstart', swapIn, { passive: true, once: true });
                card.addEventListener('mouseleave', swapOut, { passive: true });
            });
        }

        async function loadCategoryProducts(catSlug, query = '', page = 1, append = false) {
            if (!categoryProductsGrid) return;

            if (!append) {
                if (activeCatalogAbort) activeCatalogAbort.abort();
                activeCatalogAbort = new AbortController();
                if (catalogObserver) {
                    catalogObserver.disconnect();
                    catalogObserver = null;
                }
                const oldMore = document.getElementById('hypeLoadMoreWrap');
                if (oldMore) oldMore.remove();
            }

            const params = new URLSearchParams({ page: String(page), limit: '12' });
            if (catSlug && catSlug !== 'all') params.set('category', catSlug);
            if (query && query.trim()) params.set('search', query.trim());
            const cacheKey = `hype_cat_cache_v2_${params.toString()}`;

            // Stale-while-revalidate 60s sessionStorage cache for page 1
            let usedCache = false;
            if (!append && page === 1) {
                try {
                    const cachedRaw = sessionStorage.getItem(cacheKey);
                    if (cachedRaw) {
                        const cached = JSON.parse(cachedRaw);
                        if (Date.now() - cached.ts < 60000 && Array.isArray(cached.products)) {
                            usedCache = true;
                            categoryProductsGrid.innerHTML = cached.products.map((p, i) => buildCatalogCardHtml(p, i)).join('\n');
                            bindHoverImages(categoryProductsGrid);
                        }
                    }
                } catch (_) {}
                if (!usedCache) {
                    categoryProductsGrid.innerHTML = renderSkeletonCards(8);
                }
            }

            let products = [];
            let pagination = { total: 0, page, limit: 12, totalPages: 1, hasMore: false };
            try {
                const res = await fetch(`${API_BASE}/products?${params.toString()}`, {
                    signal: activeCatalogAbort ? activeCatalogAbort.signal : undefined,
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.success) {
                        products = Array.isArray(data.products) ? data.products : (Array.isArray(data.data) ? data.data : []);
                        if (data.pagination) pagination = data.pagination;
                        if (page === 1) {
                            try {
                                sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), products, pagination }));
                            } catch (_) {}
                        }
                    }
                }
            } catch (err) {
                if (err.name === 'AbortError') return;
                console.warn('[CATEGORY PRODUCTS API ERROR]:', err);
            }

            if (categoryProductsHeading && !append) {
                if (!catSlug || catSlug === 'all') {
                    categoryProductsHeading.textContent = query ? `Search: "${query}"` : 'All Products';
                } else {
                    const trail = getCategoryTrail(catSlug);
                    const foundCat = trail[trail.length - 1] || allCategories.find((c) => c.slug.toLowerCase() === catSlug.toLowerCase());
                    const catName = foundCat ? foundCat.name : catSlug.charAt(0).toUpperCase() + catSlug.slice(1);
                    categoryProductsHeading.textContent = `${catName} Collection`;
                }
            }

            if (!append && products.length === 0) {
                if (categoryProductsCount) categoryProductsCount.textContent = 'Showing 0 products';
                categoryProductsGrid.innerHTML = `
                    <div class="empty-products-state">
                        <h3>No products in this category yet</h3>
                        <p>Check back soon or explore our other collections.</p>
                        <button class="btn-explore-all" id="btnEmptyExploreAll">Explore All Products</button>
                    </div>
                `;
                const btnExplore = document.getElementById('btnEmptyExploreAll');
                if (btnExplore) btnExplore.addEventListener('click', () => selectCategory('all'));
                return;
            }

            const startIdx = append ? categoryProductsGrid.querySelectorAll('.product-card').length : 0;
            const cardsHtml = products.map((p, i) => buildCatalogCardHtml(p, startIdx + i)).join('\n');
            if (append) {
                categoryProductsGrid.insertAdjacentHTML('beforeend', cardsHtml);
            } else {
                categoryProductsGrid.innerHTML = cardsHtml;
            }
            bindHoverImages(categoryProductsGrid);

            const totalShown = categoryProductsGrid.querySelectorAll('.product-card').length;
            if (categoryProductsCount) {
                const totalText = pagination.total ? ` of ${pagination.total}` : '';
                categoryProductsCount.textContent = `Showing ${totalShown}${totalText} product${totalShown === 1 ? '' : 's'}`;
            }

            const existingWrap = document.getElementById('hypeLoadMoreWrap');
            if (existingWrap) existingWrap.remove();

            if (pagination.hasMore) {
                const wrap = document.createElement('div');
                wrap.id = 'hypeLoadMoreWrap';
                wrap.className = 'hype-load-more-wrap';
                wrap.innerHTML = `<button type="button" class="hype-load-more-btn" id="hypeLoadMoreBtn">Load More</button>`;
                categoryProductsGrid.insertAdjacentElement('afterend', wrap);

                const btn = document.getElementById('hypeLoadMoreBtn');
                const triggerNext = () => {
                    if (btn.disabled) return;
                    btn.disabled = true;
                    btn.textContent = 'Loading...';
                    loadCategoryProducts(catSlug, query, page + 1, true);
                };
                btn.addEventListener('click', triggerNext);

                if ('IntersectionObserver' in window) {
                    catalogObserver = new IntersectionObserver((entries) => {
                        if (entries[0] && entries[0].isIntersecting) {
                            catalogObserver.disconnect();
                            triggerNext();
                        }
                    }, { rootMargin: '200px' });
                    catalogObserver.observe(wrap);
                }
            }
        }

        function upsertHeadTag(selector, tagName, attrs) {
            let el = document.head.querySelector(selector);
            if (!el) {
                el = document.createElement(tagName);
                document.head.appendChild(el);
            }
            Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
        }

        function updateCategorySeoMeta(activeSlug) {
            const slug = (activeSlug || 'all').toLowerCase().trim();
            const trail = slug !== 'all' ? getCategoryTrail(slug) : [];
            const activeNode = trail.length > 0 ? trail[trail.length - 1] : null;

            const seoTitle = activeNode
                ? `${[...trail].reverse().map((c) => c.name).join(' – ')} | HYPE`
                : 'All Categories | HYPE';

            const seoDesc = activeNode
                ? (activeNode.description && activeNode.description.trim()
                    ? activeNode.description.trim()
                    : `Shop ${activeNode.name} at HYPE — Wear Your Own Hype.`)
                : 'Explore all curated streetwear categories, drops, and collections at HYPE — Wear Your Own Hype.';

            const cleanCanonical = `${window.location.origin}${window.location.pathname}${
                activeNode ? `?cat=${encodeURIComponent(activeNode.slug || slug)}` : ''
            }`;

            document.title = seoTitle;
            upsertHeadTag('meta[name="description"]', 'meta', { name: 'description', content: seoDesc });
            upsertHeadTag('meta[property="og:title"]', 'meta', { property: 'og:title', content: seoTitle });
            upsertHeadTag('meta[property="og:description"]', 'meta', { property: 'og:description', content: seoDesc });
            upsertHeadTag('meta[property="og:url"]', 'meta', { property: 'og:url', content: cleanCanonical });
            upsertHeadTag('link[rel="canonical"]', 'link', { rel: 'canonical', href: cleanCanonical });
        }

        // Unified Category Selection Function (SPA-smooth across all 3 levels)
        function selectCategory(slug, shouldScroll = false) {
            const finalSlug = (slug || 'all').toLowerCase().trim();

            // Update URL without full page reload
            const newUrl = finalSlug === 'all'
                ? categoriesPageUrl
                : `${categoriesPageUrl}?cat=${encodeURIComponent(finalSlug)}`;
            window.history.pushState({ category: finalSlug }, '', newUrl);

            // Re-render Breadcrumb, Child Filter Deck, Child Visual Cards & Dynamic SEO Meta
            renderHierarchyView(finalSlug);
            updateCategorySeoMeta(finalSlug);

            // Update Active Navbar Links & Parent Highlights + Guarantee All Dropdowns Close
            const trailSet = new Set(getCategoryTrail(finalSlug).map((c) => (c.slug || '').toLowerCase()));
            if (desktopNav) {
                desktopNav.querySelectorAll('.desktop-nav-link').forEach((link) => {
                    const navCat = (link.getAttribute('data-nav-cat') || '').toLowerCase();
                    if (!navCat) return;
                    if (finalSlug === 'all') {
                        link.classList.toggle('active', navCat === 'all');
                    } else {
                        link.classList.toggle('active', navCat === finalSlug || trailSet.has(navCat));
                    }
                });
                desktopNav.querySelectorAll('.desktop-nav-item.is-open').forEach((item) => item.classList.remove('is-open'));
                desktopNav.querySelectorAll('.hype-subcat-item.is-flyout-open').forEach((item) => item.classList.remove('is-flyout-open'));
                if (document.activeElement && desktopNav.contains(document.activeElement)) {
                    try { document.activeElement.blur(); } catch (_) {}
                }
            }

            // Load Matching Products (backend aggregates descendants cleanly)
            const query = searchInput ? searchInput.value : '';
            loadCategoryProducts(finalSlug, query);

            // Dynamically update Top Category Hero Banner (with ancestor fallback)
            updateCategoryHeroBanner(finalSlug);

            if (shouldScroll) {
                const targetSection = document.getElementById('categoryProductsSection') || categoryProductsGrid;
                if (targetSection) {
                    targetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }
        }

        // Initial Render & SEO Hydration on Page Start
        renderHierarchyView(currentCatSlug);
        updateCategorySeoMeta(currentCatSlug);
        loadCategoryProducts(currentCatSlug, searchInput ? searchInput.value : '');
        updateCategoryHeroBanner(currentCatSlug);

        // Delegated Click Events for Filter Deck Chips, Child Cards, Breadcrumbs, & Nav Links on categories.html
        if (filterDeck) {
            filterDeck.addEventListener('click', (e) => {
                const chip = e.target.closest('.deck-chip, .filter-chip');
                if (!chip) return;
                e.preventDefault();
                const slug = chip.getAttribute('data-cat') || chip.getAttribute('data-filter') || 'all';
                selectCategory(slug, false);
            });
        }

        if (categoryCardsGrid) {
            categoryCardsGrid.addEventListener('click', (e) => {
                const card = e.target.closest('.category-card-item');
                if (!card) return;
                e.preventDefault();
                const slug = card.getAttribute('data-category') || 'all';
                selectCategory(slug, true);
            });
        }

        if (breadcrumbEl) {
            breadcrumbEl.addEventListener('click', (e) => {
                const link = e.target.closest('a[data-nav-cat]');
                if (!link) return;
                e.preventDefault();
                const slug = link.getAttribute('data-nav-cat') || 'all';
                selectCategory(slug, false);
            });
        }

        if (isCategoriesPage && desktopNav) {
            desktopNav.addEventListener('click', (e) => {
                const link = e.target.closest('a[data-nav-cat]');
                if (!link) return;
                e.preventDefault();
                const slug = link.getAttribute('data-nav-cat') || 'all';
                selectCategory(slug, true);
            });
        }

        // Event: Search Input Filtering
        if (searchInput) {
            searchInput.addEventListener('input', () => {
                const query = searchInput.value.toLowerCase().trim();
                const activeSlug = getActiveCategorySlug();
                loadCategoryProducts(activeSlug, query);

                if (categoryCardsGrid) {
                    categoryCardsGrid.querySelectorAll('.category-card-item').forEach((card) => {
                        const name = (card.getAttribute('data-name') || '').toLowerCase();
                        const cat = (card.getAttribute('data-category') || '').toLowerCase();
                        card.style.display = (!query || name.includes(query) || cat.includes(query)) ? 'flex' : 'none';
                    });
                }
            });
        }

        // Event: Browser Back / Forward Button Navigation
        window.addEventListener('popstate', () => {
            const slug = getActiveCategorySlug();
            selectCategory(slug, false);
        });
    }
}

// ==========================================
// 17. DYNAMIC HOMEPAGE PRODUCTS HYDRATION (DELEGATED TO ALTERNATING FLOW)
// ==========================================
async function initHomepageProducts() {
    return initHomepageAlternatingFlow();
}

// ==========================================
// 18. DYNAMIC HOMEPAGE HERO BANNER SLIDER (TRACK CAROUSEL & TOUCH/DRAG LOOP)
// ==========================================
async function initHomepageHeroSlider() {
    const bannerCard = document.querySelector('.hero-banner-card');
    const heroSection = document.querySelector('.hero-carousel-section');
    if (!bannerCard || !heroSection) return;

    const dotsContainer = heroSection.querySelector('.carousel-dots-container');

    const isInsidePages = typeof window !== 'undefined' && window.location && window.location.pathname.indexOf('/pages/') !== -1;
    const prefix = isInsidePages ? '../' : '';

    const API_BASE = (typeof window !== 'undefined' && window.location && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
        ? 'http://localhost:5000/api'
        : '/hype/api';

    function formatAsset(path) {
        if (!path) return '';
        if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
            return path;
        }
        let clean = path.replace(/^\.\.\//, '').replace(/^\//, '');
        if (!clean.startsWith('assets/')) {
            clean = 'assets/' + clean;
        }
        return prefix + clean;
    }

    function formatRedirect(url) {
        if (!url) return 'categories.html';
        if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('#') || url.startsWith('mailto:')) {
            return url;
        }
        let clean = url.replace(/^\.\.\//, '').replace(/^\//, '');
        if (isInsidePages) {
            if (clean.startsWith('pages/')) {
                clean = clean.replace(/^pages\//, '');
            }
            return clean;
        }
        return clean;
    }

    function renderFallbackHeroSlide() {
        const fallbackImg = `${prefix}assets/images/banners/hero-1.png`;
        bannerCard.innerHTML = `
            <div class="hero-slider-track hype-section-fade-in" style="transform: translateX(0);">
                <a href="categories.html" class="hero-slide-link" aria-label="Featured Collection">
                    <img src="${fallbackImg}" alt="HYPE Promotional Banner" class="hero-banner-img" draggable="false">
                </a>
            </div>
        `;
        if (dotsContainer) {
            dotsContainer.innerHTML = '<span class="dot-pill active" data-slide-index="0"></span>';
        }
    }

    try {
        const res = await fetch(`${API_BASE}/banners?type=homepage-hero`);
        if (!res.ok) {
            renderFallbackHeroSlide();
            return;
        }
        const json = await res.json();
        if (!json.success || !Array.isArray(json.data) || json.data.length === 0) {
            renderFallbackHeroSlide();
            return;
        }

        const activeSlides = json.data.filter((s) => s.isActive !== false);
        if (activeSlides.length === 0) {
            renderFallbackHeroSlide();
            return;
        }

        const N = activeSlides.length;

        function renderSlideItem(slide, trackIdx, isClone = false) {
            const desktopSrc = formatAsset(slide.desktopImage || 'assets/images/banners/hero-1.png');
            const mobileSrc = formatAsset(slide.mobileImage || slide.desktopImage || 'assets/images/banners/hero-1.png');
            const targetUrl = formatRedirect(slide.redirectUrl || 'categories.html');

            return `
                <a href="${targetUrl}" class="hero-slide-link" data-track-index="${trackIdx}" ${isClone ? 'data-clone="true" aria-hidden="true"' : `aria-label="Hero Banner Slide ${trackIdx}"`} draggable="false">
                    <picture>
                        <source media="(min-width: 1024px)" srcset="${desktopSrc}">
                        <img src="${mobileSrc}" alt="HYPE Promotional Banner" class="hero-banner-img" draggable="false" onerror="this.src='${prefix}assets/images/banners/hero-1.png'">
                    </picture>
                </a>
            `;
        }

        // Single Slide Case
        if (N === 1) {
            bannerCard.innerHTML = `
                <div class="hero-slider-track hype-section-fade-in" style="transform: translateX(0);">
                    ${renderSlideItem(activeSlides[0], 1, false)}
                </div>
            `;
            if (dotsContainer) {
                dotsContainer.innerHTML = '<span class="dot-pill active" data-slide-index="0"></span>';
            }
            return;
        }

        // Multi-Slide Infinite Track with Clones:
        // [Clone of Last, Slide 0, Slide 1, ... Slide N-1, Clone of First]
        const slidesMarkup = [
            renderSlideItem(activeSlides[N - 1], 0, true),
            ...activeSlides.map((s, i) => renderSlideItem(s, i + 1, false)),
            renderSlideItem(activeSlides[0], N + 1, true),
        ].join('\n');

        bannerCard.innerHTML = `<div class="hero-slider-track hype-section-fade-in">${slidesMarkup}</div>`;

        // Render synchronized dots for real slides
        if (dotsContainer) {
            dotsContainer.innerHTML = activeSlides.map((_, idx) => `
                <span class="dot-pill${idx === 0 ? ' active' : ''}" data-slide-index="${idx}" role="button" aria-label="Go to slide ${idx + 1}"></span>
            `).join('');
        }

        const track = bannerCard.querySelector('.hero-slider-track');
        const dots = dotsContainer ? dotsContainer.querySelectorAll('.dot-pill') : [];
        const slideLinks = bannerCard.querySelectorAll('.hero-slide-link');

        const TRANSITION_DURATION = 550;
        const TRANSITION_STYLE = `transform ${TRANSITION_DURATION}ms cubic-bezier(0.22, 1, 0.36, 1)`;
        const AUTO_INTERVAL = 4000; // 4 seconds auto-advance

        let currentTrackIndex = 1; // Start at real first slide (index 1)
        let isTransitioning = false;
        let autoPlayTimer = null;

        // Position Track helper
        function setTrackTransform(index, animate = true) {
            if (!track) return;
            track.style.transition = animate ? TRANSITION_STYLE : 'none';
            track.style.transform = `translateX(-${index * 100}%)`;
        }

        // Initial track positioning without animation
        setTrackTransform(currentTrackIndex, false);
        if (track) void track.offsetHeight; // force reflow

        // Update Dots UI
        function updateDots(trackIdx) {
            if (!dots || dots.length === 0) return;
            let realIdx = 0;
            if (trackIdx === 0) {
                realIdx = N - 1;
            } else if (trackIdx === N + 1) {
                realIdx = 0;
            } else {
                realIdx = trackIdx - 1;
            }
            dots.forEach((dot, idx) => {
                dot.classList.toggle('active', idx === realIdx);
            });
        }

        // Move to target slide
        function moveToSlide(targetIndex) {
            if (isTransitioning) return;
            isTransitioning = true;
            currentTrackIndex = targetIndex;
            updateDots(currentTrackIndex);
            setTrackTransform(currentTrackIndex, true);
        }

        // Silent jump on transition end when landing on clones
        if (track) {
            track.addEventListener('transitionend', (e) => {
                if (e.target !== track) return;
                isTransitioning = false;

                // Slid right-to-left onto clone of first slide (index N + 1) -> jump to real Slide 1
                if (currentTrackIndex >= N + 1) {
                    currentTrackIndex = 1;
                    setTrackTransform(currentTrackIndex, false);
                    void track.offsetHeight;
                }
                // Slid left-to-right onto clone of last slide (index 0) -> jump to real last Slide N
                else if (currentTrackIndex <= 0) {
                    currentTrackIndex = N;
                    setTrackTransform(currentTrackIndex, false);
                    void track.offsetHeight;
                }
            });
        }

        // Auto-play timer
        function startAutoPlay() {
            stopAutoPlay();
            if (N > 1) {
                autoPlayTimer = setInterval(() => {
                    if (!isDragging && !isTransitioning) {
                        moveToSlide(currentTrackIndex + 1);
                    }
                }, AUTO_INTERVAL);
            }
        }

        function stopAutoPlay() {
            if (autoPlayTimer) {
                clearInterval(autoPlayTimer);
                autoPlayTimer = null;
            }
        }

        // Dots click navigation
        dots.forEach((dot, idx) => {
            dot.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                stopAutoPlay();
                moveToSlide(idx + 1);
                startAutoPlay();
            });
        });

        // Hover pause
        heroSection.addEventListener('mouseenter', () => {
            if (!isDragging) stopAutoPlay();
        });
        heroSection.addEventListener('mouseleave', () => {
            if (!isDragging) startAutoPlay();
        });

        // ==========================================
        // TOUCH SWIPE & MOUSE DRAG CONTROLLER
        // ==========================================
        let isDragging = false;
        let startX = 0;
        let startY = 0;
        let currentDeltaX = 0;
        let currentDeltaY = 0;
        let hasDragged = false;
        let isHorizontalSwipe = false;
        let isVerticalScroll = false;
        let cardWidth = 0;
        let startTranslatePx = 0;

        // Pointer Down (Mouse & Touch unified) — do NOT capture pointer on pointerdown so normal clicks hit <a> naturally
        bannerCard.addEventListener('pointerdown', (e) => {
            if (N <= 1) return;
            if (e.button !== undefined && e.button !== 0) return; // Primary pointer only

            stopAutoPlay();
            isTransitioning = false; // Allow grabbing mid-slide

            cardWidth = bannerCard.offsetWidth || 1;
            startX = e.clientX;
            startY = e.clientY;
            currentDeltaX = 0;
            currentDeltaY = 0;
            hasDragged = false;
            isHorizontalSwipe = false;
            isVerticalScroll = false;
            isDragging = true;

            startTranslatePx = -currentTrackIndex * cardWidth;
        });

        // Pointer Move
        window.addEventListener('pointermove', (e) => {
            if (!isDragging) return;

            currentDeltaX = e.clientX - startX;
            currentDeltaY = e.clientY - startY;

            // Determine gesture intention (vertical scroll vs horizontal swipe)
            if (!isHorizontalSwipe && !isVerticalScroll) {
                if (Math.abs(currentDeltaY) > 10 && Math.abs(currentDeltaY) > Math.abs(currentDeltaX)) {
                    // Vertical page scroll detected -> cancel drag and allow native scroll
                    isVerticalScroll = true;
                    isDragging = false;
                    bannerCard.classList.remove('is-dragging');
                    startAutoPlay();
                    return;
                } else if (Math.abs(currentDeltaX) > 10) {
                    isHorizontalSwipe = true;
                    hasDragged = true;
                    bannerCard.classList.add('is-dragging');
                }
            }

            // Real-time horizontal track movement
            if (isHorizontalSwipe) {
                hasDragged = true;
                if (track) {
                    track.style.transition = 'none';
                    track.style.transform = `translateX(${startTranslatePx + currentDeltaX}px)`;
                }
            }
        });

        // Pointer Up
        function handlePointerEnd() {
            if (!isDragging) return;
            isDragging = false;
            bannerCard.classList.remove('is-dragging');

            if (!isHorizontalSwipe || Math.abs(currentDeltaX) <= 10) {
                hasDragged = false;
                startAutoPlay();
                return;
            }

            // Snap threshold: 50px or 15% of width
            const threshold = Math.min(cardWidth * 0.15, 50);

            if (currentDeltaX < -threshold) {
                // Swiped left -> advance right-to-left
                moveToSlide(currentTrackIndex + 1);
            } else if (currentDeltaX > threshold) {
                // Swiped right -> advance left-to-right
                moveToSlide(currentTrackIndex - 1);
            } else {
                // Snap back to current slide
                moveToSlide(currentTrackIndex);
            }

            startAutoPlay();

            // Reset hasDragged after click event propagation window
            setTimeout(() => {
                hasDragged = false;
            }, 80);
        }

        window.addEventListener('pointerup', handlePointerEnd);
        window.addEventListener('pointercancel', handlePointerEnd);

        // Prevent Accidental Click Navigation ONLY When Actually Dragged & Disable Native Image Drag
        slideLinks.forEach((link) => {
            link.addEventListener('click', (e) => {
                if (hasDragged) {
                    e.preventDefault();
                    e.stopPropagation();
                }
            });
            link.addEventListener('dragstart', (e) => {
                e.preventDefault();
            });
        });

        // Start 4-second initial auto-play
        startAutoPlay();
    } catch (err) {
        console.warn('[HERO SLIDER NOTICE]:', err.message);
        renderFallbackHeroSlide();
    }
}

// ==========================================
// 18. DYNAMIC HOMEPAGE ALTERNATING FLOW (ATTENTION BANNERS + 4 PRODUCT SECTIONS)
// ==========================================
async function initHomepageAlternatingFlow() {
    const isCategoryPage = Boolean(document.getElementById('categoryProductsGrid'));
    const isPDP = Boolean(document.querySelector('.product-page-wrapper'));
    const heroSection = document.querySelector('.hero-carousel-section');
    const mainWrapper = document.querySelector('.main-wrapper');

    if (!mainWrapper || !heroSection || isCategoryPage || isPDP) return;

    const isInsidePages = typeof window !== 'undefined' && window.location && window.location.pathname.indexOf('/pages/') !== -1;
    const prefix = isInsidePages ? '../' : '';
    const productsPageUrl = isInsidePages ? 'products.html' : 'products.html';

    const API_BASE = (typeof window !== 'undefined' && window.location && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
        ? 'http://localhost:5000/api'
        : '/hype/api';

    function formatAsset(path) {
        return resolveProductImageUrl(path);
    }

    function formatRedirect(url) {
        if (!url) return isInsidePages ? 'categories.html' : 'categories.html';
        if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('#')) {
            return url;
        }
        let clean = url.replace(/^\.\.\//, '').replace(/^\//, '');
        if (isInsidePages) {
            if (clean.startsWith('pages/')) {
                clean = clean.replace(/^pages\//, '');
            }
            return clean;
        }
        return clean;
    }

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function buildAttentionBannerNode(banner) {
        const section = document.createElement('section');
        const cardList = Array.isArray(banner.cards) ? banner.cards.filter((c) => c && c.image) : [];
        const isSix = banner.layoutVariant === '6-image' || cardList.length === 6;
        section.className = `fresh-drops-section has-dynamic-bg hype-section-fade-in${isSix ? ' is-six-showcase' : ''}`;
        section.setAttribute('data-attention-banner-id', banner._id || '');

        const desktopBg = formatAsset(banner.desktopBgImage || 'assets/images/banners/freshdrop-background.jpg');
        const mobileBg = formatAsset(banner.mobileBgImage || banner.desktopBgImage || 'assets/images/banners/freshdrop-background.jpg');
        const titleImg = formatAsset(banner.titleImage || 'assets/images/FRESHDROP.png');

        const cards = cardList.slice(0, isSix ? 6 : 4);
        const cardsHtml = cards
            .map((card) => {
                const cardImg = formatAsset(card.image || `assets/images/fd-${((card.slot || 1) - 1) % 4 + 1}.png`);
                const redirect = formatRedirect(card.redirectUrl || 'categories.html');
                return `
                    <a href="${redirect}" class="fresh-drop-card" title="${escapeHtml(banner.name)} - Slot ${card.slot}">
                        <img src="${cardImg}" onerror="this.src='${prefix}assets/images/fd-${((card.slot || 1) - 1) % 4 + 1}.png'" alt="${escapeHtml(banner.name)} Card ${card.slot}" class="fresh-drop-img">
                    </a>
                `;
            })
            .join('');

        section.innerHTML = `
            <picture class="attention-banner-bg-picture">
                <source media="(min-width: 1024px)" srcset="${desktopBg}">
                <img src="${mobileBg}" onerror="this.src='${prefix}assets/images/banners/freshdrop-background.jpg'" alt="${escapeHtml(banner.name)} Background" class="attention-banner-bg-img">
            </picture>
            <div class="fresh-drops-header">
                <img src="${titleImg}" onerror="this.src='${prefix}assets/images/FRESHDROP.png'" alt="${escapeHtml(banner.name)}" class="fresh-drops-title-img">
            </div>
            <div class="fresh-drops-grid${isSix ? ' fresh-drops-grid-6' : ''}">
                ${cardsHtml}
            </div>
        `;
        return section;
    }

    function buildCustomHeroNode(item) {
        const cfg = (item && item.customConfig) || {};
        const rawSlides = Array.isArray(cfg.slides) && cfg.slides.length > 0
            ? cfg.slides
            : [{ desktopImage: cfg.desktopImage, mobileImage: cfg.mobileImage, redirectUrl: cfg.redirectUrl }];
        const activeSlides = rawSlides.filter((s) => s && (s.desktopImage || s.mobileImage));
        if (activeSlides.length === 0) return null;

        const section = document.createElement('section');
        section.className = 'hero-carousel-section hype-section-fade-in';
        section.setAttribute('data-custom-hero', item.key || '');

        const N = activeSlides.length;
        const renderSlideLink = (s, altSuffix) => {
            const dImg = formatAsset(s.desktopImage || s.mobileImage || 'assets/images/banners/hero-1.png');
            const mImg = formatAsset(s.mobileImage || s.desktopImage || 'assets/images/banners/hero-1.png');
            const href = formatRedirect(s.redirectUrl || 'categories.html');
            return `
                <a href="${href}" class="hero-slide-link">
                    <picture class="hero-banner-picture">
                        <source media="(min-width: 1024px)" srcset="${dImg}">
                        <img src="${mImg}" onerror="this.src='${prefix}assets/images/banners/hero-1.png'" alt="${escapeHtml(item.label || 'Hero Banner')}${altSuffix}" class="hero-banner-img">
                    </picture>
                </a>
            `;
        };

        if (N === 1) {
            section.innerHTML = `<div class="hero-banner-card">${renderSlideLink(activeSlides[0], '')}</div>`;
            return section;
        }

        const slidesMarkup = [
            renderSlideLink(activeSlides[N - 1], ' Preview'),
            ...activeSlides.map((s, idx) => renderSlideLink(s, ` Slide ${idx + 1}`)),
            renderSlideLink(activeSlides[0], ' Loop'),
        ].join('');

        section.innerHTML = `
            <div class="hero-banner-card">
                <div class="hero-slider-track">${slidesMarkup}</div>
            </div>
            <div class="hero-controls-bar" style="justify-content:center;">
                <div class="carousel-dots-container">
                    ${activeSlides.map((_, idx) => `<span class="dot-pill${idx === 0 ? ' active' : ''}" data-slide-index="${idx}" role="button" aria-label="Go to slide ${idx + 1}"></span>`).join('')}
                </div>
            </div>
        `;

        const bannerCard = section.querySelector('.hero-banner-card');
        const track = section.querySelector('.hero-slider-track');
        const dots = section.querySelectorAll('.dot-pill');
        let currentIdx = 1;
        let isTransitioning = false;
        let timer = null;

        function setTransform(idx, animate) {
            if (!track) return;
            track.style.transition = animate ? 'transform 550ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
            track.style.transform = `translateX(-${idx * 100}%)`;
        }

        function syncDots(idx) {
            const realIdx = idx <= 0 ? N - 1 : idx >= N + 1 ? 0 : idx - 1;
            dots.forEach((d, i) => d.classList.toggle('active', i === realIdx));
        }

        function goTo(idx) {
            if (isTransitioning) return;
            isTransitioning = true;
            currentIdx = idx;
            syncDots(currentIdx);
            setTransform(currentIdx, true);
        }

        function startTimer() {
            stopTimer();
            timer = setInterval(() => {
                if (!isTransitioning) goTo(currentIdx + 1);
            }, 4000);
        }

        function stopTimer() {
            if (timer) {
                clearInterval(timer);
                timer = null;
            }
        }

        setTransform(currentIdx, false);
        if (track) {
            track.addEventListener('transitionend', (e) => {
                if (e.target !== track) return;
                isTransitioning = false;
                if (currentIdx >= N + 1) {
                    currentIdx = 1;
                    setTransform(currentIdx, false);
                } else if (currentIdx <= 0) {
                    currentIdx = N;
                    setTransform(currentIdx, false);
                }
            });
        }

        dots.forEach((dot, idx) => {
            dot.addEventListener('click', (e) => {
                e.preventDefault();
                stopTimer();
                goTo(idx + 1);
                startTimer();
            });
        });

        section.addEventListener('mouseenter', stopTimer);
        section.addEventListener('mouseleave', startTimer);

        let touchStartX = 0;
        let touchStartY = 0;
        let pointerDownX = 0;
        let pointerActive = false;
        let customHasDragged = false;

        if (bannerCard) {
            bannerCard.addEventListener('pointerdown', (e) => {
                if (e.button !== undefined && e.button !== 0) return;
                pointerActive = true;
                pointerDownX = e.clientX;
                customHasDragged = false;
            });
            window.addEventListener('pointermove', (e) => {
                if (!pointerActive) return;
                if (Math.abs(e.clientX - pointerDownX) > 10) {
                    customHasDragged = true;
                }
            });
            window.addEventListener('pointerup', (e) => {
                if (!pointerActive) return;
                pointerActive = false;
                const dx = e.clientX - pointerDownX;
                if (Math.abs(dx) > 40) {
                    customHasDragged = true;
                    stopTimer();
                    goTo(dx < 0 ? currentIdx + 1 : currentIdx - 1);
                    startTimer();
                }
                setTimeout(() => {
                    customHasDragged = false;
                }, 80);
            });
            bannerCard.addEventListener('touchstart', (e) => {
                if (e.touches && e.touches[0]) {
                    touchStartX = e.touches[0].clientX;
                    touchStartY = e.touches[0].clientY;
                    stopTimer();
                }
            }, { passive: true });
            bannerCard.addEventListener('touchend', (e) => {
                if (e.changedTouches && e.changedTouches[0]) {
                    const dx = e.changedTouches[0].clientX - touchStartX;
                    const dy = e.changedTouches[0].clientY - touchStartY;
                    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
                        customHasDragged = true;
                        goTo(dx < 0 ? currentIdx + 1 : currentIdx - 1);
                    }
                    startTimer();
                }
            }, { passive: true });
        }

        section.querySelectorAll('.hero-slide-link').forEach((link) => {
            link.addEventListener('click', (e) => {
                if (customHasDragged) {
                    e.preventDefault();
                    e.stopPropagation();
                }
            });
            link.addEventListener('dragstart', (e) => e.preventDefault());
        });

        startTimer();
        return section;
    }

    function buildCustomPromoNode(item) {
        const cfg = (item && item.customConfig) || {};
        const cards = Array.isArray(cfg.cards) ? cfg.cards.slice(0, 4) : [];
        if (cards.length === 0) return null;
        const section = document.createElement('section');
        section.className = 'categories-grid-2x2 hype-section-fade-in';
        section.setAttribute('data-custom-promo', item.key || '');
        section.innerHTML = cards
            .map((card, i) => {
                const imgSrc = formatAsset(card.image || `assets/images/categories/men${(i % 2) + 1}.png`);
                const href = formatRedirect(card.redirectUrl || 'categories.html');
                return `
                    <a href="${href}" class="category-card-wrapper">
                        <img src="${imgSrc}" onerror="this.src='${prefix}assets/images/logo.png'" alt="${escapeHtml(card.label || item.label || 'Promo')}" class="category-card-img">
                    </a>
                `;
            })
            .join('');
        return section;
    }

    function buildProductSectionNode(secConfig) {
        if (!secConfig || secConfig.isActive === false) return null;
        const products = secConfig.products || [];
        if (products.length === 0) return null;

        const section = document.createElement('section');
        section.className = 'products-section hype-section-fade-in';
        section.setAttribute('data-homepage-slot', secConfig.slotNumber);

        const viewAllTarget = formatRedirect(secConfig.viewAllUrl || 'categories.html');
        const titleText = escapeHtml(secConfig.title || 'You might also like!');

        const cardsHtml = products.map((p) => {
            const rawImg = p.image || (Array.isArray(p.images) && p.images[0]) || 'assets/images/logo.png';
            const cleanImg = rawImg.startsWith('..') ? rawImg.replace(/^\.\.\//, '') : rawImg;
            const imgPath = formatAsset(cleanImg);
            const hasTrending = Boolean(p.isTrending) || (p.badge && /trending/i.test(p.badge));
            const badgeHtml = hasTrending
                ? '<span class="product-card-badge">🔥 Trending</span>'
                : (p.badge ? `<span class="product-card-badge">${escapeHtml(p.badge)}</span>` : '');

            const pSlug = p.slug || '';
            const homeCardPricing = formatCardPriceRange(p);
            const pRating = p.ratingAverage !== undefined ? p.ratingAverage : 4.8;
            const pCount = p.ratingCount !== undefined ? p.ratingCount : 124;

            return `
                <div class="product-card hype-card-fade-in" data-slug="${pSlug}" data-default-size="${escapeHtml(homeCardPricing.defaultSize)}">
                    <a href="${productsPageUrl}?slug=${encodeURIComponent(pSlug)}" class="product-image-box" style="position: relative;">
                        ${badgeHtml}
                        <img src="${imgPath}" alt="${escapeHtml(p.name)}" onerror="this.onerror=null;this.src='${prefix}assets/images/logo.png';this.classList.add('hype-logo-fallback');">
                    </a>
                    <div class="product-details">
                        <div class="product-name">
                            <a href="${productsPageUrl}?slug=${encodeURIComponent(pSlug)}">${escapeHtml(p.name)}</a>
                        </div>
                        <div class="product-rating-row">
                            <span class="star-badge"></span>
                            <span>${pRating}</span>
                            <span class="rating-count">(${pCount})</span>
                        </div>
                        <div class="product-action-row">
                            <div class="price-box-horizontal">
                                <span class="price-current">${homeCardPricing.priceLabel}</span>
                                ${homeCardPricing.origHtml}
                            </div>
                            <button class="add-to-cart-btn" title="Add to cart" data-product-id="${p._id || p.id}" aria-label="Add ${escapeHtml(p.name)} to cart">
                                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M8 3.33334V12.6667" stroke="#000000" stroke-width="2" stroke-linecap="round"/>
                                    <path d="M3.33334 8H12.6667" stroke="#000000" stroke-width="2" stroke-linecap="round"/>
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        section.innerHTML = `
            <div class="section-title-bar">
                <h2>${titleText}</h2>
                <a href="${viewAllTarget}" class="view-all-link">View All &rarr;</a>
            </div>
            <div class="products-grid">
                ${cardsHtml}
            </div>
        `;
        return section;
    }

    function clearHomepageSkeletons() {
        const dynamicFlowEl = document.getElementById('homepageDynamicFlow');
        if (dynamicFlowEl) {
            dynamicFlowEl.innerHTML = '';
        }
        mainWrapper.querySelectorAll('.hype-homepage-skeleton').forEach((el) => el.remove());
    }

    function applyHomepagePromoBadge(settings) {
        const existingPill = heroSection.querySelector('.promo-pill, #homepagePromoPill');
        if (!existingPill) return;

        const enabled = settings ? settings.promoBadgeEnabled !== false : true;
        const rawText = settings && typeof settings.promoBadgeText === 'string'
            ? settings.promoBadgeText
            : 'Upto 20% Off on Selected Products';
        const copy = String(rawText || '').trim();
        const rawLink = settings && typeof settings.promoBadgeLink === 'string'
            ? settings.promoBadgeLink.trim()
            : '';

        if (!enabled || !copy) {
            existingPill.style.display = 'none';
            return;
        }

        const tagSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 5px; flex-shrink: 0;"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>';

        const targetTag = rawLink ? 'A' : 'DIV';
        let activePill = existingPill;
        if (existingPill.tagName !== targetTag) {
            const replacement = document.createElement(rawLink ? 'a' : 'div');
            replacement.className = 'promo-pill';
            replacement.id = 'homepagePromoPill';
            if (rawLink) {
                replacement.setAttribute('href', formatRedirect(rawLink));
            }
            existingPill.replaceWith(replacement);
            activePill = replacement;
        } else if (rawLink) {
            activePill.setAttribute('href', formatRedirect(rawLink));
        } else {
            activePill.removeAttribute('href');
        }

        activePill.innerHTML = `${tagSvg}<span class="promo-pill-text">${escapeHtml(copy)}</span>`;
        activePill.style.display = '';
    }

    try {
        const [attRes, secRes, settingsRes] = await Promise.all([
            fetch(`${API_BASE}/attention-banners`).catch(() => null),
            fetch(`${API_BASE}/homepage-sections`).catch(() => null),
            fetch(`${API_BASE}/public/settings`).catch(() => null),
        ]);

        const attentionBanners = (attRes && attRes.ok ? (await attRes.json()).data : []) || [];
        const productSections = (secRes && secRes.ok ? (await secRes.json()).data : []) || [];
        const settingsJson = settingsRes && settingsRes.ok ? await settingsRes.json().catch(() => null) : null;
        applyHomepagePromoBadge(settingsJson);
        const hasCustomLayout = Boolean(settingsJson && settingsJson.hasCustomHomepageLayout && Array.isArray(settingsJson.homepageLayout) && settingsJson.homepageLayout.length > 0);
        const savedLayout = hasCustomLayout ? settingsJson.homepageLayout : [];

        if (attentionBanners.length === 0 && productSections.length === 0 && !hasCustomLayout) {
            clearHomepageSkeletons();
            return;
        }

        const secMap = new Map(productSections.map((s) => [Number(s.slotNumber), s]));

        // Keep Mobile Brand Logo Header pinned at very top of mainWrapper
        const brandLogo = mainWrapper.querySelector('.brand-logo-container');
        const promoRow = mainWrapper.querySelector('.categories-grid-2x2');
        const dynamicFlowEl = document.getElementById('homepageDynamicFlow');
        const footerMount = document.getElementById('hypeFooterMount');

        // Remove old static, skeleton, or previously hydrated dynamic sections
        mainWrapper.querySelectorAll('.hype-homepage-skeleton, .fresh-drops-section, .products-section, .hero-carousel-section[data-custom-hero], .categories-grid-2x2[data-custom-promo]').forEach((el) => el.remove());

        if (hasCustomLayout) {
            const activeAttNodes = new Map();
            const activeAttOrder = [];
            attentionBanners.forEach((banner) => {
                if (!banner || banner.isActive === false) return;
                const cards = Array.isArray(banner.cards) ? banner.cards.filter((c) => c && c.image) : [];
                if (cards.length === 0) return;
                const attKey = `attention-banner-${String(banner._id || '')}`;
                const node = buildAttentionBannerNode(banner);
                if (node) {
                    activeAttNodes.set(attKey, node);
                    activeAttOrder.push(attKey);
                }
            });

            const activeSecNodes = new Map();
            const activeSecOrder = [];
            [...secMap.keys()]
                .sort((a, b) => a - b)
                .forEach((slot) => {
                    const node = buildProductSectionNode(secMap.get(slot));
                    if (node) {
                        const secKey = `product-section-${slot}`;
                        activeSecNodes.set(secKey, node);
                        activeSecOrder.push(secKey);
                    }
                });

            const fragment = document.createDocumentFragment();
            const consumedKeys = new Set();
            const sortedLayout = [...savedLayout].sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

            sortedLayout.forEach((item) => {
                if (!item || !item.key) return;
                const key = String(item.key).trim();
                const visible = item.isVisible !== false;
                consumedKeys.add(key);

                if (key === 'hero-carousel') {
                    if (heroSection) {
                        heroSection.classList.toggle('hype-layout-hidden', !visible);
                        if (!visible) heroSection.setAttribute('data-layout-hidden', 'true');
                        else {
                            heroSection.removeAttribute('data-layout-hidden');
                            fragment.appendChild(heroSection);
                        }
                    }
                    return;
                }

                if (key === 'promo-grid') {
                    if (promoRow) {
                        promoRow.classList.toggle('hype-layout-hidden', !visible);
                        if (!visible) promoRow.setAttribute('data-layout-hidden', 'true');
                        else {
                            promoRow.removeAttribute('data-layout-hidden');
                            fragment.appendChild(promoRow);
                        }
                    }
                    return;
                }

                if (!visible) return;

                if (item.type === 'hero-carousel' && item.isCustom && item.customConfig) {
                    const customHero = buildCustomHeroNode(item);
                    if (customHero) fragment.appendChild(customHero);
                } else if (item.type === 'promo-grid' && item.isCustom && item.customConfig) {
                    const customPromo = buildCustomPromoNode(item);
                    if (customPromo) fragment.appendChild(customPromo);
                } else if (item.type === 'attention-banner' && activeAttNodes.has(key)) {
                    fragment.appendChild(activeAttNodes.get(key));
                } else if (item.type === 'product-section' && activeSecNodes.has(key)) {
                    fragment.appendChild(activeSecNodes.get(key));
                }
            });

            // Append any newly created active banners/sections not yet recorded in savedLayout
            activeAttOrder.forEach((k) => {
                if (!consumedKeys.has(k) && activeAttNodes.has(k)) {
                    fragment.appendChild(activeAttNodes.get(k));
                }
            });
            activeSecOrder.forEach((k) => {
                if (!consumedKeys.has(k) && activeSecNodes.has(k)) {
                    fragment.appendChild(activeSecNodes.get(k));
                }
            });

            if (dynamicFlowEl) {
                dynamicFlowEl.innerHTML = '';
                dynamicFlowEl.style.display = 'none';
            }

            if (brandLogo && mainWrapper.firstElementChild !== brandLogo) {
                mainWrapper.insertBefore(brandLogo, mainWrapper.firstChild);
            }
            if (footerMount && footerMount.parentNode === mainWrapper) {
                mainWrapper.insertBefore(fragment, footerMount);
            } else {
                mainWrapper.appendChild(fragment);
            }
        } else {
            // Default interleaved order when no custom layout is saved yet
            if (promoRow) {
                heroSection.after(promoRow);
            }

            const fragment = document.createDocumentFragment();

            if (attentionBanners[0] && attentionBanners[0].isActive !== false && Array.isArray(attentionBanners[0].cards) && attentionBanners[0].cards.length > 0) {
                fragment.appendChild(buildAttentionBannerNode(attentionBanners[0]));
            }
            if (secMap.has(1)) {
                const node = buildProductSectionNode(secMap.get(1));
                if (node) fragment.appendChild(node);
            }
            if (attentionBanners[1] && attentionBanners[1].isActive !== false && Array.isArray(attentionBanners[1].cards) && attentionBanners[1].cards.length > 0) {
                fragment.appendChild(buildAttentionBannerNode(attentionBanners[1]));
            }
            if (secMap.has(2)) {
                const node = buildProductSectionNode(secMap.get(2));
                if (node) fragment.appendChild(node);
            }
            if (attentionBanners[2] && attentionBanners[2].isActive !== false && Array.isArray(attentionBanners[2].cards) && attentionBanners[2].cards.length > 0) {
                fragment.appendChild(buildAttentionBannerNode(attentionBanners[2]));
            }
            if (secMap.has(3)) {
                const node = buildProductSectionNode(secMap.get(3));
                if (node) fragment.appendChild(node);
            }
            if (secMap.has(4)) {
                const node = buildProductSectionNode(secMap.get(4));
                if (node) fragment.appendChild(node);
            }
            if (attentionBanners.length > 3) {
                attentionBanners.slice(3).forEach((extra) => {
                    if (extra && extra.isActive !== false && Array.isArray(extra.cards) && extra.cards.length > 0) {
                        fragment.appendChild(buildAttentionBannerNode(extra));
                    }
                });
            }
            [...secMap.keys()]
                .filter((s) => s > 4)
                .sort((a, b) => a - b)
                .forEach((extraSlot) => {
                    const node = buildProductSectionNode(secMap.get(extraSlot));
                    if (node) fragment.appendChild(node);
                });

            if (dynamicFlowEl) {
                dynamicFlowEl.style.display = '';
                dynamicFlowEl.innerHTML = '';
                dynamicFlowEl.appendChild(fragment);
            } else {
                const anchorNode = promoRow || heroSection;
                anchorNode.after(fragment);
            }
        }

        // Wire add-to-cart click handlers across all dynamic product cards
        mainWrapper.querySelectorAll('.products-section .add-to-cart-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (typeof openDesktopCart === 'function') openDesktopCart();
                else if (typeof toggleDesktopCart === 'function') toggleDesktopCart(true);
            });
        });
    } catch (err) {
        console.warn('[HOMEPAGE ALTERNATING FLOW NOTICE]:', err.message);
        applyHomepagePromoBadge(null);
        clearHomepageSkeletons();
    }
}

// ==========================================
// 19. DYNAMIC HOMEPAGE 4 MINI PROMO BANNERS ROW
// ==========================================
async function initHomepageMiniPromoBanners() {
    const promoGrid = document.querySelector('.categories-grid-2x2');
    if (!promoGrid) return;

    const isInsidePages = typeof window !== 'undefined' && window.location && window.location.pathname.indexOf('/pages/') !== -1;
    const prefix = isInsidePages ? '../' : '';

    const API_BASE = (typeof window !== 'undefined' && window.location && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
        ? 'http://localhost:5000/api'
        : '/hype/api';

    try {
        const res = await Promise.race([
            fetch(`${API_BASE}/banners?type=promo-banner`),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500))
        ]);

        if (!res.ok) {
            promoGrid.innerHTML = '';
            promoGrid.style.display = 'none';
            return;
        }
        const json = await res.json();
        if (!json.success || !Array.isArray(json.data) || json.data.length === 0) {
            promoGrid.innerHTML = '';
            promoGrid.style.display = 'none';
            return;
        }

        const banners = json.data.filter((b) => b.isActive !== false);
        if (banners.length === 0) {
            promoGrid.innerHTML = '';
            promoGrid.style.display = 'none';
            return;
        }

        if (promoGrid.getAttribute('data-layout-hidden') !== 'true') {
            promoGrid.style.display = '';
        }
        promoGrid.innerHTML = banners.map((b) => {
            let deskImg = b.desktopImage || 'assets/images/banners/hero-1.png';
            let mobImg = b.mobileImage || deskImg;
            if (deskImg.startsWith('..')) deskImg = deskImg.replace(/^\.\.\//, '');
            if (mobImg.startsWith('..')) mobImg = mobImg.replace(/^\.\.\//, '');
            const deskSrc = prefix + deskImg;
            const mobSrc = prefix + mobImg;

            let redirectUrl = b.redirectUrl || 'categories.html';
            if (isInsidePages && !redirectUrl.startsWith('http') && !redirectUrl.startsWith('../')) {
                if (redirectUrl.startsWith('pages/')) {
                    redirectUrl = redirectUrl.replace(/^pages\//, '');
                }
            } else if (!isInsidePages && !redirectUrl.startsWith('http') && redirectUrl.startsWith('../')) {
                redirectUrl = redirectUrl.replace(/^\.\.\//, '');
            }

            return `
                <a href="${redirectUrl}" class="category-banner-link hype-card-fade-in">
                    <picture>
                        <source media="(min-width: 1024px)" srcset="${deskSrc}">
                        <img src="${mobSrc}" class="category-banner-img" alt="HYPE Promo Banner" onerror="this.src='${prefix}assets/images/banners/hero-1.png'">
                    </picture>
                </a>
            `;
        }).join('\n');
    } catch (err) {
        console.warn('[HOMEPAGE MINI PROMO BANNERS ERROR]:', err.message);
        promoGrid.innerHTML = '';
        promoGrid.style.display = 'none';
    }
}

// ==========================================
// STOREFRONT ACCOUNT SUSPENSION ENFORCEMENT
// ==========================================
window.hypeShowSuspendedBanner = function (customMsg) {
    if (document.getElementById('hypeSuspendedBanner')) return;
    const banner = document.createElement('div');
    banner.id = 'hypeSuspendedBanner';
    banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999999;background:rgba(15,23,42,0.96);border-bottom:1px solid rgba(239,68,68,0.45);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);padding:14px 20px;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;gap:12px;text-align:center;font-size:13.5px;line-height:1.5;';
    
    const msg = customMsg || 'Your account has been restricted by HYPE administration. Contact support if you believe this is an error.';
    banner.innerHTML = `
        <div style="display:inline-flex;align-items:center;gap:10px;max-width:960px;margin:0 auto;justify-content:center;flex-wrap:wrap;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line>
            </svg>
            <span><strong style="color:#FCA5A5;font-weight:600;">Account Suspended</strong> — ${msg}</span>
            <button type="button" onclick="this.closest('#hypeSuspendedBanner').remove()" style="margin-left:8px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.15);color:#F8FAFC;padding:4px 12px;border-radius:6px;cursor:pointer;font-size:12px;">Dismiss</button>
        </div>
    `;
    document.body.prepend(banner);
};

let hypeSuspensionCheckActive = false;
async function checkStorefrontSuspension() {
    const token = localStorage.getItem('hype_user_token');
    if (!token || hypeSuspensionCheckActive) return;
    hypeSuspensionCheckActive = true;
    try {
        const isInsidePages = typeof window !== 'undefined' && window.location && window.location.pathname.indexOf('/pages/') !== -1;
        const apiEndpoint = (typeof window !== 'undefined' && window.location && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
            ? 'http://localhost:5000/api/auth/me'
            : '/hype/api/auth/me';

        const res = await fetch(apiEndpoint, {
            headers: { Authorization: `Bearer ${token}` }
        });

        if (res.status === 403) {
            const data = await res.json().catch(() => ({}));
            if (data.code === 'ACCOUNT_BLOCKED' || (data.message && data.message.includes('suspended')) || data.blocked === true) {
                if (typeof window.hypeRenderLockoutModal === 'function') {
                    window.hypeRenderLockoutModal(data.message);
                } else {
                    localStorage.setItem('hype_blocked_state', 'true');
                    window.hypeShowSuspendedBanner(data.message);
                }
                if (typeof toggleDesktopProfile === 'function') toggleDesktopProfile(false);
            }
        } else if (res.status === 401) {
            localStorage.removeItem('hype_user_token');
            localStorage.removeItem('hype_user_data');
        }
    } catch (_) {
    } finally {
        hypeSuspensionCheckActive = false;
    }
}

if (typeof window !== 'undefined') {
    checkStorefrontSuspension();
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkStorefrontSuspension();
    });
    window.addEventListener('focus', checkStorefrontSuspension);
    setInterval(checkStorefrontSuspension, 15000);
}


// ==========================================
// SIGNATURE HYPE FOOTER CONTROLLER
// Newsletter Subscriptions, Info Modals & Direct Inquiries
// ==========================================

(function initHypeFooterController() {
    function getApiBaseUrl() {
        if (typeof window !== 'undefined' && window.location && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
            return 'http://localhost:5000/api';
        }
        return '/hype/api';
    }

    function getRelativePrefix() {
        const isInsidePages = typeof window !== 'undefined' && window.location && window.location.pathname.indexOf('/pages/') !== -1;
        return isInsidePages ? '../' : '';
    }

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
            const prefix = getRelativePrefix();
            const token = localStorage.getItem('hype_user_token');
            if (token) {
                window.location.href = `${prefix}profile.html#orders`;
            } else {
                window.location.href = `${prefix}login.html?redirect=${encodeURIComponent(prefix + 'profile.html#orders')}`;
            }
        }
    });

    // 3. Info Modals Registry & Controller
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
                            We support instant UPI (Google Pay, PhonePe, Paytm), All Credit & Debit Cards (Visa, Mastercard, RuPay), Net Banking, and Cash on Delivery (COD).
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
                        <h4 style="font-size: 14.5px; font-weight: 700; color: #E8C58E; margin-bottom: 6px;">7-Day Seamless Return & Exchange</h4>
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
        ourstory: {
            title: 'Our Story — The HYPE Manifesto',
            render: () => `
                <div style="display: flex; flex-direction: column; gap: 14px; font-size: 13.5px; line-height: 1.65; color: #CBD5E1;">
                    <p style="margin: 0;">
                        Born at the intersection of underground subcultures and architectural luxury, <strong style="color: #F8FAFC;">HYPE</strong> was created to redefine what modern Indian luxury streetwear represents.
                    </p>
                    <p style="margin: 0;">
                        We believe true luxury isn't about mass logos; it's about uncompromising craft, heavyweight 280+ GSM custom knit fabrics, precision tailoring, and limited drop cadence that honors exclusivity.
                    </p>
                    <div style="background: rgba(255,255,255,0.03); border-left: 3px solid #E8C58E; padding: 12px 16px; margin: 4px 0; font-style: italic; color: #E2E8F0;">
                        "WEAR YOUR OWN HYPE. Every garment is an armor of personal expression, limited to those who know."
                    </div>
                    <p style="margin: 0;">
                        Designed in Mumbai, engineered for the global street.
                    </p>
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
                    <h5 style="color: #E8C58E; font-size: 13px; margin: 6px 0 2px;">Authenticity & Fair Use</h5>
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

            // Wire close button and backdrop click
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

    // Delegated click listener for [data-footer-modal]
    document.addEventListener('click', function (e) {
        const trigger = e.target.closest('[data-footer-modal]');
        if (trigger) {
            e.preventDefault();
            const modalKey = trigger.getAttribute('data-footer-modal');
            openFooterInfoModal(modalKey);
        }
    });

    window.openFooterInfoModal = openFooterInfoModal;
    window.closeFooterInfoModal = closeFooterInfoModal;
})();
