document.addEventListener('DOMContentLoaded', () => {
    const user = localStorage.getItem('rentique_user') || localStorage.getItem('rentflow_user');
    const role = (localStorage.getItem('rentique_role') || localStorage.getItem('rentflow_role') || '').toLowerCase();
    const token = localStorage.getItem('rentique_token') || localStorage.getItem('rentflow_token');
    const isOwner = Boolean(user && (role === 'seller' || role === 'owner' || role === 'admin' || role === 'staff'));

    if (user) {
        const label = document.getElementById('user-display-label');
        if (label) label.innerText = `(${user})`;
    }

    async function loadPortalData() {
        const valEl = document.getElementById('dash-total-value');
        const activeEl = document.getElementById('dash-active-count');
        const escrowEl = document.getElementById('dash-escrow-total');
        const listEl = document.getElementById('dash-live-orders-list');
        if (!listEl) return;

        try {
            const headers = token ? { Authorization: `Bearer ${token}` } : {};
            const endpoint = isOwner ? '/api/admin/operations' : '/api/customer/dashboard';
            const res = await fetch(endpoint, { headers });
            if (!res.ok) {
                listEl.innerHTML = `
                    <div style="padding: 18px; background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: var(--radius); color: var(--text-muted); font-size: 0.9rem;">
                        Please sign in with an authorized account to load live reservations.
                    </div>
                `;
                return;
            }
            const data = await res.json();

            let orders = [];
            if (isOwner && Array.isArray(data.orders)) {
                orders = data.orders;
            } else if (Array.isArray(data.activeRentals) || Array.isArray(data.pastOrders)) {
                orders = [...(data.activeRentals || []), ...(data.pastOrders || [])];
            }

            const totalVal = orders.reduce((s, o) => s + Number(o.pricing?.totalAmount ?? o.totalAmount ?? 0), 0);
            const escrowVal = orders.reduce((s, o) => s + Number(o.pricing?.securityDeposit ?? o.securityDeposit ?? 0), 0);
            const activeCount = orders.filter(o =>
                ['PENDING_PAYMENT', 'RESERVED', 'PICKUP_SCHEDULED', 'WITH_CUSTOMER', 'RETURN_DUE', 'OVERDUE'].includes(o.status || o.operationalStage)
            ).length;

            if (valEl) valEl.innerText = `₹${totalVal.toLocaleString()}`;
            if (activeEl) activeEl.innerText = `${activeCount} Gear Kit${activeCount === 1 ? '' : 's'}`;
            if (escrowEl) escrowEl.innerText = `₹${escrowVal.toLocaleString()}`;

            if (orders.length === 0) {
                listEl.innerHTML = `
                    <div style="padding: 18px; background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: var(--radius); color: var(--text-muted); font-size: 0.9rem;">
                        No active reservations yet. Completed customer checkouts appear here immediately.
                    </div>
                `;
                return;
            }

            const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
            listEl.innerHTML = orders.slice(0, 12).map(o => {
                const ordId = o.orderNumber || o.id || o._id;
                const prodName = o.productName || o.items?.[0]?.productName || 'Equipment Asset';
                const cust = o.customerName || o.customerDetails?.name || o.customerEmail || 'Customer';
                const stage = o.operationalStage || o.status || 'RESERVED';
                const start = (o.startDate || '').split('T')[0];
                const end = (o.endDate || '').split('T')[0];
                const paid = Number(o.pricing?.amountPaid ?? o.amountPaid ?? 0);
                return `
                    <div style="display: flex; justify-content: space-between; align-items: center; padding: 14px 18px; background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: var(--radius); flex-wrap: wrap; gap: 10px;">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <span style="font-size: 1.6rem;">📦</span>
                            <div>
                                <strong style="font-size: 1rem;">${esc(prodName)}</strong>
                                <p style="font-size: 0.8rem; color: var(--text-muted);">Order: #${esc(ordId)} • Customer: ${esc(cust)} • ${esc(start)} to ${esc(end)} • Paid: ₹${paid.toLocaleString()}</p>
                            </div>
                        </div>
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <span class="stock-status">${esc(stage)}</span>
                            <a href="${isOwner ? 'admin-operations.html' : 'my-rentals.html'}" class="btn btn-secondary" style="padding: 6px 14px; font-size: 0.8rem;">
                                ${isOwner ? 'Manage in Operations →' : 'View Rental →'}
                            </a>
                        </div>
                    </div>
                `;
            }).join('');
        } catch (err) {
            console.warn('Could not load live portal orders:', err);
        }
    }

    loadPortalData();

    window.addEventListener('storage', (e) => {
        if (e.key === 'rentique_owner_sync') loadPortalData();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') loadPortalData();
    });
    if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('rentique_orders');
        ch.onmessage = () => loadPortalData();
    }
});
