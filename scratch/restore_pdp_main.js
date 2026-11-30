const fs = require('fs');
const { execSync } = require('child_process');

['products.html', 'pages/products.html'].forEach(file => {
    const orig = execSync('git show HEAD:' + file, { encoding: 'utf8' });
    const start = orig.indexOf('<!-- MAIN PRODUCT PAGE WRAPPER -->');
    const end = orig.indexOf('</main>', start) + '</main>'.length;
    let mainBlock = orig.substring(start, end);

    // Fix any ? price glyphs in mainBlock
    mainBlock = mainBlock.replace(/(?<!&[a-z#0-9]{1,6})\?([0-9][0-9,]*)/g, '&#8377;$1');

    // Move <div id="hypeFooterMount"></div> INSIDE .product-page-wrapper right before </main>
    mainBlock = mainBlock.replace('</main>', '\n    <div id="hypeFooterMount"></div>\n    </main>');

    let current = fs.readFileSync(file, 'utf8');
    // Remove any stray hypeFooterMount outside .product-page-wrapper
    current = current.replace(/\s*<div id="hypeFooterMount"><\/div>\s*/g, '\n');

    const insertMark = '<!-- Mobile Railing Backdrop -->';
    if (!current.includes('product-page-wrapper')) {
        current = current.replace(insertMark, mainBlock + '\n\n    ' + insertMark);
    }
    fs.writeFileSync(file, current, 'utf8');
    console.log('Restored main + placed hypeFooterMount inside .product-page-wrapper in:', file);
});
