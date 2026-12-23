document.addEventListener('DOMContentLoaded', () => {
    const searchBtn = document.getElementById('search-btn');
    const searchInput = document.getElementById('ai-search');

    const triggerSearch = (query) => {
        const q = (query || (searchInput ? searchInput.value : '')).trim();
        if (!q) {
            if (searchInput) {
                searchInput.style.borderColor = '#ef4444';
                setTimeout(() => { searchInput.style.borderColor = ''; }, 1000);
            }
            return;
        }
        if (searchBtn) {
            searchBtn.innerHTML = '<span>Matching Gear...</span>';
            searchBtn.style.opacity = '0.8';
        }
        setTimeout(() => {
            window.location.href = `products.html?q=${encodeURIComponent(q)}`;
        }, 350);
    };

    if (searchBtn && searchInput) {
        searchBtn.addEventListener('click', () => triggerSearch());
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                triggerSearch();
            }
        });
    }

    document.querySelectorAll('.chip[data-query]').forEach((chip) => {
        chip.addEventListener('click', () => {
            const query = chip.getAttribute('data-query');
            if (searchInput) searchInput.value = query;
            triggerSearch(query);
        });
    });

    const bentoSlider = document.getElementById('bento-slider');
    const durationVal = document.getElementById('duration-val');
    const discountBadge = document.getElementById('discount-badge');
    const calcPriceDisplay = document.getElementById('calc-price-display');

    if (bentoSlider && durationVal && discountBadge && calcPriceDisplay) {
        const baseRate = 3500;
        bentoSlider.addEventListener('input', (e) => {
            const days = parseInt(e.target.value, 10);
            durationVal.innerText = `${days} Day${days > 1 ? 's' : ''}`;

            let discount = 0;
            if (days >= 14) discount = 25;
            else if (days >= 7) discount = 18;
            else if (days >= 3) discount = 10;
            else if (days >= 2) discount = 5;

            const discountedPrice = Math.round(baseRate * (1 - discount / 100));
            if (discount > 0) {
                discountBadge.innerText = `${discount}% Dynamic Discount`;
                discountBadge.style.display = 'inline-block';
                calcPriceDisplay.innerHTML = `₹${discountedPrice.toLocaleString()} / day <span style="font-size: 0.75rem; text-decoration: line-through; color: var(--text-dim); margin-left: 6px;">₹${baseRate.toLocaleString()}</span>`;
            } else {
                discountBadge.innerText = 'Standard Rate';
                calcPriceDisplay.innerHTML = `₹${baseRate.toLocaleString()} / day`;
            }
        });
    }

    const catalog = window.RentiqueCatalog || window.RentFlowCatalog;
    const updateNavCounts = () => {
        if (!catalog) return;
        const cart = catalog.getCart ? catalog.getCart() : [];
        const wish = catalog.getWishlist ? catalog.getWishlist() : [];
        const cartCountEl = document.getElementById('nav-cart-count');
        const wishCountEl = document.getElementById('nav-wishlist-count');
        if (cartCountEl) cartCountEl.innerText = cart.length;
        if (wishCountEl) wishCountEl.innerText = wish.length;
    };
    updateNavCounts();

    window.toggleProductWishlist = (e, productId) => {
        if (e) e.stopPropagation();
        if (catalog && catalog.toggleWishlist) {
            const isNowInWish = catalog.toggleWishlist(productId);
            if (e && e.currentTarget) {
                e.currentTarget.classList.toggle('active', isNowInWish);
                e.currentTarget.innerText = isNowInWish ? '❤️' : '🤍';
            }
            updateNavCounts();
        }
    };
});
