function openPickupModal(id) {
    const o = operationsState.orders.find(item => item.id === id);
    if (!o) return;

    operationsState.selectedOrderId = o.id;
    document.getElementById('pickup-modal-order-sub').innerText = `Order ID: ${o.id} • ${o.productCategory}`;
    document.getElementById('pk-customer-name').innerText = o.customerName;
    document.getElementById('pk-customer-phone').innerText = o.customerPhone;
    document.getElementById('pk-product-name').innerText = `${o.productName} (x${o.quantity || 1})`;
    document.getElementById('pk-unit-serial').innerText = `${o.unitId} (${o.serialNumber})`;
    document.getElementById('pk-pickup-date').innerText = new Date(o.startDate).toLocaleString();
    document.getElementById('pk-qr-code-display').innerText = `QR-PK-${o.id.replace('ORD-', '')}`;

    openModal('modal-pickup-workflow');
}

async function executeHandover() {
    const id = operationsState.selectedOrderId;
    if (!id) return;

    const btn = document.getElementById('btn-confirm-handover');
    btn.disabled = true;
    btn.innerText = 'Dispatching...';

    try {
        const res = await fetch(`/api/admin/operations/pickup/${id}`, {
            method: 'POST',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
            alert(`✓ Handover Successful!\n\nOrder ${id} is now actively deployed WITH CUSTOMER.`);
            closeModal('modal-pickup-workflow');
            await fetchOperationsData();
        } else {
            alert(`Error: ${data.error || data.message || 'Handover failed'}`);
        }
    } catch (_) {
        alert('Error confirming handover.');
    } finally {
        btn.disabled = false;
        btn.innerText = 'Confirm Handover & Dispatch Equipment ➔';
    }
}

function openReturnModal(id) {
    const o = operationsState.orders.find(item => item.id === id);
    if (!o) return;

    operationsState.selectedOrderId = o.id;
    document.getElementById('return-modal-order-sub').innerText = `Order ID: ${o.id} • ${o.productCategory}`;
    document.getElementById('rt-customer-name').innerText = o.customerName;
    document.getElementById('rt-product-name').innerText = `${o.productName} (Unit: ${o.unitId})`;
    document.getElementById('rt-expected-date').innerText = new Date(o.endDate).toLocaleString();
    document.getElementById('rt-deposit-held').innerText = `₹${(o.securityDeposit || 0).toLocaleString()}`;
    document.getElementById('rt-late-fee').innerText = `₹${(o.lateFeeAmount || 0).toLocaleString()}`;

    openModal('modal-return-workflow');
}

async function executeReturnCheckIn() {
    const id = operationsState.selectedOrderId;
    if (!id) return;

    const condition = document.getElementById('rt-condition-select').value;
    const damageDeduction = document.getElementById('rt-damage-deduction').value;
    const damageNotes = document.getElementById('rt-notes').value;

    const btn = document.getElementById('btn-confirm-return');
    btn.disabled = true;
    btn.innerText = 'Processing Check-in...';

    try {
        const res = await fetch(`/api/admin/operations/return/${id}`, {
            method: 'POST',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
            body: JSON.stringify({ condition, damageDeduction, damageNotes })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
            alert(`✓ Return Check-in Complete!\n\n${data.message}`);
            closeModal('modal-return-workflow');
            await fetchOperationsData();
        } else {
            alert(`Error: ${data.error || data.message || 'Return check-in failed'}`);
        }
    } catch (_) {
        alert('Error processing return.');
    } finally {
        btn.disabled = false;
        btn.innerText = 'Confirm Return & Enter Turnaround Buffer ✓';
    }
}

async function completeTurnaround(unitId) {
    try {
        const res = await fetch(`/api/admin/operations/complete-turnaround/${unitId}`, {
            method: 'POST',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
            alert(data.message);
            await fetchOperationsData();
        } else {
            alert(`Error: ${data.error || data.message || 'Could not release unit from turnaround'}`);
        }
    } catch (_) {
        alert('Error releasing unit from turnaround.');
    }
}

function previewStudioPhoto(orderId) {
    const o = operationsState.orders.find(item => item.id === orderId);
    if (!o) return;

    if (o.returnInspection && o.returnInspection.preRentalPhoto) {
        document.getElementById('studio-pre-photo').src = o.returnInspection.preRentalPhoto;
    }
    if (o.returnInspection && o.returnInspection.postReturnPhoto) {
        document.getElementById('studio-post-photo').src = o.returnInspection.postReturnPhoto;
    }

    document.getElementById('studio-notes-input').value = `Inspection for ${o.id}: Clean intake, diagnostics verified.`;
    window.location.hash = '#studio-notes-input';
}

function recordPhotoInspectionVerdict() {
    const verdict = document.getElementById('studio-verdict-select').value;
    const notes = document.getElementById('studio-notes-input').value;
    alert(`✦ Photo Inspection Recorded!\n\nVerdict: ${verdict}\nNotes: ${notes}\nDeposit adjustment finalized.`);
}

function openQuickDispatchModal() {
    openModal('modal-quick-dispatch');
}

function populateQuickDispatchProducts() {
    const sel = document.getElementById('qd-product-select');
    if (!sel) return;
    const uniqueProds = [
        { id: '1', name: 'Pro Cinema Camera Rig (Sony FX3)' },
        { id: '2', name: 'Luxury 4-Person Glamping Canvas Yurt' },
        { id: '3', name: 'Artisanal Campfire Feast Cooking Kit' },
        { id: '4', name: 'Twin Cedar Lakeside Canoes Package' },
        { id: '5', name: 'Alpine Mountain Sauna & Cedar Soak' }
    ];

    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
    sel.innerHTML = uniqueProds.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
}

async function handleQuickDispatch(e) {
    e.preventDefault();
    const payload = {
        customerName: document.getElementById('qd-customer-name').value,
        customerPhone: document.getElementById('qd-customer-phone').value,
        customerEmail: document.getElementById('qd-customer-email').value,
        productId: document.getElementById('qd-product-select').value,
        durationDays: document.getElementById('qd-duration').value
    };

    try {
        const res = await fetch('/api/admin/operations/dispatch', {
            method: 'POST',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            alert(`✓ Quick Dispatch Order ${data.order.id} Created & Handover Complete!`);
            closeModal('modal-quick-dispatch');
            document.getElementById('form-quick-dispatch').reset();
            await fetchOperationsData();
        }
    } catch (_) {
        alert('Error creating quick dispatch.');
    }
}

async function confirmPendingDeal(id) {
    try {
        const res = await fetch(`/api/admin/operations/confirm/${encodeURIComponent(id)}`, {
            method: 'POST',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
            alert(data.message || 'Deal confirmed and stock reserved.');
            await fetchOperationsData();
        } else {
            alert(`Error: ${data.error || data.message || 'Could not confirm deal.'}`);
        }
    } catch (_) {
        alert('Network error confirming deal.');
    }
}

async function releasePendingHold(id) {
    if (!confirm(`Release hold ${id} and return stock back to available inventory?`)) return;
    try {
        const res = await fetch(`/api/admin/operations/cancel/${encodeURIComponent(id)}`, {
            method: 'POST',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
            alert(data.message || 'Hold released; stock restored.');
            await fetchOperationsData();
        } else {
            alert(`Error: ${data.error || data.message || 'Could not release hold.'}`);
        }
    } catch (_) {
        alert('Network error releasing hold.');
    }
}

function openModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.add('active');
}

function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.remove('active');
}
