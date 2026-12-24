let operationsState = {
            orders: [],
            summary: {},
            overdueList: [],
            remindersList: [],
            maintenanceUnits: [],
            activeView: 'KANBAN',
            activeStageFilter: 'ALL',
            selectedOrderId: null
        };

        document.addEventListener('DOMContentLoaded', async () => {
            await fetchOperationsData();
        });

        async function fetchOperationsData() {
            try {
                const res = await fetch('/api/admin/operations', {
                    headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = await res.json();
                if (data.success) {
                    operationsState.orders = data.orders;
                    operationsState.summary = data.summary;
                    operationsState.overdueList = data.overdueList;
                    operationsState.remindersList = data.remindersList;
                    operationsState.maintenanceUnits = data.maintenanceUnits;

                    renderSummaryMetrics(data.summary);
                    renderKanbanBoard();
                    renderOperationsTable();
                    renderOverdueSection();
                    renderRemindersSection();
                    renderMaintenanceSection();
                    populateQuickDispatchProducts();
                }
            } catch (err) {
                console.error("Error loading operations:", err);
            }
        }

        function renderSummaryMetrics(s) {
            document.getElementById('stat-pickups-today').innerText = s.pickupsToday || 0;
            document.getElementById('stat-returns-today').innerText = s.returnsToday || 0;
            document.getElementById('stat-with-customer').innerText = s.withCustomer || 0;
            document.getElementById('stat-overdue-rentals').innerText = s.overdueRentals || 0;
            document.getElementById('stat-pending-inspection').innerText = s.pendingInspection || 0;
        }

        function renderKanbanBoard() {
            const stages = [
                { key: 'RESERVED', listId: 'list-stage-reserved', countId: 'count-stage-reserved' },
                { key: 'PICKUP_SCHEDULED', listId: 'list-stage-pickup-scheduled', countId: 'count-stage-pickup-scheduled' },
                { key: 'WITH_CUSTOMER', listId: 'list-stage-with-customer', countId: 'count-stage-with-customer' },
                { key: 'RETURN_DUE', listId: 'list-stage-return-due', countId: 'count-stage-return-due' },
                { key: 'RETURNED', listId: 'list-stage-returned', countId: 'count-stage-returned' },
                { key: 'OVERDUE', listId: 'list-stage-overdue', countId: 'count-stage-overdue' }
            ];

            const filteredOrders = getFilteredOrders();

            stages.forEach(st => {
                const stageOrders = filteredOrders.filter(o => o.operationalStage === st.key);
                document.getElementById(st.countId).innerText = stageOrders.length;
                const container = document.getElementById(st.listId);

                if (stageOrders.length === 0) {
                    container.innerHTML = `
                        <div style="text-align: center; padding: 30px 10px; color: var(--text-muted); font-size: 0.78rem;">
                            No orders in this stage.
                        </div>
                    `;
                    return;
                }

                container.innerHTML = stageOrders.map(o => createOperationCardHtml(o)).join('');
            });
        }

        function createOperationCardHtml(o) {
            const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
            const safeUrl = (u) => esc(window.RentiqueSafeUrl ? window.RentiqueSafeUrl(u, 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80') : (u || 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80'));
            const statusBadgeClass = o.operationalStage === 'PENDING_PAYMENT' ? 'badge-due' :
                o.operationalStage === 'RESERVED' ? 'badge-reserved' :
                o.operationalStage === 'PICKUP_SCHEDULED' ? 'badge-scheduled' :
                o.operationalStage === 'WITH_CUSTOMER' ? 'badge-customer' :
                o.operationalStage === 'RETURN_DUE' ? 'badge-due' :
                o.operationalStage === 'RETURNED' ? 'badge-returned' : 'badge-overdue';
            const stageLabel = o.operationalStage === 'PENDING_PAYMENT'
                ? 'PENDING DEMAND'
                : String(o.operationalStage || '').replace(/_/g, ' ');

            const invoiceBadge = o.invoiceStatus === 'AWAITING_PAYMENT' || o.operationalStage === 'PENDING_PAYMENT'
                ? '<span style="color: #d97706; font-weight: 700; font-size: 0.72rem;">⏳ Unconfirmed / Pending</span>'
                : o.invoiceStatus === 'PAID_FULL'
                ? '<span style="color: #10b981; font-weight: 700; font-size: 0.72rem;">● Paid Full</span>'
                : o.invoiceStatus === 'LATE_FEE_ACCRUING'
                ? '<span style="color: #ef4444; font-weight: 700; font-size: 0.72rem;">⚠️ Late Fee Due</span>'
                : '<span style="color: var(--gold-700); font-weight: 700; font-size: 0.72rem;">● Partial Deposit</span>';

            let actionButtons = '';
            if (o.operationalStage === 'PENDING_PAYMENT') {
                actionButtons = `
                    <div style="display: flex; gap: 6px; width: 100%;">
                        <button class="btn btn-primary" onclick="confirmPendingDeal('${esc(o.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.74rem; flex: 1;">
                            Confirm Deal ✓
                        </button>
                        <button class="btn btn-secondary" onclick="releasePendingHold('${esc(o.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.74rem;">
                            Release
                        </button>
                    </div>
                `;
            } else if (o.operationalStage === 'RESERVED' || o.operationalStage === 'PICKUP_SCHEDULED') {
                actionButtons = `
                    <button class="btn btn-primary" onclick="openPickupModal('${esc(o.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.75rem;">
                        Confirm Handover ➔
                    </button>
                `;
            } else if (o.operationalStage === 'WITH_CUSTOMER' || o.operationalStage === 'RETURN_DUE') {
                actionButtons = `
                    <button class="btn btn-primary" onclick="openReturnModal('${esc(o.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.75rem;">
                        Process Return ➔
                    </button>
                `;
            } else if (o.operationalStage === 'OVERDUE') {
                actionButtons = `
                    <button class="btn btn-primary" onclick="openReturnModal('${esc(o.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.75rem; background: #dc2626;">
                        Overdue Check-in ➔
                    </button>
                `;
            } else if (o.operationalStage === 'RETURNED') {
                actionButtons = `
                    <button class="btn btn-secondary" onclick="previewStudioPhoto('${esc(o.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.75rem;">
                        📸 Photo Compare
                    </button>
                `;
            }

            return `
                <div class="operation-card">
                    <div class="op-card-top">
                        <span class="op-order-pill">${esc(o.id)}</span>
                        <span class="badge-pill ${statusBadgeClass}">${esc(stageLabel)}</span>
                    </div>

                    <div class="op-item-row">
                        <img src="${safeUrl(o.productImage)}" alt="${esc(o.productName)}" class="op-thumb" onerror="this.src='https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80'">
                        <div class="op-item-info">
                            <h4>${esc(o.productName)}</h4>
                            <div style="font-size: 0.74rem; color: var(--text-dim); font-family: monospace;">Tag: ${esc(o.unitId)} • Qty: ${Number(o.quantity || 1)}</div>
                        </div>
                    </div>

                    <div class="op-dates-box">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                            <span style="color: var(--text-muted);">Customer:</span>
                            <strong>${esc(o.customerName)}</strong>
                        </div>
                        <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
                            <span style="color: var(--text-muted);">Pickup:</span>
                            <span>${new Date(o.startDate).toLocaleDateString()}</span>
                        </div>
                        <div style="display: flex; justify-content: space-between;">
                            <span style="color: var(--text-muted);">Return Due:</span>
                            <span style="font-weight: 700;">${new Date(o.endDate).toLocaleDateString()}</span>
                        </div>
                    </div>

                    <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.75rem;">
                        <span>Invoice: ${invoiceBadge}</span>
                        <span style="font-weight: 700;">₹${(o.totalAmount || 0).toLocaleString()}</span>
                    </div>

                    <div class="op-card-actions">
                        ${actionButtons}
                    </div>
                </div>
            `;
        }

        if (typeof window !== 'undefined' && window.RentiqueOwnerSync) {
            window.RentiqueOwnerSync.onOrderUpdate(async function () {
                if (typeof fetchOperationsData === 'function') await fetchOperationsData();
            });
        }
