let selectedRole = 'renter';
        let selectedOwnerMode = 'owner';
        let googleClientId = '';

        function togglePasswordVisibility(inputId, btn) {
            const input = document.getElementById(inputId);
            if (!input) return;
            const isPassword = input.type === 'password';
            input.type = isPassword ? 'text' : 'password';

            if (isPassword) {
                btn.title = "Hide password";
                btn.setAttribute('aria-label', "Hide password");
                btn.innerHTML = `
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                        <line x1="1" y1="1" x2="23" y2="23"/>
                    </svg>
                `;
            } else {
                btn.title = "Show password";
                btn.setAttribute('aria-label', "Show password");
                btn.innerHTML = `
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                        <circle cx="12" cy="12" r="3"/>
                    </svg>
                `;
            }
        }

        function applyOwnerModeUi() {
            const title = document.getElementById('page-auth-title');
            const subtitle = document.getElementById('page-auth-subtitle');
            const googleBtnLabel = document.getElementById('google-btn-label');

            if (selectedOwnerMode === 'staff') {
                if (title) title.innerText = 'Staff & Depot Console';
                if (subtitle) subtitle.innerText = 'Log in to manage pickups, inspect returns, and oversee fleet dispatch.';
                if (googleBtnLabel) googleBtnLabel.innerText = 'Continue as Staff with Google';
            } else if (selectedOwnerMode === 'storefront') {
                if (title) title.innerText = 'Owner Storefront Access';
                if (subtitle) subtitle.innerText = 'Log in with your partner account and open the live rental storefront.';
                if (googleBtnLabel) googleBtnLabel.innerText = 'Continue to Storefront with Google';
            } else {
                if (title) title.innerText = 'Partner & Owner Portal';
                if (subtitle) subtitle.innerText = 'Log in to manage listed fleet, verify returns, and inspect payout ledger.';
                if (googleBtnLabel) googleBtnLabel.innerText = 'Continue as Owner with Google';
            }
        }

        function selectOwnerMode(mode) {
            selectedOwnerMode = (mode === 'staff' || mode === 'storefront') ? mode : 'owner';
            try { localStorage.setItem('rentique_owner_mode', selectedOwnerMode); } catch (_) {}

            ['owner', 'staff', 'storefront'].forEach(key => {
                const btn = document.getElementById(`owner-mode-${key}`);
                if (btn) btn.classList.toggle('active', key === selectedOwnerMode);
            });

            if (selectedRole === 'owner') {
                applyOwnerModeUi();
            }
        }

        function resolveClientUserRole(userObj) {
            const backendRole = String(userObj?.role || '').toUpperCase();
            if (backendRole === 'ADMIN') return 'admin';
            if (backendRole === 'STAFF') return 'staff';
            if (backendRole === 'OWNER' || backendRole === 'SELLER') return 'owner';
            return (selectedRole === 'owner') ? 'seller' : 'user';
        }

        function resolvePostLoginTarget(redirectTarget, userRole) {
            if (redirectTarget) return redirectTarget;
            if (selectedRole === 'owner' || userRole === 'owner' || userRole === 'staff' || userRole === 'admin') {
                if (selectedOwnerMode === 'staff') return 'admin.html';
                if (selectedOwnerMode === 'storefront') return 'products.html';
                return (userRole === 'admin' || userRole === 'staff') ? 'admin.html' : 'dashboard.html';
            }
            return 'products.html';
        }

        function selectRole(role) {
            selectedRole = role;
            const btnRenter = document.getElementById('pill-renter');
            const btnOwner = document.getElementById('pill-owner');
            const ownerSwitch = document.getElementById('owner-access-switch');
            const title = document.getElementById('page-auth-title');
            const subtitle = document.getElementById('page-auth-subtitle');
            const googleBtnLabel = document.getElementById('google-btn-label');

            if (role === 'owner') {
                btnOwner.classList.add('active');
                btnRenter.classList.remove('active');
                if (ownerSwitch) ownerSwitch.style.display = 'block';
                applyOwnerModeUi();
            } else {
                btnRenter.classList.add('active');
                btnOwner.classList.remove('active');
                if (ownerSwitch) ownerSwitch.style.display = 'none';
                title.innerText = 'Log in to Rentique';
                subtitle.innerText = 'Enter your email and password to manage bookings and equipment.';
                if (googleBtnLabel) googleBtnLabel.innerText = 'Continue with Google';
            }
        }

        function hideAlerts() {
            document.getElementById('auth-error-banner').style.display = 'none';
            document.getElementById('auth-success-banner').style.display = 'none';
        }

        function showError(msg) {
            const el = document.getElementById('auth-error-banner');
            el.innerText = msg;
            el.style.display = 'block';
            document.getElementById('auth-success-banner').style.display = 'none';
        }

        function showSuccess(msg) {
            const el = document.getElementById('auth-success-banner');
            el.innerText = msg;
            el.style.display = 'block';
            document.getElementById('auth-error-banner').style.display = 'none';
        }

        function getSafeRedirectTarget() {
            try {
                const raw = new URLSearchParams(window.location.search).get('redirect');
                if (!raw || typeof raw !== 'string') return '';
                const t = raw.trim();
                if (!t || /[\r\n\0]/.test(t)) return '';
                if (/^(https?:|javascript:|data:|vbscript:|\/\/|\\\\)/i.test(t) || t.includes('://')) return '';
                if (t.toLowerCase().includes('login') || t.toLowerCase().includes('signup')) return '';
                if (/^(\/[a-zA-Z0-9_/?=&.%#-]*|[a-zA-Z0-9_-]+\.html([?#][a-zA-Z0-9_=&.%#/-]*)?)$/.test(t)) {
                    return t;
                }
            } catch (_) {}
            return '';
        }

        function switchToOtpTab() {
            const authOverlay = document.getElementById('auth-overlay');
            if (authOverlay) {
                const idInput = document.getElementById('auth-identifier');
                const emailVal = document.getElementById('login-email').value.trim();
                if (idInput && emailVal) idInput.value = emailVal;
                authOverlay.classList.add('active');
            } else {
                alert("Please enter your registered email and click 'Log in' or use password verification.");
            }
        }

        async function initGoogleIdentity() {
            function renderGoogleButton(clientId) {
                if (!clientId) return;
                if (window.google && google.accounts && google.accounts.id) {
                    google.accounts.id.initialize({
                        client_id: clientId,
                        callback: handleGoogleCredentialResponse,
                        auto_select: false,
                        cancel_on_tap_outside: true
                    });

                    const officialWrap = document.getElementById('g_id_signin_direct');
                    const fallbackBtn = document.getElementById('btn-google-login');
                    if (officialWrap) {
                        try {
                            google.accounts.id.renderButton(officialWrap, {
                                type: 'standard',
                                theme: 'outline',
                                size: 'large',
                                text: 'continue_with',
                                shape: 'pill',
                                width: 380,
                                logo_alignment: 'left'
                            });

                            if (officialWrap.childNodes.length > 0 && fallbackBtn) {
                                fallbackBtn.style.display = 'none';
                            }
                        } catch (renderErr) {
                            console.warn('Google button render fallback to custom:', renderErr);
                        }
                    }

                    google.accounts.id.prompt();
                }
            }

            if (window.google && google.accounts && google.accounts.id) {
                renderGoogleButton(googleClientId);
            } else {
                window.addEventListener('load', () => {
                    setTimeout(() => renderGoogleButton(googleClientId), 250);
                });
            }

            try {
                const res = await fetch('/api/auth/google/config');
                if (res.ok) {
                    const data = await res.json();
                    if (data.success && data.clientId) {
                        googleClientId = data.clientId;
                        renderGoogleButton(googleClientId);
                    }
                }
            } catch (err) {
                console.warn('Google configuration fetch deferred:', err.message);
            }
        }

        async function handleGoogleCredentialResponse(response) {
            if (!response || !response.credential) return;
            await executeGoogleLogin({ credential: response.credential });
        }

        async function triggerDirectGoogleLogin() {
            hideAlerts();
            if (googleClientId && window.google && google.accounts && google.accounts.id) {
                google.accounts.id.prompt((notification) => {
                    if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
                        const modal = document.getElementById('google-direct-modal');
                        if (modal) modal.classList.add('active');
                    }
                });
                return;
            }

            const modal = document.getElementById('google-direct-modal');
            if (modal) {
                modal.classList.add('active');
                const inp = document.getElementById('custom-google-email');
                if (inp) setTimeout(() => inp.focus(), 250);
            }
        }

        let activeGoogleEmail = '';
        let activeGoogleName = '';

        function showGoogleModalError(msg) {
            const errEl = document.getElementById('google-modal-error');
            const succEl = document.getElementById('google-modal-success');
            if (succEl) succEl.style.display = 'none';
            if (errEl) {
                errEl.innerText = msg;
                errEl.style.display = 'block';
            }
        }

        function showGoogleModalSuccess(msg) {
            const errEl = document.getElementById('google-modal-error');
            const succEl = document.getElementById('google-modal-success');
            if (errEl) errEl.style.display = 'none';
            if (succEl) {
                succEl.innerText = msg;
                succEl.style.display = 'block';
            }
        }

        function hideGoogleModalAlerts() {
            const errEl = document.getElementById('google-modal-error');
            const succEl = document.getElementById('google-modal-success');
            if (errEl) errEl.style.display = 'none';
            if (succEl) succEl.style.display = 'none';
        }

        function backToGoogleEmailStep() {
            hideGoogleModalAlerts();
            const stepOtp = document.getElementById('google-step-otp');
            const stepEmail = document.getElementById('google-step-email');
            const heading = document.getElementById('google-modal-heading');
            const subtitle = document.getElementById('google-modal-subtitle');
            if (stepOtp) stepOtp.style.display = 'none';
            if (stepEmail) stepEmail.style.display = 'block';
            if (heading) heading.innerText = 'Sign in with Google';
            if (subtitle) subtitle.innerText = "Use your browser's Google account to continue to Rentique";
            const inp = document.getElementById('custom-google-email');
            if (inp) {
                setTimeout(() => {
                    inp.focus();
                    inp.select();
                }, 100);
            }
        }

        function closeGoogleDirectModal(e) {
            if (!e || e.target.id === 'google-direct-modal' || !e.target) {
                const modal = document.getElementById('google-direct-modal');
                if (modal) {
                    modal.classList.remove('active');
                    setTimeout(backToGoogleEmailStep, 300);
                }
            }
        }

        async function submitCustomGoogleAccount() {
            hideGoogleModalAlerts();
            const input = document.getElementById('custom-google-email');
            const email = (input ? input.value : '').trim().toLowerCase();
            if (!email || !email.includes('@')) {
                showGoogleModalError('Please enter a valid Google email address.');
                return;
            }

            activeGoogleEmail = email;
            activeGoogleName = email.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

            const submitBtn = document.getElementById('btn-submit-google-direct');
            const origText = submitBtn ? submitBtn.innerText : 'Continue →';
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerText = 'Sending OTP...';
            }

            try {
                const roleToSend = (selectedRole === 'owner') ? 'SELLER' : 'CUSTOMER';

                const res = await fetch('/api/auth/google', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email: activeGoogleEmail,
                        name: activeGoogleName,
                        role: roleToSend
                    })
                });

                const data = await res.json();
                if (!res.ok || !data.success) {
                    showGoogleModalError(data.message || 'Failed to dispatch verification code to Gmail.');
                    return;
                }

                document.getElementById('google-step-email').style.display = 'none';
                document.getElementById('google-step-otp').style.display = 'block';
                document.getElementById('google-otp-target-email').innerText = activeGoogleEmail;
                document.getElementById('google-modal-heading').innerText = 'Verify Your Gmail';
                document.getElementById('google-modal-subtitle').innerText = 'Enter the 6-digit verification code sent to your inbox';
                showGoogleModalSuccess(`A 6-digit verification code was sent to ${activeGoogleEmail}.`);

                const otpInp = document.getElementById('google-otp-input');
                if (otpInp) {
                    otpInp.value = '';
                    setTimeout(() => otpInp.focus(), 250);
                }

            } catch (err) {
                showGoogleModalError('Unable to connect to authentication server. Please try again.');
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerText = origText;
                }
            }
        }

        async function verifyGoogleAccountOtp() {
            hideGoogleModalAlerts();
            const otpInp = document.getElementById('google-otp-input');
            const otpVal = (otpInp ? otpInp.value : '').trim().replace(/\D/g, '');
            if (!otpVal || otpVal.length !== 6) {
                showGoogleModalError('Please enter the complete 6-digit OTP code.');
                return;
            }

            const verifyBtn = document.getElementById('btn-verify-google-otp');
            const origText = verifyBtn ? verifyBtn.innerText : 'Verify & Continue →';
            if (verifyBtn) {
                verifyBtn.disabled = true;
                verifyBtn.innerText = 'Verifying OTP...';
            }

            try {
                const roleToSend = (selectedRole === 'owner') ? 'SELLER' : 'CUSTOMER';
                const res = await fetch('/api/auth/google', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email: activeGoogleEmail,
                        name: activeGoogleName,
                        role: roleToSend,
                        otp: otpVal
                    })
                });

                const data = await res.json();
                if (!res.ok || !data.success) {
                    showGoogleModalError(data.message || 'The 6-digit OTP is incorrect or expired. Please check your Gmail.');
                    return;
                }

                showGoogleModalSuccess(`✓ OTP Verified! Welcome, ${data.user?.name || 'User'}.`);

                if (data.token) {
                    localStorage.setItem('rentique_token', data.token);
                    localStorage.setItem('rentflow_token', data.token);
                }
                const userObj = data.user || {};
                const userEmail = userObj.email || activeGoogleEmail;
                const userName = userObj.name || activeGoogleName;
                const userRole = resolveClientUserRole(userObj);

                localStorage.setItem('rentique_google_email', userEmail);
                localStorage.setItem('rentique_user', userEmail);
                localStorage.setItem('rentique_user_name', userName);
                localStorage.setItem('rentique_role', userRole);
                localStorage.setItem('rentflow_user', userEmail);
                localStorage.setItem('rentflow_role', userRole);
                if (data.user && data.user.picture) {
                    localStorage.setItem('rentique_avatar', data.user.picture);
                }

                setTimeout(() => {
                    closeGoogleDirectModal();
                    const redirectTarget = getSafeRedirectTarget();
                    window.location.href = resolvePostLoginTarget(redirectTarget, userRole);
                }, 600);

            } catch (err) {
                showGoogleModalError('Connection error during OTP verification. Please retry.');
            } finally {
                if (verifyBtn) {
                    verifyBtn.disabled = false;
                    verifyBtn.innerText = origText;
                }
            }
        }

        async function resendGoogleAccountOtp() {
            if (!activeGoogleEmail) return;
            const resendBtn = document.getElementById('btn-resend-google-otp');
            if (resendBtn) resendBtn.innerText = 'Sending...';

            try {
                const res = await fetch('/api/auth/send-otp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ identifier: activeGoogleEmail })
                });
                const data = await res.json();
                if (data.success) {
                    showGoogleModalSuccess(`A fresh 6-digit OTP code has been sent to ${activeGoogleEmail}.`);
                } else {
                    showGoogleModalError(data.message || 'Could not resend OTP code.');
                }
            } catch (e) {
                showGoogleModalError('Network error resending code.');
            } finally {
                if (resendBtn) resendBtn.innerText = 'Resend OTP';
            }
        }

        async function executeGoogleLogin(authPayload) {
            hideAlerts();
            const googleBtn = document.getElementById('btn-google-login');
            const googleLabel = document.getElementById('google-btn-label');
            const originalText = googleLabel ? googleLabel.innerText : 'Continue with Google';

            if (googleBtn) googleBtn.disabled = true;
            if (googleLabel) googleLabel.innerText = 'Connecting to Google...';

            try {
                const roleToSend = (selectedRole === 'owner') ? 'SELLER' : 'CUSTOMER';
                const bodyData = {
                    ...authPayload,
                    role: roleToSend
                };

                const res = await fetch('/api/auth/google', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(bodyData)
                });

                const data = await res.json();

                if (!res.ok || !data.success) {
                    showError(data.message || 'Google authentication failed. Please try again.');
                    if (googleBtn) googleBtn.disabled = false;
                    if (googleLabel) googleLabel.innerText = originalText;
                    return;
                }

                if (data.requireOtp || !data.token) {
                    activeGoogleEmail = data.email || data.identifier || authPayload.email || '';
                    activeGoogleName = authPayload.name || (activeGoogleEmail ? activeGoogleEmail.split('@')[0] : 'Google User');
                    const modal = document.getElementById('google-direct-modal');
                    const stepEmail = document.getElementById('google-step-email');
                    const stepOtp = document.getElementById('google-step-otp');
                    const targetEl = document.getElementById('google-otp-target-email');
                    const headingEl = document.getElementById('google-modal-heading');
                    const subtitleEl = document.getElementById('google-modal-subtitle');
                    if (stepEmail) stepEmail.style.display = 'none';
                    if (stepOtp) stepOtp.style.display = 'block';
                    if (targetEl) targetEl.innerText = activeGoogleEmail;
                    if (headingEl) headingEl.innerText = 'Verify Your Gmail';
                    if (subtitleEl) subtitleEl.innerText = 'Enter the 6-digit verification code sent to your inbox';
                    if (modal) modal.classList.add('active');
                    showGoogleModalSuccess(data.message || `A 6-digit verification code was sent to ${activeGoogleEmail}.`);
                    if (googleBtn) googleBtn.disabled = false;
                    if (googleLabel) googleLabel.innerText = originalText;
                    const otpInp = document.getElementById('google-otp-input');
                    if (otpInp) {
                        otpInp.value = '';
                        setTimeout(() => otpInp.focus(), 250);
                    }
                    return;
                }

                showSuccess(`✓ Google login successful! Welcome, ${data.user?.name || 'User'}.`);

                if (data.token) {
                    localStorage.setItem('rentique_token', data.token);
                    localStorage.setItem('rentflow_token', data.token);
                }
                const userObj = data.user || {};
                const userEmail = userObj.email || (authPayload.email || 'google.user@gmail.com');
                const userName = userObj.name || (authPayload.name || userEmail.split('@')[0]);
                const userRole = resolveClientUserRole(userObj);

                localStorage.setItem('rentique_google_email', userEmail);
                localStorage.setItem('rentique_user', userEmail);
                localStorage.setItem('rentique_user_name', userName);
                localStorage.setItem('rentique_role', userRole);
                localStorage.setItem('rentflow_user', userEmail);
                localStorage.setItem('rentflow_role', userRole);
                if (data.user && data.user.picture) {
                    localStorage.setItem('rentique_avatar', data.user.picture);
                }

                const redirectTarget = getSafeRedirectTarget();

                setTimeout(() => {
                    window.location.href = resolvePostLoginTarget(redirectTarget, userRole);
                }, 600);

            } catch (err) {
                showError('Unable to connect to Google authentication service. Ensure the server is online.');
                if (googleBtn) googleBtn.disabled = false;
                if (googleLabel) googleLabel.innerText = originalText;
            }
        }

        async function handlePasswordLogin() {
            hideAlerts();
            const email = document.getElementById('login-email').value.trim();
            const password = document.getElementById('login-password').value;
            const submitBtn = document.getElementById('btn-login-submit');

            if (!email || !password) {
                return showError("Please enter both email and password.");
            }

            submitBtn.disabled = true;
            submitBtn.innerText = "Authenticating...";

            try {
                const res = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });

                const data = await res.json();

                if (!res.ok || !data.success) {
                    showError(data.message || "Invalid credentials. Please verify your email and password.");
                    submitBtn.disabled = false;
                    submitBtn.innerText = "Log in →";
                    return;
                }

                showSuccess("Login successful! Redirecting to your workspace...");

                if (data.token) {
                    localStorage.setItem('rentique_token', data.token);
                    localStorage.setItem('rentflow_token', data.token);
                }
                const userObj = data.user || {};
                const userEmail = userObj.email || email;
                const userName = userObj.name || userEmail.split('@')[0];
                const userRole = resolveClientUserRole(userObj);

                localStorage.setItem('rentique_user', userEmail);
                localStorage.setItem('rentique_user_name', userName);
                localStorage.setItem('rentique_role', userRole);
                localStorage.setItem('rentflow_user', userEmail);
                localStorage.setItem('rentflow_role', userRole);

                const redirectTarget = getSafeRedirectTarget();

                setTimeout(() => {
                    window.location.href = resolvePostLoginTarget(redirectTarget, userRole);
                }, 800);

            } catch (err) {
                showError("Unable to connect to authentication server. Please ensure the backend is running.");
                submitBtn.disabled = false;
                submitBtn.innerText = "Log in →";
            }
        }

        window.addEventListener('DOMContentLoaded', () => {
            const urlParams = new URLSearchParams(window.location.search);
            const roleParam = (urlParams.get('role') || '').toLowerCase();
            const modeParam = (urlParams.get('mode') || urlParams.get('portal') || '').toLowerCase();
            if (modeParam === 'staff' || modeParam === 'storefront' || modeParam === 'owner') {
                selectOwnerMode(modeParam);
            }
            if (roleParam === 'owner' || roleParam === 'seller' || roleParam === 'staff' || modeParam === 'staff' || modeParam === 'storefront') {
                selectRole('owner');
            }

            initGoogleIdentity();

            const customInp = document.getElementById('custom-google-email');
            if (customInp) {
                customInp.addEventListener('change', () => {
                    const val = customInp.value.trim();
                    if (val && val.includes('@')) {
                        submitCustomGoogleAccount();
                    }
                });
            }
        });

        function openForgotPasswordModal() {
            const modal = document.getElementById('forgot-password-modal');
            const loginEmail = (document.getElementById('login-email')?.value || '').trim();
            const fpInp = document.getElementById('fp-identifier');
            if (fpInp && loginEmail) fpInp.value = loginEmail;
            document.getElementById('fp-step-1').style.display = 'block';
            document.getElementById('fp-step-2').style.display = 'none';
            document.getElementById('fp-error').style.display = 'none';
            document.getElementById('fp-success').style.display = 'none';
            if (modal) modal.classList.add('active');
        }

        function closeForgotPasswordModal(e) {
            if (!e || e.target.id === 'forgot-password-modal' || !e.target) {
                const modal = document.getElementById('forgot-password-modal');
                if (modal) modal.classList.remove('active');
            }
        }

        async function sendForgotPasswordOtp() {
            const idVal = (document.getElementById('fp-identifier')?.value || '').trim();
            const errEl = document.getElementById('fp-error');
            const okEl = document.getElementById('fp-success');
            const btn = document.getElementById('fp-send-btn');
            errEl.style.display = 'none';
            okEl.style.display = 'none';
            if (!idVal || !idVal.includes('@')) {
                errEl.innerText = 'Please enter your registered email address.';
                errEl.style.display = 'block';
                return;
            }
            btn.disabled = true;
            btn.innerText = 'Sending OTP...';
            try {
                const res = await fetch('/api/auth/forgot-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ identifier: idVal })
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    errEl.innerText = data.message || 'Could not send reset code.';
                    errEl.style.display = 'block';
                } else {
                    document.getElementById('fp-step-1').style.display = 'none';
                    document.getElementById('fp-step-2').style.display = 'block';
                    okEl.innerText = data.message || `6-digit reset OTP sent to ${idVal}.`;
                    okEl.style.display = 'block';
                }
            } catch (e) {
                errEl.innerText = 'Network error sending reset OTP.';
                errEl.style.display = 'block';
            } finally {
                btn.disabled = false;
                btn.innerText = 'Send Reset OTP →';
            }
        }

        async function submitResetPassword() {
            const idVal = (document.getElementById('fp-identifier')?.value || '').trim();
            const otpVal = (document.getElementById('fp-otp')?.value || '').trim().replace(/\D/g, '');
            const newPassword = document.getElementById('fp-new-password')?.value || '';
            const errEl = document.getElementById('fp-error');
            const okEl = document.getElementById('fp-success');
            const btn = document.getElementById('fp-reset-btn');
            errEl.style.display = 'none';
            okEl.style.display = 'none';
            if (otpVal.length !== 6 || newPassword.length < 6) {
                errEl.innerText = 'Enter the 6-digit OTP and a new password (min 6 characters).';
                errEl.style.display = 'block';
                return;
            }
            btn.disabled = true;
            btn.innerText = 'Updating Password...';
            try {
                const res = await fetch('/api/auth/reset-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ identifier: idVal, otp: otpVal, newPassword })
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    errEl.innerText = data.message || 'Password reset failed.';
                    errEl.style.display = 'block';
                } else {
                    okEl.innerText = data.message || 'Password updated! You can now log in.';
                    okEl.style.display = 'block';
                    setTimeout(() => closeForgotPasswordModal(), 1200);
                }
            } catch (e) {
                errEl.innerText = 'Network error resetting password.';
                errEl.style.display = 'block';
            } finally {
                btn.disabled = false;
                btn.innerText = 'Verify OTP & Update Password →';
            }
        }
