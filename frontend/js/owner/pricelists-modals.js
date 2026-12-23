function openCreatePricelistModal() {
    document.getElementById('modal-pl-title').innerText = 'Create New Pricelist';
    document.getElementById('pl-edit-id').value = '';
    document.getElementById('form-pricelist').reset();
    openModal('modal-pricelist');
}

function openEditPricelistModal(id) {
    const pl = pricingState.pricelists.find(p => p.id === id);
    if (!pl) return;

    document.getElementById('modal-pl-title').innerText = 'Edit Pricelist';
    document.getElementById('pl-edit-id').value = pl.id;
    document.getElementById('pl-name').value = pl.name;
    document.getElementById('pl-segment').value = pl.segment;
    document.getElementById('pl-discount').value = pl.discountPercent || 0;
    document.getElementById('pl-valid-from').value = pl.validFrom || '2026-01-01';
    document.getElementById('pl-valid-to').value = pl.validTo || '2026-12-31';
    document.getElementById('pl-desc').value = pl.description || '';

    openModal('modal-pricelist');
}

async function handleSavePricelist(e) {
    e.preventDefault();
    const editId = document.getElementById('pl-edit-id').value;
    const payload = {
        name: document.getElementById('pl-name').value,
        segment: document.getElementById('pl-segment').value,
        discountPercent: document.getElementById('pl-discount').value,
        validFrom: document.getElementById('pl-valid-from').value,
        validTo: document.getElementById('pl-valid-to').value,
        description: document.getElementById('pl-desc').value
    };

    const url = editId ? `/api/admin/pricelists/${editId}` : '/api/admin/pricelists';
    const method = editId ? 'PUT' : 'POST';

    try {
        const res = await fetch(url, {
            method,
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await res.json().catch(() => ({}));
        if (res.ok && result.success) {
            alert(result.message || 'Pricelist saved!');
            closeModal('modal-pricelist');
            await fetchOverviewData();
        } else {
            alert(`Error: ${result.error || 'Failed to save'}`);
        }
    } catch (_) {
        alert('Network error saving pricelist.');
    }
}

async function duplicatePricelist(id) {
    try {
        const res = await fetch(`/api/admin/pricelists/${id}/duplicate`, {
            method: 'POST',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
        });
        const result = await res.json().catch(() => ({}));
        if (res.ok && result.success) {
            alert(result.message);
            await fetchOverviewData();
        } else {
            alert(`Error: ${result.error || result.message || 'Could not duplicate pricelist'}`);
        }
    } catch (_) {
        alert('Error duplicating pricelist.');
    }
}

async function togglePricelistStatus(id) {
    try {
        const res = await fetch(`/api/admin/pricelists/${id}/status`, {
            method: 'PUT',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
        });
        const result = await res.json().catch(() => ({}));
        if (res.ok && result.success) {
            await fetchOverviewData();
        } else {
            alert(`Error: ${result.error || result.message || 'Could not toggle status'}`);
        }
    } catch (_) {
        alert('Error toggling status.');
    }
}

function openCreateRuleModal() {
    document.getElementById('modal-rule-title').innerText = 'Configure Discount Rule';
    document.getElementById('rule-edit-id').value = '';
    document.getElementById('form-rule').reset();
    openModal('modal-rule');
}

function openEditRuleModal(id) {
    const rule = pricingState.discountRules.find(r => r.id === id);
    if (!rule) return;

    document.getElementById('modal-rule-title').innerText = 'Edit Discount Rule';
    document.getElementById('rule-edit-id').value = rule.id;
    document.getElementById('rule-name').value = rule.name;
    document.getElementById('rule-type').value = rule.type;
    document.getElementById('rule-value').value = rule.value;
    document.getElementById('rule-segment').value = rule.targetSegment;
    document.getElementById('rule-min-days').value = rule.minDurationDays || 1;
    document.getElementById('rule-category').value = rule.targetCategory || 'All Categories';
    document.getElementById('rule-start').value = rule.startDate;
    document.getElementById('rule-end').value = rule.endDate;
    document.getElementById('rule-desc').value = rule.description || '';

    openModal('modal-rule');
}

async function handleSaveDiscountRule(e) {
    e.preventDefault();
    const editId = document.getElementById('rule-edit-id').value;
    const payload = {
        name: document.getElementById('rule-name').value,
        type: document.getElementById('rule-type').value,
        value: document.getElementById('rule-value').value,
        targetSegment: document.getElementById('rule-segment').value,
        minDurationDays: document.getElementById('rule-min-days').value,
        targetCategory: document.getElementById('rule-category').value,
        startDate: document.getElementById('rule-start').value,
        endDate: document.getElementById('rule-end').value,
        description: document.getElementById('rule-desc').value
    };

    const url = editId ? `/api/admin/rules/${editId}` : '/api/admin/rules';
    const method = editId ? 'PUT' : 'POST';

    try {
        const res = await fetch(url, {
            method,
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await res.json().catch(() => ({}));
        if (res.ok && result.success) {
            alert(result.message || 'Discount rule saved!');
            closeModal('modal-rule');
            await fetchOverviewData();
        } else {
            alert(`Error: ${result.error || 'Failed to save rule'}`);
        }
    } catch (_) {
        alert('Network error saving discount rule.');
    }
}

async function deleteDiscountRule(id) {
    if (!confirm('Are you sure you want to delete this discount rule? This will immediately remove it from the pricing engine.')) return;

    try {
        const res = await fetch(`/api/admin/rules/${id}`, {
            method: 'DELETE',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
        });
        const result = await res.json();
        if (result.success) {
            await fetchOverviewData();
        }
    } catch (_) {
        alert('Error deleting discount rule.');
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
