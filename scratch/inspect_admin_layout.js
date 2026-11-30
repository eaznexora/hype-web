const fs = require('fs');
const html = fs.readFileSync('admin/orders.html', 'utf8');
const mainStart = html.indexOf('<div class="admin-main">');
const tableStart = html.indexOf('<div class="table-responsive">');
console.log(html.substring(mainStart, tableStart));
