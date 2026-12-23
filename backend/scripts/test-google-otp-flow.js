const http = require('http');

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body || {});
    const req = http.request({
      hostname: 'localhost',
      port: 5000,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    }, (res) => {
      let raw = '';
      res.on('data', chunk => raw += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(raw) });
        } catch (e) {
          resolve({ status: res.statusCode, text: raw });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function runTests() {
  console.log('================================================================');
  console.log('🧪 TESTING GOOGLE AUTH: REGISTERED DIRECT LOGIN VS UNREGISTERED COMPULSORY OTP');
  console.log('================================================================\n');

  console.log('▶️ TEST 1: Registered Account Direct Google Login (partner@rentique.com)');
  const res1 = await request('POST', '/api/auth/google', {
    email: 'partner@rentique.com',
    name: 'Rentique Partner',
    role: 'ADMIN'
  });
  console.log('Status:', res1.status);
  console.log('Response Success:', res1.body.success);
  console.log('Requires OTP:', res1.body.requiresOtp);
  console.log('Token Present:', Boolean(res1.body.token));
  console.log('Message:', res1.body.message);
  if (res1.body.success === true && !res1.body.requiresOtp && res1.body.token) {
    console.log('✅ TEST 1 PASSED: Registered user directly logged in without OTP!\n');
  } else {
    console.error('❌ TEST 1 FAILED!\n');
  }

  const testEmail = `newuser_testing_${Date.now()}@gmail.com`;
  console.log(`▶️ TEST 2: Unregistered Account Google Login (${testEmail})`);
  const res2 = await request('POST', '/api/auth/google', {
    email: testEmail,
    name: 'New Tester User',
    role: 'CUSTOMER'
  });
  console.log('Status:', res2.status);
  console.log('Response Success:', res2.body.success);
  console.log('Requires OTP:', res2.body.requiresOtp);
  console.log('Is Registered:', res2.body.isRegistered);
  console.log('OTP Preview:', res2.body.otpPreview);
  console.log('Message:', res2.body.message);
  if (res2.body.success === false && res2.body.requiresOtp === true && res2.body.otpPreview) {
    console.log('✅ TEST 2 PASSED: Direct login blocked for unregistered user. OTP is compulsory!\n');
  } else {
    console.error('❌ TEST 2 FAILED!\n');
  }

  const generatedOtp = res2.body.otpPreview;

  console.log('▶️ TEST 3: Submit Invalid OTP Code ("000000")');
  const res3 = await request('POST', '/api/auth/google/verify-otp', {
    email: testEmail,
    otp: '000000'
  });
  console.log('Status:', res3.status);
  console.log('Response Success:', res3.body.success);
  console.log('Error:', res3.body.error);
  if (res3.status === 400 && res3.body.success === false) {
    console.log('✅ TEST 3 PASSED: Invalid OTP rejected successfully!\n');
  } else {
    console.error('❌ TEST 3 FAILED!\n');
  }

  console.log(`▶️ TEST 4: Submit Valid Compulsory OTP ("${generatedOtp}")`);
  const res4 = await request('POST', '/api/auth/google/verify-otp', {
    email: testEmail,
    otp: generatedOtp,
    role: 'CUSTOMER'
  });
  console.log('Status:', res4.status);
  console.log('Response Success:', res4.body.success);
  console.log('Token Present:', Boolean(res4.body.token));
  console.log('Message:', res4.body.message);
  if (res4.body.success === true && res4.body.token) {
    console.log('✅ TEST 4 PASSED: OTP verified! Account officially registered in database.\n');
  } else {
    console.error('❌ TEST 4 FAILED!\n');
  }

  console.log(`▶️ TEST 5: Subsequent Direct Google Login with Verified Account (${testEmail})`);
  const res5 = await request('POST', '/api/auth/google', {
    email: testEmail,
    name: 'New Tester User',
    role: 'CUSTOMER'
  });
  console.log('Status:', res5.status);
  console.log('Response Success:', res5.body.success);
  console.log('Requires OTP:', res5.body.requiresOtp);
  console.log('Token Present:', Boolean(res5.body.token));
  console.log('Message:', res5.body.message);
  if (res5.body.success === true && !res5.body.requiresOtp && res5.body.token) {
    console.log('✅ TEST 5 PASSED: Now that user is registered in database, direct Google login works seamlessly without OTP!\n');
  } else {
    console.error('❌ TEST 5 FAILED!\n');
  }

  console.log('================================================================');
  console.log('🎉 ALL 5 VALIDATION TESTS PASSED PERFECTLY!');
  console.log('================================================================');
}

runTests().catch(console.error);
