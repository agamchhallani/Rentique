document.addEventListener('DOMContentLoaded', async () => {
            const catalog = window.RentiqueCatalog || window.RentFlowCatalog;
            const grid = document.getElementById('dynamic-products-grid');
            const recGrid = document.getElementById('recommendations-grid');
            const catCarousel = document.getElementById('category-carousel');
            const catalogCount = document.getElementById('catalog-count');
            const sortSelect = document.getElementById('sort-select');
            const searchItemInput = document.getElementById('hero-search-item');
            const searchLocationInput = document.getElementById('hero-search-location');
            const searchStartInput = document.getElementById('hero-search-start');
            const searchEndInput = document.getElementById('hero-search-end');
            const durationBadge = document.getElementById('duration-badge');
            const startDateInput = document.getElementById('start-date');
            const endDateInput = document.getElementById('end-date');
            const cartCountEl = document.getElementById('cart-count');
            const navWishCountEl = document.getElementById('nav-wishlist-count');

            const filterOccasion = document.getElementById('filter-occasion');
            const filterLocation = document.getElementById('filter-location');
            const filterDelivery = document.getElementById('filter-delivery');
            const filterCondition = document.getElementById('filter-condition');
            const filterDeposit = document.getElementById('filter-deposit');
            const filterMaxPrice = document.getElementById('filter-max-price');
            const btnResetFilters = document.getElementById('btn-reset-filters');

            let allProducts = await catalog.getAllProducts();
            if (!Array.isArray(allProducts) || allProducts.length === 0) {
                allProducts = catalog.rawProducts || [];
            }
            let currentCategory = 'all';

            if (filterOccasion && catalog.occasions) {
                catalog.occasions.forEach(occ => {
                    const opt = document.createElement('option');
                    opt.value = occ.id;
                    opt.textContent = `${occ.icon} ${occ.name}`;
                    filterOccasion.appendChild(opt);
                });
            }

            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const future = new Date(today);
            future.setDate(today.getDate() + 3);
            const pad2 = (n) => String(n).padStart(2, '0');
            const formatDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
            const todayStr = formatDate(today);

            if (startDateInput && endDateInput) {
                startDateInput.min = todayStr;
                endDateInput.min = todayStr;
                startDateInput.value = todayStr;
                endDateInput.value = formatDate(future);
            }
            if (searchStartInput) {
                searchStartInput.min = todayStr;
                searchStartInput.value = todayStr;
            }
            if (searchEndInput) {
                searchEndInput.min = todayStr;
                searchEndInput.value = formatDate(future);
            }

            function getDurationDays() {
                const s = new Date(startDateInput.value);
                const e = new Date(endDateInput.value);
                let diff = Math.ceil((e - s) / (1000 * 60 * 60 * 24));
                return diff >= 1 ? diff : 1;
            }

            function updateDurationBadge() {
                const diffDays = getDurationDays();
                const tier = catalog.getDurationDiscount ? catalog.getDurationDiscount(diffDays) : { label: 'Standard Rate', discountPercent: 0 };
                durationBadge.innerText = `${diffDays} Day${diffDays > 1 ? 's' : ''} (${tier.label})`;
                renderCatalog();
            }

            startDateInput.addEventListener('change', () => {
                if (startDateInput.value < todayStr) startDateInput.value = todayStr;
                endDateInput.min = startDateInput.value;
                if (endDateInput.value < startDateInput.value) endDateInput.value = startDateInput.value;
                if (searchStartInput) searchStartInput.value = startDateInput.value;
                if (searchEndInput) {
                    searchEndInput.min = startDateInput.value;
                    searchEndInput.value = endDateInput.value;
                }
                updateDurationBadge();
            });
            endDateInput.addEventListener('change', () => {
                if (endDateInput.value < startDateInput.value) endDateInput.value = startDateInput.value;
                if (searchEndInput) searchEndInput.value = endDateInput.value;
                updateDurationBadge();
            });

            if (searchStartInput) {
                searchStartInput.addEventListener('change', () => {
                    if (searchStartInput.value < todayStr) searchStartInput.value = todayStr;
                    startDateInput.value = searchStartInput.value;
                    endDateInput.min = searchStartInput.value;
                    if (searchEndInput) searchEndInput.min = searchStartInput.value;
                    if (endDateInput.value < startDateInput.value) {
                        endDateInput.value = startDateInput.value;
                        if (searchEndInput) searchEndInput.value = startDateInput.value;
                    }
                    updateDurationBadge();
                });
            }
            if (searchEndInput) {
                searchEndInput.addEventListener('change', () => {
                    if (searchEndInput.value < (searchStartInput?.value || todayStr)) {
                        searchEndInput.value = searchStartInput?.value || todayStr;
                    }
                    endDateInput.value = searchEndInput.value;
                    updateDurationBadge();
                });
            }

            if (searchLocationInput) {
                searchLocationInput.addEventListener('change', () => {
                    if (filterLocation) filterLocation.value = searchLocationInput.value;
                    syncUrlAndRender();
                });
            }
            if (filterLocation) {
                filterLocation.addEventListener('change', () => {
                    if (searchLocationInput) searchLocationInput.value = filterLocation.value;
                    syncUrlAndRender();
                });
            }

            document.getElementById('quick-weekend-btn').addEventListener('click', () => {
                const nextFri = new Date();
                nextFri.setDate(nextFri.getDate() + ((5 + 7 - nextFri.getDay()) % 7 || 7));
                const nextMon = new Date(nextFri);
                nextMon.setDate(nextFri.getDate() + 3);
                startDateInput.value = formatDate(nextFri);
                endDateInput.value = formatDate(nextMon);
                if (searchStartInput) searchStartInput.value = formatDate(nextFri);
                if (searchEndInput) searchEndInput.value = formatDate(nextMon);
                updateDurationBadge();
            });

            if (catalog.categories && catCarousel) {

                const existingDynamicPills = catCarousel.querySelectorAll('.cat-pill:not([data-cat="all"])');
                existingDynamicPills.forEach(p => p.remove());

                catalog.categories.forEach(cat => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = `cat-pill ${currentCategory === cat.id ? 'active' : ''}`;
                    btn.setAttribute('data-cat', cat.id);
                    btn.textContent = `${cat.icon} ${cat.name}`;
                    btn.addEventListener('click', (e) => {
                        e.preventDefault();
                        currentCategory = cat.id;
                        syncUrlAndRender();
                    });
                    catCarousel.appendChild(btn);
                });
            }

            const allPill = document.querySelector('.cat-pill[data-cat="all"]');
            if (allPill) {
                allPill.addEventListener('click', (e) => {
                    e.preventDefault();
                    currentCategory = 'all';
                    syncUrlAndRender();
                });
            }

            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get('q')) {
                if (searchItemInput) searchItemInput.value = urlParams.get('q');
            }
            if (urlParams.get('category')) {
                currentCategory = urlParams.get('category');
            }
            if (urlParams.get('occasion') && filterOccasion) filterOccasion.value = urlParams.get('occasion');
            if (urlParams.get('city')) {
                if (filterLocation) filterLocation.value = urlParams.get('city');
                if (searchLocationInput) searchLocationInput.value = urlParams.get('city');
            }
            if (urlParams.get('sort') && sortSelect) sortSelect.value = urlParams.get('sort');
            if (urlParams.get('startDate')) {
                startDateInput.value = urlParams.get('startDate');
                if (searchStartInput) searchStartInput.value = urlParams.get('startDate');
            }
            if (urlParams.get('endDate')) {
                endDateInput.value = urlParams.get('endDate');
                if (searchEndInput) searchEndInput.value = urlParams.get('endDate');
            }

            document.querySelectorAll('.cat-pill').forEach(b => {
                const pillCat = b.getAttribute('data-cat');
                b.classList.toggle('active', pillCat === currentCategory);
            });

            function renderCatalog() {
                const durationDays = getDurationDays();
                const discountTier = catalog.getDurationDiscount ? catalog.getDurationDiscount(durationDays) : { discountPercent: 0 };
                const sortVal = sortSelect ? sortSelect.value : 'featured';

                const queryVal = (searchItemInput ? searchItemInput.value : '').trim();
                const locVal = (searchLocationInput && searchLocationInput.value ? searchLocationInput.value : (filterLocation ? filterLocation.value : '')).trim();

                const filterCriteria = {
                    query: queryVal,
                    search: queryVal,
                    category: currentCategory,
                    occasion: filterOccasion ? filterOccasion.value : '',
                    location: locVal,
                    city: locVal,
                    maxPrice: filterMaxPrice && filterMaxPrice.value ? parseFloat(filterMaxPrice.value) : null,
                    condition: filterCondition ? filterCondition.value : '',
                    deposit: filterDeposit ? filterDeposit.value : '',
                    delivery: filterDelivery ? filterDelivery.value : '',
                    sort: sortVal
                };

                let filtered = [];
                if (typeof catalog.filterProductsSync === 'function') {
                    filtered = catalog.filterProductsSync(allProducts, filterCriteria);
                } else {
                    filtered = (allProducts || []).filter(p => {

                        if (currentCategory && currentCategory !== 'all') {
                            const normalizeSlug = (v) => String(v || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                            const catSlug = normalizeSlug(currentCategory);
                            const pCatId = normalizeSlug(p.categoryId);
                            const pCatName = String(p.category || p.categoryName || '').toLowerCase().trim();
                            const pSlug = pCatId || normalizeSlug(pCatName);
                            const pSub = String(p.subcategory || '').toLowerCase();
                            const match = (pSlug && pSlug === catSlug) ||
                                          (pCatName && pCatName === currentCategory.toLowerCase()) ||
                                          (catSlug.length >= 3 && pSub && pSub.includes(catSlug));
                            if (!match) return false;
                        }

                        if (queryVal) {
                            const q = queryVal.toLowerCase();
                            const match = (p.name || '').toLowerCase().includes(q) ||
                                          (p.description || '').toLowerCase().includes(q) ||
                                          (p.category || '').toLowerCase().includes(q) ||
                                          ((p.tags || []).some(t => t.toLowerCase().includes(q)));
                            if (!match) return false;
                        }
                        return true;
                    });
                }

                if (!Array.isArray(filtered)) filtered = [];

                if (catalogCount) catalogCount.innerText = filtered.length;

                if (filtered.length === 0) {
                    grid.innerHTML = `
                        <div class="empty-state-box" style="grid-column: 1 / -1; text-align: center; padding: 4rem 1rem; background: var(--bg-surface); border: 1px dashed var(--border-color); border-radius: var(--radius);">
                            <div style="font-size: 3rem; margin-bottom: 12px;">📡</div>
                            <h3 style="font-family: var(--font-serif); font-size: 1.5rem; margin-bottom: 8px;">No matching rentals in this selection</h3>
                            <p style="color: var(--text-muted); max-width: 480px; margin: 0 auto 1.5rem; font-size: 0.95rem;">
                                We couldn't find available equipment matching your exact criteria. You can save this unmet search to our AI Demand Radar!
                            </p>
                            <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
                                <a href="demand-radar.html?query=${encodeURIComponent(queryVal || currentCategory)}" class="btn btn-primary">
                                    Notify Me via AI Demand Radar 🔔
                                </a>
                                <button type="button" class="btn btn-secondary" onclick="window.resetAllFilters()">
                                    Reset Filters
                                </button>
                            </div>
                        </div>
                    `;
                    return;
                }

                grid.innerHTML = filtered.map(p => {
                    const isWish = catalog.isInWishlist ? catalog.isInWishlist(p.id) : false;
                    if (window.RentiqueProductCards) {
                        return window.RentiqueProductCards.renderCatalogCard(p, {
                            discountPercent: discountTier.discountPercent || 0,
                            isWish: isWish
                        });
                    }
                    const daily = p.dailyRate || p.price || 0;
                    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
                    return `<article class="product-card"><h3>${esc(p.name)}</h3><span>₹${daily.toLocaleString()}</span></article>`;
                }).join('');
            }

            function syncUrlAndRender() {
                const params = new URLSearchParams();
                const queryVal = (searchItemInput ? searchItemInput.value : '').trim();
                const locVal = (searchLocationInput && searchLocationInput.value ? searchLocationInput.value : (filterLocation ? filterLocation.value : '')).trim();
                const startVal = (searchStartInput ? searchStartInput.value : startDateInput.value);
                const endVal = (searchEndInput ? searchEndInput.value : endDateInput.value);

                if (queryVal) params.set('q', queryVal);
                if (currentCategory && currentCategory !== 'all') params.set('category', currentCategory);
                if (filterOccasion && filterOccasion.value) params.set('occasion', filterOccasion.value);
                if (locVal) params.set('city', locVal);
                if (startVal) params.set('startDate', startVal);
                if (endVal) params.set('endDate', endVal);
                if (sortSelect && sortSelect.value !== 'featured') params.set('sort', sortSelect.value);

                const newUrl = `${window.location.pathname}${params.toString() ? '?' + params.toString() : ''}`;
                window.history.replaceState({}, '', newUrl);

                document.querySelectorAll('.cat-pill').forEach(b => {
                    const pillCat = b.getAttribute('data-cat');
                    b.classList.toggle('active', pillCat === currentCategory);
                });

                renderCatalog();
            }

            window.handleExploreSearch = () => {
                syncUrlAndRender();
                const target = document.getElementById('dynamic-products-grid');
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            };

            window.quickSearchChip = (cat, keyword) => {
                if (searchItemInput) searchItemInput.value = keyword || '';
                currentCategory = cat || 'all';
                syncUrlAndRender();
                const target = document.getElementById('dynamic-products-grid');
                if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            };

            let searchDebounceTimer = null;
            if (searchItemInput) {
                searchItemInput.addEventListener('input', () => {
                    clearTimeout(searchDebounceTimer);
                    searchDebounceTimer = setTimeout(() => {
                        syncUrlAndRender();
                    }, 120);
                });
                searchItemInput.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        clearTimeout(searchDebounceTimer);
                        syncUrlAndRender();
                    }
                });
            }
            if (filterOccasion) filterOccasion.addEventListener('change', syncUrlAndRender);
            if (filterDelivery) filterDelivery.addEventListener('change', renderCatalog);
            if (filterCondition) filterCondition.addEventListener('change', renderCatalog);
            if (filterDeposit) filterDeposit.addEventListener('change', renderCatalog);
            if (filterMaxPrice) filterMaxPrice.addEventListener('input', renderCatalog);
            if (sortSelect) sortSelect.addEventListener('change', syncUrlAndRender);

            window.resetAllFilters = () => {
                if (searchItemInput) searchItemInput.value = '';
                if (searchLocationInput) searchLocationInput.value = '';
                currentCategory = 'all';
                if (filterOccasion) filterOccasion.value = '';
                if (filterLocation) filterLocation.value = '';
                if (filterDelivery) filterDelivery.value = '';
                if (filterCondition) filterCondition.value = '';
                if (filterDeposit) filterDeposit.value = '';
                if (filterMaxPrice) filterMaxPrice.value = '';
                if (sortSelect) sortSelect.value = 'featured';
                syncUrlAndRender();
            };

            if (btnResetFilters) btnResetFilters.addEventListener('click', window.resetAllFilters);

            const recItems = allProducts.slice(0, 3);
            if (recGrid && recItems.length > 0 && window.RentiqueProductCards) {
                recGrid.innerHTML = recItems.map(p => window.RentiqueProductCards.renderCompanionCard(p)).join('');
            }

            window.handleAddToCart = (id, evt) => {
                const p = allProducts.find(prod => prod.id === id);
                if (!p) return;
                const durationDays = getDurationDays();
                catalog.addToCart({
                    productId: p.id,
                    name: p.name,
                    price: p.price || p.dailyRate,
                    dailyRate: p.dailyRate || p.price,
                    securityDeposit: p.securityDeposit || 0,
                    quantity: 1,
                    startDate: startDateInput.value,
                    endDate: endDateInput.value,
                    durationDays: durationDays
                });
                updateNavCounts();

                const e = evt || (typeof window !== 'undefined' ? window.event : null);
                const btn = e && (e.currentTarget || e.target);
                if (btn) {
                    const orig = btn.innerText;
                    btn.innerText = 'Added ✓';
                    btn.style.background = '#10b981';
                    setTimeout(() => {
                        btn.innerText = orig;
                        btn.style.background = '';
                    }, 1000);
                }
            };

            window.toggleProductWishlist = (e, productId) => {
                e.stopPropagation();
                if (catalog.toggleWishlist) {
                    const isNowInWish = catalog.toggleWishlist(productId);
                    e.currentTarget.classList.toggle('active', isNowInWish);
                    e.currentTarget.innerText = isNowInWish ? '❤️' : '🤍';
                    updateNavCounts();
                }
            };

            function updateNavCounts() {
                const cart = catalog.getCart ? catalog.getCart() : [];
                const wish = catalog.getWishlist ? catalog.getWishlist() : [];
                if (cartCountEl) cartCountEl.innerText = cart.length;
                if (navWishCountEl) navWishCountEl.innerText = wish.length;
            }
            updateNavCounts();

            const cartModal = document.getElementById('cart-modal-overlay');
            const cartBtn = document.getElementById('cart-btn');
            const closeCart = document.getElementById('close-cart-modal');
            const cartModalItems = document.getElementById('cart-modal-items');
            const cartModalTotal = document.getElementById('cart-modal-total');
            const clearCartBtn = document.getElementById('cart-modal-clear');

            const openCartModal = () => {
                const cart = catalog.getCart();
                if (cart.length === 0) {
                    return alert("Your rental cart is currently empty. Browse the catalog to add equipment!");
                }

                let total = 0;
                const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
                cartModalItems.innerHTML = cart.map(item => {
                    const days = item.durationDays || 3;
                    const itemTotal = (item.dailyRate * days * item.quantity) + ((item.securityDeposit || 0) * item.quantity);
                    total += itemTotal;
                    return `
                        <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--border-subtle);">
                            <div>
                                <strong style="font-size: 0.95rem;">${esc(item.name)}</strong>
                                <div style="font-size: 0.78rem; color: var(--text-muted);">
                                    Qty: ${Number(item.quantity || 1)} • ${Number(days)} Days • ₹${Number(item.dailyRate || 0)}/day
                                </div>
                            </div>
                            <strong style="color: var(--gold-600);">₹${itemTotal.toLocaleString()}</strong>
                        </div>
                    `;
                }).join('');

                cartModalTotal.innerText = `₹${total.toLocaleString()}`;
                cartModal.style.display = 'flex';
            };

            if (cartBtn) cartBtn.addEventListener('click', openCartModal);
            if (urlParams.get('cart') === 'open') openCartModal();

            if (closeCart) closeCart.addEventListener('click', () => { cartModal.style.display = 'none'; });
            if (clearCartBtn) {
                clearCartBtn.addEventListener('click', () => {
                    catalog.clearCart();
                    updateNavCounts();
                    cartModal.style.display = 'none';
                });
            }

            renderCatalog();
        });
