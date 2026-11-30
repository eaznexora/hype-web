// Fix all search modal HTML issues across all 6 storefront files
// 1. Fix ? close buttons -> SVG ×
// 2. Remove ? prefix from Popular Searches pills (keep text)
// 3. Fix "View All ?" -> "View All →"
// 4. Fix ?1,300 price glyphs -> &#8377;
// 5. Remove UKG/Grade/School Bags dummy mobile recent searches
// 6. Remove all static hardcoded static content inside the search sections
//    (Recent Searches pills, Popular Searches pills, Trending products)
//    so they will be dynamically rendered by search-engine.js
// 7. Add result container divs for desktop and mobile
// 8. Add <script> tag for search-engine.js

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

// The clean desktop search modal inner HTML (everything inside .desktop-search-modal AFTER the input header row)
// We will replace the existing static sections with an empty results container
// The JS will inject dynamic content into #hype-desktop-search-results
function buildCleanDesktopModal(isPages) {
    const prefix = isPages ? '../' : '';
    return `<div class="desktop-search-backdrop" id="desktopSearchModal">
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
    </div>`;
}

// The clean mobile search drawer inner HTML (everything inside .railing-search-content)
function buildCleanMobileDrawer(isPages) {
    const prefix = isPages ? '../' : '';
    return `<div class="railing-search-content">
                <div class="search-input-header-row" style="margin-top: 2px;">
                    <div class="mobile-search-input-box" style="flex: 1;">
                        <img src="${prefix}assets/icons/search.svg" width="18" alt="Search">
                        <input type="text" placeholder="Search for clothing, sneakers..." id="mobileSearchInput">
                    </div>
                    <button class="modal-close-btn" onclick="toggleMobileSearchRailing(false)" style="width: 40px; height: 40px;" aria-label="Close search">${SVG_CLOSE}</button>
                </div>
                <div id="hype-mobile-search-results" class="hype-search-results-container"></div>
            </div>`;
}

function fixFile(filePath, isPages) {
    let content = fs.readFileSync(filePath, 'utf8');
    const originalLength = content.length;

    // ---- 1. Replace the ENTIRE desktop search modal with clean version ----
    // Match from start of <div class="desktop-search-backdrop" to </div><!-- end of that outer div -->
    // We'll find the section and replace using markers
    const desktopStart = content.indexOf('<div class="desktop-search-backdrop" id="desktopSearchModal">');
    if (desktopStart !== -1) {
        // Find closing </div> for this div - count nesting
        let depth = 0;
        let pos = desktopStart;
        let replaced = false;
        while (pos < content.length) {
            if (content.substring(pos, pos + 5) === '<div ') {
                depth++;
                pos++;
            } else if (content.substring(pos, pos + 4) === '</di') {
                depth--;
                if (depth === 0) {
                    const endPos = content.indexOf('>', pos) + 1;
                    // Replace entire section
                    content = content.substring(0, desktopStart) +
                              buildCleanDesktopModal(isPages) +
                              content.substring(endPos);
                    replaced = true;
                    break;
                }
                pos++;
            } else {
                pos++;
            }
        }
        if (!replaced) {
            console.warn('  Could not close desktop modal in', filePath);
        }
    }

    // ---- 2. Replace mobile railing-search-content with clean version ----
    const mobileStart = content.indexOf('<div class="railing-search-content">');
    if (mobileStart !== -1) {
        let depth = 0;
        let pos = mobileStart;
        let replaced = false;
        while (pos < content.length) {
            if (content.substring(pos, pos + 5) === '<div ') {
                depth++;
                pos++;
            } else if (content.substring(pos, pos + 4) === '</di') {
                depth--;
                if (depth === 0) {
                    const endPos = content.indexOf('>', pos) + 1;
                    content = content.substring(0, mobileStart) +
                              buildCleanMobileDrawer(isPages) +
                              content.substring(endPos);
                    replaced = true;
                    break;
                }
                pos++;
            } else {
                pos++;
            }
        }
        if (!replaced) {
            console.warn('  Could not close mobile drawer in', filePath);
        }
    }

    // ---- 3. Fix any remaining ? price glyphs in rest of file (search section is already clean now) ----
    // Replace ?[0-9,]+ patterns NOT already preceded by & (not html entities)
    content = content.replace(/(?<!&[a-z#0-9]+)\?([0-9][0-9,]*)/g, '&#8377;$1');

    // ---- 4. Fix any remaining ? close buttons in modals ----
    content = content.replace(/>([?])<\/button>/g, `>${SVG_CLOSE}</button>`);

    // ---- 5. Add search-engine.js script if not present ----
    if (!content.includes('search-engine.js')) {
        const prefix = isPages ? '../' : '';
        const scriptTag = `    <script src="${prefix}js/search-engine.js?v=64"></script>\n`;
        // Insert before </body>
        content = content.replace('</body>', scriptTag + '</body>');
    }

    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Fixed: ${filePath} (${originalLength} -> ${content.length} bytes)`);
}

files.forEach(({ path: filePath, isPages }) => {
    try {
        fixFile(filePath, isPages);
    } catch (err) {
        console.error('ERROR fixing', filePath, err.message);
    }
});

console.log('\nAll files fixed successfully!');
