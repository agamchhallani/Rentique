document.addEventListener('DOMContentLoaded', () => {
            const presetShelf = document.getElementById('preset-shelf');
            const reqInput = document.getElementById('requirement-input');
            const budgetInput = document.getElementById('budget-input');
            const durationInput = document.getElementById('duration-input');
            const btnGenerate = document.getElementById('btn-generate-basket');
            const itemsList = document.getElementById('basket-items-list');
            const manualSelect = document.getElementById('manual-add-select');
            const btnManualAdd = document.getElementById('btn-manual-add');
            const budgetBanner = document.getElementById('budget-banner');
            const tierBadgeContainer = document.getElementById('tier-badge-container');
            const btnAddToCart = document.getElementById('btn-add-to-cart');
            const btnCheckoutNow = document.getElementById('btn-checkout-now');

            let currentBasket = null;

            RentFlowBasketBuilder.presets.forEach((p, idx) => {
                const btn = document.createElement('button');
                btn.className = `preset-chip ${idx === 0 ? 'active' : ''}`;
                btn.innerText = p.title;
                btn.addEventListener('click', () => {
                    document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
                    btn.classList.add('active');
                    reqInput.value = p.prompt;
                    budgetInput.value = p.budget;
                    durationInput.value = p.durationDays;
                    runGeneration();
                });
                presetShelf.appendChild(btn);
            });

            RentFlowCatalog.rawProducts.forEach(prod => {
                const opt = document.createElement('option');
                opt.value = prod.id;
                opt.innerText = `${prod.name} (₹${(prod.dailyRate || prod.price).toLocaleString()}/day)`;
                manualSelect.appendChild(opt);
            });

            btnGenerate.addEventListener('click', runGeneration);

            function runGeneration() {
                const text = reqInput.value.trim();
                const budget = Number(budgetInput.value) || 15000;
                const days = Number(durationInput.value) || 1;

                currentBasket = RentFlowBasketBuilder.generateBasket(text, budget, days);
                renderBasket();
            }

            function renderBasket() {
                if (!currentBasket) return;

                const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
                const safeImg = (u) => {
                    const fb = 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg';
                    return esc(window.RentiqueSafeUrl ? window.RentiqueSafeUrl(u, fb) : fb);
                };
                const disc = currentBasket.discountTier;
                tierBadgeContainer.innerHTML = `
                    <span class="product-tag" style="background: var(--gold-gradient); color: #1a1612; font-weight: 700;">
                        ✦ ${esc(disc.label)} (${Number(disc.discountPercent || 0)}% Off)
                    </span>
                `;

                if (currentBasket.isOverBudget) {
                    budgetBanner.className = 'budget-alert overrun';
                    budgetBanner.innerHTML = `
                        <span>⚠️</span>
                        <div>
                            <strong>Estimated Budget Overrun:</strong> Rental cost (₹${currentBasket.rentalOnlyCost.toLocaleString()}) exceeds target by ₹${currentBasket.budgetVariance.toLocaleString()}.
                            ${currentBasket.suggestedAlternatives.length > 0 ? `<br><span style="font-size: 0.8rem; font-weight: 500;">💡 Suggestion: ${esc(currentBasket.suggestedAlternatives[0].message)}</span>` : ''}
                        </div>
                    `;
                } else {
                    const remaining = currentBasket.budget - currentBasket.rentalOnlyCost;
                    budgetBanner.className = 'budget-alert within';
                    budgetBanner.innerHTML = `
                        <span>✓</span>
                        <div>
                            <strong>Within Budget Target:</strong> ₹${currentBasket.rentalOnlyCost.toLocaleString()} allocated out of ₹${currentBasket.budget.toLocaleString()} target (₹${remaining.toLocaleString()} surplus available).
                        </div>
                    `;
                }

                itemsList.innerHTML = currentBasket.items.map((item, idx) => `
                    <div class="basket-item">
                        <img src="${safeImg(item.imageUrl)}" alt="${esc(item.name)}" loading="lazy" class="basket-item-img" onerror="this.src='https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg'">
                        <div class="basket-item-info">
                            <div class="basket-item-title">${esc(item.name)}</div>
                            <div class="basket-item-reason">✦ ${esc(item.selectionReason || 'Selected for requirement synergy')}</div>
                            <div style="font-size: 0.82rem; color: var(--text-muted); display: flex; gap: 14px; flex-wrap: wrap;">
                                <span>Rate: ₹${item.dailyRate.toLocaleString()}/day</span>
                                <span>Deposit: ₹${(item.securityDeposit || 0).toLocaleString()}</span>
                                <span>Line Total: <strong style="color: var(--text-main);">₹${item.netItemRent.toLocaleString()}</strong></span>
                            </div>
                        </div>
                        <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 8px;">
                            <div class="qty-control">
                                <button type="button" class="qty-btn" onclick="window.changeItemQty(${idx}, -1)">−</button>
                                <span style="font-size: 0.85rem; font-weight: 700; min-width: 16px; text-align: center;">${item.quantity}</span>
                                <button type="button" class="qty-btn" onclick="window.changeItemQty(${idx}, 1)">+</button>
                            </div>
                            <button type="button" onclick="window.removeItem(${idx})" style="background: none; border: none; color: #ef4444; font-size: 0.78rem; font-weight: 700; cursor: pointer;">
                                Remove ✕
                            </button>
                        </div>
                    </div>
                `).join('');

                document.getElementById('summary-base').innerText = `₹${(currentBasket.rentalOnlyCost + (currentBasket.items.reduce((acc, i) => acc + i.itemDiscount, 0))).toLocaleString()}`;
                document.getElementById('summary-discount-label').innerText = `${currentBasket.discountTier.discountPercent}% Off`;
                document.getElementById('summary-discount').innerText = `-₹${currentBasket.items.reduce((acc, i) => acc + i.itemDiscount, 0).toLocaleString()}`;
                document.getElementById('summary-net-rent').innerText = `₹${currentBasket.rentalOnlyCost.toLocaleString()}`;
                document.getElementById('summary-deposit').innerText = `₹${currentBasket.totalSecurityDeposit.toLocaleString()}`;
                document.getElementById('summary-grand-total').innerText = `₹${currentBasket.estimatedTotal.toLocaleString()}`;
            }

            window.changeItemQty = (idx, delta) => {
                if (!currentBasket || !currentBasket.items[idx]) return;
                currentBasket.items[idx].quantity = Math.max(1, currentBasket.items[idx].quantity + delta);
                currentBasket = RentFlowBasketBuilder.recalculateBasket(currentBasket.items, currentBasket.durationDays, currentBasket.budget);
                renderBasket();
            };

            window.removeItem = (idx) => {
                if (!currentBasket) return;
                currentBasket.items.splice(idx, 1);
                currentBasket = RentFlowBasketBuilder.recalculateBasket(currentBasket.items, currentBasket.durationDays, currentBasket.budget);
                renderBasket();
            };

            btnManualAdd.addEventListener('click', () => {
                const prodId = manualSelect.value;
                const prod = RentFlowCatalog.rawProducts.find(p => p.id === prodId);
                if (!prod || !currentBasket) return;

                const existing = currentBasket.items.find(i => i.productId === prod.id);
                if (existing) {
                    existing.quantity += 1;
                } else {
                    currentBasket.items.push({
                        productId: prod.id,
                        name: prod.name,
                        category: prod.category,
                        imageUrl: prod.imageUrl,
                        dailyRate: prod.dailyRate || prod.price,
                        securityDeposit: prod.securityDeposit || 0,
                        quantity: 1,
                        selectionReason: 'Manually added to equipment suite',
                        isAiSuggested: false
                    });
                }
                currentBasket = RentFlowBasketBuilder.recalculateBasket(currentBasket.items, currentBasket.durationDays, currentBasket.budget);
                renderBasket();
            });

            durationInput.addEventListener('change', () => {
                if (!currentBasket) return;
                const days = Math.max(1, Number(durationInput.value) || 1);
                currentBasket = RentFlowBasketBuilder.recalculateBasket(currentBasket.items, days, currentBasket.budget);
                renderBasket();
            });

            budgetInput.addEventListener('change', () => {
                if (!currentBasket) return;
                const budget = Number(budgetInput.value) || 15000;
                currentBasket = RentFlowBasketBuilder.recalculateBasket(currentBasket.items, currentBasket.durationDays, budget);
                renderBasket();
            });

            btnAddToCart.addEventListener('click', () => {
                if (!currentBasket || currentBasket.items.length === 0) return alert('Your basket is empty.');
                currentBasket.items.forEach(item => {
                    RentFlowCatalog.addToCart(item);
                });
                alert(`✨ Successfully added ${currentBasket.items.length} equipment items to your unified Rentique cart!`);
                const cart = RentFlowCatalog.getCart();
                document.getElementById('cart-count').innerText = cart.length;
            });

            btnCheckoutNow.addEventListener('click', () => {
                if (!currentBasket || currentBasket.items.length === 0) return alert('Your basket is empty.');
                currentBasket.items.forEach(item => {
                    RentFlowCatalog.addToCart(item);
                });

                const pad2 = (n) => String(n).padStart(2, '0');
                const fmt = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
                const sDate = new Date();
                const eDate = new Date(sDate);
                eDate.setDate(sDate.getDate() + Math.max(1, (currentBasket.durationDays || 3) - 1));

                const quoteId = `QTE-BKT-${Date.now().toString(36).toUpperCase()}`;
                const totalDisc = currentBasket.items.reduce((acc, i) => acc + (i.itemDiscount || 0), 0);
                try {
                    sessionStorage.setItem('rentflow_active_quotation', JSON.stringify({
                        quotationId: quoteId,
                        productId: currentBasket.items[0].productId,
                        productName: currentBasket.items.length > 1
                            ? `${currentBasket.items[0].name} (+${currentBasket.items.length - 1} more)`
                            : currentBasket.items[0].name,
                        category: currentBasket.items[0].category || 'Curated Bundle',
                        startDate: fmt(sDate),
                        endDate: fmt(eDate),
                        durationDays: currentBasket.durationDays || 3,
                        quantity: currentBasket.items.reduce((s, i) => s + (i.quantity || 1), 0),
                        items: currentBasket.items.map(i => ({
                            productId: i.productId,
                            name: i.name,
                            category: i.category || 'Rental Fleet',
                            quantity: i.quantity || 1
                        })),
                        subtotal: currentBasket.rentalOnlyCost + totalDisc,
                        segmentDiscount: totalDisc,
                        securityDeposit: currentBasket.totalSecurityDeposit || 0,
                        totalPayable: currentBasket.estimatedTotal || 0
                    }));
                } catch (_) { }

                const checkoutUrl = window.location.pathname.endsWith('.html')
                    ? `checkout.html?quoteId=${encodeURIComponent(quoteId)}`
                    : `/checkout/${encodeURIComponent(quoteId)}`;

                const authToken = localStorage.getItem('rentique_token') || localStorage.getItem('rentflow_token');
                const authUser = localStorage.getItem('rentique_user') || localStorage.getItem('rentflow_user');
                if (!authToken || !authUser) {
                    alert('Please log in first to buy your curated rental basket.');
                    window.location.href = `/login.html?redirect=${encodeURIComponent('/' + checkoutUrl.replace(/^\/+/, ''))}`;
                    return;
                }

                window.location.href = checkoutUrl;
            });

            reqInput.value = RentFlowBasketBuilder.presets[0].prompt;
            budgetInput.value = RentFlowBasketBuilder.presets[0].budget;
            durationInput.value = RentFlowBasketBuilder.presets[0].durationDays;
            runGeneration();
        });
