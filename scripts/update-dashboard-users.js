const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../admin/dashboard.html');
let content = fs.readFileSync(filePath, 'utf8');

const regex = /<section class="admin-view" id="view-users">[\s\S]*?<\/section>/;

const replacement = `<section class="admin-view" id="view-users">
          <div class="admin-card">
            <div class="admin-card-header" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;">
              <div class="card-title-box">
                <h2 class="card-title">Customer Accounts & Intelligence</h2>
                <span class="card-subtitle">Customer directory upgraded to dedicated management page</span>
              </div>
              <a href="users.html" class="btn-primary" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px;">
                <span>Open Users Directory</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </a>
            </div>
            <div style="padding: 48px 20px; text-align: center; color: #94A3B8;">
              <div style="width: 52px; height: 52px; margin: 0 auto 16px; border-radius: 50%; background: rgba(59, 130, 246, 0.1); border: 1px solid rgba(59, 130, 246, 0.25); display: flex; align-items: center; justify-content: center; color: #60A5FA;">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                  <circle cx="9" cy="7" r="4"></circle>
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                  <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                </svg>
              </div>
              <h3 style="font-size: 16px; font-weight: 700; color: #F8FAFC; margin-bottom: 6px;">Customer Directory Upgraded</h3>
              <p style="font-size: 13px; color: #64748B; max-width: 440px; margin: 0 auto 20px; line-height: 1.5;">
                Customer profiles, live dossiers, lifetime spend telemetry, and direct WhatsApp / phone actions have moved to the dedicated directory.
              </p>
              <a href="users.html" class="btn-glass" style="text-decoration: none; display: inline-flex; align-items: center; gap: 8px; color: #60A5FA;">
                <span>Go to Users Page (users.html)</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
              </a>
            </div>
          </div>
        </section>`;

if (regex.test(content)) {
  content = content.replace(regex, replacement);
  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Successfully replaced view-users in dashboard.html');
} else {
  console.error('Regex pattern not matched in dashboard.html');
}
