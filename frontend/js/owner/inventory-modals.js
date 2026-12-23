function openAddProductModal() {
    openModal('modal-add-product');
}

async function handleCreateProduct(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-submit-add');
    btn.disabled = true;
    btn.innerText = 'Provisioning...';

    const payload = {
        name: document.getElementById('add-p-name').value,
        sku: document.getElementById('add-p-sku').value,
        category: document.getElementById('add-p-category').value,
        stockCount: document.getElementById('add-p-stock').value,
        imageUrl: document.getElementById('add-p-image').value,
        description: document.getElementById('add-p-desc').value,
        dailyRate: document.getElementById('add-p-daily').value,
        hourlyRate: document.getElementById('add-p-hourly').value,
        weeklyRate: document.getElementById('add-p-weekly').value,
        securityDeposit: document.getElementById('add-p-deposit').value,
        maintenanceBufferHours: document.getElementById('add-p-buffer').value,
        isRentable: document.getElementById('add-p-rentable').checked
    };

    try {
        const res = await fetch('/api/admin/inventory/products', {
            method: 'POST',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await res.json().catch(() => ({}));
        if (res.ok && result.success) {
            alert(`✨ Success! Product "${result.product.name}" and ${payload.stockCount} serialized units were provisioned into inventory.`);
            closeModal('modal-add-product');
            document.getElementById('form-add-product').reset();
            await fetchInventoryData();
            await fetchCalendarData();
        } else {
            alert(`Error: ${result.error || 'Failed to save product'}`);
        }
    } catch (_) {
        alert('Network error saving product.');
    } finally {
        btn.disabled = false;
        btn.innerText = 'Publish Asset +';
    }
}

function openEditProductModal(id) {
    const p = inventoryState.products.find(item => item.id === id);
    if (!p) return;

    document.getElementById('edit-p-id').value = p.id;
    document.getElementById('edit-p-name').value = p.name;
    document.getElementById('edit-p-category').value = p.category;
    document.getElementById('edit-p-stock').value = p.stockCount;
    document.getElementById('edit-p-daily').value = p.dailyRate || p.price;
    document.getElementById('edit-p-buffer').value = p.maintenanceBufferHours !== undefined ? p.maintenanceBufferHours : 4;
    document.getElementById('edit-p-deposit').value = p.securityDeposit || 0;
    document.getElementById('edit-p-desc').value = p.description || '';
    document.getElementById('edit-p-rentable').checked = p.isRentable !== false;

    openModal('modal-edit-product');
}

async function handleSaveEditProduct(e) {
    e.preventDefault();
    const id = document.getElementById('edit-p-id').value;
    const payload = {
        name: document.getElementById('edit-p-name').value,
        category: document.getElementById('edit-p-category').value,
        stockCount: document.getElementById('edit-p-stock').value,
        dailyRate: document.getElementById('edit-p-daily').value,
        maintenanceBufferHours: document.getElementById('edit-p-buffer').value,
        securityDeposit: document.getElementById('edit-p-deposit').value,
        description: document.getElementById('edit-p-desc').value,
        isRentable: document.getElementById('edit-p-rentable').checked
    };

    try {
        const res = await fetch(`/api/admin/inventory/products/${id}`, {
            method: 'PUT',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await res.json().catch(() => ({}));
        if (res.ok && result.success) {
            alert('✦ Product updated successfully!');
            closeModal('modal-edit-product');
            await fetchInventoryData();
            await fetchCalendarData();
        } else {
            alert(`Error: ${result.error || result.message || 'Failed to update product'}`);
        }
    } catch (_) {
        alert('Error updating product.');
    }
}

async function quickEditBuffer(productId, currentHours) {
    const input = prompt('Configure Mandatory Post-Rental Turnaround Buffer (Hours):\n\nUnits will be non-bookable for this window following check-in:', currentHours);
    if (input === null) return;
    const hours = parseInt(input, 10);
    if (isNaN(hours) || hours < 0) return alert('Please enter a valid positive number of hours.');

    try {
        const res = await fetch(`/api/admin/inventory/products/${productId}/buffer`, {
            method: 'PUT',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
            body: JSON.stringify({ maintenanceBufferHours: hours })
        });
        const result = await res.json();
        if (result.success) {
            await fetchInventoryData();
            await fetchCalendarData();
        }
    } catch (_) {
        alert('Error saving buffer configuration.');
    }
}

async function openUnitsModal(productId) {
    const p = inventoryState.products.find(item => item.id === productId);
    if (!p) return;

    document.getElementById('units-modal-title').innerText = `Units: ${p.name}`;
    document.getElementById('units-modal-subtitle').innerText = `SKU: ${p.sku || p.id} • ${p.category} • Total ${p.stockCount} Serialized Units`;

    const list = document.getElementById('units-modal-list');
    list.innerHTML = '<div style="padding: 20px; text-align: center;">Loading units...</div>';
    openModal('modal-manage-units');

    try {
        const res = await fetch(`/api/admin/inventory/units?productId=${encodeURIComponent(productId)}`, {
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
        });
        const data = await res.json();
        const units = data.units || [];

        if (units.length === 0) {
            list.innerHTML = '<div style="padding: 30px; text-align: center; color: var(--text-muted);">No serialized units found for this model.</div>';
            return;
        }

        const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));

        list.innerHTML = units.map(u => {
            const statusClass = u.status === 'AVAILABLE' ? 'badge-available' :
                u.status === 'WITH_CUSTOMER' ? 'badge-customer' :
                u.status === 'OVERDUE' ? 'badge-overdue' :
                u.status === 'RESERVED' ? 'badge-reserved' : 'badge-maintenance';

            return `
                <div class="serial-units-card">
                    <div>
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <strong style="font-size: 0.92rem; color: var(--text-main);">${esc(u.unitId)}</strong>
                            <span style="font-family: monospace; font-size: 0.78rem; color: var(--text-dim);">${esc(u.serialNumber)}</span>
                            <span class="badge-pill ${statusClass}" style="font-size: 0.68rem; padding: 2px 7px;">${esc(u.status)}</span>
                        </div>
                        <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 3px;">
                            📍 ${esc(u.location || 'Depot Central')} • 🛠️ ${esc(u.maintenanceStatus || 'Certified')}
                        </div>
                        ${u.customerName ? `<div style="font-size: 0.76rem; color: #3b82f6; margin-top: 2px;">Assigned to ${esc(u.customerName)} (${esc(u.currentReservationId)})</div>` : ''}
                    </div>
                    <div style="display: flex; gap: 6px;">
                        ${u.status === 'MAINTENANCE' ? `
                            <button class="btn btn-secondary" onclick="toggleUnitMaintenance('${esc(u.unitId)}', 'AVAILABLE')" style="padding: 0.35rem 0.7rem; font-size: 0.75rem;">
                                Mark Ready ✓
                            </button>
                        ` : `
                            <button class="btn btn-secondary" onclick="toggleUnitMaintenance('${esc(u.unitId)}', 'MAINTENANCE')" style="padding: 0.35rem 0.7rem; font-size: 0.75rem;">
                                Service / Calibrate
                            </button>
                        `}
                    </div>
                </div>
            `;
        }).join('');
    } catch (_) {
        list.innerHTML = '<div style="color: #ef4444; padding: 20px;">Failed to load serialized units.</div>';
    }
}

async function toggleUnitMaintenance(unitId, newStatus) {
    const maintenanceStatus = newStatus === 'MAINTENANCE' ? 'Workshop Diagnostics & Servicing' : 'Passed Inspection & Ready';
    try {
        const res = await fetch(`/api/admin/inventory/units/${unitId}/status`, {
            method: 'PUT',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus, maintenanceStatus })
        });
        const result = await res.json();
        if (result.success) {
            await fetchInventoryData();
            await fetchCalendarData();
            closeModal('modal-manage-units');
        }
    } catch (_) {
        alert('Error toggling unit maintenance status.');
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
