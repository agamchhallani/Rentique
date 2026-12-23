(function (root) {
    'use strict';

    function _esc(v) {
        if (root.RentiqueEscapeHtml) return root.RentiqueEscapeHtml(v);
        if (v === null || v === undefined) return '';
        return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function _safeImg(url) {
        if (root.RentiqueSafeUrl) return _esc(root.RentiqueSafeUrl(url, 'images/rentique-logo.jpg'));
        const raw = String(url || '').trim();
        return _esc(/^(https?:\/\/|\/|\.\/|\.\.\/|assets\/|images\/)/i.test(raw) ? raw : 'images/rentique-logo.jpg');
    }

    function renderCatalogCard(p, options) {
        const discountPct = (options && options.discountPercent) || 0;
        const isWish = Boolean(options && options.isWish);
        const daily = Number(p.dailyRate || p.price || 0);
        const discountedDaily = Math.round(daily * (1 - discountPct / 100));
        const prodUrl = `product.html?id=${encodeURIComponent(p.id)}`;
        const stockText = p.availableUnits !== undefined ? p.availableUnits : (p.stock || 1);

        return `
            <article class="product-card" style="position: relative;">
                <button type="button" class="wishlist-toggle-btn ${isWish ? 'active' : ''}"
                    onclick="window.toggleProductWishlist(event, '${_esc(p.id)}')" title="Save to wishlist" aria-label="Save ${_esc(p.name)} to wishlist">
                    ${isWish ? '❤️' : '🤍'}
                </button>
                <div class="card-top">
                    <span class="product-tag">${_esc(p.category || p.categoryName || 'Curated')}</span>
                    <span class="stock-status">${_esc(stockText)} In Stock</span>
                </div>
                <div style="height: 170px; overflow: hidden; border-radius: var(--radius-sm); margin-bottom: 14px; background: var(--bg-surface); cursor: pointer;" onclick="window.location.href='${prodUrl}'">
                    <img src="${_safeImg(p.imageUrl)}" alt="${_esc(p.name)} rental in ${_esc(p.location || p.city || 'India')}" loading="lazy" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.src='images/rentique-logo.jpg'">
                </div>
                <div class="product-info">
                    <h3 style="cursor: pointer;" onclick="window.location.href='${prodUrl}'">${_esc(p.name)}</h3>
                    <p>${_esc(p.description ? p.description.slice(0, 95) + '...' : 'Verified & sanitized for milestone rentals.')}</p>
                    <div style="font-size: 0.76rem; color: var(--gold-700); margin-top: 6px; font-weight: 600;">
                        📍 ${_esc(p.location || p.city || 'Solapur / Pune')} • ✦ Turnaround Buffer: ${Number(p.maintenanceBufferHours || 4)}h
                    </div>
                </div>
                <div class="card-bottom">
                    <div class="price-box">
                        <div style="display: flex; align-items: baseline; gap: 6px;">
                            <span class="price-val">₹${discountedDaily.toLocaleString()}</span>
                            ${discountPct > 0 ? `<span style="font-size: 0.75rem; text-decoration: line-through; color: var(--text-dim);">₹${daily.toLocaleString()}</span>` : ''}
                        </div>
                        <span class="price-sub">per day • ₹${Number(p.securityDeposit || 0).toLocaleString()} deposit</span>
                    </div>
                    <div style="display: flex; gap: 6px;">
                        <a href="${prodUrl}" class="btn btn-secondary" style="padding: 0.55rem 0.85rem; font-size: 0.82rem;">Configure</a>
                        <button type="button" class="btn btn-primary" onclick="window.handleAddToCart('${_esc(p.id)}', event)" style="padding: 0.55rem 0.95rem;">
                            Add +
                        </button>
                    </div>
                </div>
            </article>
        `;
    }

    function renderCompanionCard(p) {
        return `
            <article class="product-card" style="border-color: rgba(197, 161, 90, 0.4);">
                <div class="card-top">
                    <span class="product-tag" style="background: var(--gold-gradient); color: #1a1612;">Top Companion</span>
                    <span class="stock-status">${Number(p.availableUnits || 3)} Ready</span>
                </div>
                <div style="height: 140px; overflow: hidden; border-radius: var(--radius-sm); margin-bottom: 12px;">
                    <img src="${_safeImg(p.imageUrl)}" alt="${_esc(p.name)} paired bundle companion" loading="lazy" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.src='images/rentique-logo.jpg'">
                </div>
                <div class="product-info">
                    <h3>${_esc(p.name)}</h3>
                    <p style="font-size: 0.82rem;">Saves up to 18% when bundled for 7+ days.</p>
                </div>
                <div class="card-bottom">
                    <div class="price-box">
                        <span class="price-val">₹${Number(p.dailyRate || p.price || 0).toLocaleString()}</span>
                        <span class="price-sub">per day</span>
                    </div>
                    <a href="product.html?id=${encodeURIComponent(p.id)}" class="btn btn-secondary" style="padding: 0.5rem 0.9rem;">Configure ➔</a>
                </div>
            </article>
        `;
    }

    root.RentiqueProductCards = {
        renderCatalogCard: renderCatalogCard,
        renderCompanionCard: renderCompanionCard
    };
}(typeof self !== 'undefined' ? self : this));
