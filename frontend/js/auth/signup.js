let selectedRole = 'renter';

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

        function selectRole(role) {
            selectedRole = role;
            const btnRenter = document.getElementById('pill-renter');
            const btnOwner = document.getElementById('pill-owner');
            const title = document.getElementById('page-auth-title');
            const subtitle = document.getElementById('page-auth-subtitle');

            if (role === 'owner') {
                btnOwner.classList.add('active');
                btnRenter.classList.remove('active');
                title.innerText = 'Join as Equipment Owner';
                subtitle.innerText = 'List your idle cameras, glamping gear, and AV equipment with AI categorization.';
            } else {
                btnRenter.classList.add('active');
                btnOwner.classList.remove('active');
                title.innerText = 'Create an Account';
                subtitle.innerText = 'Join Rentique to access verified gear and list your premium equipment.';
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

        let isEmailVerified = false;
        let verifiedEmailAddress = '';
        let otpCooldownTimer = null;
        let otpCooldownRemaining = 0;

        function showSuccess(msg) {
            const el = document.getElementById('auth-success-banner');
            el.innerText = msg;
            el.style.display = 'block';
            document.getElementById('auth-error-banner').style.display = 'none';
        }

        async function sendEmailOtp(isAutoTrigger = false) {
            hideAlerts();
            const emailInput = document.getElementById('signup-email');
            const email = (emailInput.value || '').trim().toLowerCase();
            const sendBtn = document.getElementById('btn-send-email-otp');
            const drawer = document.getElementById('otp-verification-drawer');
            const notice = document.getElementById('otp-sent-notice');
            const feedback = document.getElementById('otp-drawer-feedback');

            if (!email || !email.includes('@') || !email.includes('.')) {
                showError("Please enter a valid Gmail / email address (e.g., yourname@gmail.com) first.");
                emailInput.focus();
                return false;
            }

            if (isEmailVerified && email === verifiedEmailAddress) {
                showSuccess(`Email ${email} is already verified with RENTIQUE!`);
                return true;
            }

            sendBtn.disabled = true;
            sendBtn.innerText = "Sending...";

            try {
                const res = await fetch('/api/auth/send-otp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ identifier: email })
                });
                const data = await res.json();

                if (!res.ok || !data.success) {
                    showError(data.message || "Failed to send verification code. Please check your email.");
                    sendBtn.disabled = false;
                    sendBtn.innerText = "Send OTP";
                    return false;
                }

                const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
                drawer.style.display = 'block';
                notice.innerHTML = `Code sent to <strong>${esc(email)}</strong> via Gmail SMTP`;
                feedback.style.display = 'none';

                showSuccess(`6-digit verification code sent to ${email}! Please check your Gmail inbox and spam folder.`);

                const otpInput = document.getElementById('signup-otp-input');
                if (otpInput) {
                    otpInput.value = '';
                    otpInput.focus();
                }

                startOtpCooldown(60);
                return true;
            } catch (err) {
                showError("Unable to reach authentication server. Please ensure the backend is running.");
                sendBtn.disabled = false;
                sendBtn.innerText = "Send OTP";
                return false;
            }
        }

        function startOtpCooldown(seconds) {
            if (otpCooldownTimer) clearInterval(otpCooldownTimer);
            otpCooldownRemaining = seconds;
            const sendBtn = document.getElementById('btn-send-email-otp');
            const countdownEl = document.getElementById('otp-countdown-text');

            sendBtn.disabled = true;
            sendBtn.innerText = `Resend (${otpCooldownRemaining}s)`;
            if (countdownEl) countdownEl.innerText = `Resend in ${otpCooldownRemaining}s`;

            otpCooldownTimer = setInterval(() => {
                otpCooldownRemaining--;
                if (otpCooldownRemaining <= 0) {
                    clearInterval(otpCooldownTimer);
                    sendBtn.disabled = false;
                    sendBtn.innerText = "Resend OTP";
                    if (countdownEl) countdownEl.innerText = "";
                } else {
                    sendBtn.innerText = `Resend (${otpCooldownRemaining}s)`;
                    if (countdownEl) countdownEl.innerText = `Resend in ${otpCooldownRemaining}s`;
                }
            }, 1000);
        }

        async function verifyEmailOtp() {
            hideAlerts();
            const emailInput = document.getElementById('signup-email');
            const email = (emailInput.value || '').trim().toLowerCase();
            const otpInput = document.getElementById('signup-otp-input');
            const otpVal = (otpInput.value || '').trim().replace(/\D/g, '');
            const verifyBtn = document.getElementById('btn-verify-otp');
            const feedback = document.getElementById('otp-drawer-feedback');
            const pill = document.getElementById('email-verified-pill');
            const lockIcon = document.getElementById('email-lock-icon');
            const sendBtn = document.getElementById('btn-send-email-otp');

            if (!otpVal || otpVal.length !== 6) {
                feedback.innerText = "Please enter the complete 6-digit numeric verification code.";
                feedback.style.color = "#ef4444";
                feedback.style.display = "block";
                otpInput.focus();
                return false;
            }

            verifyBtn.disabled = true;
            verifyBtn.innerText = "Verifying...";

            try {
                const res = await fetch('/api/auth/verify-otp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ identifier: email, otp: otpVal })
                });
                const data = await res.json();

                if (!res.ok || !data.success) {
                    feedback.innerText = data.message || "The verification code is incorrect or expired. Please check your latest email.";
                    feedback.style.color = "#ef4444";
                    feedback.style.display = "block";
                    verifyBtn.disabled = false;
                    verifyBtn.innerText = "Verify Code";
                    return false;
                }

                isEmailVerified = true;
                verifiedEmailAddress = email;

                emailInput.readOnly = true;
                emailInput.style.borderColor = "#10b981";
                emailInput.style.backgroundColor = "rgba(16, 185, 129, 0.05)";
                if (lockIcon) lockIcon.style.display = "block";
                if (pill) pill.style.display = "inline-flex";

                sendBtn.disabled = true;
                sendBtn.innerText = "✓ Verified";
                sendBtn.style.borderColor = "#10b981";
                sendBtn.style.color = "#10b981";

                feedback.innerHTML = `🎉 <strong>Email verified successfully!</strong> Complete your password to finalize your account.`;
                feedback.style.color = "#10b981";
                feedback.style.display = "block";

                verifyBtn.disabled = true;
                verifyBtn.innerText = "✓ Verified";

                showSuccess(`Email verified! Complete your password to finish creating your account.`);

                const pwdInput = document.getElementById('signup-password');
                if (pwdInput && !pwdInput.value) pwdInput.focus();

                return true;
            } catch (err) {
                feedback.innerText = "Verification request failed. Please check backend connection.";
                feedback.style.color = "#ef4444";
                feedback.style.display = "block";
                verifyBtn.disabled = false;
                verifyBtn.innerText = "Verify Code";
                return false;
            }
        }

        document.addEventListener('DOMContentLoaded', () => {
            const otpInput = document.getElementById('signup-otp-input');
            if (otpInput) {
                otpInput.addEventListener('input', (e) => {
                    const clean = e.target.value.replace(/\D/g, '');
                    e.target.value = clean;
                    if (clean.length === 6 && !isEmailVerified) {
                        verifyEmailOtp();
                    }
                });
            }

            const emailInput = document.getElementById('signup-email');
            if (emailInput) {
                emailInput.addEventListener('input', () => {
                    if (isEmailVerified && emailInput.value.trim().toLowerCase() !== verifiedEmailAddress) {
                        isEmailVerified = false;
                        verifiedEmailAddress = '';
                        document.getElementById('email-verified-pill').style.display = 'none';
                        document.getElementById('email-lock-icon').style.display = 'none';
                        const sendBtn = document.getElementById('btn-send-email-otp');
                        sendBtn.disabled = false;
                        sendBtn.innerText = 'Send OTP';
                        sendBtn.style.borderColor = 'var(--gold-500)';
                        sendBtn.style.color = 'var(--gold-600)';
                    }
                });

                emailInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        sendEmailOtp();
                    }
                });
            }
        });

        async function handlePasswordSignup() {
            hideAlerts();
            const name = document.getElementById('signup-name').value.trim();
            const email = document.getElementById('signup-email').value.trim().toLowerCase();
            const phone = document.getElementById('signup-phone').value.trim();
            const password = document.getElementById('signup-password').value;
            const confirmPassword = document.getElementById('signup-confirm-password').value;
            const otpInput = document.getElementById('signup-otp-input');
            const enteredOtp = otpInput ? otpInput.value.trim().replace(/\D/g, '') : '';
            const submitBtn = document.getElementById('btn-signup-submit');

            if (!name || !email || !password) {
                return showError("Please complete all required fields (Name, Email, Password).");
            }

            if (password !== confirmPassword) {
                return showError("Passwords do not match. Please verify both password fields.");
            }

            if (password.length < 6) {
                return showError("Password must be at least 6 characters long.");
            }

            if (!isEmailVerified || email !== verifiedEmailAddress) {
                if (enteredOtp && enteredOtp.length === 6) {
                    submitBtn.disabled = true;
                    submitBtn.innerText = "Verifying Code...";
                    const verified = await verifyEmailOtp();
                    if (!verified) {
                        submitBtn.disabled = false;
                        submitBtn.innerText = "Create Account →";
                        return;
                    }
                } else {
                    submitBtn.disabled = true;
                    submitBtn.innerText = "Sending Verification Code...";
                    const sent = await sendEmailOtp(true);
                    submitBtn.disabled = false;
                    submitBtn.innerText = "Verify Code & Create Account →";
                    showError(`A 6-digit verification code was just sent to ${email}. Please enter it in the box above to continue.`);
                    return;
                }
            }

            submitBtn.disabled = true;
            submitBtn.innerText = "Creating Account...";

            try {
                const res = await fetch('/api/auth/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        name,
                        email,
                        phone,
                        password,
                        role: selectedRole === 'owner' ? 'OWNER' : 'CUSTOMER',
                        otp: enteredOtp
                    })
                });

                const data = await res.json();

                if (!res.ok || !data.success) {
                    showError(data.message || "Failed to create account. Please check your details.");
                    submitBtn.disabled = false;
                    submitBtn.innerText = "Create Account →";
                    return;
                }

                showSuccess("Account created successfully! Preparing your workspace...");

                if (data.token) {
                    localStorage.setItem('rentique_token', data.token);
                    localStorage.setItem('rentflow_token', data.token);
                }
                const userObj = data.user || {};
                const userEmail = userObj.email || email;
                const userName = userObj.name || name;
                const userRole = selectedRole === 'owner' ? 'seller' : 'user';

                localStorage.setItem('rentique_user', userEmail);
                localStorage.setItem('rentique_user_name', userName);
                localStorage.setItem('rentique_role', userRole);
                localStorage.setItem('rentflow_user', userEmail);
                localStorage.setItem('rentflow_role', userRole);

                setTimeout(() => {
                    if (userRole === 'seller') {
                        window.location.href = 'list-item.html';
                    } else {
                        window.location.href = 'products.html';
                    }
                }, 900);

            } catch (err) {
                showError("Unable to connect to authentication server. Please ensure the backend is running.");
                submitBtn.disabled = false;
                submitBtn.innerText = "Create Account →";
            }
        }

        function openTermsModal(e) {
            if (e && e.preventDefault) e.preventDefault();
            const overlay = document.getElementById('terms-modal-overlay');
            if (overlay) {
                overlay.classList.add('active');
                document.body.style.overflow = 'hidden';
            }
        }

        function closeTermsModal() {
            const overlay = document.getElementById('terms-modal-overlay');
            if (overlay) {
                overlay.classList.remove('active');
                document.body.style.overflow = '';
            }
        }

        function acceptAndCloseTermsModal() {
            const chk = document.getElementById('terms-agree');
            if (chk) {
                chk.checked = true;
            }
            closeTermsModal();
        }

        function handleTermsOverlayClick(e) {
            if (e.target && e.target.id === 'terms-modal-overlay') {
                closeTermsModal();
            }
        }

        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const overlay = document.getElementById('terms-modal-overlay');
                if (overlay && overlay.classList.contains('active')) {
                    closeTermsModal();
                }
            }
        });

        let googleClientId = '';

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
                    const fallbackBtn = document.getElementById('btn-google-signup');
                    if (officialWrap) {
                        try {
                            google.accounts.id.renderButton(officialWrap, {
                                type: 'standard',
                                theme: 'outline',
                                size: 'large',
                                text: 'signup_with',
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
            if (heading) heading.innerText = 'Sign up with Google';
            if (subtitle) subtitle.innerText = "Use your browser's Google account to create your Rentique account";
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
                const userRole = (userObj.role === 'ADMIN') ? 'admin' : (selectedRole === 'owner' ? 'seller' : 'user');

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
                    if (userRole === 'seller') {
                        window.location.href = 'dashboard.html';
                    } else {
                        window.location.href = 'products.html';
                    }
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
            const googleBtn = document.getElementById('btn-google-signup');
            const googleLabel = document.getElementById('google-btn-label');
            const originalText = googleLabel ? googleLabel.innerText : 'Sign up with Google';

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
                    showError(data.message || 'Google registration failed. Please try again.');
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

                showSuccess(`✓ Google registration successful! Welcome, ${data.user?.name || 'User'}.`);

                if (data.token) {
                    localStorage.setItem('rentique_token', data.token);
                    localStorage.setItem('rentflow_token', data.token);
                }
                const userObj = data.user || {};
                const userEmail = userObj.email || (authPayload.email || 'google.user@gmail.com');
                const userName = userObj.name || (authPayload.name || userEmail.split('@')[0]);
                const userRole = (userObj.role === 'ADMIN') ? 'admin' : (selectedRole === 'owner' ? 'seller' : 'user');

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
                    if (userRole === 'seller') {
                        window.location.href = 'dashboard.html';
                    } else {
                        window.location.href = 'products.html';
                    }
                }, 600);

            } catch (err) {
                showError('Unable to connect to Google authentication service. Ensure the backend server is running.');
                if (googleBtn) googleBtn.disabled = false;
                if (googleLabel) googleLabel.innerText = originalText;
            }
        }

        window.addEventListener('DOMContentLoaded', () => {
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
