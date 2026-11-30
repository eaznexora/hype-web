const http = require('http');

console.log('================================================================');
console.log('       HYPE ADMIN INQUIRIES & TELEMETRY VERIFICATION SUITE       ');
console.log('================================================================\n');

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  [PASS] ${message}`);
    passCount++;
  } else {
    console.error(`  [FAIL] ${message}`);
    failCount++;
  }
}

function makeRequest(options, postData) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data), raw: data });
        } catch (_) {
          resolve({ status: res.statusCode, data: null, raw: data });
        }
      });
    });
    req.on('error', err => reject(err));
    if (postData) req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    req.end();
  });
}

(async function runTests() {
  try {
    // 1. Static asset serving
    const pageRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/admin/inquiries.html',
      method: 'GET'
    });
    assert(pageRes.status === 200 && pageRes.raw.includes('admin-sidebar'),
      'GET /admin/inquiries.html returns HTTP 200 with admin sidebar');

    const jsRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/js/inquiries-admin.js',
      method: 'GET'
    });
    assert(jsRes.status === 200 && jsRes.raw.includes('fetchInquiries'),
      'GET /js/inquiries-admin.js returns HTTP 200');

    // 2. Admin Login to obtain Bearer token
    const loginRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/auth/admin/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      email: 'admin@hype-store.com',
      password: 'HypeAdmin@2026!'
    });

    const adminToken = loginRes.data && loginRes.data.token;
    assert(loginRes.status === 200 && !!adminToken,
      'Admin login succeeded and received JWT token');

    const adminHeaders = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${adminToken}`
    };

    // 3. Guest Newsletter Subscription
    const guestEmail = `guest_${Date.now()}@testdrop.com`;
    const guestSubRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/newsletter/subscribe',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { email: guestEmail, source: 'footer' });

    assert(guestSubRes.status === 201 && guestSubRes.data.success && guestSubRes.data.inquiryId,
      `Guest newsletter signup succeeded and created unified inquiry (ID: ${guestSubRes.data ? guestSubRes.data.inquiryId : 'none'})`);

    // 4. Registered User Newsletter Subscription with Telemetry
    const regEmail = `reg_vip_${Date.now()}@voguemember.com`;
    const regUserData = {
      name: 'Kabir Singhania',
      phone: '9820011223',
      userId: '674000000000000000000001',
      address: {
        line1: 'Flat 402, Sea Green Apartments',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050'
      }
    };

    const regSubRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/newsletter/subscribe',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { email: regEmail, source: 'footer', userData: regUserData });

    assert(regSubRes.status === 201 && regSubRes.data.success && regSubRes.data.inquiryId,
      `Registered user newsletter signup succeeded with enriched telemetry (ID: ${regSubRes.data ? regSubRes.data.inquiryId : 'none'})`);

    // 5. Contact Us Inquiry Submission
    const contactEmail = `inquiry_${Date.now()}@customercare.com`;
    const contactRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/contact/inquiry',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      name: 'Ananya Roy',
      email: contactEmail,
      phone: '9811223344',
      subject: 'Order Tracking & Size Exchange',
      message: 'Need help exchanging size for order placed yesterday.',
      userData: {
        userId: '674000000000000000000002',
        name: 'Ananya Roy',
        phone: '9811223344',
        address: {
          line1: 'Tower B, DLF Cyber City',
          city: 'Gurugram',
          state: 'Haryana',
          pincode: '122002'
        }
      }
    });

    assert(contactRes.status === 201 && contactRes.data.success && contactRes.data.inquiryId,
      `Contact inquiry submission succeeded (ID: ${contactRes.data ? contactRes.data.inquiryId : 'none'})`);

    // 6. GET /api/admin/inquiries with Admin Auth
    const adminFeedRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/admin/inquiries',
      method: 'GET',
      headers: adminHeaders
    });

    assert(adminFeedRes.status === 200 && adminFeedRes.data.success,
      'GET /api/admin/inquiries returns HTTP 200 with success: true');

    const kpis = adminFeedRes.data.kpis;
    assert(kpis && typeof kpis.totalEntries === 'number' && typeof kpis.newsletterSignups === 'number' && typeof kpis.contactMessages === 'number',
      `Live KPIs: Total=${kpis ? kpis.totalEntries : 0}, Newsletters=${kpis ? kpis.newsletterSignups : 0}, Contacts=${kpis ? kpis.contactMessages : 0}, Registered=${kpis ? kpis.registeredCustomers : 0}, Unread=${kpis ? kpis.unreadCount : 0}`);

    // Verify both items present in feed
    const inquiries = adminFeedRes.data.inquiries || [];
    const foundGuest = inquiries.find(i => i.email === guestEmail);
    const foundReg = inquiries.find(i => i.email === regEmail);
    const foundContact = inquiries.find(i => i.email === contactEmail);

    assert(foundGuest && foundGuest.type === 'newsletter' && foundGuest.isRegisteredUser === false,
      'Guest newsletter signup appears in feed with type=newsletter & isRegisteredUser=false');

    assert(foundReg && foundReg.type === 'newsletter' && foundReg.isRegisteredUser === true && foundReg.name === 'Kabir Singhania' && foundReg.savedAddress.city === 'Mumbai',
      'Registered newsletter signup appears in feed with enriched name, phone, and savedAddress city=Mumbai');

    assert(foundContact && foundContact.type === 'contact' && foundContact.subject === 'Order Tracking & Size Exchange',
      'Contact inquiry appears in feed with type=contact and exact subject');

    // 7. Test Filtering: filter=newsletter
    const filterNewsRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/admin/inquiries?filter=newsletter',
      method: 'GET',
      headers: adminHeaders
    });
    const newsList = filterNewsRes.data ? filterNewsRes.data.inquiries : [];
    const allAreNews = newsList.length > 0 && newsList.every(i => i.type === 'newsletter');
    assert(filterNewsRes.status === 200 && allAreNews,
      `filter=newsletter correctly isolates newsletter entries (count: ${newsList.length})`);

    // 8. Test Filtering: filter=contact
    const filterContactRes = await makeRequest({
      hostname: 'localhost',
      port: 5000,
      path: '/api/admin/inquiries?filter=contact',
      method: 'GET',
      headers: adminHeaders
    });
    const contactList = filterContactRes.data ? filterContactRes.data.inquiries : [];
    const allAreContact = contactList.length > 0 && contactList.every(i => i.type === 'contact');
    assert(filterContactRes.status === 200 && allAreContact,
      `filter=contact correctly isolates contact entries (count: ${contactList.length})`);

    // 9. Test Status Update: PATCH /api/admin/inquiries/:id/status
    if (foundContact) {
      const patchRes = await makeRequest({
        hostname: 'localhost',
        port: 5000,
        path: `/api/admin/inquiries/${foundContact._id}/status`,
        method: 'PATCH',
        headers: adminHeaders
      }, { status: 'resolved' });

      assert(patchRes.status === 200 && patchRes.data.success && patchRes.data.inquiry.status === 'resolved',
        `PATCH status to 'resolved' succeeded for inquiry ${foundContact._id}`);
    }

    // 10. Test Delete: DELETE /api/admin/inquiries/:id
    if (foundGuest) {
      const delRes = await makeRequest({
        hostname: 'localhost',
        port: 5000,
        path: `/api/admin/inquiries/${foundGuest._id}`,
        method: 'DELETE',
        headers: adminHeaders
      });

      assert(delRes.status === 200 && delRes.data.success,
        `DELETE inquiry entry succeeded for inquiry ${foundGuest._id}`);
    }

    console.log('\n================================================================');
    console.log(`TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
    console.log('================================================================');

    if (failCount > 0) process.exit(1);
  } catch (err) {
    console.error('Test run failed:', err.message);
    process.exit(1);
  }
})();
