// ==========================================
// HYPE FULL-CATALOG RELEVANCE SEARCH ENGINE
// Desktop Search Modal + Mobile Railing Drawer
// Never-Empty results, live categories, working
// Recent/Popular/Trending states, quick-add cart
// ==========================================
(function () {
    'use strict';

    // ---- CONSTANTS ----
    const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ? 'http://localhost:5000/api'
        : ((window.location.pathname === '/hype' || window.location.pathname.startsWith('/hype/')) ? '/hype/api' : '/api');

    const RECENT_KEY = 'hype_recent_searches';
    const MAX_RECENT = 8;
    const CLOSE_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
    const CLOCK_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`;
    const PLUS_SVG = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 3.33V12.67M3.33 8H12.67" stroke="#000" stroke-width="2" stroke-linecap="round"/></svg>`;

    // ---- CACHE ----
    let _catalog = null; // { products, categories, lastFetched }
    let _fetchPromise = null;

    // ---- PATH HELPERS ----
    function isPages() {
        return typeof window !== 'undefined' && window.location.pathname.indexOf('/pages/') !== -1;
    }

    function productUrl(slug) {
        return (isPages() ? '' : '') + 'products.html' + (slug ? '?slug=' + encodeURIComponent(slug) : '');
    }

    function categoryUrl(slug) {
        return (isPages() ? '../' : '') + 'categories.html' + (slug ? '?cat=' + encodeURIComponent(slug) : '');
    }

    function assetUrl(path) {
        return (isPages() ? '../' : '') + path;
    }

    // ---- API FETCH ----
    async function loadCatalog() {
        if (_catalog && (Date.now() - _catalog.lastFetched < 5 * 60 * 1000)) return _catalog;
        if (_fetchPromise) return _fetchPromise;

        _fetchPromise = Promise.all([
            fetch(API_BASE + '/categories').then(r => r.ok ? r.json() : { data: [] }).catch(() => ({ data: [] })),
            fetch(API_BASE + '/products?limit=200').then(r => r.ok ? r.json() : { data: [] }).catch(() => ({ data: [] }))
        ]).then(([catRes, prodRes]) => {
            const categories = (catRes.data || []).filter(c => c.isActive !== false);
            const products = (prodRes.data || []).filter(p => p.isActive !== false);
            _catalog = { categories, products, lastFetched: Date.now() };
            _fetchPromise = null;
            return _catalog;
        }).catch(() => {
            _fetchPromise = null;
            return { categories: [], products: [], lastFetched: Date.now() };
        });

        return _fetchPromise;
    }

    // ---- RECENT SEARCHES ----
    function getRecentSearches() {
        try {
            return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter(Boolean).slice(0, MAX_RECENT);
        } catch (_) { return []; }
    }

    function saveRecentSearch(query) {
        if (!query || query.trim().length < 2) return;
        const q = query.trim();
        try {
            let recent = getRecentSearches().filter(r => r.toLowerCase() !== q.toLowerCase());
            recent.unshift(q);
            recent = recent.slice(0, MAX_RECENT);
            localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
        } catch (_) {}
    }

    function clearRecentSearches() {
        try { localStorage.removeItem(RECENT_KEY); } catch (_) {}
    }

    // ---- NORMALIZATION / SYNONYMS ----
    const SYNONYMS = {
        'hoodies': 'hoodie', 'hoodie': 'hoodie',
        'sneakers': 'sneaker', 'sneaker': 'sneaker', 'kicks': 'sneaker', 'shoes': 'sneaker',
        'tees': 'tee', 'tee': 'tee', 't-shirts': 'tshirt', 't-shirt': 'tshirt', 'tshirts': 'tshirt', 'tshirt': 'tshirt',
        'tracksuits': 'tracksuit', 'tracksuit': 'tracksuit',
        'jeans': 'jean', 'jean': 'jean', 'denim': 'denim',
        'jackets': 'jacket', 'jacket': 'jacket',
        'cargos': 'cargo', 'cargo': 'cargo', 'pants': 'pant', 'pant': 'pant', 'trousers': 'pant',
        'accessories': 'accessory', 'accessory': 'accessory', 'caps': 'cap', 'cap': 'cap',
        'perfumes': 'perfume', 'perfume': 'perfume', 'fragrance': 'perfume',
        'trackers': 'tracker', 'tracker': 'tracker', 'fitness': 'fitness', 'wearables': 'wearable',
    };

    function normalizeToken(token) {
        const lower = token.toLowerCase().replace(/[^a-z0-9]/g, '');
        return SYNONYMS[lower] || lower;
    }

    function tokenize(str) {
        return (str || '').toLowerCase().split(/\s+/).filter(t => t.length > 0).map(normalizeToken);
    }

    // ---- WEIGHTED SCORING ----
    function scoreProduct(product, queryTokens, categoryMap) {
        if (!queryTokens || queryTokens.length === 0) return 0;

        const catName = (product.category?.name || categoryMap[product.category] || '').toLowerCase();
        const catSlug = (product.category?.slug || '').toLowerCase();
        const subName = (product.subcategory?.name || categoryMap[product.subcategory] || '').toLowerCase();
        const subSlug = (product.subcategory?.slug || '').toLowerCase();
        const subSubName = (product.subSubcategory?.name || categoryMap[product.subSubcategory] || '').toLowerCase();
        const subSubSlug = (product.subSubcategory?.slug || '').toLowerCase();

        const fields = [
            { text: product.name || '', weight: 100 },
            { text: product.slug || '', weight: 90 },
            { text: catName, weight: 70 },
            { text: catSlug, weight: 65 },
            { text: subName, weight: 75 },
            { text: subSlug, weight: 65 },
            { text: subSubName, weight: 80 },
            { text: subSubSlug, weight: 70 },
            { text: (product.seo?.keywords || []).join(' '), weight: 60 },
            { text: product.badge || '', weight: 50 },
            { text: product.seo?.metaTitle || '', weight: 45 },
            { text: (product.colorVariants || []).map(c => c.name || '').join(' '), weight: 40 },
            { text: (product.sizeVariants || []).join(' '), weight: 35 },
            { text: product.description || '', weight: 20 },
            { text: (product.features || []).map(f => f.label || f.text || '').join(' '), weight: 15 },
            { text: product.seo?.metaDescription || '', weight: 10 },
        ];

        let totalScore = 0;
        for (const { text, weight } of fields) {
            if (!text) continue;
            const normalizedText = text.toLowerCase();
            const textTokens = tokenize(text);

            for (const qToken of queryTokens) {
                // Substring match (only for queries >= 2 chars)
                if (qToken.length >= 2 && normalizedText.includes(qToken)) {
                    totalScore += weight * 1.5;
                }
                // Token-level match
                for (const tToken of textTokens) {
                    if (tToken === qToken) {
                        totalScore += weight;
                    } else if (tToken.startsWith(qToken) || (tToken.length >= 3 && qToken.startsWith(tToken))) {
                        totalScore += weight * 0.6;
                    }
                }
            }
        }

        return totalScore;
    }

    function scoreCategory(cat, queryTokens) {
        if (!queryTokens || queryTokens.length === 0) return 0;
        let score = 0;
        const name = (cat.name || '').toLowerCase();
        const slug = (cat.slug || '').toLowerCase();
        for (const qToken of queryTokens) {
            if (name === qToken || slug === qToken) score += 100;
            else if (qToken.length >= 2 && (name.includes(qToken) || slug.includes(qToken))) score += 60;
            else {
                for (const nt of tokenize(name)) {
                    if (nt === qToken) score += 80;
                    else if (nt.startsWith(qToken) || (nt.length >= 3 && qToken.startsWith(nt))) score += 40;
                }
            }
        }
        return score;
    }

    // ---- RENDER HELPERS ----
    function formatPrice(n) {
        const num = Number(n) || 0;
        return '&#8377;' + num.toLocaleString('en-IN');
    }

    function productImgSrc(product) {
        const imgs = product.images || [];
        const first = imgs[0] || 'assets/images/logo.png';
        // images can be relative or already prefixed
        return first.startsWith('http') ? first : assetUrl(first);
    }

    function renderProductCard(product, isMobile) {
        const url = productUrl(product.slug);
        const img = productImgSrc(product);
        const title = product.name || 'HYPE Drop';
        const price = formatPrice(product.price || 0);
        const mrpNum = product.mrp || product.compareAtPrice || 0;
        const mrp = mrpNum > product.price ? formatPrice(mrpNum) : '';
        const catName = product.category?.name || '';
        const productId = product._id || product.id || '';

        return `
        <div class="product-card hype-search-product-card" data-slug="${product.slug || ''}" data-product-id="${productId}" data-category="${catName}">
            <a href="${url}" class="product-image-box" style="display:block;">
                <img src="${img}" alt="${title}" loading="lazy" onerror="this.onerror=null;this.src='${assetUrl('assets/images/logo.png')}';this.classList.add('hype-logo-fallback');">
            </a>
            <div class="product-details">
                <div class="product-name"><a href="${url}">${title}</a></div>
                ${catName ? `<div class="search-prod-cat" style="font-size:11px;color:#8898B8;margin:2px 0 4px;font-family:'Urbanist',sans-serif;">${catName}</div>` : ''}
                <div class="product-action-row">
                    <div class="price-box-horizontal">
                        <span class="price-current">${price}</span>
                        ${mrp ? `<span class="price-old">${mrp}</span>` : ''}
                    </div>
                    <button class="add-to-cart-btn" title="Quick add" data-product-id="${productId}">
                        ${PLUS_SVG}
                    </button>
                </div>
            </div>
        </div>`;
    }

    function renderCategoryPills(matchedCategories) {
        if (!matchedCategories || matchedCategories.length === 0) return '';
        const pills = matchedCategories.map(cat => {
            const url = categoryUrl(cat.slug);
            return `<a href="${url}" class="hype-matching-cat-pill">${cat.name}</a>`;
        }).join('');
        return `<div class="hype-matching-categories-bar">
            <span class="hype-matching-cat-label">Categories</span>
            <div class="hype-matching-cat-pills">${pills}</div>
        </div>`;
    }

    // ---- DEFAULT STATE (empty input) ----
    async function renderDefaultState(container, isMobile) {
        const recent = getRecentSearches();
        const catalog = await loadCatalog().catch(() => ({ products: [], categories: [] }));
        const { products, categories } = catalog;

        // Popular Searches from real categories (clean text-only pills)
        const popularCats = categories.slice(0, 7);
        const popularPills = popularCats.map(c =>
            `<button class="search-pill-tag hype-popular-pill" data-query="${c.name}">${c.name}</button>`
        ).join('');

        // Trending: sort by _id recency or take first 4 (sorted by newest)
        const trending = [...products].sort((a, b) => {
            const da = new Date(b.createdAt || 0);
            const db = new Date(a.createdAt || 0);
            return da - db;
        }).slice(0, isMobile ? 2 : 4);

        const trendingCards = trending.map(p => renderProductCard(p, isMobile)).join('');
        const viewAllUrl = (isPages() ? '../' : '') + 'categories.html';
        const productsUrl = (isPages() ? '../' : '') + 'products.html';

        const recentSection = recent.length > 0 ? `
            <div class="hype-search-section">
                <div class="search-section-header">
                    <span class="search-section-title">Recent Searches</span>
                    <span class="search-action-clear hype-clear-recent" style="cursor:pointer;">Clear</span>
                </div>
                <div class="tags-flex-wrap hype-recent-pills">
                    ${recent.map(r => `<button class="search-pill-tag hype-recent-pill" data-query="${r}">${CLOCK_SVG}${r}</button>`).join('')}
                </div>
            </div>` : `
            <div class="hype-search-section">
                <div class="search-section-header">
                    <span class="search-section-title">Popular Searches</span>
                </div>
                <div class="tags-flex-wrap">
                    ${popularPills || '<span style="color:#6C728F;font-size:13px;font-family:Urbanist,sans-serif;">Loading categories...</span>'}
                </div>
            </div>`;

        const popularSection = recent.length > 0 ? `
            <div class="hype-search-section">
                <div class="search-section-header">
                    <span class="search-section-title">Popular Searches</span>
                </div>
                <div class="tags-flex-wrap">
                    ${popularPills || ''}
                </div>
            </div>` : '';

        const trendingSection = trendingCards ? `
            <div class="hype-search-section">
                <div class="search-section-header">
                    <span class="search-section-title">Trending Now</span>
                    <a href="${productsUrl}" class="search-view-all">View All &rarr;</a>
                </div>
                <div class="${isMobile ? 'mobile-search-cards-grid' : 'modal-trending-grid'}">
                    ${trendingCards}
                </div>
            </div>` : '';

        container.innerHTML = recentSection + popularSection + trendingSection;
        wireDefaultStateEvents(container);
    }

    function wireDefaultStateEvents(container) {
        // Clear recent
        const clearBtn = container.querySelector('.hype-clear-recent');
        if (clearBtn) {
            clearBtn.addEventListener('click', (e) => {
                e.preventDefault();
                clearRecentSearches();
                // Re-render default state for both inputs
                const dInput = document.getElementById('desktopSearchInput');
                const mInput = document.getElementById('mobileSearchInput');
                const dContainer = document.getElementById('hype-desktop-search-results');
                const mContainer = document.getElementById('hype-mobile-search-results');
                if (dContainer && dInput && dInput.value.trim() === '') renderDefaultState(dContainer, false);
                if (mContainer && mInput && mInput.value.trim() === '') renderDefaultState(mContainer, true);
            });
        }

        // Recent/popular pill clicks - fill input + search
        container.querySelectorAll('.hype-recent-pill, .hype-popular-pill').forEach(pill => {
            pill.addEventListener('click', () => {
                const query = pill.dataset.query || pill.textContent.trim();
                // Fill active input
                const dInput = document.getElementById('desktopSearchInput');
                const mInput = document.getElementById('mobileSearchInput');
                const dModal = document.getElementById('desktopSearchModal');
                const railing = document.querySelector('.mobile-railing');

                if (dModal && dModal.classList.contains('active') && dInput) {
                    dInput.value = query;
                    dInput.dispatchEvent(new Event('input'));
                } else if (railing && railing.classList.contains('search-expanded') && mInput) {
                    mInput.value = query;
                    mInput.dispatchEvent(new Event('input'));
                }
            });
        });
    }

    // ---- SEARCH RESULTS STATE ----
    async function renderSearchResults(container, query, isMobile) {
        const queryTrimmed = query.trim();
        if (queryTrimmed.length === 0) {
            renderDefaultState(container, isMobile);
            return;
        }

        // Show loading skeleton
        container.innerHTML = `<div class="hype-search-loading" style="text-align:center;padding:24px 0;color:#8898B8;font-family:'Urbanist',sans-serif;font-size:14px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8898B8" stroke-width="2" stroke-linecap="round" style="vertical-align:-4px;margin-right:8px;animation:hypeSearchSpin 0.8s linear infinite"><path d="M21 12a9 9 0 11-6-8.485"/></svg>
            Searching...
        </div>`;

        const catalog = await loadCatalog().catch(() => ({ products: [], categories: [] }));
        const { products, categories } = catalog;

        const queryTokens = tokenize(queryTrimmed);
        const catMap = {};
        categories.forEach(c => { catMap[c._id] = c.name; });

        // Score products
        const scoredProducts = products.map(p => ({
            product: p,
            score: scoreProduct(p, queryTokens, catMap)
        })).filter(({ score }) => score > 0)
          .sort((a, b) => b.score - a.score)
          .map(({ product }) => product);

        // Score categories
        const matchedCategories = categories
            .map(c => ({ cat: c, score: scoreCategory(c, queryTokens) }))
            .filter(({ score }) => score > 0)
            .sort((a, b) => b.score - a.score)
            .map(({ cat }) => cat);

        const viewAllUrl = (isPages() ? '../' : '') + 'products.html';
        const productsUrl = (isPages() ? '../' : '') + 'products.html';

        if (scoredProducts.length === 0) {
            // Never-empty fallback
            const trending = [...products].sort((a, b) => new Date(b.createdAt||0) - new Date(a.createdAt||0)).slice(0, isMobile ? 2 : 4);
            const trendingCards = trending.map(p => renderProductCard(p, isMobile)).join('');
            const catBrowse = categories.slice(0, 6).map(c =>
                `<a href="${categoryUrl(c.slug)}" class="hype-matching-cat-pill">${c.name}</a>`
            ).join('');

            container.innerHTML = `
                <div class="hype-no-match-banner">
                    <div class="hype-no-match-icon">
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#8898B8" stroke-width="1.5" stroke-linecap="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
                    </div>
                    <p class="hype-no-match-text">No exact matches for &ldquo;<strong>${queryTrimmed}</strong>&rdquo;</p>
                    <p class="hype-no-match-sub">Showing Recommended Drops</p>
                </div>
                ${catBrowse ? `<div class="hype-matching-categories-bar">
                    <span class="hype-matching-cat-label">Browse Categories</span>
                    <div class="hype-matching-cat-pills">${catBrowse}</div>
                </div>` : ''}
                ${trendingCards ? `<div class="hype-search-section">
                    <div class="search-section-header" style="margin-top:4px">
                        <span class="search-section-title">Recommended Drops</span>
                        <a href="${productsUrl}" class="search-view-all">Shop All &rarr;</a>
                    </div>
                    <div class="${isMobile ? 'mobile-search-cards-grid' : 'modal-trending-grid'}">
                        ${trendingCards}
                    </div>
                </div>` : ''}`;
            return;
        }

        // We have results
        const displayCount = isMobile ? 4 : 8;
        const displayedProducts = scoredProducts.slice(0, displayCount);
        const totalCount = scoredProducts.length;

        const categoryBar = renderCategoryPills(matchedCategories);
        const cards = displayedProducts.map(p => renderProductCard(p, isMobile)).join('');

        const moreLink = totalCount > displayCount
            ? `<a href="${productsUrl}?search=${encodeURIComponent(queryTrimmed)}" class="search-view-all">View all ${totalCount} results &rarr;</a>`
            : '';

        container.innerHTML = `
            <div class="hype-search-results-summary">
                <span style="color:#FFFFFF;font-weight:600">${totalCount}</span> result${totalCount !== 1 ? 's' : ''} for &ldquo;<span style="color:#FFEABD">${queryTrimmed}</span>&rdquo;
            </div>
            ${categoryBar}
            <div class="hype-search-section">
                <div class="search-section-header">
                    <span class="search-section-title">Products</span>
                    ${moreLink}
                </div>
                <div class="${isMobile ? 'mobile-search-cards-grid' : 'modal-trending-grid'}">
                    ${cards}
                </div>
            </div>`;
    }

    // ---- DEBOUNCE ----
    function debounce(fn, delay) {
        let timer;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), delay);
        };
    }

    // ---- WIRE INPUT ----
    function wireSearchInput(input, container, isMobile) {
        if (!input || !container) return;

        // Initial default state when container is empty
        renderDefaultState(container, isMobile);

        const debouncedSearch = debounce((val) => {
            renderSearchResults(container, val, isMobile);
        }, 220);

        input.addEventListener('input', (e) => {
            const val = e.target.value;
            if (val.trim() === '') {
                renderDefaultState(container, isMobile);
            } else {
                debouncedSearch(val);
            }
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const query = input.value.trim();
                if (query.length >= 2) {
                    saveRecentSearch(query);
                    // Navigate to products with search
                    const productsUrl = (isPages() ? '../' : '') + 'products.html' + '?search=' + encodeURIComponent(query);
                    window.location.href = productsUrl;
                }
            }
        });
    }

    // ---- INIT ----
    function init() {
        // Create result containers inside search modals if not present
        // Desktop
        const desktopModal = document.getElementById('desktopSearchModal');
        const desktopInput = document.getElementById('desktopSearchInput');
        if (desktopModal && desktopInput) {
            let dContainer = document.getElementById('hype-desktop-search-results');
            if (!dContainer) {
                dContainer = document.createElement('div');
                dContainer.id = 'hype-desktop-search-results';
                dContainer.className = 'hype-search-results-container';
                // Insert as last child of .desktop-search-modal
                const modalInner = desktopModal.querySelector('.desktop-search-modal');
                if (modalInner) {
                    modalInner.appendChild(dContainer);
                } else {
                    desktopModal.appendChild(dContainer);
                }
            }
            wireSearchInput(desktopInput, dContainer, false);

            // Re-render default state whenever desktop search is opened
            const origToggle = window.toggleDesktopSearch;
            if (origToggle) {
                window.toggleDesktopSearch = function(open) {
                    origToggle(open);
                    if (open !== false) {
                        const modal = document.getElementById('desktopSearchModal');
                        if (modal && modal.classList.contains('active')) {
                            if (desktopInput.value.trim() === '') {
                                renderDefaultState(dContainer, false);
                            }
                        }
                    }
                };
            }
        }

        // Mobile
        const mobileInput = document.getElementById('mobileSearchInput');
        if (mobileInput) {
            const mobileDrawer = mobileInput.closest('.railing-search-content');
            if (mobileDrawer) {
                let mContainer = document.getElementById('hype-mobile-search-results');
                if (!mContainer) {
                    mContainer = document.createElement('div');
                    mContainer.id = 'hype-mobile-search-results';
                    mContainer.className = 'hype-search-results-container';
                    mobileDrawer.appendChild(mContainer);
                }
                wireSearchInput(mobileInput, mContainer, true);
            }
        }

        // Prefetch catalog on page load for instant-feel
        loadCatalog().catch(() => {});
    }

    // Run after DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        // DOM already ready, wait for search.js DOMContentLoaded handlers to run first
        setTimeout(init, 0);
    }
})();
