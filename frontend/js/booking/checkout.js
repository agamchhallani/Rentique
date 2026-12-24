document.addEventListener('DOMContentLoaded', async () => {
    const pathname = window.location.pathname;
    const pathParts = pathname.split('/').filter(Boolean);
    let quoteId = null;

    if (pathParts.length >= 2 && pathParts[0] === 'checkout') {
        quoteId = pathParts[1];
    } else {
        const urlParams = new URLSearchParams(window.location.search);
        quoteId = urlParams.get('quoteId') || urlParams.get('id') || 'QTE-DEMO-1';
    }

    let quotation = null;
    let selectedPaymentOption = 'FULL_UPFRONT';
    let activeYoupiSession = null;
    let youpiPollTimer = null;
    let eSignatureDataUrl = '';
    let isDrawing = false;

    const loadingEl = document.getElementById('checkout-loading');
    const errorEl = document.getElementById('checkout-error');
    const checkoutViewEl = document.getElementById('checkout-view');
    const confirmationViewEl = document.getElementById('confirmation-view');

    try {
        const sessionRaw = sessionStorage.getItem('rentflow_active_quotation');
        if (sessionRaw) {
            const sessionData = JSON.parse(sessionRaw);
            const quoteMatchesSession = !sessionData.quotationId || quoteId === 'QTE-DEMO-1' || String(sessionData.quotationId) === String(quoteId);
            if (quoteMatchesSession) {
                const resolvedItems = (Array.isArray(sessionData.items) && sessionData.items.length > 0)
                    ? sessionData.items.map(it => ({
                        productId: it.productId || sessionData.productId,
                        name: it.name || it.productName || sessionData.productName,
                        category: it.category || sessionData.category || 'Rental Fleet',
                        quantity: it.quantity || 1
                    }))
                    : [{
                        productId: sessionData.productId,
                        name: sessionData.productName,
                        category: sessionData.category || 'Rental Fleet',
                        quantity: sessionData.quantity || 1
                    }];
                quotation = {
                    quotationId: quoteId === 'QTE-DEMO-1' && sessionData.quotationId ? sessionData.quotationId : quoteId,
                    startDate: sessionData.startDate,
                    endDate: sessionData.endDate,
                    durationDays: Number(sessionData.durationDays) || 3,
                    items: resolvedItems,
                    subtotal: sessionData.subtotal !== undefined ? Number(sessionData.subtotal) : 10500,
                    segmentDiscount: sessionData.segmentDiscount !== undefined ? Number(sessionData.segmentDiscount) : 1050,
                    securityDeposit: sessionData.securityDeposit !== undefined ? Number(sessionData.securityDeposit) : 5000,
                    totalPayable: sessionData.totalPayable !== undefined ? Number(sessionData.totalPayable) : 14450
                };
            }
        }

        const res = await fetch(`/api/quotations/${quoteId}`);
        if (res.ok) {
            const data = await res.json();
            if (data.quotation) {
                quotation = data.quotation;
            }
        }
    } catch (err) {
        console.warn("Backend quotation fetch fallback active", err);
    }

    const pad2 = (n) => String(n).padStart(2, '0');
    const fmtLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const devToday = new Date();
    const devEnd = new Date(devToday);
    devEnd.setDate(devToday.getDate() + 3);
    const defaultStartStr = fmtLocal(devToday);
    const defaultEndStr = fmtLocal(devEnd);

    if (!quotation) {
        const cart = (window.RentFlowCatalog && window.RentFlowCatalog.getCart()) || [];
        if (cart && cart.length > 0) {
            let sub = 0;
            let dep = 0;
            const items = cart.map(c => {
                const days = c.durationDays || 3;
                const lineSub = (c.dailyRate || c.price || 0) * days * (c.quantity || 1);
                const lineDep = (c.securityDeposit || 0) * (c.quantity || 1);
                sub += lineSub;
                dep += lineDep;
                return {
                    productId: c.productId,
                    name: c.name,
                    category: c.category || 'Rental Fleet',
                    quantity: c.quantity || 1
                };
            });
            const discountTier = (window.RentFlowCatalog && window.RentFlowCatalog.getDurationDiscount(cart[0].durationDays || 3)) || { discountPercent: 10 };
            const discount = Math.round(sub * (discountTier.discountPercent / 100));
            quotation = {
                quotationId: quoteId || `QTE-${Date.now()}`,
                startDate: cart[0].startDate || defaultStartStr,
                endDate: cart[0].endDate || defaultEndStr,
                durationDays: cart[0].durationDays || 3,
                items: items,
                subtotal: sub,
                segmentDiscount: discount,
                securityDeposit: dep,
                totalPayable: (sub - discount) + dep
            };
        } else {
            quotation = {
                quotationId: quoteId || `QTE-DEMO-${Date.now()}`,
                startDate: defaultStartStr,
                endDate: defaultEndStr,
                durationDays: 3,
                items: [{
                    productId: '1',
                    name: 'Pro Cinema Camera Rig (Sony FX3)',
                    category: 'Cameras & Photography',
                    quantity: 1
                }],
                subtotal: 10500,
                segmentDiscount: 1050,
                securityDeposit: 5000,
                totalPayable: 14450
            };
        }
    }

    loadingEl.style.display = 'none';
    checkoutViewEl.style.display = 'block';

    const getAuthToken = () => localStorage.getItem('rentique_token') || localStorage.getItem('rentflow_token') || '';
    const getAuthUser = () => localStorage.getItem('rentique_user') || localStorage.getItem('rentflow_user') || '';
    const getAuthName = () => localStorage.getItem('rentique_user_name') || '';
    const isLoggedIn = () => Boolean(getAuthToken() && getAuthUser());
    const redirectToLogin = () => {
        const nextUrl = window.location.pathname + window.location.search;
        window.location.href = `/login.html?redirect=${encodeURIComponent(nextUrl)}`;
    };

    const custNameInput = document.getElementById('cust-name');
    const custEmailInput = document.getElementById('cust-email');
    if (isLoggedIn()) {
        if (custNameInput && getAuthName()) custNameInput.value = getAuthName();
        if (custEmailInput && getAuthUser()) custEmailInput.value = getAuthUser();
    } else {
        const payBtnEl = document.getElementById('btn-pay-upi');
        if (payBtnEl && payBtnEl.parentElement) {
            const loginBanner = document.createElement('div');
            loginBanner.id = 'checkout-login-required-banner';
            loginBanner.style.cssText = 'background: rgba(239,68,68,0.08); border: 1px solid rgba(239,68,68,0.35); border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; font-size: 0.85rem;';
            loginBanner.innerHTML = `
                <strong style="color: #dc2626; display: block; margin-bottom: 4px;">🔒 Login Required to Buy</strong>
                <span style="color: var(--text-muted); display: block; margin-bottom: 8px;">Please sign in to your Rentique account before completing payment.</span>
                <a href="/login.html?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}" class="btn btn-primary" style="display: inline-block; padding: 8px 14px; font-size: 0.82rem;">Log In / Sign Up to Buy →</a>
            `;
            payBtnEl.parentElement.insertBefore(loginBanner, payBtnEl);
        }
    }

    const mainItem = (quotation.items && quotation.items[0]) || { name: 'Pro Cinema Camera Rig (Sony FX3)', category: 'Cinema & Video', quantity: 1, productId: '1' };

    document.getElementById('quote-product-name').innerText = mainItem.name;
    document.getElementById('quote-category').innerText = mainItem.category || 'Rental Fleet';
    document.getElementById('quote-start-display').innerText = `${quotation.startDate || defaultStartStr} 10:00 AM`;
    document.getElementById('quote-end-display').innerText = `${quotation.endDate || defaultEndStr} 06:00 PM`;
    document.getElementById('quote-duration-display').innerText = `${quotation.durationDays || 3} Days (${mainItem.quantity || 1} Unit)`;

    document.getElementById('btn-edit-rental').href = `/product/${mainItem.productId || '1'}`;

    const numOr = (val, fallback) => {
        if (val === undefined || val === null || val === '') return fallback;
        const n = Number(val);
        return Number.isFinite(n) ? n : fallback;
    };

    const subtotal = numOr(quotation.subtotal, 10500);
    const discount = numOr(quotation.segmentDiscount, 0);
    const deposit = numOr(quotation.securityDeposit, 5000);
    const totalPayable = numOr(quotation.totalPayable, Math.max(0, subtotal - discount + deposit));

    document.getElementById('bk-base-fee').innerText = `₹${subtotal.toLocaleString()}`;
    document.getElementById('bk-discount-val').innerText = `- ₹${discount.toLocaleString()}`;
    document.getElementById('bk-deposit-val').innerText = `₹${deposit.toLocaleString()}`;
    document.getElementById('bk-total-quotation').innerText = `₹${totalPayable.toLocaleString()}`;

    document.getElementById('opt-full-val').innerText = `₹${totalPayable.toLocaleString()}`;
    document.getElementById('opt-deposit-val').innerText = `₹${deposit.toLocaleString()}`;

    const zeroPayToggle = document.getElementById('zero-pay-toggle');
    let isZeroPayMode = zeroPayToggle ? zeroPayToggle.checked : true;

    const updatePaymentDisplay = () => {
        const payableNowEl = document.getElementById('bk-payable-now');
        const balanceSubEl = document.getElementById('bk-balance-sub');
        const btnPayEl = document.getElementById('btn-pay-upi');
        const waiverRowEl = document.getElementById('bk-zero-waiver-row');
        const waiverValEl = document.getElementById('bk-zero-waiver-val');
        const gatewayTagEl = document.getElementById('gateway-mode-tag');

        const scheduledAmount = selectedPaymentOption === 'FULL_UPFRONT' ? totalPayable : deposit;

        if (!isLoggedIn()) {
            if (waiverRowEl) waiverRowEl.style.display = isZeroPayMode ? 'flex' : 'none';
            if (waiverValEl && isZeroPayMode) waiverValEl.innerText = `- ₹${scheduledAmount.toLocaleString()}`;
            payableNowEl.innerText = isZeroPayMode ? '₹0' : `₹${scheduledAmount.toLocaleString()}`;
            balanceSubEl.innerText = 'Sign in required before payment';
            btnPayEl.innerText = '🔒 Log In to Buy & Complete Payment →';
            return;
        }

        if (isZeroPayMode) {
            if (waiverRowEl) waiverRowEl.style.display = 'flex';
            if (waiverValEl) waiverValEl.innerText = `- ₹${scheduledAmount.toLocaleString()}`;
            if (gatewayTagEl) gatewayTagEl.innerText = 'Direct UPI';
            payableNowEl.innerText = '₹0';
            balanceSubEl.innerText = 'Remaining at Handover: ₹0 (YouPI-PG Direct UPI)';
            btnPayEl.innerText = '🔒 Pay ₹0 via YouPI-PG UPI →';
            return;
        }

        if (waiverRowEl) waiverRowEl.style.display = 'none';
        if (gatewayTagEl) gatewayTagEl.innerText = 'Direct UPI';

        if (selectedPaymentOption === 'FULL_UPFRONT') {
            payableNowEl.innerText = `₹${totalPayable.toLocaleString()}`;
            balanceSubEl.innerText = `Remaining at Handover: ₹0 (Paid in Full)`;
            btnPayEl.innerText = `🔒 Pay ₹${totalPayable.toLocaleString()} via YouPI-PG UPI (100% Upfront) →`;
        } else {
            const balance = Math.max(0, totalPayable - deposit);
            payableNowEl.innerText = `₹${deposit.toLocaleString()}`;
            balanceSubEl.innerText = `Remaining at Handover: ₹${balance.toLocaleString()}`;
            btnPayEl.innerText = `🔒 Pay ₹${deposit.toLocaleString()} via YouPI-PG UPI (Escrow Deposit) →`;
        }
    };

    if (zeroPayToggle) {
        zeroPayToggle.addEventListener('change', () => {
            isZeroPayMode = zeroPayToggle.checked;
            updatePaymentDisplay();
        });
    }

    updatePaymentDisplay();

    const optCardFull = document.getElementById('opt-card-full');
    const optCardDeposit = document.getElementById('opt-card-deposit');
    const radioFull = document.getElementById('opt-full');
    const radioDeposit = document.getElementById('opt-deposit');

    optCardFull.addEventListener('click', () => {
        radioFull.checked = true;
        selectedPaymentOption = 'FULL_UPFRONT';
        optCardFull.classList.add('selected');
        optCardDeposit.classList.remove('selected');
        updatePaymentDisplay();
    });

    optCardDeposit.addEventListener('click', () => {
        radioDeposit.checked = true;
        selectedPaymentOption = 'DEPOSIT_ESCROW';
        optCardDeposit.classList.add('selected');
        optCardFull.classList.remove('selected');
        updatePaymentDisplay();
    });

    const canvas = document.getElementById('contract-signature-canvas');
    const ctx = canvas.getContext('2d');
    const sigPlaceholder = document.getElementById('sig-placeholder');
    const btnClearSig = document.getElementById('btn-clear-sig');

    const resizeCanvas = () => {
        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#d4af37';
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
            x: clientX - rect.left,
            y: clientY - rect.top
        };
    };

    const startDraw = (e) => {
        isDrawing = true;
        sigPlaceholder.style.display = 'none';
        const pos = getPos(e);
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
    };

    const draw = (e) => {
        if (!isDrawing) return;
        e.preventDefault();
        const pos = getPos(e);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
    };

    const stopDraw = () => {
        if (isDrawing) {
            isDrawing = false;
            eSignatureDataUrl = canvas.toDataURL();
        }
    };

    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mousemove', draw);
    window.addEventListener('mouseup', stopDraw);

    canvas.addEventListener('touchstart', startDraw, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    window.addEventListener('touchend', stopDraw);

    btnClearSig.addEventListener('click', () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        eSignatureDataUrl = '';
        sigPlaceholder.style.display = 'block';
    });

    const btnPay = document.getElementById('btn-pay-upi');
    const consentChk = document.getElementById('contract-consent-chk');
    const youpiModal = document.getElementById('youpi-upi-modal');
    const btnCloseYoupi = document.getElementById('btn-close-youpi');
    const btnVerifyYoupiUtr = document.getElementById('btn-verify-youpi-utr');
    const btnYoupiConfirmPaid = document.getElementById('btn-youpi-confirm-paid');
    const youpiUtrInput = document.getElementById('youpi-utr-input');
    const youpiErrEl = document.getElementById('youpi-error-msg');

    const closeYoupiModal = () => {
        if (youpiPollTimer) {
            clearInterval(youpiPollTimer);
            youpiPollTimer = null;
        }
        if (youpiModal) youpiModal.classList.remove('active');
        btnPay.disabled = false;
        updatePaymentDisplay();
    };

    if (btnCloseYoupi) btnCloseYoupi.addEventListener('click', closeYoupiModal);

    const finalizeYoupiVerification = async (utrCode) => {
        if (!activeYoupiSession) return;
        if (youpiErrEl) youpiErrEl.style.display = 'none';
        if (btnVerifyYoupiUtr) {
            btnVerifyYoupiUtr.disabled = true;
            btnVerifyYoupiUtr.innerText = 'Confirming Payment...';
        }
        if (btnYoupiConfirmPaid) {
            btnYoupiConfirmPaid.disabled = true;
            btnYoupiConfirmPaid.innerText = 'Confirming Payment...';
        }

        const custName = document.getElementById('cust-name').value.trim();
        const custEmail = document.getElementById('cust-email').value.trim();
        const custPhone = document.getElementById('cust-phone').value.trim();

        try {
            const authToken = getAuthToken();
            const res = await fetch('/api/payments/youpi/verify', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
                },
                body: JSON.stringify({
                    sessionId: activeYoupiSession.sessionId,
                    utr: utrCode,
                    confirmPaid: true,
                    demoMode: Boolean(activeYoupiSession.isDemo || Number(activeYoupiSession.amount) === 0 || isZeroPayMode),
                    quotation,
                    customerName: custName,
                    customerEmail: custEmail,
                    customerPhone: custPhone,
                    paymentOption: selectedPaymentOption,
                    contractSignatureDataUrl: eSignatureDataUrl
                })
            });
            const data = await res.json();
            if (res.status === 401) {
                alert('Your session expired. Please log in to complete your purchase.');
                redirectToLogin();
                return;
            }
            if (res.ok && data.success) {
                try {
                    localStorage.setItem('rentique_owner_sync', JSON.stringify({ orderId: data.order?.id, ts: Date.now() }));
                    if (typeof BroadcastChannel !== 'undefined') {
                        const ch = new BroadcastChannel('rentique_orders');
                        ch.postMessage({ type: 'ORDER_CREATED', order: data.order });
                        ch.close();
                    }
                } catch (e) { }
                closeYoupiModal();
                showConfirmation(data.order);
            } else {
                if (youpiErrEl) {
                    youpiErrEl.innerText = data.message || 'Payment confirmation failed.';
                    youpiErrEl.style.display = 'block';
                }
            }
        } catch (err) {
            if (youpiErrEl) {
                youpiErrEl.innerText = 'Network error confirming UPI payment.';
                youpiErrEl.style.display = 'block';
            }
        } finally {
            if (btnVerifyYoupiUtr) {
                btnVerifyYoupiUtr.disabled = false;
                btnVerifyYoupiUtr.innerText = '✓ Confirm Payment & Reserve →';
            }
            if (btnYoupiConfirmPaid) {
                btnYoupiConfirmPaid.disabled = false;
                btnYoupiConfirmPaid.innerText = '✓ I Have Paid the Amount →';
            }
        }
    };

    if (btnVerifyYoupiUtr) {
        btnVerifyYoupiUtr.addEventListener('click', () => {
            const utrVal = (youpiUtrInput ? youpiUtrInput.value : '').trim();
            finalizeYoupiVerification(utrVal);
        });
    }

    if (btnYoupiConfirmPaid) {
        btnYoupiConfirmPaid.addEventListener('click', () => {
            const utrVal = (youpiUtrInput ? youpiUtrInput.value : '').trim() || activeYoupiSession?.transactionRef || '';
            finalizeYoupiVerification(utrVal);
        });
    }

    btnPay.addEventListener('click', async () => {
        if (!isLoggedIn()) {
            alert("Please log in to your Rentique account before buying a product.");
            redirectToLogin();
            return;
        }

        if (!consentChk.checked) {
            alert("Please read and check the box to accept the Rental Agreement before proceeding.");
            consentChk.focus();
            return;
        }

        if (!eSignatureDataUrl) {
            alert("Please draw your legal digital signature on the canvas pad before completing checkout.");
            canvas.scrollIntoView({ behavior: 'smooth' });
            return;
        }

        const custName = document.getElementById('cust-name').value.trim();
        const custEmail = document.getElementById('cust-email').value.trim();
        const custPhone = document.getElementById('cust-phone').value.trim();

        if (!custName || !custEmail) {
            alert("Please provide customer name and email address.");
            return;
        }

        btnPay.disabled = true;
        btnPay.innerText = 'Creating YouPI-PG UPI Session...';

        const amountToCharge = isZeroPayMode
            ? 0
            : (selectedPaymentOption === 'FULL_UPFRONT' ? totalPayable : deposit);

        try {
            const authToken = getAuthToken();
            const sessRes = await fetch('/api/payments/youpi/create-session', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
                },
                body: JSON.stringify({
                    amount: amountToCharge,
                    demoMode: isZeroPayMode,
                    quotationId: quotation.quotationId,
                    quotation,
                    paymentOption: selectedPaymentOption,
                    customerDetails: { name: custName, email: custEmail, phone: custPhone }
                })
            });
            const sessData = await sessRes.json();
            if (sessRes.status === 401) {
                alert('Please log in to your Rentique account before completing payment.');
                redirectToLogin();
                return;
            }
            if (!sessRes.ok || !sessData.success || !sessData.session) {
                throw new Error(sessData.message || 'Could not start YouPI-PG session');
            }

            activeYoupiSession = sessData.session;
            try {
                localStorage.setItem('rentique_owner_sync', String(Date.now()));
                if (typeof BroadcastChannel !== 'undefined') {
                    new BroadcastChannel('rentique_orders').postMessage({ type: 'HOLD_CREATED', quotationId: quotation.quotationId });
                }
            } catch (_) {}
            document.getElementById('youpi-amount-display').innerText = `₹${Number(activeYoupiSession.amount).toLocaleString()}`;
            document.getElementById('youpi-vpa-display').innerText = activeYoupiSession.vpa;
            document.getElementById('youpi-ref-display').innerText = activeYoupiSession.transactionRef;
            const modalBadge = document.getElementById('youpi-modal-badge');
            if (modalBadge) {
                modalBadge.innerText = 'YouPI-PG • Direct UPI';
            }
            document.getElementById('youpi-mode-caption').innerText = 'GPay • PhonePe • Paytm • BHIM';

            const qrBox = document.getElementById('youpi-qr-container');
            if (activeYoupiSession.qrSvg) {
                qrBox.innerHTML = activeYoupiSession.qrSvg;
            } else {
                const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
                qrBox.innerHTML = `<span style="font-size:0.75rem;word-break:break-all;padding:8px;">${esc(activeYoupiSession.upiUri)}</span>`;
            }

            const intentLink = document.getElementById('youpi-intent-link');
            if (intentLink) intentLink.href = activeYoupiSession.upiUri;
            if (youpiUtrInput) youpiUtrInput.value = '';
            if (youpiErrEl) youpiErrEl.style.display = 'none';
            if (btnYoupiConfirmPaid) {
                btnYoupiConfirmPaid.style.display = 'block';
                btnYoupiConfirmPaid.innerText = `✓ I Have Paid ₹${Number(activeYoupiSession.amount).toLocaleString()} →`;
            }

            youpiModal.classList.add('active');

            youpiPollTimer = setInterval(async () => {
                if (!activeYoupiSession) return;
                try {
                    const authToken = getAuthToken();
                    const stRes = await fetch(`/api/payments/youpi/session/${activeYoupiSession.sessionId}`, {
                        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {}
                    });
                    if (stRes.ok) {
                        const stData = await stRes.json();
                        if (stData.session && (stData.session.status === 'OBSERVED_SUCCESS' || stData.session.status === 'RECONCILED')) {
                            clearInterval(youpiPollTimer);
                            youpiPollTimer = null;
                            await finalizeYoupiVerification(stData.session.utr || stData.session.transactionRef);
                        }
                    }
                } catch (e) { }
            }, 3000);
        } catch (err) {
            console.warn("Checkout error:", err);
            alert(err.message || "Payment initialization failed. Please try again.");
            btnPay.disabled = false;
            updatePaymentDisplay();
        }
    });

    const showConfirmation = (order) => {
        checkoutViewEl.style.display = 'none';
        confirmationViewEl.style.display = 'block';
        window.scrollTo({ top: 0, behavior: 'smooth' });

        document.getElementById('conf-order-id').innerText = order.id;
        document.getElementById('conf-payment-id').innerText = order.paymentReference || 'UTR-VERIFIED';
        document.getElementById('conf-pass-id').innerText = order.pickupDocumentId || ('DOC-PK-' + order.id.split('-')[1]);
        document.getElementById('conf-product-name').innerText = order.productName;
        document.getElementById('conf-dates').innerText = `${order.startDate} to ${order.endDate} (${order.durationDays} Days)`;
        const paidNum = Number(order.amountPaid ?? 0);
        const balNum = Number(order.balancePending ?? 0);
        document.getElementById('conf-amount-paid').innerText = `₹${paidNum.toLocaleString()} (${order.paymentOption === 'FULL_UPFRONT' ? 'Paid Full' : 'Deposit Held'})`;
        document.getElementById('conf-balance-pending').innerText = balNum > 0
            ? `₹${balNum.toLocaleString()} (Due at Pickup Handover)`
            : '₹0 (Settled in Full)';
    };

});
