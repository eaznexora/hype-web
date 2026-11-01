// Navigation Interactivity: Search Modal, Mobile Railing Expansion & Profile Drawer

let previousActiveRailItem = null;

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
        if (input) setTimeout(() => input.focus(), 150);
        document.body.style.overflow = 'hidden';
    } else {
        modal.classList.remove('active');
        document.body.style.overflow = '';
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
    } else {
        overlay.classList.remove('active');
        if (profileBtn) {
            profileBtn.innerHTML = '<img src="../assets/icons/profile.svg" alt="Profile">';
            profileBtn.setAttribute('title', 'Profile');
        }
        document.body.style.overflow = '';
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
        // If mobile profile or cart is currently open, switch immediately without collapsing container
        if (railing.classList.contains('profile-expanded')) {
            toggleMobileProfileRailing(false, true);
        }
        if (railing.classList.contains('cart-expanded')) {
            toggleMobileCartRailing(false, true);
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
        if (input) setTimeout(() => input.focus(), 150);
        document.body.style.overflow = 'hidden';
    } else {
        if (!railing.classList.contains('search-expanded')) return;

        if (immediate) {
            railing.classList.remove('search-expanded', 'drawer-closing');
            if (searchBtn) searchBtn.classList.remove('active');
            return;
        }

        // Smooth Side Fade Out
        railing.classList.add('drawer-closing');
        if (backdrop && !railing.classList.contains('profile-expanded') && !railing.classList.contains('cart-expanded')) {
            backdrop.classList.remove('active');
        }

        setTimeout(() => {
            railing.classList.remove('search-expanded', 'drawer-closing');
            if (searchBtn) searchBtn.classList.remove('active');

            if (previousActiveRailItem && !railing.classList.contains('profile-expanded') && !railing.classList.contains('cart-expanded')) {
                previousActiveRailItem.classList.add('active');
            }
            document.body.style.overflow = '';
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
    } else {
        if (!railing.classList.contains('profile-expanded')) return;

        if (immediate) {
            railing.classList.remove('profile-expanded', 'drawer-closing');
            if (profileBtn) {
                profileBtn.innerHTML = '<img src="../assets/icons/profile.svg" style="width: 35px; height: 35px;" alt="Profile">';
                profileBtn.setAttribute('title', 'Profile');
            }
            return;
        }

        // Smooth Side Fade Out
        railing.classList.add('drawer-closing');
        if (backdrop && !railing.classList.contains('search-expanded') && !railing.classList.contains('cart-expanded')) {
            backdrop.classList.remove('active');
        }

        setTimeout(() => {
            railing.classList.remove('profile-expanded', 'drawer-closing');
            if (profileBtn) {
                profileBtn.innerHTML = '<img src="../assets/icons/profile.svg" style="width: 35px; height: 35px;" alt="Profile">';
                profileBtn.setAttribute('title', 'Profile');
            }

            if (previousActiveRailItem && !railing.classList.contains('search-expanded') && !railing.classList.contains('cart-expanded')) {
                previousActiveRailItem.classList.add('active');
            }
            document.body.style.overflow = '';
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
    } else {
        overlay.classList.remove('active');
        if (cartBtn) {
            cartBtn.innerHTML = '<img src="../assets/icons/cart.svg" alt="Cart">';
            cartBtn.setAttribute('title', 'Cart');
        }
        document.body.style.overflow = '';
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
    } else {
        if (!railing.classList.contains('cart-expanded')) return;

        if (immediate) {
            railing.classList.remove('cart-expanded', 'drawer-closing');
            if (cartBtn) cartBtn.classList.remove('active');
            return;
        }

        // Smooth Side Fade Out
        railing.classList.add('drawer-closing');
        if (backdrop && !railing.classList.contains('search-expanded') && !railing.classList.contains('profile-expanded')) {
            backdrop.classList.remove('active');
        }

        setTimeout(() => {
            railing.classList.remove('cart-expanded', 'drawer-closing');
            if (cartBtn) cartBtn.classList.remove('active');

            if (previousActiveRailItem && !railing.classList.contains('search-expanded') && !railing.classList.contains('profile-expanded')) {
                previousActiveRailItem.classList.add('active');
            }
            document.body.style.overflow = '';
        }, 200);
    }
}

// Close all mobile railing drawers smoothly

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
        if (typeof closeAllMobileDrawers === 'function') {
            closeAllMobileDrawers();
        }

        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
        const scrollBody = modal.querySelector('.checkout-modal-body');
        if (scrollBody) scrollBody.scrollTop = 0;
    } else {
        modal.classList.remove('active');
        const shippingModal = document.getElementById('shippingModalBackdrop');
        if (!shippingModal || !shippingModal.classList.contains('active')) {
            document.body.style.overflow = '';
        }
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
        if (typeof closeAllMobileDrawers === 'function') {
            closeAllMobileDrawers();
        }

        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
        const scrollBody = modal.querySelector('.checkout-modal-body');
        if (scrollBody) scrollBody.scrollTop = 0;
    } else {
        modal.classList.remove('active');
        const checkoutModal = document.getElementById('checkoutModalBackdrop');
        if (!checkoutModal || !checkoutModal.classList.contains('active')) {
            document.body.style.overflow = '';
        }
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
    if (typeof closeAllMobileDrawers === 'function') {
        closeAllMobileDrawers();
    }
    const currentPath = window.location.pathname;
    if (!currentPath.endsWith('products.html')) {
        window.location.href = 'products.html';
    }
}

// Expose on window for direct inline onclick support
window.toggleCheckoutModal = toggleCheckoutModal;
window.toggleShippingModal = toggleShippingModal;
window.openShippingDetails = openShippingDetails;
window.backToOrderSummary = backToOrderSummary;
window.continueToPayment = continueToPayment;
window.setCheckoutStep = setCheckoutStep;
window.nextCheckoutStep = nextCheckoutStep;
window.prevCheckoutStep = prevCheckoutStep;
window.addMoreProducts = addMoreProducts;

function closeAllMobileDrawers() {
    const railing = document.querySelector('.mobile-railing');
    const backdrop = document.getElementById('mobileRailingBackdrop');
    if (!railing) return;

    const hasOpenDrawer = railing.classList.contains('search-expanded') ||
                          railing.classList.contains('profile-expanded') ||
                          railing.classList.contains('cart-expanded');

    if (!hasOpenDrawer) return;

    railing.classList.add('drawer-closing');
    if (backdrop) backdrop.classList.remove('active');

    setTimeout(() => {
        railing.classList.remove('search-expanded', 'profile-expanded', 'cart-expanded', 'drawer-closing');
        const railProfileBtn = document.getElementById('railProfileBtn');
        if (railProfileBtn) {
            railProfileBtn.innerHTML = '<img src="../assets/icons/profile.svg" style="width: 35px; height: 35px;" alt="Profile">';
            railProfileBtn.setAttribute('title', 'Profile');
        }
        const searchBtn = document.getElementById('railSearchBtn');
        if (searchBtn) searchBtn.classList.remove('active');
        const cartBtn = document.getElementById('railCartBtn');
        if (cartBtn) cartBtn.classList.remove('active');
        if (previousActiveRailItem) {
            previousActiveRailItem.classList.add('active');
        }
        document.body.style.overflow = '';
    }, 200);
}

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
            toggleDesktopSearch(false);
            toggleDesktopProfile(false);
            toggleDesktopCart(false);
            toggleCheckoutModal(false);
            toggleShippingModal(false);
            closeAllMobileDrawers();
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
        } else {
            toggleDesktopSearch(false);
            toggleDesktopProfile(false);
            toggleDesktopCart(false);
        }
    });
});
