document.addEventListener('DOMContentLoaded', () => {
    if (window.RentiqueScriptInitialized) return;
    window.RentiqueScriptInitialized = true;

    const modalHTML = `
        <div id="auth-overlay" class="modal-overlay">
            <div class="auth-modal" style="text-align: center;">
                <div style="display: flex; justify-content: center; align-items: center; margin-bottom: 12px;">
                    <img src="/images/rentique-logo.jpg" alt="Rentique" class="brand-logo-img" style="height: 52px; width: auto; border-radius: 10px; border: 1.5px solid var(--gold-500, #d4af37); background: #ffffff; padding: 3px; box-shadow: 0 2px 12px rgba(212, 175, 55, 0.22);">
                </div>
                <div class="brand-tagline" style="font-size: 0.68rem; letter-spacing: 0.18em; color: var(--gold-600); margin-bottom: 16px;">THE CURATED SHARING NETWORK</div>

                <div class="role-toggle-container">
                    <div class="role-toggle-slider" id="role-slider"></div>
                    <button type="button" class="role-btn active" id="btn-user">Renter</button>
                    <button type="button" class="role-btn" id="btn-seller">Owner / Partner</button>
                </div>

                <div id="modal-owner-access-switch" style="display: none; margin: -6px 0 14px; padding: 8px; border-radius: 12px; border: 1px solid rgba(197, 161, 90, 0.28); background: rgba(212, 175, 55, 0.06);">
                    <div style="font-size: 0.66rem; font-weight: 800; letter-spacing: 0.08em; color: var(--gold-600); margin-bottom: 6px; text-transform: uppercase;">Owner Destination</div>
                    <div style="display: flex; gap: 6px; justify-content: center;">
                        <button type="button" class="modal-owner-mode-btn active" id="modal-owner-mode-owner" data-owner-mode="owner" style="flex: 1; padding: 6px 8px; border-radius: 8px; border: 1px solid rgba(197, 161, 90, 0.35); background: var(--gold-gradient, linear-gradient(135deg, #d4af37, #aa820a)); color: #1a1612; font-size: 0.74rem; font-weight: 700; cursor: pointer;">👑 Owner</button>
                        <button type="button" class="modal-owner-mode-btn" id="modal-owner-mode-staff" data-owner-mode="staff" style="flex: 1; padding: 6px 8px; border-radius: 8px; border: 1px solid rgba(197, 161, 90, 0.28); background: transparent; color: var(--text-muted); font-size: 0.74rem; font-weight: 700; cursor: pointer;">🛠️ Staff</button>
                        <button type="button" class="modal-owner-mode-btn" id="modal-owner-mode-storefront" data-owner-mode="storefront" style="flex: 1; padding: 6px 8px; border-radius: 8px; border: 1px solid rgba(197, 161, 90, 0.28); background: transparent; color: var(--text-muted); font-size: 0.74rem; font-weight: 700; cursor: pointer;">🛍️ Storefront</button>
                    </div>
                </div>

                <h2 id="auth-title" style="margin-bottom: 8px; font-size: 1.65rem; font-family: var(--font-serif); font-weight: 700; letter-spacing: -0.01em;">Log in to Rentique</h2>
                <p id="auth-subtitle" style="color: var(--text-muted); margin-bottom: 24px; font-size: 0.92rem;">Enter your email address to receive an instant OTP.</p>

                <div id="auth-step-1">
                    <input type="email" class="auth-input" id="auth-identifier" placeholder="Email Address (e.g., member@rentique.com)" autocomplete="username">
                    <button type="button" class="btn btn-primary" style="width: 100%; padding: 12px; font-size: 1rem; margin-top: 6px;" id="login-continue">Continue →</button>
                    <p style="margin-top: 18px; font-size: 0.88rem; color: var(--text-muted);">
                        New here? <span id="switch-to-signup" style="color: var(--gold-600); cursor: pointer; font-weight: 700; text-decoration: underline;">Create an account</span>
                    </p>
                </div>

                <div id="auth-signup" style="display: none;">
                    <input type="text" class="auth-input" id="auth-name" placeholder="Full Legal Name" autocomplete="name">
                    <input type="email" class="auth-input" id="auth-new-identifier" placeholder="Email Address (e.g., member@rentique.com)" autocomplete="email">
                    <button type="button" class="btn btn-primary" style="width: 100%; padding: 12px; font-size: 1rem; margin-top: 6px;" id="signup-continue">Send Verification Code →</button>
                    <p style="margin-top: 18px; font-size: 0.88rem; color: var(--text-muted);">
                        Already have an account? <span id="switch-to-login" style="color: var(--gold-600); cursor: pointer; font-weight: 700; text-decoration: underline;">Log in</span>
                    </p>
                </div>

                <div id="auth-step-2" style="display: none;">
                    <div id="otp-helper-container" style="display: none;" class="otp-helper-card">
                        <div>
                            <div style="font-size: 0.75rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Email OTP Verification</div>
                            <div class="otp-helper-code" id="otp-code-preview">123456</div>
                        </div>
                        <button type="button" class="otp-autofill-btn" id="btn-autofill-otp">Auto-Fill Code</button>
                    </div>

                    <p style="color: #10b981; margin-bottom: 10px; font-size: 0.88rem; font-weight: 600;">✦ OTP dispatched to your registered address!</p>
                    <div id="otp-expiry-timer" style="font-size: 0.78rem; color: var(--text-muted); margin-bottom: 10px;">Expires in 10:00</div>
                    <input type="text" class="auth-input" id="auth-otp" placeholder="Enter 6-digit OTP" maxlength="6" inputmode="numeric" style="text-align: center; letter-spacing: 4px; font-size: 1.2rem; font-weight: 700;">
                    <div id="auth-otp-feedback" style="display: none; font-size: 0.8rem; color: #ef4444; margin: 4px 0 8px;"></div>
                    <button type="button" class="btn btn-primary" style="width: 100%; padding: 12px; font-size: 1rem; margin-top: 8px;" id="login-submit">Verify & Login</button>

                    <p style="margin-top: 15px; font-size: 0.85rem; color: var(--text-muted);">
                        Didn't receive code? <span id="resend-otp-btn" style="color: var(--gold-600); cursor: pointer; font-weight: 600; text-decoration: underline;">Resend</span>
                    </p>
                </div>

                <p style="margin-top: 22px; font-size: 0.88rem; color: var(--text-muted); cursor: pointer;" id="close-modal">Cancel</p>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);

    const authOverlay = document.getElementById('auth-overlay');
    const step1 = document.getElementById('auth-step-1');
    const step2 = document.getElementById('auth-step-2');
    const signupStep = document.getElementById('auth-signup');
    const authTitle = document.getElementById('auth-title');
    const authSubtitle = document.getElementById('auth-subtitle');
    const otpHelperContainer = document.getElementById('otp-helper-container');
    const otpCodePreview = document.getElementById('otp-code-preview');
    const btnAutofillOtp = document.getElementById('btn-autofill-otp');

    const btnUser = document.getElementById('btn-user');
    const btnSeller = document.getElementById('btn-seller');
    const roleSlider = document.getElementById('role-slider');
    const modalOwnerSwitch = document.getElementById('modal-owner-access-switch');
    let currentRole = localStorage.getItem('rentflow_role') || 'user';
    let currentOwnerMode = localStorage.getItem('rentique_owner_mode') || 'owner';

    const setModalOwnerMode = (mode) => {
        currentOwnerMode = (mode === 'staff' || mode === 'storefront') ? mode : 'owner';
        try { localStorage.setItem('rentique_owner_mode', currentOwnerMode); } catch (_) {}
        document.querySelectorAll('.modal-owner-mode-btn').forEach(btn => {
            const isActive = btn.dataset.ownerMode === currentOwnerMode;
            btn.classList.toggle('active', isActive);
            btn.style.background = isActive ? 'var(--gold-gradient, linear-gradient(135deg, #d4af37, #aa820a))' : 'transparent';
            btn.style.color = isActive ? '#1a1612' : 'var(--text-muted)';
        });
        if (currentRole === 'seller') {
            if (currentOwnerMode === 'staff') {
                authTitle.innerText = 'Staff Console Access';
                authSubtitle.innerText = 'Sign in to manage pickups, dispatch gear, and inspect returns.';
            } else if (currentOwnerMode === 'storefront') {
                authTitle.innerText = 'Owner Storefront Access';
                authSubtitle.innerText = 'Sign in with your partner account and open the storefront.';
            } else {
                authTitle.innerText = 'Partner Portal Access';
                authSubtitle.innerText = 'Manage inventory, verify returns, and review payout invoices.';
            }
        }
    };

    document.querySelectorAll('.modal-owner-mode-btn').forEach(btn => {
        btn.addEventListener('click', () => setModalOwnerMode(btn.dataset.ownerMode));
    });

    const setRole = (role) => {
        currentRole = role;
        if (role === 'seller') {
            roleSlider.style.transform = 'translateX(100%)';
            btnSeller.classList.add('active');
            btnUser.classList.remove('active');
            if (modalOwnerSwitch) modalOwnerSwitch.style.display = 'block';
            setModalOwnerMode(currentOwnerMode);
        } else {
            roleSlider.style.transform = 'translateX(0)';
            btnUser.classList.add('active');
            btnSeller.classList.remove('active');
            if (modalOwnerSwitch) modalOwnerSwitch.style.display = 'none';
            authTitle.innerText = 'Log in to Rentique';
            authSubtitle.innerText = 'Enter your email address to receive an instant OTP.';
        }
    };

    if (btnUser) btnUser.addEventListener('click', () => setRole('user'));
    if (btnSeller) btnSeller.addEventListener('click', () => setRole('seller'));

    const updateNavbarAuthStatus = () => {
        const user = localStorage.getItem('rentique_user') || localStorage.getItem('rentflow_user');
        const userName = localStorage.getItem('rentique_user_name') || (user ? user.split('@')[0] : 'Member');
        const role = (localStorage.getItem('rentique_role') || localStorage.getItem('rentflow_role') || 'user').toLowerCase();
        const isOwner = Boolean(user && (role === 'seller' || role === 'owner' || role === 'admin' || role === 'staff'));

        if (user) {
            document.documentElement.classList.add('is-authenticated', 'user-logged-in');
            document.body.classList.add('is-authenticated', 'user-logged-in');
        } else {
            document.documentElement.classList.remove('is-authenticated', 'user-logged-in');
            document.body.classList.remove('is-authenticated', 'user-logged-in');
        }

        if (isOwner) {
            document.documentElement.classList.add('is-owner');
            document.body.classList.add('is-owner');
        } else {
            document.documentElement.classList.remove('is-owner');
            document.body.classList.remove('is-owner');
        }

        document.querySelectorAll('.nav-links li').forEach(li => {
            const link = li.querySelector('a');
            if (!link) return;
            const href = (link.getAttribute('href') || '').toLowerCase();
            const text = link.innerText.trim().toLowerCase();

            if (href.includes('dashboard') || text.includes('owner portal') ||
                href.includes('demand-radar') || text.includes('demand radar') ||
                href.includes('admin') || text.includes('operations')) {
                li.classList.add('nav-owner-only');
                li.style.display = isOwner ? 'inline-block' : 'none';
            }
        });

        document.querySelectorAll('#navbar-login-btn, #navbar-signup-btn').forEach(btn => {
            if (user) {
                btn.style.setProperty('display', 'none', 'important');
                btn.classList.add('hidden');
                btn.remove();
            } else {
                btn.style.removeProperty('display');
                btn.classList.remove('hidden');
            }
        });

        document.querySelectorAll('.nav-actions').forEach(nav => {
            const authBtns = Array.from(nav.querySelectorAll('button, a')).filter(b =>
                b.id === 'navbar-login-btn' || b.id === 'navbar-signup-btn' ||
                b.innerText.trim() === 'Log in' || b.innerText.trim() === 'Sign in' || b.innerText.trim() === 'Sign up'
            );

            const existingMenu = nav.querySelector('#nav-user-menu-container');
            if (existingMenu) existingMenu.remove();

            if (!user) {
                authBtns.forEach(b => {
                    b.style.removeProperty('display');
                    b.classList.remove('hidden');
                });
            } else {
                authBtns.forEach(b => {
                    b.style.setProperty('display', 'none', 'important');
                    b.classList.add('hidden');
                    b.remove();
                });

                const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
                const safeFirstLetter = esc((userName.charAt(0) || user.charAt(0) || 'U').toUpperCase());
                const shortName = userName.length > 14 ? userName.substring(0, 12) + '...' : userName;
                const roleLabel = (role === 'seller' || role === 'owner') ? 'Owner' : (role === 'staff' ? 'Staff' : (role === 'admin' ? 'Admin' : 'Renter'));
                const isDark = document.body.classList.contains('dark-theme');

                const profileMenuHTML = `
                    <div class="user-profile-menu-container" id="nav-user-menu-container">
                        <button type="button" class="user-profile-btn" id="nav-user-profile-btn" aria-haspopup="true" aria-expanded="false" title="Account profile & options">
                            <div class="user-avatar-circle">${safeFirstLetter}</div>
                            <div style="display: flex; flex-direction: column; text-align: left; line-height: 1.15;">
                                <span style="font-size: 0.82rem; font-weight: 700; color: var(--text-main);">${esc(shortName)}</span>
                                <span class="user-badge-role" style="font-size: 0.68rem; color: var(--gold-600); font-weight: 700; letter-spacing: 0.03em;">${esc(roleLabel)}</span>
                            </div>
                            <span style="font-size: 0.72rem; color: var(--gold-600); margin-left: 2px;">▾</span>
                        </button>

                        <div class="user-profile-dropdown" id="nav-profile-dropdown">
                            <div style="padding: 12px 18px 10px; border-bottom: 1px solid var(--border-color, rgba(197, 161, 90, 0.25)); margin-bottom: 6px;">
                                <div style="font-size: 0.9rem; font-weight: 800; color: var(--text-main); line-height: 1.2;">${esc(userName)}</div>
                                <div style="font-size: 0.76rem; color: var(--text-muted); word-break: break-all; margin-top: 2px;">${esc(user)}</div>
                                <div style="margin-top: 6px; display: inline-flex; align-items: center; gap: 4px; font-size: 0.68rem; font-weight: 800; padding: 2px 8px; border-radius: 12px; background: rgba(212,175,55,0.15); color: var(--gold-600); text-transform: uppercase;">
                                    ${isOwner ? '👑 Verified Fleet Partner' : '✦ Curated Member'}
                                </div>
                            </div>

                            <div style="padding: 4px 0;">
                                <button type="button" class="profile-menu-item" id="menu-btn-theme" title="Toggle Light and Dark Theme">
                                    <span style="display: flex; align-items: center; gap: 10px;">
                                        <span id="menu-theme-icon" style="font-size: 1.05rem;">${isDark ? '🌙' : '☀️'}</span>
                                        <span>Theme Mode</span>
                                    </span>
                                    <span id="menu-theme-badge" style="font-size: 0.72rem; font-weight: 700; color: var(--gold-600); background: rgba(212,175,55,0.12); padding: 2px 8px; border-radius: 10px;">${isDark ? 'Dark' : 'Light'}</span>
                                </button>

                                <a href="${isOwner ? 'demand-radar.html' : 'my-rentals.html'}" class="profile-menu-item" id="menu-btn-analysis" title="${isOwner ? 'AI Demand Radar & Market Analysis' : 'My Rentals & Usage Analytics'}">
                                    <span style="display: flex; align-items: center; gap: 10px;">
                                        <span style="font-size: 1.05rem;">📊</span>
                                        <span>${isOwner ? 'Analysis (Demand Radar)' : 'Analysis & Rentals'}</span>
                                    </span>
                                    <span style="font-size: 0.72rem; color: var(--gold-600); font-weight: 700;">View ↗</span>
                                </a>

                                ${isOwner ? `
                                <a href="dashboard.html" class="profile-menu-item" id="menu-btn-owner-portal" title="Manage listed equipment, returns & payouts">
                                    <span style="display: flex; align-items: center; gap: 10px;">
                                        <span style="font-size: 1.05rem;">👑</span>
                                        <span>Owner Portal</span>
                                    </span>
                                    <span style="font-size: 0.72rem; color: var(--gold-600); font-weight: 700;">Manage ↗</span>
                                </a>

                                <a href="admin.html" class="profile-menu-item" id="menu-btn-admin-console" title="Seller & Fleet Management Console">
                                    <span style="display: flex; align-items: center; gap: 10px;">
                                        <span style="font-size: 1.05rem;">🚚</span>
                                        <span>Seller & Fleet Hub</span>
                                    </span>
                                    <span style="font-size: 0.72rem; color: var(--gold-600); font-weight: 700;">Console ↗</span>
                                </a>

                                <a href="admin-reports.html" class="profile-menu-item" id="menu-btn-reports" title="Executive Financial & Payout Reports">
                                    <span style="display: flex; align-items: center; gap: 10px;">
                                        <span style="font-size: 1.05rem;">📈</span>
                                        <span>Executive Reports</span>
                                    </span>
                                    <span style="font-size: 0.72rem; color: var(--gold-600); font-weight: 700;">Reports ↗</span>
                                </a>
                                ` : `
                                <a href="list-item.html" class="profile-menu-item" id="menu-btn-list-item" title="Monetize equipment as an owner">
                                    <span style="display: flex; align-items: center; gap: 10px;">
                                        <span style="font-size: 1.05rem;">✨</span>
                                        <span>Become an Owner</span>
                                    </span>
                                    <span style="font-size: 0.72rem; color: var(--gold-600); font-weight: 700;">Start +</span>
                                </a>
                                `}

                                <div style="height: 1px; background: var(--border-color, rgba(197, 161, 90, 0.25)); margin: 6px 0;"></div>

                                <button type="button" class="profile-menu-item logout-item" id="menu-btn-logout" title="Sign out of Rentique">
                                    <span style="display: flex; align-items: center; gap: 10px;">
                                        <span style="font-size: 1.05rem;">🚪</span>
                                        <span>Log out</span>
                                    </span>
                                    <span style="font-size: 0.72rem; font-weight: 700;">Sign out</span>
                                </button>
                            </div>
                        </div>
                    </div>
                `;

                nav.insertAdjacentHTML('beforeend', profileMenuHTML);

                const profileBtn = nav.querySelector('#nav-user-profile-btn');
                const dropdownMenu = nav.querySelector('#nav-profile-dropdown');
                const themeBtn = nav.querySelector('#menu-btn-theme');
                const logoutBtn = nav.querySelector('#menu-btn-logout');

                if (profileBtn && dropdownMenu) {
                    profileBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const isOpen = dropdownMenu.classList.contains('open');
                        dropdownMenu.classList.toggle('open', !isOpen);
                        profileBtn.classList.toggle('active', !isOpen);
                    });
                }

                if (themeBtn) {
                    themeBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        document.body.classList.toggle('dark-theme');
                        const isNowDark = document.body.classList.contains('dark-theme');
                        localStorage.setItem('rentique_theme', isNowDark ? 'dark' : 'light');
                        localStorage.setItem('rentflow_theme', isNowDark ? 'dark' : 'light');

                        const icon = document.getElementById('menu-theme-icon');
                        const badge = document.getElementById('menu-theme-badge');
                        if (icon) icon.innerText = isNowDark ? '🌙' : '☀️';
                        if (badge) badge.innerText = isNowDark ? 'Dark' : 'Light';

                        const mainThemeBtn = document.getElementById('theme-toggle');
                        if (mainThemeBtn) mainThemeBtn.innerText = isNowDark ? '🌙' : '☀️';
                    });
                }

                if (logoutBtn) {
                    logoutBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        localStorage.removeItem('rentique_user');
                        localStorage.removeItem('rentique_user_name');
                        localStorage.removeItem('rentique_role');
                        localStorage.removeItem('rentique_token');
                        localStorage.removeItem('rentique_avatar');
                        localStorage.removeItem('rentflow_user');
                        localStorage.removeItem('rentflow_role');
                        localStorage.removeItem('rentflow_token');

                        document.documentElement.classList.remove('is-owner');
                        document.body.classList.remove('is-owner');

                        updateNavbarAuthStatus();

                        const currentPath = window.location.pathname.toLowerCase();
                        if (currentPath.includes('dashboard') || currentPath.includes('demand-radar') || currentPath.includes('admin')) {
                            window.location.href = 'index.html';
                        } else {
                            window.location.reload();
                        }
                    });
                }
            }
        });
    };

    document.addEventListener('click', (e) => {
        if (!e.target.closest('#nav-user-menu-container')) {
            document.querySelectorAll('#nav-profile-dropdown').forEach(dd => dd.classList.remove('open'));
            document.querySelectorAll('#nav-user-profile-btn').forEach(b => b.classList.remove('active'));
        }
    });

    updateNavbarAuthStatus();

    const openModal = () => {
        if (step1) step1.style.display = 'block';
        if (step2) step2.style.display = 'none';
        if (signupStep) signupStep.style.display = 'none';
        setRole(currentRole);
        if (authOverlay) authOverlay.classList.add('active');
    };

    document.querySelectorAll('[data-open-auth-modal="true"], #bento-test-auth').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const user = localStorage.getItem('rentique_user') || localStorage.getItem('rentflow_user');
            if (!user) {
                e.preventDefault();
                openModal();
            }
        });
    });

    const swSignup = document.getElementById('switch-to-signup');
    if (swSignup) {
        swSignup.addEventListener('click', () => {
            if (step1) step1.style.display = 'none';
            if (signupStep) signupStep.style.display = 'block';
            if (authTitle) authTitle.innerText = 'Create an Account';
            if (authSubtitle) authSubtitle.innerText = 'Join Rentique to rent curated equipment and earn as an owner.';
        });
    }

    const swLogin = document.getElementById('switch-to-login');
    if (swLogin) {
        swLogin.addEventListener('click', () => {
            if (signupStep) signupStep.style.display = 'none';
            if (step1) step1.style.display = 'block';
            setRole(currentRole);
        });
    }

    const closeMod = document.getElementById('close-modal');
    if (closeMod) {
        closeMod.addEventListener('click', () => {
            if (authOverlay) authOverlay.classList.remove('active');
        });
    }

    if (authOverlay) {
        authOverlay.addEventListener('click', (e) => {
            if (e.target === authOverlay) {
                authOverlay.classList.remove('active');
            }
        });
    }

    let lastGeneratedOtp = '';

    const handleSendOtp = async (identifier) => {
        try {
            const res = await fetch('/api/auth/send-otp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ identifier })
            });
            const data = await res.json();

            if (!res.ok || !data.success) {
                alert(data.message || 'Failed to dispatch OTP. Please check your identifier.');
                return;
            }

            lastGeneratedOtp = data.mockDelivery || data.otpPreview || '';
            if (step1) step1.style.display = 'none';
            if (signupStep) signupStep.style.display = 'none';
            if (step2) step2.style.display = 'block';

            if (otpHelperContainer && otpCodePreview) {
                if (lastGeneratedOtp) {
                    otpCodePreview.innerText = lastGeneratedOtp;
                    otpHelperContainer.style.display = 'flex';
                } else {
                    otpHelperContainer.style.display = 'none';
                }
            }

            const fb = document.getElementById('auth-otp-feedback');
            if (fb) fb.style.display = 'none';

            const expiryEl = document.getElementById('otp-expiry-timer');
            let remainingSec = Number(data.expiresInSeconds || 600);
            if (window._rentiqueOtpExpiryTimer) clearInterval(window._rentiqueOtpExpiryTimer);
            const renderExpiry = () => {
                if (!expiryEl) return;
                const mins = String(Math.floor(remainingSec / 60)).padStart(2, '0');
                const secs = String(remainingSec % 60).padStart(2, '0');
                expiryEl.innerText = remainingSec > 0 ? `Expires in ${mins}:${secs}` : 'Code expired — please resend';
            };
            renderExpiry();
            window._rentiqueOtpExpiryTimer = setInterval(() => {
                remainingSec = Math.max(0, remainingSec - 1);
                renderExpiry();
                if (remainingSec <= 0) clearInterval(window._rentiqueOtpExpiryTimer);
            }, 1000);

            const rBtn = document.getElementById('resend-otp-btn');
            if (rBtn) {
                let cd = 30;
                if (window._rentiqueResendTimer) clearInterval(window._rentiqueResendTimer);
                rBtn.style.pointerEvents = 'none';
                rBtn.style.opacity = '0.5';
                rBtn.innerText = `Resend (${cd}s)`;
                window._rentiqueResendTimer = setInterval(() => {
                    cd--;
                    if (cd <= 0) {
                        clearInterval(window._rentiqueResendTimer);
                        rBtn.style.pointerEvents = 'auto';
                        rBtn.style.opacity = '1';
                        rBtn.innerText = 'Resend';
                    } else {
                        rBtn.innerText = `Resend (${cd}s)`;
                    }
                }, 1000);
            }

            const otpInput = document.getElementById('auth-otp');
            if (otpInput) otpInput.focus();
        } catch (err) {
            alert("Connection error. Make sure server is active.");
        }
    };

    const loginCont = document.getElementById('login-continue');
    if (loginCont) {
        loginCont.addEventListener('click', () => {
            const idInput = document.getElementById('auth-identifier');
            const val = idInput ? idInput.value.trim() : '';
            if (val.includes('@') && val.includes('.')) {
                handleSendOtp(val);
            } else {
                alert("Please enter a valid email address.");
            }
        });
    }

    const signupCont = document.getElementById('signup-continue');
    if (signupCont) {
        signupCont.addEventListener('click', () => {
            const newIdInput = document.getElementById('auth-new-identifier');
            const nameInput = document.getElementById('auth-name');
            const idInput = document.getElementById('auth-identifier');
            const val = newIdInput ? newIdInput.value.trim() : '';
            const name = nameInput ? nameInput.value.trim() : '';
            if (val.includes('@') && val.includes('.') && name.length >= 2) {
                if (idInput) idInput.value = val;
                handleSendOtp(val);
            } else {
                alert("Please provide both your name and a valid email address.");
            }
        });
    }

    if (btnAutofillOtp) {
        btnAutofillOtp.addEventListener('click', () => {
            if (lastGeneratedOtp) {
                const otpInput = document.getElementById('auth-otp');
                if (otpInput) otpInput.value = lastGeneratedOtp;
            }
        });
    }

    const resendBtn = document.getElementById('resend-otp-btn');
    if (resendBtn) {
        resendBtn.addEventListener('click', () => {
            const idInput = document.getElementById('auth-identifier');
            const val = idInput ? idInput.value.trim() : '';
            if (val) {
                handleSendOtp(val);
            }
        });
    }

    const loginSub = document.getElementById('login-submit');
    if (loginSub) {
        loginSub.addEventListener('click', async () => {
            const idInput = document.getElementById('auth-identifier');
            const otpInput = document.getElementById('auth-otp');
            const identifier = idInput ? idInput.value.trim() : '';
            const otp = otpInput ? otpInput.value.trim() : '';

            if (!otp) {
                alert("Please enter the 6-digit OTP.");
                return;
            }

            try {
                const res = await fetch('/api/auth/verify-otp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ identifier, otp })
                });

                if (res.ok) {
                    const data = await res.json();
                    authOverlay.classList.remove('active');
                    if (data.token) {
                        localStorage.setItem('rentique_token', data.token);
                        localStorage.setItem('rentflow_token', data.token);
                    }
                    const userEmail = data.user?.email || identifier;
                    const userName = data.user?.name || userEmail.split('@')[0];
                    const bRole = String(data.user?.role || '').toUpperCase();
                    const resolvedRole = (bRole === 'ADMIN') ? 'admin' : (bRole === 'STAFF' ? 'staff' : (bRole === 'OWNER' || bRole === 'SELLER' ? 'owner' : currentRole));
                    localStorage.setItem('rentique_user', userEmail);
                    localStorage.setItem('rentique_user_name', userName);
                    localStorage.setItem('rentique_role', resolvedRole);
                    localStorage.setItem('rentique_verified', String(Boolean(data.verification?.isEmailVerified ?? true)));
                    localStorage.setItem('rentflow_user', userEmail);
                    localStorage.setItem('rentflow_role', resolvedRole);
                    if (window._rentiqueOtpExpiryTimer) clearInterval(window._rentiqueOtpExpiryTimer);
                    if (window._rentiqueResendTimer) clearInterval(window._rentiqueResendTimer);
                    updateNavbarAuthStatus();

                    document.getElementById('auth-otp').value = '';
                    document.getElementById('auth-identifier').value = '';

                    setTimeout(() => {
                        const pagePath = window.location.pathname.toLowerCase();
                        const stayOnFlow = pagePath.includes('checkout') || pagePath.includes('product.html') || pagePath.includes('basket');
                        if (!stayOnFlow && (currentRole === 'seller' || resolvedRole === 'owner' || resolvedRole === 'staff' || resolvedRole === 'admin')) {
                            if (currentOwnerMode === 'staff' && !pagePath.includes('admin')) {
                                window.location.href = '/admin.html';
                                return;
                            }
                            if (currentOwnerMode === 'storefront' && !pagePath.includes('products.html')) {
                                window.location.href = '/products.html';
                                return;
                            }
                        }
                        alert(`Welcome to Rentique, ${identifier}! You are logged in as a ${resolvedRole.toUpperCase()}.`);
                    }, 100);
                } else {
                    const err = await res.json();
                    const fb = document.getElementById('auth-otp-feedback');
                    if (fb) {
                        fb.innerText = err.message || 'Invalid OTP';
                        fb.style.display = 'block';
                    } else {
                        alert(`Authentication failed: ${err.message || 'Invalid OTP'}`);
                    }
                }
            } catch (err) {
                alert("Error communicating with server.");
            }
        });
    }

    const themeToggleBtn = document.getElementById('theme-toggle');
    const savedTheme = localStorage.getItem('rentique_theme') || localStorage.getItem('rentflow_theme');

    if (savedTheme === 'dark') {
        document.body.classList.add('dark-theme');
        if (themeToggleBtn) themeToggleBtn.innerText = '🌙';
    } else {
        document.body.classList.remove('dark-theme');
        if (themeToggleBtn) themeToggleBtn.innerText = '☀️';
    }

    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
            document.body.classList.toggle('dark-theme');
            const isDark = document.body.classList.contains('dark-theme');
            themeToggleBtn.innerText = isDark ? '🌙' : '☀️';
            localStorage.setItem('rentique_theme', isDark ? 'dark' : 'light');
            localStorage.setItem('rentflow_theme', isDark ? 'dark' : 'light');
        });
    }

    window.addEventListener('scroll', () => {
        const navbar = document.querySelector('.navbar');
        if (navbar) {
            if (window.scrollY > 40) {
                navbar.style.background = 'var(--navbar-bg-scrolled)';
                navbar.style.boxShadow = 'var(--shadow-md)';
            } else {
                navbar.style.background = 'var(--navbar-bg)';
                navbar.style.boxShadow = 'none';
            }
        }
    });
});

window.RentiqueEscapeHtml = window.RentiqueEscapeHtml || function (value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

window.RentiqueSafeUrl = window.RentiqueSafeUrl || function (url, fallback) {
    const raw = String(url || '').trim();
    if (!raw) return fallback || '';
    if (/^(https?:\/\/|\/|\.\/|\.\.\/|assets\/|images\/)/i.test(raw)) return raw;
    return fallback || '';
};

window.RentiqueGetToken = window.RentiqueGetToken || function () {
    try {
        return localStorage.getItem('rentique_token') || localStorage.getItem('rentflow_token') || '';
    } catch (_) {
        return '';
    }
};

window.RentiqueAuthHeaders = window.RentiqueAuthHeaders || function (extra) {
    const headers = Object.assign({}, extra || {});
    const token = window.RentiqueGetToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
};

window.RentiqueDownloadCsv = window.RentiqueDownloadCsv || async function (url, filename) {
    try {
        const res = await fetch(url, { headers: window.RentiqueAuthHeaders() });
        if (!res.ok) {
            alert(res.status === 401 || res.status === 403
                ? 'Owner/Staff login is required to export reports.'
                : `Export failed (HTTP ${res.status}).`);
            return;
        }
        const blob = await res.blob();
        const dlUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = filename || 'rentique-report.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
    } catch (_) {
        alert('Network error exporting report.');
    }
};
