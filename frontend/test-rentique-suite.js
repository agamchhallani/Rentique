const http = require('http');

function testEndpoint(path, method = 'GET', postData = null, headers = {}) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 5000,
            path: path,
            method: method,
            headers: {
                ...headers,
                'Content-Type': 'application/json'
            }
        };

        if (postData) {
            const body = JSON.stringify(postData);
            options.headers['Content-Length'] = Buffer.byteLength(body);
        }

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                resolve({
                    statusCode: res.statusCode,
                    headers: res.headers,
                    body: data,
                    length: data.length
                });
            });
        });

        req.on('error', (e) => reject(e));
        if (postData) req.write(JSON.stringify(postData));
        req.end();
    });
}

async function runAllTests() {
    console.log('====================================================');
    console.log('🚀 RENTIQUE MASTER VERIFICATION SUITE');
    console.log('====================================================');

    const results = [];

    const pages = [
        '/',
        '/products',
        '/categories',
        '/occasions',
        '/checklist',
        '/reminders',
        '/group-planner',
        '/wishlist',
        '/notifications',
        '/list-item',
        '/basket-builder.html',
        '/demand-radar.html',
        '/dashboard.html',
        '/admin.html',
        '/admin/inventory',
        '/admin/pricelists',
        '/admin/operations',
        '/admin/reports'
    ];

    console.log('\n--- 1. Testing Storefront & Smart Pages ---');
    for (const page of pages) {
        try {
            const res = await testEndpoint(page);
            const passed = res.statusCode === 200 && res.length > 500;
            results.push({ test: `GET ${page}`, passed, detail: `Status ${res.statusCode}, ${res.length} bytes` });
            console.log(`[${passed ? 'PASS' : 'FAIL'}] GET ${page.padEnd(25)} -> ${res.statusCode} (${res.length} bytes)`);
        } catch (e) {
            results.push({ test: `GET ${page}`, passed: false, detail: e.message });
            console.log(`[FAIL] GET ${page} -> ERROR: ${e.message}`);
        }
    }

    console.log('\n--- 2. Testing Brand Identity Assets ---');
    const assets = [
        '/images/rentique-logo.jpg',
        '/css/core/common.css',
        '/css/catalog/index.css',
        '/js/core/common.js',
        '/js/home/index.js',
        '/js/home/home-search-and-nav.js',
        '/js/catalog/rentflow-catalog.js'
    ];
    for (const asset of assets) {
        try {
            const res = await testEndpoint(asset);
            const minBytes = asset === '/js/home/index.js' ? 100 : 1000;
            const passed = res.statusCode === 200 && res.length > minBytes;
            results.push({ test: `Asset ${asset}`, passed, detail: `Status ${res.statusCode}, ${res.length} bytes` });
            console.log(`[${passed ? 'PASS' : 'FAIL'}] GET ${asset.padEnd(28)} -> ${res.statusCode} (${res.length} bytes)`);
        } catch (e) {
            results.push({ test: `Asset ${asset}`, passed: false, detail: e.message });
            console.log(`[FAIL] GET ${asset} -> ERROR: ${e.message}`);
        }
    }

    console.log('\n--- 3. Testing Backend APIs ---');
    try {
        const health = await testEndpoint('/api/health');
        const hJson = JSON.parse(health.body);
        const passed = health.statusCode === 200 && (hJson.status === 'online' || hJson.status === 'HEALTHY');
        results.push({ test: 'API /api/health', passed, detail: `Status ${health.statusCode} (${hJson.status})` });
        console.log(`[${passed ? 'PASS' : 'FAIL'}] GET /api/health -> ${health.statusCode} (${hJson.status})`);
    } catch (e) {
        results.push({ test: 'API /api/health', passed: false, detail: e.message });
    }

    try {
        const otpReq = await testEndpoint('/api/auth/send-otp', 'POST', { identifier: 'concierge@rentique.com' });
        const otpJson = JSON.parse(otpReq.body);
        const otpSent = otpReq.statusCode === 200 && Boolean(otpJson.otpPreview);
        console.log(`[${otpSent ? 'PASS' : 'FAIL'}] POST /api/auth/send-otp -> ${otpReq.statusCode} (Dev OTP: ${otpJson.otpPreview})`);

        if (otpJson.otpPreview) {
            const verifyReq = await testEndpoint('/api/auth/verify-otp', 'POST', {
                identifier: 'concierge@rentique.com',
                otp: otpJson.otpPreview
            });
            const vJson = JSON.parse(verifyReq.body);
            const passed = verifyReq.statusCode === 200 && Boolean(vJson.token);
            results.push({ test: 'Auth OTP & JWT Token Flow', passed, detail: `JWT issued: ${vJson.token ? 'YES' : 'NO'}` });
            console.log(`[${passed ? 'PASS' : 'FAIL'}] POST /api/auth/verify-otp -> ${verifyReq.statusCode} (JWT issued: ${Boolean(vJson.token)}, User: ${vJson.user?.email || 'authenticated'})`);
        }
    } catch (e) {
        results.push({ test: 'Auth OTP Flow', passed: false, detail: e.message });
    }

    try {
        const demandPost = await testEndpoint('/api/demand-radar/unmet', 'POST', {
            productType: 'Hasselblad Medium Format Camera',
            location: 'Solapur',
            startDate: '2026-11-20',
            endDate: '2026-11-24',
            notes: 'Need for pre-wedding editorial photoshoot'
        });
        const dpJson = JSON.parse(demandPost.body);
        console.log(`[${demandPost.statusCode === 200 ? 'PASS' : 'FAIL'}] POST /api/demand-radar/unmet -> ${demandPost.statusCode} (Saved request)`);

        const demandGet = await testEndpoint('/api/demand-radar/unmet');
        const dgJson = JSON.parse(demandGet.body);
        const passed = demandGet.statusCode === 200 && Array.isArray(dgJson.requests);
        results.push({ test: 'AI Demand Radar Persistence', passed, detail: `Count: ${dgJson.count}` });
        console.log(`[${passed ? 'PASS' : 'FAIL'}] GET /api/demand-radar/unmet -> ${demandGet.statusCode} (Recorded: ${dgJson.count} unmet requests)`);
    } catch (e) {
        results.push({ test: 'Demand Radar API', passed: false, detail: e.message });
    }

    try {
        const pricingRes = await testEndpoint('/api/pricing/calculate', 'POST', {
            durationDays: 5,
            customerSegment: 'VIP',
            selectedAccessories: []
        });
        const prJson = JSON.parse(pricingRes.body);
        const passed = pricingRes.statusCode === 200 && prJson.success && Boolean(prJson.breakdown);
        const grossVal = prJson.breakdown?.grossRental ?? prJson.calculation?.rawBaseTotal;
        const depositVal = prJson.breakdown?.securityDeposit ?? prJson.calculation?.securityDeposit;
        results.push({ test: 'Multi-tier Pricing Engine', passed, detail: `Gross: ₹${grossVal}, Deposit: ₹${depositVal}` });
        console.log(`[${passed ? 'PASS' : 'FAIL'}] POST /api/pricing/calculate -> ${pricingRes.statusCode} (Gross: ₹${grossVal}, Deposit: ₹${depositVal})`);
    } catch (e) {
        results.push({ test: 'Pricing Engine API', passed: false, detail: e.message });
    }

    console.log('\n====================================================');
    const totalPassed = results.filter(r => r.passed).length;
    console.log(`SUMMARY: ${totalPassed} / ${results.length} TESTS PASSED (${((totalPassed / results.length) * 100).toFixed(1)}%)`);
    console.log('====================================================\n');
}

runAllTests();
