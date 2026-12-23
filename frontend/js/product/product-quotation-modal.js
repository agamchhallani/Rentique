(function (root) {
    'use strict';

    async function createQuotationAndRedirect(opts) {
        const btn = opts.button;
        if (btn) {
            btn.innerText = 'Creating Quotation...';
            btn.disabled = true;
        }
        try {
            const res = await fetch('/api/quotations/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    items: [{
                        productId: opts.productId,
                        quantity: opts.quantity
                    }],
                    startDate: opts.startDate,
                    endDate: opts.endDate
                })
            });
            const data = await res.json();
            const quoteId = (data.quotation && data.quotation.quotationId) || `QTE-${Date.now()}`;
            window.location.href = window.location.pathname.endsWith('.html') ? `checkout.html?quoteId=${quoteId}` : `/checkout/${quoteId}`;
        } catch (_) {
            const quoteId = `QTE-${Date.now()}`;
            window.location.href = window.location.pathname.endsWith('.html') ? `checkout.html?quoteId=${quoteId}` : `/checkout/${quoteId}`;
        }
    }

    root.RentiqueQuotationModal = {
        createQuotationAndRedirect: createQuotationAndRedirect
    };
}(typeof self !== 'undefined' ? self : this));
