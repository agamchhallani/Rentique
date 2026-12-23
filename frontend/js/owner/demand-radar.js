document.addEventListener('DOMContentLoaded', async () => {
            const data = RentFlowRadar.getSampleData();
            const oppGrid = document.getElementById('opp-grid');
            const catList = document.getElementById('category-gap-list');
            const regTbody = document.getElementById('regional-table-body');

            let liveApiData = null;
            try {
                const res = await fetch('/api/analytics/demand-radar');
                if (res.ok) {
                    const parsed = await res.json();
                    if (parsed && parsed.success && Array.isArray(parsed.categoryGaps)) {
                        liveApiData = parsed;
                    }
                }
            } catch (_) { }

            if (liveApiData) {
                const sampleOpps = data.inventoryOpportunities || [];
                if (Array.isArray(liveApiData.topOpportunities) && liveApiData.topOpportunities.length > 0) {
                    data.inventoryOpportunities = liveApiData.topOpportunities.map((opp, idx) => {
                        const fallbackOpp = sampleOpps[idx] || {};
                        const monthly = Number(opp.projectedMonthlyRevenue || 35000);
                        const weeks = Number(opp.estimatedPaybackWeeks || 8);
                        return {
                            rank: idx + 1,
                            productTitle: opp.name || fallbackOpp.productTitle || 'Recommended Fleet Asset',
                            targetCategory: opp.category || fallbackOpp.targetCategory || 'Rental Fleet',
                            searchesPerWeek: (liveApiData.categoryGaps[idx]?.searchesPerWeek) || fallbackOpp.searchesPerWeek || 1200,
                            activeListingRatio: `${liveApiData.categoryGaps[idx]?.activeStock || 2} active / ${liveApiData.categoryGaps[idx]?.unmetTurnaways || 12} turnaways`,
                            estDailyRent: Math.max(300, Math.round(monthly / 22)),
                            estMonthlyYield: monthly,
                            projectedPaybackDays: weeks * 7,
                            whySuggested: `Confidence ${opp.demandConfidence || '88%'} (Python Demand Engine live telemetry from bookings, stock scarcity & unmet requests).`
                        };
                    });
                }

                if (liveApiData.categoryGaps.length > 0) {
                    data.categories = liveApiData.categoryGaps.map((g, idx) => ({
                        name: g.category,
                        searchVolume: g.searchesPerWeek || 500,
                        availableListings: g.activeStock || 2,
                        gapScore: g.gapScore || 75,
                        momentum: idx === 0 ? '+34% Priority' : '+18% Live',
                        status: g.gapScore >= 85 ? 'CRITICAL SUPPLY SHORTAGE' : (g.gapScore >= 75 ? 'HIGH DEMAND GAP' : 'STEADY DEMAND'),
                        topSearches: [g.recommendedAction || 'Fleet Expansion'],
                        rationale: `Live confirmed bookings: ${g.confirmedBookings || 0} • Weekly turnaways: ${g.unmetTurnaways || 0} (${liveApiData.source || 'python_demand_engine'}).`
                    }));
                }
            }

            const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));

            oppGrid.innerHTML = data.inventoryOpportunities.map(opp => `
                <div class="opp-card">
                    <div class="opp-rank-badge">#${Number(opp.rank || 0)}</div>
                    <span class="product-tag" style="margin-bottom: 8px;">${esc(opp.targetCategory)}</span>
                    <h3 style="font-size: 1.15rem; font-weight: 800; margin-bottom: 6px; padding-right: 32px;">
                        ${esc(opp.productTitle)}
                    </h3>
                    <div style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 12px; display: flex; gap: 14px; flex-wrap: wrap;">
                        <span>🔍 <strong>${Number(opp.searchesPerWeek || 0).toLocaleString()}</strong> searches/wk</span>
                        <span>📦 <strong>${esc(opp.activeListingRatio)}</strong></span>
                    </div>

                    <div style="padding: 10px 14px; background: var(--bg-muted); border-radius: var(--radius-sm); margin-bottom: 12px; font-size: 0.84rem;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                            <span style="color: var(--text-muted);">Projected Daily Rate:</span>
                            <strong>₹${Number(opp.estDailyRent || 0).toLocaleString()}</strong>
                        </div>
                        <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                            <span style="color: var(--text-muted);">Est. Monthly Yield:</span>
                            <strong style="color: #10b981;">₹${Number(opp.estMonthlyYield || 0).toLocaleString()} / mo</strong>
                        </div>
                        <div style="display: flex; justify-content: space-between;">
                            <span style="color: var(--text-muted);">Capital Payback:</span>
                            <strong style="color: var(--gold-600);">~${Number(opp.projectedPaybackDays || 0)} rental days</strong>
                        </div>
                    </div>

                    <p style="font-size: 0.8rem; color: var(--text-muted); line-height: 1.45; margin: 0 0 14px;">
                        💡 <strong>Why Suggested</strong>: ${esc(opp.whySuggested)}
                    </p>

                    <a href="admin.html?title=${encodeURIComponent(opp.productTitle)}&category=${encodeURIComponent(opp.targetCategory)}&rate=${encodeURIComponent(opp.estDailyRent)}" class="btn btn-secondary" style="width: 100%; text-align: center; padding: 8px; font-size: 0.85rem;">
                        List This Item Now →
                    </a>
                </div>
            `).join('');

            catList.innerHTML = data.categories.map(cat => `
                <div style="margin-bottom: 18px; padding-bottom: 14px; border-bottom: 1px solid var(--border-subtle);">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                        <strong style="font-size: 0.95rem;">${esc(cat.name)}</strong>
                        <span style="font-size: 0.75rem; font-weight: 700; color: ${cat.gapScore > 75 ? '#ef4444' : '#10b981'}; background: ${cat.gapScore > 75 ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)'}; padding: 2px 8px; border-radius: 9999px;">
                            ${esc(cat.status)} (${Number(cat.gapScore || 0)}/100)
                        </span>
                    </div>
                    <div class="gap-indicator-bar">
                        <div class="gap-indicator-fill" style="width: ${Math.max(0, Math.min(100, Number(cat.gapScore || 0)))}%; background: ${cat.gapScore > 75 ? 'linear-gradient(90deg, #d4af37, #ef4444)' : 'var(--gold-gradient)'};"></div>
                    </div>
                    <div style="font-size: 0.78rem; color: var(--text-muted); display: flex; justify-content: space-between; margin-top: 4px;">
                        <span>${Number(cat.searchVolume || 0).toLocaleString()} searches • ${Number(cat.availableListings || 0)} active units</span>
                        <span style="color: #10b981; font-weight: 600;">${esc(cat.momentum)}</span>
                    </div>
                    <div style="font-size: 0.78rem; color: var(--gold-700); margin-top: 4px;">
                        ✦ Top Unmet Queries: ${esc((cat.topSearches || []).join(', '))}
                    </div>
                    <div style="font-size: 0.76rem; color: var(--text-muted); margin-top: 2px; font-style: italic;">
                        ${esc(cat.rationale)}
                    </div>
                </div>
            `).join('');

            regTbody.innerHTML = data.regionalHotspots.map(r => `
                <tr>
                    <td><strong>${r.city}</strong></td>
                    <td style="color: var(--text-muted);">${r.leadCategory}</td>
                    <td><span style="font-weight: 700; color: #10b981;">${r.share}</span></td>
                    <td><span class="product-tag">${r.index} / 100</span></td>
                </tr>
            `).join('');

            function checkOwnerAccess() {
                const user = localStorage.getItem('rentique_user') || localStorage.getItem('rentflow_user');
                const role = (localStorage.getItem('rentique_role') || localStorage.getItem('rentflow_role') || 'user').toLowerCase();
                const isOwner = Boolean(user && (role === 'seller' || role === 'owner' || role === 'admin'));

                const guard = document.getElementById('radar-owner-guard');
                const content = document.getElementById('radar-content-wrapper');

                if (!isOwner) {
                    if (guard) guard.style.display = 'block';
                    if (content) content.style.display = 'none';
                } else {
                    if (guard) guard.style.display = 'none';
                    if (content) content.style.display = 'block';
                }
            }
            checkOwnerAccess();
            window.addEventListener('storage', checkOwnerAccess);
        });
