function renderOperationsTable() {
    const tbody = document.getElementById('operations-table-body');
    if (!tbody) return;
    const orders = getFilteredOrders();

    if (orders.length === 0) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align: center; padding: 40px;">No operational records match the current filters.</td></tr>';
        return;
    }

    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));

    tbody.innerHTML = orders.map(o => {
        const statusBadgeClass = o.operationalStage === 'RESERVED' ? 'badge-reserved' :
            o.operationalStage === 'PICKUP_SCHEDULED' ? 'badge-scheduled' :
            o.operationalStage === 'WITH_CUSTOMER' ? 'badge-customer' :
            o.operationalStage === 'RETURN_DUE' ? 'badge-due' :
            o.operationalStage === 'RETURNED' ? 'badge-returned' : 'badge-overdue';

        const actualReturnDisplay = o.actualReturnDate
            ? esc(new Date(o.actualReturnDate).toLocaleDateString())
            : '<span style="color: var(--text-dim);">—</span>';

        return `
            <tr>
                <td><strong style="font-family: monospace; color: var(--gold-700);">${esc(o.id)}</strong></td>
                <td>
                    <strong style="font-size: 0.9rem;">${esc(o.customerName)}</strong>
                    <div style="font-size: 0.74rem; color: var(--text-muted);">${esc(o.customerPhone)}</div>
                </td>
                <td>
                    <div style="font-weight: 700;">${esc(o.productName)}</div>
                    <div style="font-size: 0.74rem; color: var(--text-dim); font-family: monospace;">Serial: ${esc(o.serialNumber)}</div>
                </td>
                <td>${Number(o.quantity || 1)}</td>
                <td>${esc(new Date(o.startDate).toLocaleDateString())}</td>
                <td><strong>${esc(new Date(o.endDate).toLocaleDateString())}</strong></td>
                <td>${actualReturnDisplay}</td>
                <td><span class="badge-pill ${statusBadgeClass}">${esc(o.operationalStage.replace('_', ' '))}</span></td>
                <td><span class="product-tag" style="font-size: 0.7rem;">${esc(o.invoiceStatus)}</span></td>
                <td style="text-align: right; white-space: nowrap;">
                    ${o.operationalStage === 'RESERVED' || o.operationalStage === 'PICKUP_SCHEDULED' ? `
                        <button class="btn btn-primary" onclick="openPickupModal('${esc(o.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.75rem;">
                            Handover ➔
                        </button>
                    ` : o.operationalStage === 'WITH_CUSTOMER' || o.operationalStage === 'RETURN_DUE' ? `
                        <button class="btn btn-primary" onclick="openReturnModal('${esc(o.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.75rem;">
                            Return ➔
                        </button>
                    ` : o.operationalStage === 'OVERDUE' ? `
                        <button class="btn btn-primary" onclick="openReturnModal('${esc(o.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.75rem; background: #dc2626;">
                            Return Overdue ➔
                        </button>
                    ` : `
                        <button class="btn btn-secondary" onclick="previewStudioPhoto('${esc(o.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.75rem;">
                            Inspect Condition
                        </button>
                    `}
                </td>
            </tr>
        `;
    }).join('');
}

function getFilteredOrders() {
    const q = (document.getElementById('op-search')?.value || '').toLowerCase().trim();
    const stage = document.getElementById('op-filter-stage')?.value || 'ALL';
    const dateF = document.getElementById('op-filter-date')?.value || 'ALL';
    const overdueOnly = Boolean(document.getElementById('op-filter-overdue-only')?.checked);

    let result = [...(operationsState.orders || [])];

    if (q) {
        result = result.filter(o =>
            o.id.toLowerCase().includes(q) ||
            o.customerName.toLowerCase().includes(q) ||
            o.productName.toLowerCase().includes(q) ||
            (o.unitId && o.unitId.toLowerCase().includes(q))
        );
    }

    if (stage !== 'ALL') result = result.filter(o => o.operationalStage === stage);
    if (overdueOnly) result = result.filter(o => o.operationalStage === 'OVERDUE');
    if (dateF === 'TODAY') {
        const todayStr = new Date().toDateString();
        result = result.filter(o =>
            o.isStartDateToday ||
            o.isEndDateToday ||
            new Date(o.startDate).toDateString() === todayStr ||
            new Date(o.endDate).toDateString() === todayStr
        );
    } else if (dateF === 'NEXT_48H') {
        const nowMs = Date.now();
        const horizonMs = nowMs + 48 * 60 * 60 * 1000;
        result = result.filter(o => {
            const sMs = new Date(o.startDate).getTime();
            const eMs = new Date(o.endDate).getTime();
            return (sMs >= nowMs && sMs <= horizonMs) || (eMs >= nowMs && eMs <= horizonMs);
        });
    } else if (dateF === 'THIS_WEEK') {
        const nowMs = Date.now();
        const weekMs = nowMs + 7 * 24 * 60 * 60 * 1000;
        result = result.filter(o => {
            const sMs = new Date(o.startDate).getTime();
            const eMs = new Date(o.endDate).getTime();
            return (sMs >= nowMs - 86400000 && sMs <= weekMs) || (eMs >= nowMs && eMs <= weekMs);
        });
    }

    return result;
}

function applyFilters() {
    renderKanbanBoard();
    renderOperationsTable();
}

function switchView(view) {
    operationsState.activeView = view;
    if (view === 'KANBAN') {
        document.getElementById('view-container-kanban').style.display = 'block';
        document.getElementById('view-container-table').style.display = 'none';
        document.getElementById('btn-view-kanban').classList.add('active');
        document.getElementById('btn-view-table').classList.remove('active');
    } else {
        document.getElementById('view-container-kanban').style.display = 'none';
        document.getElementById('view-container-table').style.display = 'block';
        document.getElementById('btn-view-kanban').classList.remove('active');
        document.getElementById('btn-view-table').classList.add('active');
    }
}

function exportOperationsCsv() {
    if (window.RentiqueDownloadCsv) {
        window.RentiqueDownloadCsv('/api/admin/reports/export-csv', 'rentique-operations.csv');
    } else {
        alert('Please sign in with an Owner or Staff account to export reports.');
    }
}
