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

function isAnyOverlayOpen() {
    return isShippingModalOpen() ||
           isCheckoutModalOpen() ||
           isDesktopSearchOpen() ||
           isDesktopProfileOpen() ||
           isDesktopCartOpen() ||
           isMobileRailingOpen();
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
function toggleDesktopProfile(open) {
    const overlay = document.getElementById('desktopProfileOverlay');
    const profileBtn = document.getElementById('desktopProfileBtn');
    if (!overlay) return;

    const shouldOpen = (open !== undefined) ? open : !overlay.classList.contains('active');

    if (shouldOpen) {
        toggleDesktopSearch(false);
        toggleDesktopCart(false);
        overlay.classList.add('active');
        if (profileBtn) {
            profileBtn.innerHTML = '<span style="font-size: 20px; font-weight: bold; color: #FFFFFF; line-height: 1;">✕</span>';
            profileBtn.setAttribute('title', 'Close Profile');
        }
        document.body.style.overflow = 'hidden';
        notifyOverlayOpened('desktopProfile');
    } else {
        overlay.classList.remove('active');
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
    } else {
        overlay.classList.remove('active');
        if (cartBtn) {
            cartBtn.innerHTML = '<img src="' + getAssetPath('icons/cart.svg') + '" alt="Cart">';
            cartBtn.setAttribute('title', 'Cart');
        }
        document.body.style.overflow = '';
        notifyOverlayClosed();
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
    } else {
        if (!railing.classList.contains('cart-expanded')) return;

        if (immediate) {
            railing.classList.remove('cart-expanded', 'drawer-closing');
            if (cartBtn) cartBtn.classList.remove('active');
            notifyOverlayClosed();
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
    const modal = document.getElementById('checkoutModalBackdrop');
    if (!modal) return;

    const shouldOpen = (open !== undefined) ? open : !modal.classList.contains('active');

    if (shouldOpen) {
        // Close other drawers/modals first
        toggleDesktopCart(false);
        toggleDesktopProfile(false);
        toggleDesktopSearch(false);
        toggleShippingModal(false);
        closeAllMobileDrawers(true);

        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
        const scrollBody = modal.querySelector('.checkout-modal-body');
        if (scrollBody) scrollBody.scrollTop = 0;
        notifyOverlayOpened('checkoutModal');
    } else {
        modal.classList.remove('active');
        const shippingModal = document.getElementById('shippingModalBackdrop');
        if (!shippingModal || !shippingModal.classList.contains('active')) {
            document.body.style.overflow = '';
        }
        notifyOverlayClosed();
    }
}

function toggleShippingModal(open) {
    const modal = document.getElementById('shippingModalBackdrop');
    if (!modal) return;

    const shouldOpen = (open !== undefined) ? open : !modal.classList.contains('active');

    if (shouldOpen) {
        toggleDesktopCart(false);
        toggleDesktopProfile(false);
        toggleDesktopSearch(false);
        toggleCheckoutModal(false); // Close Order Summary popup
        closeAllMobileDrawers(true);

        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
        const scrollBody = modal.querySelector('.checkout-modal-body');
        if (scrollBody) scrollBody.scrollTop = 0;
        notifyOverlayOpened('shippingModal');
    } else {
        modal.classList.remove('active');
        const checkoutModal = document.getElementById('checkoutModalBackdrop');
        if (!checkoutModal || !checkoutModal.classList.contains('active')) {
            document.body.style.overflow = '';
        }
        notifyOverlayClosed();
    }
}

function openShippingDetails() {
    toggleCheckoutModal(false);
    toggleShippingModal(true);
}

function backToOrderSummary() {
    toggleShippingModal(false);
    toggleCheckoutModal(true);
}

function continueToPayment() {
    alert('Order Placed Successfully! Thank you for shopping with Hype.');
    toggleShippingModal(false);
}

// 9. CHECKOUT STEP COMPATIBILITY HELPER
function setCheckoutStep(stepNumber) {
    if (stepNumber === 2) {
        openShippingDetails();
    } else {
        backToOrderSummary();
    }
}

function nextCheckoutStep() {
    openShippingDetails();
}

function prevCheckoutStep() {
    backToOrderSummary();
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
window.toggleDesktopCart = toggleDesktopCart;
window.toggleMobileCartRailing = toggleMobileCartRailing;
window.toggleMobileMenuRailing = toggleMobileMenuRailing;
window.closeAllMobileDrawers = closeAllMobileDrawers;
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
// 7. EVENT LISTENERS INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    // 1. Desktop Search Input Click
    const desktopSearchBox = document.querySelector('.desktop-search-box');
    if (desktopSearchBox) {
        desktopSearchBox.addEventListener('click', () => toggleDesktopSearch(true));
        const innerInput = desktopSearchBox.querySelector('input');
        if (innerInput) {
            innerInput.addEventListener('focus', (e) => {
                e.target.blur();
                toggleDesktopSearch(true);
            });
        }
    }

    // 2. Desktop Profile Button Click
    const desktopProfileBtn = document.getElementById('desktopProfileBtn');
    if (desktopProfileBtn) {
        desktopProfileBtn.removeAttribute('onclick');
        desktopProfileBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleDesktopProfile();
        });
    }

    // 3. Desktop Cart Button Click
    const desktopCartBtn = document.getElementById('desktopCartBtn');
    if (desktopCartBtn) {
        desktopCartBtn.removeAttribute('onclick');
        desktopCartBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleDesktopCart();
        });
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

    // 5. Mobile Railing Profile Button Click
    const railProfileBtn = document.getElementById('railProfileBtn');
    if (railProfileBtn) {
        railProfileBtn.removeAttribute('onclick');
        railProfileBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleMobileProfileRailing();
        });
    }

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

    // 9. Interactive Quantity Increment/Decrement Controls
    document.addEventListener('click', (e) => {
        const qtyBtn = e.target.closest('.cart-qty-btn, .cart-mobile-qty-btn');
        if (qtyBtn) {
            e.preventDefault();
            const parent = qtyBtn.parentElement;
            const valEl = parent.querySelector('.cart-qty-value, .cart-mobile-qty-val');
            if (valEl) {
                let val = parseInt(valEl.textContent.trim(), 10) || 1;
                if (qtyBtn.textContent.trim() === '+') {
                    val++;
                } else if (qtyBtn.textContent.trim() === '-' && val > 1) {
                    val--;
                }
                valEl.textContent = val;
            }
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


    // 12. Proceed to Checkout & Buy Now Click Handlers -> Checkout Popup
    document.addEventListener('click', (e) => {
        const checkoutBtn = e.target.closest('.cart-checkout-btn, .cart-mobile-checkout, .btn-buy-now, .mobile-buy-btn');
        if (checkoutBtn) {
            e.preventDefault();
            e.stopPropagation();
            toggleCheckoutModal(true);
        }
    });

    // 13. Checkout & Shipping Modal Interaction
    document.addEventListener('click', (e) => {
        const continueBtn = e.target.closest('.checkout-continue-btn');
        if (continueBtn) {
            e.preventDefault();
            const inOrderSummary = continueBtn.closest('#checkoutModalBackdrop');
            if (inOrderSummary) {
                openShippingDetails();
            } else {
                continueToPayment();
            }
            return;
        }

        const backStepBtn = e.target.closest('.checkout-back-step-btn');
        if (backStepBtn) {
            e.preventDefault();
            backToOrderSummary();
            return;
        }

        const stepItem = e.target.closest('.checkout-stepper-row .step-item');
        if (stepItem) {
            const stepIndex = Array.from(stepItem.parentElement.querySelectorAll('.step-item')).indexOf(stepItem) + 1;
            if (stepIndex === 1) {
                e.preventDefault();
                backToOrderSummary();
            } else if (stepIndex === 2) {
                e.preventDefault();
                openShippingDetails();
            }
        }
    });

    // 14. Add More Products Button Click
    document.addEventListener('click', (e) => {
        const addMoreBtn = e.target.closest('.checkout-add-more-btn');
        if (addMoreBtn) {
            e.preventDefault();
            addMoreProducts();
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
});
