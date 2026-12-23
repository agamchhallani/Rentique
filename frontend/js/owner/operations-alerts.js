function renderOverdueSection() {
    const container = document.getElementById('overdue-cards-container');
    const section = document.getElementById('overdue-section');
    if (!container || !section) return;

    const list = operationsState.overdueList || [];
    if (list.length === 0) {
        section.style.display = 'none';
        return;
    }
    section.style.display = 'block';

    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
    const safeTel = (p) => String(p || '').replace(/[^0-9+\-\s()]/g, '');

    container.innerHTML = list.map(o => `
        <div class="overdue-alert-card">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
                <strong style="font-family: monospace; color: #dc2626; font-size: 0.95rem;">${esc(o.id)}</strong>
                <span class="badge-pill badge-overdue">Past Deadline</span>
            </div>
            <h3 style="font-size: 1rem; font-weight: 800; margin-bottom: 4px;">${esc(o.productName)}</h3>
            <div style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 10px;">
                Customer: <strong>${esc(o.customerName)}</strong> (${esc(o.customerPhone)})
            </div>
            <div style="background: rgba(239, 68, 68, 0.08); border-radius: var(--radius-sm); padding: 8px 12px; font-size: 0.78rem; margin-bottom: 12px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
                    <span>Expected Return:</span>
                    <strong>${esc(new Date(o.endDate).toLocaleString())}</strong>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 3px;">
                    <span>Accrued Penalty Fee:</span>
                    <strong style="color: #dc2626;">₹${(o.lateFeeAmount || 720).toLocaleString()}</strong>
                </div>
                <div style="display: flex; justify-content: space-between;">
                    <span>Security Deposit in Escrow:</span>
                    <strong>₹${(o.securityDeposit || 0).toLocaleString()}</strong>
                </div>
            </div>
            <div style="display: flex; gap: 8px;">
                <button class="btn btn-primary" onclick="openReturnModal('${esc(o.id)}')" style="background: #dc2626; padding: 0.4rem 0.8rem; font-size: 0.78rem; flex: 1;">
                    Process Check-in ➔
                </button>
                <a href="tel:${esc(safeTel(o.customerPhone))}" class="btn btn-secondary" style="padding: 0.4rem 0.8rem; font-size: 0.78rem;">
                    📞 Call Client
                </a>
            </div>
        </div>
    `).join('');
}

function renderRemindersSection() {
    const container = document.getElementById('reminders-list-container');
    if (!container) return;
    const list = operationsState.remindersList || [];

    if (list.length === 0) {
        container.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 20px; color: var(--text-muted);">No returns due within the next 48 hours.</div>';
        return;
    }

    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));

    container.innerHTML = list.map(o => `
        <div style="background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: var(--radius); padding: 12px 14px; display: flex; flex-direction: column; gap: 6px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <strong style="font-size: 0.88rem;">${esc(o.customerName)}</strong>
                <span class="badge-pill badge-due">${o.hoursRemaining <= 4 ? 'Due in ' + Number(o.hoursRemaining || 0) + 'h' : 'Due Tomorrow'}</span>
            </div>
            <div style="font-size: 0.8rem; color: var(--text-muted);">${esc(o.productName)} (${esc(o.unitId)})</div>
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.75rem; margin-top: 4px; padding-top: 6px; border-top: 1px dashed var(--border-color);">
                <span style="color: #10b981;">✓ Email Alert Sent</span>
                <span style="color: var(--text-dim);">${esc(new Date(o.endDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</span>
            </div>
        </div>
    `).join('');
}

function renderMaintenanceSection() {
    const container = document.getElementById('maintenance-units-grid');
    if (!container) return;
    const units = operationsState.maintenanceUnits || [];

    if (units.length === 0) {
        container.innerHTML = '<div style="grid-column: 1/-1; padding: 20px; text-align: center; color: var(--text-muted);">No units currently locked in post-return turnaround buffer.</div>';
        return;
    }

    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));

    container.innerHTML = units.map(u => `
        <div style="background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: var(--radius); padding: 14px; display: flex; justify-content: space-between; align-items: center;">
            <div>
                <div style="display: flex; align-items: center; gap: 8px;">
                    <strong style="color: var(--gold-700);">${esc(u.unitId)}</strong>
                    <span style="font-size: 0.78rem; font-family: monospace; color: var(--text-dim);">${esc(u.serialNumber)}</span>
                    <span class="badge-pill badge-due">Turnaround</span>
                </div>
                <div style="font-size: 0.85rem; font-weight: 700; margin-top: 3px;">${esc(u.productName)}</div>
                <div style="font-size: 0.76rem; color: var(--text-muted); margin-top: 2px;">${esc(u.maintenanceStatus)}</div>
            </div>
            <button class="btn btn-secondary" onclick="completeTurnaround('${esc(u.unitId)}')" style="padding: 0.4rem 0.8rem; font-size: 0.78rem;">
                Release to Fleet ✓
            </button>
        </div>
    `).join('');
}

function updateReminderLeadTime(val) {
    alert(`Reminder lead time updated to ${val} day(s) before scheduled return.`);
}
