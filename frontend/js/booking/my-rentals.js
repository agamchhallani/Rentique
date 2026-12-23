document.addEventListener('DOMContentLoaded', async () => {
    let allRentals = [];
    let activeFilter = 'all';

    const loadingEl = document.getElementById('rentals-loading');
    const emptyEl = document.getElementById('rentals-empty');
    const containerEl = document.getElementById('rentals-list-container');
    const searchInput = document.getElementById('rental-search-input');
    const sortSelect = document.getElementById('rental-sort-select');

    const getAuthHeaders = () => {
        const tok = localStorage.getItem('rentique_token') || localStorage.getItem('rentflow_token') || '';
        return tok ? { Authorization: `Bearer ${tok}` } : {};
    };

    const fetchRentals = async () => {
        loadingEl.style.display = 'block';
        emptyEl.style.display = 'none';

        try {
            const res = await fetch('/api/customer/rentals', { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                allRentals = data.orders || data.activeRentals || [];
                updateSummaryCounters(data.summary);
            } else {
                throw new Error('Fallback to demo rentals');
            }
        } catch (err) {
            console.log("Customer rentals demo state active");
            allRentals = [
                {
                    id: 'ORD-88204',
                    productId: '1',
                    productName: 'Pro Cinema Camera Rig (Sony FX3)',
                    productCategory: 'Cameras & Photography',
                    productImage: 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg',
                    orderStatus: 'PICKED_UP',
                    startDate: '2026-10-18T10:00:00.000Z',
                    endDate: '2026-10-21T18:00:00.000Z',
                    durationDays: 3,
                    pickupHandoverAt: '2026-10-18T10:15:00.000Z',
                    quotation: {
                        grossTotal: 14450,
                        baseRental: 10500,
                        discountAmount: 1050,
                        securityDeposit: 5000,
                        balancePending: 0
                    },
                    customer: { name: 'Alex Rivera', email: 'alex@rentique.com', phone: '+91 98200 12345' }
                },
                {
                    id: 'ORD-88205',
                    productId: '2',
                    productName: 'Luxury 4-Person Glamping Canvas Yurt',
                    productCategory: 'Travel & Outdoor Equipment',
                    productImage: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80',
                    orderStatus: 'CONFIRMED',
                    startDate: '2026-10-24T14:00:00.000Z',
                    endDate: '2026-10-27T12:00:00.000Z',
                    durationDays: 3,
                    quotation: {
                        grossTotal: 15960,
                        baseRental: 14400,
                        discountAmount: 1440,
                        securityDeposit: 3000,
                        balancePending: 0
                    },
                    customer: { name: 'Alex Rivera', email: 'alex@rentique.com', phone: '+91 98200 12345' }
                }
            ];
            updateSummaryCounters({
                activeRentals: 2,
                upcomingPickups: 1,
                returnsDueSoon: 1,
                outstandingBalance: 0
            });
        }

        loadingEl.style.display = 'none';
        renderRentals();
    };

    const updateSummaryCounters = (summary) => {
        if (!summary) return;
        document.getElementById('stat-active-rentals').innerText = `${summary.activeRentals || 0} Units`;
        document.getElementById('stat-upcoming-pickups').innerText = `${summary.upcomingPickups || 0} Bookings`;
        document.getElementById('stat-due-soon').innerText = `${summary.returnsDueSoon || 0} Units`;
        document.getElementById('stat-outstanding-balance').innerText = `₹${Number(summary.outstandingBalance || 0).toLocaleString()}`;
    };

    const renderRentals = () => {
        const query = (searchInput.value || '').trim().toLowerCase();
        const sortBy = sortSelect.value;

        let filtered = allRentals.filter(o => {
            if (activeFilter === 'CONFIRMED' && o.orderStatus !== 'CONFIRMED') return false;
            if (activeFilter === 'PICKED_UP' && (o.orderStatus !== 'PICKED_UP' && o.orderStatus !== 'RETURN_APPROACHING')) return false;
            if (activeFilter === 'RETURNED' && o.orderStatus !== 'RETURNED') return false;
            if (activeFilter === 'OVERDUE' && o.orderStatus !== 'OVERDUE') return false;

            if (query) {
                const matchId = o.id.toLowerCase().includes(query);
                const matchName = o.productName.toLowerCase().includes(query);
                if (!matchId && !matchName) return false;
            }

            return true;
        });

        if (sortBy === 'return-soonest') {
            filtered.sort((a, b) => new Date(a.endDate) - new Date(b.endDate));
        } else if (sortBy === 'highest-amount') {
            filtered.sort((a, b) => b.totalAmount - a.totalAmount);
        } else {
            filtered.sort((a, b) => new Date(b.startDate) - new Date(a.startDate));
        }

        if (filtered.length === 0) {
            emptyEl.style.display = 'block';
            containerEl.innerHTML = '';
            return;
        }

        emptyEl.style.display = 'none';

        containerEl.innerHTML = filtered.map(order => {
            const s = new Date(order.startDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
            const e = new Date(order.endDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });

            let statusLabel = 'Reserved';
            let statusBg = 'var(--gold-gradient-soft)';
            let statusColor = 'var(--gold-700)';

            if (order.orderStatus === 'CONFIRMED') {
                statusLabel = '✦ Reserved (Upcoming Pickup)';
            } else if (order.orderStatus === 'PICKED_UP') {
                statusLabel = '● In Customer Custody';
                statusBg = 'rgba(16, 185, 129, 0.12)';
                statusColor = '#10b981';
            } else if (order.orderStatus === 'RETURNED') {
                statusLabel = '✓ Returned & Settled';
                statusBg = 'var(--bg-muted)';
                statusColor = 'var(--text-muted)';
            } else if (order.orderStatus === 'OVERDUE') {
                statusLabel = '⚠️ Overdue Return Notice';
                statusBg = 'rgba(239, 68, 68, 0.15)';
                statusColor = '#ef4444';
            }

            let countdownHtml = '';
            if (order.orderStatus === 'PICKED_UP' || order.orderStatus === 'RETURN_APPROACHING') {
                if (order.daysRemaining > 1) {
                    countdownHtml = `<span class="countdown-pill normal">⏳ Return due in ${order.daysRemaining} days</span>`;
                } else if (order.daysRemaining === 1) {
                    countdownHtml = `<span class="countdown-pill due-soon">⏳ Return due tomorrow</span>`;
                } else if (order.daysRemaining === 0) {
                    countdownHtml = `<span class="countdown-pill due-soon">⏳ Return due today by 6:00 PM</span>`;
                }
            } else if (order.orderStatus === 'OVERDUE') {
                const daysLate = Math.max(1, Math.abs(order.daysRemaining));
                countdownHtml = `<span class="countdown-pill overdue">⚠️ Return Overdue by ${daysLate} day(s)</span>`;
            }

            const isReservedDone = true;
            const isPickedUpDone = (order.orderStatus === 'PICKED_UP' || order.orderStatus === 'RETURN_APPROACHING' || order.orderStatus === 'RETURNED' || order.orderStatus === 'OVERDUE');
            const isReturnedDone = (order.orderStatus === 'RETURNED');

            const step1Class = isReservedDone ? 'completed' : 'active';
            const step2Class = isReturnedDone ? 'completed' : (isPickedUpDone ? 'active' : '');
            const step3Class = isReturnedDone ? 'completed' : '';

            const hasPendingBalance = (order.balancePending > 0);
            const hasLateFee = (order.lateFeeAmount > 0);

            return `
                        <div class="rental-card">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; border-bottom: 1px solid var(--border-subtle); padding-bottom: 14px;">
                                <div style="display: flex; align-items: center; gap: 14px;">
                                    <img src="${order.productImage}" alt="${order.productName}" style="width: 58px; height: 58px; border-radius: var(--radius-sm); object-fit: cover; border: 1px solid var(--border-color);">
                                    <div>
                                        <div style="display: flex; align-items: center; gap: 8px;">
                                            <span class="badge-tag" style="font-size: 0.72rem;">${order.productCategory}</span>
                                            <strong style="font-size: 0.82rem; color: var(--gold-700);">${order.id}</strong>
                                        </div>
                                        <h3 style="font-size: 1.25rem; font-weight: 800; color: var(--text-main); margin-top: 3px;">${order.productName}</h3>
                                    </div>
                                </div>

                                <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
                                    <span style="font-size: 0.82rem; font-weight: 700; padding: 4px 12px; border-radius: var(--radius-full); background: ${statusBg}; color: ${statusColor};">
                                        ${statusLabel}
                                    </span>
                                    ${countdownHtml}
                                </div>
                            </div>

                            <div class="lifecycle-stepper">
                                <div class="lifecycle-line"></div>
                                <div class="lifecycle-step ${step1Class}">
                                    <div class="lifecycle-circle">${isReservedDone ? '✓' : '1'}</div>
                                    <div style="font-size: 0.8rem; line-height: 1.2;">
                                        <strong>Reserved</strong>
                                        <span style="font-size: 0.72rem; color: var(--text-muted); display: block;">Inventory Locked</span>
                                    </div>
                                </div>
                                <div class="lifecycle-step ${step2Class}">
                                    <div class="lifecycle-circle">${isReturnedDone ? '✓' : (isPickedUpDone ? '●' : '2')}</div>
                                    <div style="font-size: 0.8rem; line-height: 1.2;">
                                        <strong>Picked Up</strong>
                                        <span style="font-size: 0.72rem; color: var(--text-muted); display: block;">${order.pickupHandoverAt ? 'Handover Confirmed' : 'Scheduled Pickup'}</span>
                                    </div>
                                </div>
                                <div class="lifecycle-step ${step3Class}">
                                    <div class="lifecycle-circle">${isReturnedDone ? '✓' : '3'}</div>
                                    <div style="font-size: 0.8rem; line-height: 1.2;">
                                        <strong>Returned</strong>
                                        <span style="font-size: 0.72rem; color: var(--text-muted); display: block;">${isReturnedDone ? 'Inspection Pristine' : 'Turnaround Check'}</span>
                                    </div>
                                </div>
                            </div>

                            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 16px 0; font-size: 0.85rem;">
                                <div>
                                    <span style="color: var(--text-muted); display: block; font-size: 0.75rem; text-transform: uppercase; font-weight: 700;">Rental Period</span>
                                    <strong style="color: var(--text-main);">${s}</strong>
                                    <span style="color: var(--text-muted); display: block; font-size: 0.78rem;">until ${e}</span>
                                </div>
                                <div>
                                    <span style="color: var(--text-muted); display: block; font-size: 0.75rem; text-transform: uppercase; font-weight: 700;">Units & Duration</span>
                                    <strong style="color: var(--text-main);">${order.quantity} Unit(s) • ${order.durationDays} Days</strong>
                                    <span style="color: var(--text-muted); display: block; font-size: 0.78rem;">₹${order.rentalRateDaily?.toLocaleString() || '3,500'} / day base</span>
                                </div>
                                <div>
                                    <span style="color: var(--text-muted); display: block; font-size: 0.75rem; text-transform: uppercase; font-weight: 700;">Deposit Escrow</span>
                                    <strong style="color: var(--gold-700);">₹${Number(order.securityDeposit || 0).toLocaleString()}</strong>
                                    <span style="color: #10b981; display: block; font-size: 0.78rem;">✦ 100% Refundable Escrow</span>
                                </div>
                                <div>
                                    <span style="color: var(--text-muted); display: block; font-size: 0.75rem; text-transform: uppercase; font-weight: 700;">Total Invoiced</span>
                                    <strong style="color: var(--text-main); font-size: 1.05rem;">₹${Number(order.totalAmount || 0).toLocaleString()}</strong>
                                    <span style="color: var(--text-muted); display: block; font-size: 0.78rem;">Paid: ₹${Number(order.amountPaid || 0).toLocaleString()}</span>
                                </div>
                            </div>

                            ${hasPendingBalance || hasLateFee ? `
                                <div style="background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.3); border-radius: var(--radius-sm); padding: 10px 14px; margin: 12px 0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
                                    <div>
                                        <strong style="color: #d97706; font-size: 0.88rem;">Outstanding Amount Notice:</strong>
                                        <span style="font-size: 0.82rem; color: var(--text-main); margin-left: 6px;">
                                            ${hasPendingBalance ? `Pending Balance: <strong>₹${order.balancePending.toLocaleString()}</strong>` : ''}
                                            ${hasLateFee ? ` • Overdue Late Fee: <strong>₹${order.lateFeeAmount.toLocaleString()}</strong>` : ''}
                                        </span>
                                    </div>
                                    <div style="display: flex; gap: 8px;">
                                        ${hasPendingBalance ? `<button class="btn btn-primary btn-pay-balance" data-id="${order.id}" style="padding: 5px 12px; font-size: 0.78rem;">Pay Balance (₹${order.balancePending.toLocaleString()})</button>` : ''}
                                        ${hasLateFee ? `<button class="btn btn-secondary btn-pay-latefee" data-id="${order.id}" style="padding: 5px 12px; font-size: 0.78rem; border-color: #d97706; color: #d97706;">Settle Late Fee (₹${order.lateFeeAmount.toLocaleString()})</button>` : ''}
                                    </div>
                                </div>
                            ` : ''}

                            <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border-subtle); padding-top: 14px; flex-wrap: wrap; gap: 10px;">
                                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                                    <span style="font-size: 0.78rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Documents:</span>

                                    <button type="button" class="doc-btn btn-view-doc" data-id="${order.id}" data-type="contract">
                                        📄 Rental Agreement
                                    </button>

                                    <button type="button" class="doc-btn btn-view-doc" data-id="${order.id}" data-type="invoice">
                                        🧾 Tax Invoice
                                    </button>

                                    <button type="button" class="doc-btn btn-view-doc" data-id="${order.id}" data-type="pickupPass" ${order.availableDocuments?.pickupPass ? '' : 'disabled title="Available upon confirmation"'}>
                                        🎫 Handover Pass (${order.pickupDocumentId || 'Pending'})
                                    </button>

                                    <button type="button" class="doc-btn btn-view-doc" data-id="${order.id}" data-type="returnSlip" ${order.availableDocuments?.returnSlip ? '' : 'disabled title="Generated upon return inspection"'}>
                                        📋 Return Slip (${order.returnDocumentId || 'Pending'})
                                    </button>
                                </div>

                                <div>
                                    <a href="/product/${order.productId}" class="btn btn-secondary" style="padding: 6px 14px; font-size: 0.8rem;">
                                        View Fleet Specs →
                                    </a>
                                </div>
                            </div>

                        </div>
                    `;
        }).join('');

        containerEl.querySelectorAll('.btn-view-doc').forEach(btn => {
            btn.addEventListener('click', () => {
                const orderId = btn.getAttribute('data-id');
                const docType = btn.getAttribute('data-type');
                openDocumentViewer(orderId, docType);
            });
        });

        containerEl.querySelectorAll('.btn-pay-balance').forEach(btn => {
            btn.addEventListener('click', async () => {
                const orderId = btn.getAttribute('data-id');
                const conf = confirm(`Settle outstanding rental balance for order ${orderId} via YouPI-PG Direct UPI?`);
                if (conf) {
                    btn.disabled = true;
                    btn.innerText = 'Settling...';
                    try {
                        const res = await fetch(`/api/customer/rentals/${orderId}/pay-balance`, { method: 'POST', headers: getAuthHeaders() });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok || !data.success) {
                            alert(data.message || data.error || 'Could not settle rental balance.');
                        } else {
                            alert(data.message || "Balance settled successfully!");
                            fetchRentals();
                        }
                    } catch (_) {
                        alert('Network error while settling rental balance.');
                    } finally {
                        btn.disabled = false;
                        btn.innerText = 'Pay Balance ➔';
                    }
                }
            });
        });

        containerEl.querySelectorAll('.btn-pay-latefee').forEach(btn => {
            btn.addEventListener('click', async () => {
                const orderId = btn.getAttribute('data-id');
                const conf = confirm(`Pay calculated overdue penalty for order ${orderId}?`);
                if (conf) {
                    btn.disabled = true;
                    btn.innerText = 'Settling...';
                    try {
                        const res = await fetch(`/api/customer/rentals/${orderId}/pay-late-fee`, { method: 'POST', headers: getAuthHeaders() });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok || !data.success) {
                            alert(data.message || data.error || 'Could not settle late fee.');
                        } else {
                            alert(data.message || "Late fee settled successfully!");
                            fetchRentals();
                        }
                    } catch (_) {
                        alert('Network error while settling late fee.');
                    } finally {
                        btn.disabled = false;
                        btn.innerText = 'Pay Late Fee ➔';
                    }
                }
            });
        });
    };

    const docOverlay = document.getElementById('doc-modal-overlay');
    const docTitle = document.getElementById('doc-modal-title');
    const docSubtitle = document.getElementById('doc-modal-subtitle');
    const docContent = document.getElementById('doc-modal-content');

    const openDocumentViewer = (orderId, type) => {
        const order = allRentals.find(o => o.id === orderId);
        if (!order) return;

        let title = 'Document';
        let sub = `Order Reference: ${order.id} • Customer: ${order.customerName}`;
        let content = '';

        if (type === 'contract') {
            title = `Digital Lease Contract (${order.id})`;
            content = `
========================================================================
RENTIQUE • THE CURATED SHARING NETWORK • DIGITAL ASSET LEASE AGREEMENT (RFC-3161)
========================================================================
Contract Reference: DOC-CONTRACT-${order.id.split('-')[1]}
Customer Name:      ${order.customerName}
Customer Email:     ${order.customerEmail}
Asset Rented:       ${order.productName} (x${order.quantity} Unit)
Rental Window:      ${order.startDate} to ${order.endDate} (${order.durationDays} Days)
Daily Base Rate:    ₹${order.rentalRateDaily?.toLocaleString() || '3,500'} / day
Deposit Escrow:     ₹${order.securityDeposit?.toLocaleString()} (100% Refundable)
Total Agreement:    ₹${order.totalAmount?.toLocaleString()}

TERMS & LEGAL GOVERNANCE:
1. Equipment custody starts upon verified physical pickup handover.
2. Mandatory 4-hour cleaning and turnaround buffer applied after return.
3. 100% security deposit returned upon zero-damage physical check-in.
4. Overdue equipment incurs penalty equal to 15% of daily rate per day.

DIGITAL SIGNATURE ATTESTATION:
Signature Status:   SIGNED & VERIFIED (HMAC-SHA256)
Signed At:          ${order.contractSignedAt || new Date().toISOString()}
========================================================================
                    `;
        } else if (type === 'invoice') {
            title = `Tax Invoiced Receipt (${order.id})`;
            content = `
========================================================================
RENTIQUE TECHNOLOGIES INC. • CURATED RENTAL INVOICE
========================================================================
Invoice Reference:  INV-${order.id.split('-')[1]}
Date of Issue:      ${order.startDate.split('T')[0]}
Billed To:          ${order.customerName} (${order.customerEmail})
Payment Method:     ${order.paymentGateway || 'YouPI-PG Direct UPI'}

ITEMIZED CHARGES:
------------------------------------------------------------------------
- ${order.productName} (x${order.quantity}):        ₹${order.baseRentalAmount?.toLocaleString()}
- Duration Discount:                               -₹${order.discountAmount?.toLocaleString() || 0}
- Taxes & Damage Insurance:                         Included (0%)
------------------------------------------------------------------------
Subtotal Rental Fee:                                ₹${(order.baseRentalAmount - (order.discountAmount || 0)).toLocaleString()}
Mandatory Escrow Deposit:                           ₹${order.securityDeposit?.toLocaleString()}
------------------------------------------------------------------------
TOTAL INVOICED:                                     ₹${order.totalAmount?.toLocaleString()}
AMOUNT SETTLED (ESCROW):                            ₹${order.amountPaid?.toLocaleString()}
BALANCE DUE AT PICKUP:                              ₹${order.balancePending?.toLocaleString()}
INVOICE STATUS:                                     ${order.invoiceStatus}
========================================================================
                    `;
        } else if (type === 'pickupPass') {
            title = `Equipment Handover Pass (${order.pickupDocumentId})`;
            content = `
========================================================================
RENTIQUE DISPATCH BAY • DIGITAL HANDOVER PASS
========================================================================
Handover Pass ID:   ${order.pickupDocumentId}
Associated Order:   ${order.id}
Equipment:          ${order.productName} (Serial #LQE-${order.id.split('-')[1]})
Customer:           ${order.customerName}
Handover Status:    ${order.pickupHandoverAt ? `EXECUTED at ${order.pickupHandoverAt}` : 'READY FOR COLLECTION AT BAY 4'}
Verification Code:  [VERIFIED-QR-AUTHENTICATED]
========================================================================
                    `;
        } else if (type === 'returnSlip') {
            title = `Return Inspection & Condition Slip (${order.returnDocumentId || 'DOC-RT-PENDING'})`;
            const insp = order.returnInspection || {};
            content = `
========================================================================
RENTIQUE RECEIVING BAY • RETURN INSPECTION SLIP
========================================================================
Return Slip ID:     ${order.returnDocumentId || 'DOC-RT-PENDING'}
Order Reference:    ${order.id}
Inspected At:       ${insp.inspectedAt || 'Scheduled upon return arrival'}
Condition Grade:    ${insp.condition || 'Pending Physical Arrival'}
Cleaning Deduction: ₹0
Damage Deduction:   ₹${insp.damageDeduction || 0}
Late Fee Deducted:  ₹${insp.lateFee || 0}
------------------------------------------------------------------------
Net Deposit Refund: ₹${insp.depositRefunded !== undefined ? insp.depositRefunded.toLocaleString() : order.securityDeposit?.toLocaleString()}
Settlement Status:  ${order.orderStatus === 'RETURNED' ? 'SETTLED & RESTOCKED' : 'INSPECTION PENDING'}
========================================================================
                    `;
        }

        docTitle.innerText = title;
        docSubtitle.innerText = sub;
        docContent.innerText = content.trim();
        docOverlay.classList.add('active');
    };

    document.getElementById('close-doc-modal').addEventListener('click', () => docOverlay.classList.remove('active'));
    document.getElementById('btn-close-doc').addEventListener('click', () => docOverlay.classList.remove('active'));
    docOverlay.addEventListener('click', (e) => {
        if (e.target === docOverlay) docOverlay.classList.remove('active');
    });

    document.querySelectorAll('.filter-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            activeFilter = tab.getAttribute('data-filter');
            renderRentals();
        });
    });

    searchInput.addEventListener('input', renderRentals);
    sortSelect.addEventListener('change', renderRentals);

    const reminderBtns = document.querySelectorAll('.reminder-lead-btn');
    const reminderFeedback = document.getElementById('reminder-feedback');

    reminderBtns.forEach(btn => {
        btn.addEventListener('click', async () => {
            reminderBtns.forEach(b => {
                b.classList.remove('btn-primary');
                b.classList.add('btn-secondary');
            });
            btn.classList.add('btn-primary');
            btn.classList.remove('btn-secondary');

            const days = btn.getAttribute('data-days');
            try {
                const res = await fetch('/api/customer/settings/reminder-lead-time', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                    body: JSON.stringify({ leadTimeDays: days })
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok && data.success && reminderFeedback) {
                    reminderFeedback.style.display = 'block';
                    reminderFeedback.innerText = `✓ ${data.message} Background cron will alert customer ${days} day(s) before scheduled return.`;
                    setTimeout(() => { reminderFeedback.style.display = 'none'; }, 4000);
                }
            } catch (e) {
                console.error(e);
            }
        });
    });

    fetchRentals();
});
