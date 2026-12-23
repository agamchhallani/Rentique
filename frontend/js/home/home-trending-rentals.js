document.addEventListener('DOMContentLoaded', () => {
    const catalog = window.RentiqueCatalog || window.RentFlowCatalog;
    const trendingGrid = document.getElementById('trending-products-grid');
    if (!catalog || !trendingGrid) return;

    const sourceList = catalog.getTrendingRentals
        ? catalog.getTrendingRentals()
        : (catalog.rawProducts || catalog.products || []);
    const trending = Array.isArray(sourceList) ? sourceList.slice(0, 6) : [];

    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
    const safeImg = (u) => esc(window.RentiqueSafeUrl ? window.RentiqueSafeUrl(u, '/images/rentique-logo.jpg') : '/images/rentique-logo.jpg');

    trendingGrid.innerHTML = trending.map((p) => {
        const isWish = catalog.isInWishlist ? catalog.isInWishlist(p.id) : false;
        const prodUrl = `/product/${encodeURIComponent(p.id)}`;
        const rate = Number(p.dailyRate || p.price || 0);
        const deposit = Number(p.securityDeposit || 0);
        return `
            <article class="product-card" style="position: relative;">
                <button type="button" class="wishlist-toggle-btn ${isWish ? 'active' : ''}"
                    onclick="window.toggleProductWishlist(event, '${esc(p.id)}')" title="Save ${esc(p.name)} to wishlist" aria-label="Save ${esc(p.name)} to wishlist">
                    ${isWish ? '❤️' : '🤍'}
                </button>
                <div class="card-top">
                    <span class="product-tag">${esc(p.category || p.categoryName || 'Curated')}</span>
                    <span class="stock-status">${Number(p.availableUnits || p.stockCount || 1)} Available</span>
                </div>
                <a href="${prodUrl}" style="display: block; height: 180px; overflow: hidden; border-radius: var(--radius-sm); margin-bottom: 14px; background: var(--bg-surface);">
                    <img src="${safeImg(p.imageUrl)}" alt="Rent ${esc(p.name)} - ${esc(p.category || 'Luxury Equipment')}" loading="lazy" decoding="async" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.src='/images/rentique-logo.jpg'">
                </a>
                <div class="product-info">
                    <h3><a href="${prodUrl}" style="color: inherit; text-decoration: none;">${esc(p.name)}</a></h3>
                    <p>${esc((p.description || '').slice(0, 85))}...</p>
                    <div style="font-size: 0.76rem; color: var(--gold-700); margin-top: 6px; font-weight: 600;">
                        📍 ${esc(p.city || p.location || 'Solapur / Pune')} • Condition: ${esc(p.condition || 'Like New')}
                    </div>
                </div>
                <div class="card-bottom">
                    <div class="price-box">
                        <span class="price-val">₹${rate.toLocaleString()}</span>
                        <span class="price-sub">per day • ₹${deposit.toLocaleString()} deposit</span>
                    </div>
                    <a href="${prodUrl}" class="btn btn-primary" style="padding: 0.55rem 1rem;">Rent Now</a>
                </div>
            </article>
        `;
    }).join('');

    if (trending.length > 0 && typeof document !== 'undefined') {
        let ld = document.getElementById('rentique-trending-ld');
        if (!ld) {
            ld = document.createElement('script');
            ld.type = 'application/ld+json';
            ld.id = 'rentique-trending-ld';
            document.head.appendChild(ld);
        }
        ld.textContent = JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: 'Trending Equipment Rentals on Rentique',
            itemListElement: trending.map((p, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                url: `${window.location.origin}/product/${encodeURIComponent(p.id)}`,
                name: p.name
            }))
        });
    }
});
