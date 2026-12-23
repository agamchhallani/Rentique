function populateCalculatorProducts() {
    const sel = document.getElementById('calc-product');
    if (!sel) return;
    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
    sel.innerHTML = (pricingState.products || []).map(p => `
        <option value="${esc(p.id)}">
            ${esc(p.name)} (Base ₹${(p.dailyRate || 0).toLocaleString()}/day)
        </option>
    `).join('');
}

function updateDurationSlider(val) {
    const displayEl = document.getElementById('calc-duration-display');
    if (displayEl) displayEl.innerText = `${val} Days`;
    runPricingPreview();
}

async function runPricingPreview() {
    const productId = document.getElementById('calc-product')?.value || '1';
    const segment = document.getElementById('calc-segment')?.value || 'Standard';
    const durationDays = parseInt(document.getElementById('calc-duration')?.value, 10) || 6;
    const quantity = parseInt(document.getElementById('calc-qty')?.value, 10) || 1;

    try {
        const res = await fetch('/api/admin/pricing/calculate-preview', {
            method: 'POST',
            headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
            body: JSON.stringify({ productId, segment, durationDays, quantity })
        });
        const data = await res.json();
        if (data.success) {
            renderCalculationReceipt(data.calculation);
        }
    } catch (err) {
        console.error('Preview calculation failed:', err);
    }
}

function renderCalculationReceipt(c) {
    document.getElementById('receipt-prod-name').innerText = `${c.productName} (x${c.quantity})`;
    document.getElementById('receipt-daily-rate').innerText = `₹${c.baseRatePerDay.toLocaleString()} / day`;
    document.getElementById('receipt-days-label').innerText = c.durationDays;
    document.getElementById('receipt-gross-amount').innerText = `₹${c.rawBaseTotal.toLocaleString()}`;
    document.getElementById('calc-tier-badge').innerText = `${c.activeTier} Tier`;

    const segRow = document.getElementById('row-segment-discount');
    if (c.segmentDiscountAmount > 0) {
        segRow.style.display = 'flex';
        document.getElementById('receipt-segment-discount').innerText = `- ₹${c.segmentDiscountAmount.toLocaleString()} (${c.segmentDiscountPercent}%)`;
    } else {
        segRow.style.display = 'none';
    }

    const ruleRow = document.getElementById('row-rule-discount');
    if (c.ruleDiscountAmount > 0 && c.appliedRule) {
        ruleRow.style.display = 'flex';
        document.getElementById('receipt-rule-name').innerText = `${c.appliedRule.name}:`;
        document.getElementById('receipt-rule-discount').innerText = `- ₹${c.ruleDiscountAmount.toLocaleString()}`;
    } else {
        ruleRow.style.display = 'none';
    }

    document.getElementById('receipt-net-total').innerText = `₹${c.netRentalAmount.toLocaleString()}`;
    document.getElementById('receipt-deposit-amount').innerText = `₹${c.securityDeposit.toLocaleString()}`;
    document.getElementById('receipt-deposit-note').innerText = c.depositStatusNote;

    const recBox = document.getElementById('recommendation-box');
    if (c.recommendation) {
        recBox.style.display = 'flex';
        document.getElementById('recommendation-text').innerText = c.recommendation.message;
        pricingState.pendingRecommendationTargetDays = c.recommendation.targetDays;
    } else {
        recBox.style.display = 'none';
    }
}

function applyOptimalDuration() {
    document.getElementById('calc-duration').value = pricingState.pendingRecommendationTargetDays;
    document.getElementById('calc-duration-display').innerText = `${pricingState.pendingRecommendationTargetDays} Days`;
    runPricingPreview();
}
