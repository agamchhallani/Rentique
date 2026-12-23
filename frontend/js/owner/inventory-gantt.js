function renderGanttGrid() {
    const root = document.getElementById('gantt-grid-root');
    if (!root) return;

    const startDay = new Date(BASE_DATE);
    startDay.setDate(startDay.getDate() - 4 + inventoryState.ganttStartOffset);
    startDay.setHours(0, 0, 0, 0);

    const days = [];
    for (let i = 0; i < 12; i++) {
        const d = new Date(startDay);
        d.setDate(d.getDate() + i);
        days.push(d);
    }

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const d1 = days[0];
    const dLast = days[days.length - 1];
    const labelEl = document.getElementById('gantt-date-label');
    if (labelEl) {
        labelEl.innerText = `${monthNames[d1.getMonth()]} ${d1.getDate()}, ${d1.getFullYear()} – ${monthNames[dLast.getMonth()]} ${dLast.getDate()}, ${dLast.getFullYear()}`;
    }

    let html = `
        <div class="gantt-days-row">
            <div style="padding: 10px 14px; text-align: left; border-right: 1px solid var(--border-color);">
                Serialized Fleet Asset
            </div>
            ${days.map(d => {
                const isToday = d.getDate() === BASE_DATE.getDate() && d.getMonth() === BASE_DATE.getMonth();
                return `
                    <div class="gantt-day-col ${isToday ? 'today' : ''}">
                        <div>${monthNames[d.getMonth()]} ${d.getDate()}</div>
                        <div style="font-size: 0.68rem; font-weight: normal; opacity: 0.85;">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]}</div>
                    </div>
                `;
            }).join('')}
        </div>
    `;

    const timelineStartMs = days[0].getTime();
    const timelineTotalMs = 12 * 24 * 60 * 60 * 1000;
    const units = inventoryState.calendarTimeline || [];

    html += units.map(unit => {
        const statusBadgeClass = unit.status === 'AVAILABLE' ? 'badge-available' :
            unit.status === 'WITH_CUSTOMER' ? 'badge-customer' :
            unit.status === 'OVERDUE' ? 'badge-overdue' :
            unit.status === 'RESERVED' ? 'badge-reserved' : 'badge-maintenance';

        const blocksHtml = (unit.blocks || []).map(b => {
            const bStart = new Date(b.startDate).getTime();
            const bEnd = new Date(b.endDate).getTime();

            if (bEnd < timelineStartMs || bStart > (timelineStartMs + timelineTotalMs)) {
                return '';
            }

            const clampedStart = Math.max(timelineStartMs, bStart);
            const clampedEnd = Math.min(timelineStartMs + timelineTotalMs, bEnd);
            const leftPct = ((clampedStart - timelineStartMs) / timelineTotalMs) * 100;
            const widthPct = Math.max(1.5, ((clampedEnd - clampedStart) / timelineTotalMs) * 100);

            let barClass = 'bar-active';
            if (b.type === 'BUFFER') barClass = 'bar-buffer';
            else if (b.status === 'OVERDUE') barClass = 'bar-overdue';
            else if (b.status === 'RESERVED') barClass = 'bar-reserved';
            else if (b.type === 'MAINTENANCE') barClass = 'bar-maintenance';

            const clickData = encodeURIComponent(JSON.stringify({
                ...b,
                unitId: unit.unitId,
                serialNumber: unit.serialNumber,
                productName: unit.productName
            }));

            return `
                <div class="gantt-bar ${barClass}"
                     style="left: ${leftPct}%; width: ${widthPct}%;"
                     onclick="inspectAllocation('${clickData}')"
                     title="${b.title || b.type}">
                    ${b.title || b.type}
                </div>
            `;
        }).join('');

        return `
            <div class="gantt-unit-row">
                <div class="gantt-unit-label" title="${unit.unitId} • ${unit.productName}">
                    <div>
                        <span style="font-weight: 700; color: var(--gold-700);">${unit.unitId}</span>
                        <div style="font-size: 0.72rem; color: var(--text-muted);">${unit.serialNumber}</div>
                    </div>
                    <span class="badge-pill ${statusBadgeClass}" style="font-size: 0.65rem; padding: 2px 6px;">${unit.status}</span>
                </div>
                <div class="gantt-track-area">${blocksHtml}</div>
            </div>
        `;
    }).join('');

    root.innerHTML = html;
}

function shiftGantt(days) {
    inventoryState.ganttStartOffset += days;
    renderGanttGrid();
}

function resetGanttToday() {
    inventoryState.ganttStartOffset = 0;
    renderGanttGrid();
}

function inspectAllocation(encodedJson) {
    let data;
    try {
        data = JSON.parse(decodeURIComponent(encodedJson));
    } catch (_) {
        return;
    }
    const title = document.getElementById('res-modal-title');
    const content = document.getElementById('res-modal-content');
    if (!title || !content) return;
    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));

    if (data.type === 'BUFFER') {
        title.innerText = '⏱️ Post-Rental Turnaround Buffer';
        content.innerHTML = `
            <div style="background: var(--gold-gradient-soft); border: 1px solid var(--border-color); border-radius: var(--radius-sm); padding: 12px; margin-bottom: 14px;">
                <div style="font-weight: 800; color: var(--gold-700); margin-bottom: 4px;">Mandatory Turnaround Hold</div>
                <div style="color: var(--text-main); font-size: 0.85rem;">${esc(data.notes)}</div>
            </div>
            <div style="display: grid; grid-template-columns: 140px 1fr; gap: 8px;">
                <strong>Associated Order:</strong> <span>${esc(data.orderId)}</span>
                <strong>Unit Tag:</strong> <span>${esc(data.unitId)}</span>
                <strong>Parent Equipment:</strong> <span>${esc(data.productName)}</span>
                <strong>Buffer Duration:</strong> <span>${Number(data.bufferHours || 0)} Hours Non-Bookable Window</span>
                <strong>Buffer Start:</strong> <span>${esc(new Date(data.startDate).toLocaleString())}</span>
                <strong>Ready For Dispatch:</strong> <span>${esc(new Date(data.endDate).toLocaleString())}</span>
            </div>
        `;
    } else {
        title.innerText = `📋 Booking: ${data.orderId || data.title}`;
        content.innerHTML = `
            <div style="display: grid; grid-template-columns: 140px 1fr; gap: 8px;">
                <strong>Customer Name:</strong> <span>${esc(data.customerName || 'N/A')}</span>
                <strong>Customer Email:</strong> <span>${esc(data.customerEmail || 'N/A')}</span>
                <strong>Phone:</strong> <span>${esc(data.customerPhone || 'N/A')}</span>
                <strong>Assigned Unit:</strong> <span>${esc(data.unitId)} (${esc(data.serialNumber)})</span>
                <strong>Rental Item:</strong> <span>${esc(data.productName)}</span>
                <strong>Booking Start:</strong> <span>${esc(new Date(data.startDate).toLocaleString())}</span>
                <strong>Return Due:</strong> <span>${esc(new Date(data.endDate).toLocaleString())}</span>
                <strong>Total Amount:</strong> <span>₹${(data.totalAmount || 0).toLocaleString()}</span>
                <strong>Current Status:</strong> <span class="badge-pill badge-available">${esc(data.status)}</span>
            </div>
            ${data.notes ? `<div style="margin-top: 14px; padding: 10px; background: var(--bg-muted); border-radius: var(--radius-sm); font-size: 0.82rem; color: var(--text-muted);">${data.notes}</div>` : ''}
        `;
    }

    openModal('modal-reservation-inspector');
}
