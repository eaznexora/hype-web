// Surgical cleanup: remove leftover orphaned static search sections from all 6 storefront files
// The fix-search-html.js replaced the outer <div class="desktop-search-backdrop"> correctly,
// but orphaned inner sections (Recent/Popular/Trending) remain between the </div> and 
// <!-- Mobile Railing Backdrop --> comment.
// We also fix mobile: orphaned Popular Searches / Trending inside the railing structure

const fs = require('fs');
const path = require('path');

const SVG_CLOSE = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;

const files = [
    { path: 'index.html', isPages: false },
    { path: 'categories.html', isPages: false },
    { path: 'products.html', isPages: false },
    { path: 'pages/index.html', isPages: true },
    { path: 'pages/categories.html', isPages: true },
    { path: 'pages/products.html', isPages: true },
];

function cleanupFile(filePath, isPages) {
    let content = fs.readFileSync(filePath, 'utf8');
    const prefix = isPages ? '../' : '';

    // ============================================================
    // 1. DESKTOP MODAL: Replace ENTIRE desktop-search-backdrop block
    //    using string boundary markers (safe, no nesting needed)
    // ============================================================
    const desktopStartMark = `<!-- DESKTOP SEARCH MODAL POPUP`;
    const desktopEndMark = `<!-- Mobile Railing Backdrop -->`;

    const dsStart = content.indexOf('class="desktop-search-backdrop"');
    const dsEnd = content.indexOf(desktopEndMark);

    if (dsStart !== -1 && dsEnd !== -1) {
        // Find the beginning of the outer div
        const outerDivStart = content.lastIndexOf('<div', dsStart);
        // Replace everything from outer div to just before desktopEndMark
        const cleanDesktop = `<!-- DESKTOP SEARCH MODAL POPUP (>= 1024px) -->
    <div class="desktop-search-backdrop" id="desktopSearchModal">
        <div class="desktop-search-modal">
            <div class="search-input-header-row">
                <div class="modal-search-field">
                    <img src="${prefix}assets/icons/search.svg" width="20" alt="Search">
                    <input type="text" placeholder="Search for clothing, sneakers, accessories..." id="desktopSearchInput">
                </div>
                <button class="modal-close-btn" onclick="toggleDesktopSearch(false)" aria-label="Close search">${SVG_CLOSE}</button>
            </div>
            <div id="hype-desktop-search-results" class="hype-search-results-container"></div>
        </div>
    </div>

    `;
        content = content.substring(0, outerDivStart) + cleanDesktop + content.substring(dsEnd);
    }

    // ============================================================
    // 2. MOBILE DRAWER: Replace ENTIRE railing-search-content block
    //    Stop at <!-- Profile Drawer or <!-- Rigorous
    // ============================================================
    const mobileRailingStart = content.indexOf('class="railing-search-content"');
    const mobileStopMarks = ['<!-- Profile Drawer', '<!-- Rigorous'];
    let mobileEnd = -1;
    for (const mark of mobileStopMarks) {
        const idx = content.indexOf(mark, mobileRailingStart);
        if (idx !== -1 && (mobileEnd === -1 || idx < mobileEnd)) {
            mobileEnd = idx;
        }
    }

    if (mobileRailingStart !== -1 && mobileEnd !== -1) {
        const mobileDivStart = content.lastIndexOf('<div', mobileRailingStart);
        const cleanMobile = `<div class="railing-search-content">
                <div class="search-input-header-row" style="margin-top: 2px;">
                    <div class="mobile-search-input-box" style="flex: 1;">
                        <img src="${prefix}assets/icons/search.svg" width="18" alt="Search">
                        <input type="text" placeholder="Search for clothing, sneakers..." id="mobileSearchInput">
                    </div>
                    <button class="modal-close-btn" onclick="toggleMobileSearchRailing(false)" style="width: 40px; height: 40px;" aria-label="Close search">${SVG_CLOSE}</button>
                </div>
                <div id="hype-mobile-search-results" class="hype-search-results-container"></div>
            </div>

            `;
        content = content.substring(0, mobileDivStart) + cleanMobile + content.substring(mobileEnd);
    }

    // ============================================================
    // 3. Fix any stray ? price glyphs
    // ============================================================
    content = content.replace(/(?<!&[a-z#0-9]{1,6})\?([0-9][0-9,]*)/g, '&#8377;$1');

    // ============================================================
    // 4. Fix any remaining ? close buttons
    // ============================================================
    content = content.replace(/>([?])<\/button>/g, `>${SVG_CLOSE}</button>`);

    // ============================================================
    // 5. Add search-engine.js script if not already present
    // ============================================================
    if (!content.includes('search-engine.js')) {
        const scriptTag = `    <script src="${prefix}js/search-engine.js?v=64"></script>\n`;
        content = content.replace('</body>', scriptTag + '</body>');
    }

    fs.writeFileSync(filePath, content, 'utf8');
    console.log('Fixed:', filePath);

    // Verify
    const issues = [];
    if (content.includes('>?</button>')) issues.push('BAD: ? close btn');
    if (content.includes('? Hoodies')) issues.push('BAD: ? Hoodies');
    if (content.includes('UKG')) issues.push('BAD: UKG');
    if (content.includes('School Bags')) issues.push('BAD: School Bags');
    if (!content.includes('hype-desktop-search-results')) issues.push('MISSING: desktop results container');
    if (!content.includes('hype-mobile-search-results')) issues.push('MISSING: mobile results container');
    if (!content.includes('search-engine.js')) issues.push('MISSING: search-engine.js');
    const bp = (content.match(/\?[0-9][0-9,]*/g) || []).length;
    if (bp > 0) issues.push('broken prices: ' + bp);
    if (issues.length > 0) {
        console.log('  ISSUES:', issues.join(', '));
    } else {
        console.log('  PASS: all checks OK');
    }
}

files.forEach(({ path: fp, isPages }) => {
    try { cleanupFile(fp, isPages); }
    catch (err) { console.error('ERROR:', fp, err.message); }
});
