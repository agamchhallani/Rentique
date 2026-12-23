document.addEventListener('DOMContentLoaded', () => {
            const catalog = window.RentiqueCatalog || window.RentFlowCatalog;
            const selectEl = document.getElementById('quick-add-product');
            const listEl = document.getElementById('suggestions-list');
            const costEl = document.getElementById('total-suggested-cost');

            if (catalog.products) {
                catalog.products.forEach(p => {
                    const opt = document.createElement('option');
                    opt.value = p.id;
                    opt.textContent = `${p.name} (₹${(p.dailyRate || p.price).toLocaleString()}/day)`;
                    selectEl.appendChild(opt);
                });
            }

            function getPlan() {
                try {
                    const saved = localStorage.getItem('rentique_group_plan');
                    if (saved) return JSON.parse(saved);
                } catch(e) {}

                return {
                    id: 'grp-plan-101',
                    title: 'College Farewell Gala 2026',
                    eventDate: '2026-11-20',
                    location: 'Pune',
                    budget: 25000,
                    suggestions: [
                        { id: 'sug-1', productId: '1', votes: 4, suggestedBy: 'Alex (Organizer)', approved: true },
                        { id: 'sug-2', productId: '3', votes: 3, suggestedBy: 'Priya', approved: false },
                        { id: 'sug-3', productId: '5', votes: 5, suggestedBy: 'Rohan', approved: true }
                    ]
                };
            }

            function savePlan(plan) {
                localStorage.setItem('rentique_group_plan', JSON.stringify(plan));
                renderPlan();
            }

            function renderPlan() {
                const plan = getPlan();
                let totalDailyCost = 0;

                const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
                const safeImg = (u) => esc(window.RentiqueSafeUrl ? window.RentiqueSafeUrl(u, 'images/rentique-logo.jpg') : 'images/rentique-logo.jpg');

                listEl.innerHTML = plan.suggestions.map(s => {
                    const prod = (catalog.products || []).find(p => p.id === s.productId) || {
                        name: 'Verified Rental Equipment',
                        categoryName: 'Gear',
                        dailyRate: 2000,
                        imageUrl: 'images/rentique-logo.jpg'
                    };
                    const rate = prod.dailyRate || prod.price || 2000;
                    totalDailyCost += rate;

                    return `
                        <div class="suggestion-card">
                            <div style="display: flex; align-items: center; gap: 14px;">
                                <img src="${safeImg(prod.imageUrl)}" alt="${esc(prod.name)}" style="width: 72px; height: 58px; object-fit: cover; border-radius: var(--radius-sm); border: 1px solid var(--border-color);" onerror="this.src='images/rentique-logo.jpg'">
                                <div>
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <h4 style="font-size: 1.05rem; font-weight: 700; margin: 0;">${esc(prod.name)}</h4>
                                        ${s.approved ? '<span class="product-tag" style="background: #d1fae5; color: #065f46;">Approved by Organizer</span>' : ''}
                                    </div>
                                    <div style="font-size: 0.82rem; color: var(--text-muted); margin-top: 3px;">
                                        Suggested by <strong>${esc(s.suggestedBy)}</strong> • ₹${rate.toLocaleString()}/day
                                    </div>
                                </div>
                            </div>
                            <div style="display: flex; align-items: center; gap: 10px;">
                                <button type="button" class="vote-pill" onclick="window.voteForSuggestion('${esc(s.id)}')">
                                    👍 Upvote (${Number(s.votes || 0)})
                                </button>
                                <button type="button" class="btn btn-secondary" onclick="window.toggleApproval('${s.id}')" style="padding: 6px 12px; font-size: 0.8rem;">
                                    ${s.approved ? 'Unmark' : 'Approve'}
                                </button>
                            </div>
                        </div>
                    `;
                }).join('');

                costEl.innerText = `₹${totalDailyCost.toLocaleString()} / day`;
            }

            window.voteForSuggestion = (sugId) => {
                const plan = getPlan();
                const item = plan.suggestions.find(s => s.id === sugId);
                if (item) {
                    item.votes += 1;
                    savePlan(plan);
                }
            };

            window.toggleApproval = (sugId) => {
                const plan = getPlan();
                const item = plan.suggestions.find(s => s.id === sugId);
                if (item) {
                    item.approved = !item.approved;
                    savePlan(plan);
                }
            };

            window.handleSuggestItem = () => {
                const prodId = selectEl.value;
                if (!prodId) return alert("Please select a product from the dropdown.");
                const plan = getPlan();
                plan.suggestions.push({
                    id: `sug-${Date.now()}`,
                    productId: prodId,
                    votes: 1,
                    suggestedBy: 'You',
                    approved: false
                });
                savePlan(plan);
                selectEl.value = '';
            };

            window.copyInviteLink = () => {
                const url = window.location.href;
                navigator.clipboard.writeText(url).then(() => {
                    alert("Invite link copied to clipboard! Share it with your event co-organizers.");
                }).catch(() => {
                    prompt("Copy your invite link:", url);
                });
            };

            window.transferFinalToCart = () => {
                const plan = getPlan();
                const approved = plan.suggestions.filter(s => s.approved);
                if (approved.length === 0) {
                    return alert("No suggestions have been marked as approved yet!");
                }

                approved.forEach(s => {
                    const p = (catalog.products || []).find(prod => prod.id === s.productId);
                    if (p) {
                        catalog.addToCart({
                            productId: p.id,
                            name: p.name,
                            dailyRate: p.dailyRate || p.price,
                            securityDeposit: p.securityDeposit || 0,
                            quantity: 1,
                            startDate: plan.eventDate,
                            endDate: plan.eventDate,
                            durationDays: 1
                        });
                    }
                });

                alert(`Transferred ${approved.length} approved items to your rental cart!`);
                window.location.href = 'products.html?cart=open';
            };

            renderPlan();
        });
