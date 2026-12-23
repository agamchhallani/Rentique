let pricingState = {
            pricelists: [],
            discountRules: [],
            promotions: [],
            products: [],
            activeSegmentFilter: 'ALL',
            pendingRecommendationTargetDays: 7
        };

        document.addEventListener('DOMContentLoaded', async () => {
            await fetchOverviewData();
        });

        async function fetchOverviewData() {
            try {
                const res = await fetch('/api/admin/pricelists/overview', {
                    headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = await res.json();
                if (data.success) {
                    pricingState.pricelists = data.pricelists;
                    pricingState.discountRules = data.discountRules;
                    pricingState.promotions = data.promotions;
                    pricingState.products = data.products;

                    renderSummaryMetrics(data.summary);
                    renderPricelistCards();
                    renderDiscountRulesTable();
                    populateCalculatorProducts();
                    runPricingPreview();
                }
            } catch (err) {
                console.error("Error loading pricing overview:", err);
            }
        }

        function renderSummaryMetrics(s) {
            document.getElementById('stat-total-pricelists').innerText = s.totalPricelists || 0;
            document.getElementById('stat-active-pricelists').innerText = s.activePricelists || 0;
            document.getElementById('stat-scheduled-pricelists').innerText = s.scheduledPricelists || 0;
            document.getElementById('stat-active-rules').innerText = s.activeDiscountRules || 0;
        }

        function renderPricelistCards() {
            const container = document.getElementById('pricelists-cards-container');
            let filtered = [...pricingState.pricelists];

            if (pricingState.activeSegmentFilter !== 'ALL') {
                filtered = filtered.filter(p => p.segment === pricingState.activeSegmentFilter);
            }

            if (filtered.length === 0) {
                container.innerHTML = `
                    <div style="grid-column: 1/-1; text-align: center; padding: 40px; color: var(--text-muted);">
                        No pricelists found for segment "${pricingState.activeSegmentFilter}".
                    </div>
                `;
                return;
            }

            container.innerHTML = filtered.map(p => {
                const statusClass = p.status === 'ACTIVE' ? 'status-active' :
                    p.status === 'SCHEDULED' ? 'status-scheduled' : 'status-inactive';

                const segmentColor = p.segment === 'VIP' ? '#d4af37' : p.segment === 'Corporate' ? '#3b82f6' : '#10b981';

                return `
                    <div class="pricelist-card">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px;">
                            <span class="card-status-badge ${statusClass}">${p.status}</span>
                            <span style="font-size: 0.76rem; font-weight: 700; color: ${segmentColor};">
                                ● ${p.segment} Segment
                            </span>
                        </div>

                        <h3 style="font-size: 1.15rem; font-weight: 800; margin-bottom: 4px; color: var(--text-main);">${p.name}</h3>
                        <p style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 14px; min-height: 38px;">
                            ${p.description || 'Configured segment rate terms.'}
                        </p>

                        <div style="background: var(--bg-muted); border-radius: var(--radius-sm); padding: 10px 12px; font-size: 0.78rem; margin-bottom: 14px;">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                                <span style="color: var(--text-muted);">Validity:</span>
                                <strong>${p.validity || 'Active Year-Round'}</strong>
                            </div>
                            <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                                <span style="color: var(--text-muted);">Rate Markdown:</span>
                                <strong style="color: #10b981;">${p.discountPercent}% Off Base</strong>
                            </div>
                            <div style="display: flex; justify-content: space-between;">
                                <span style="color: var(--text-muted);">Matrix Tiers:</span>
                                <strong>${p.matrixRules ? p.matrixRules.length : (p.rulesCount || 4)} Rules Configured</strong>
                            </div>
                        </div>

                        <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: auto; padding-top: 10px; border-top: 1px solid var(--border-color);">
                            <button class="btn btn-secondary" onclick="openEditPricelistModal('${p.id}')" style="padding: 0.4rem 0.75rem; font-size: 0.78rem;">
                                ✏️ Edit
                            </button>
                            <button class="btn btn-secondary" onclick="duplicatePricelist('${p.id}')" style="padding: 0.4rem 0.75rem; font-size: 0.78rem;">
                                📑 Duplicate
                            </button>
                            <button class="btn btn-secondary" onclick="togglePricelistStatus('${p.id}')" style="padding: 0.4rem 0.75rem; font-size: 0.78rem;">
                                ${p.status === 'ACTIVE' ? '⏸️ Deactivate' : '▶️ Activate'}
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        }

        function filterPricelistsBySegment(seg, btn) {
            pricingState.activeSegmentFilter = seg;
            document.querySelectorAll('.segment-tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderPricelistCards();
        }

        function renderDiscountRulesTable() {
            const tbody = document.getElementById('discount-rules-tbody');
            const rules = pricingState.discountRules || [];

            if (rules.length === 0) {
                tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 30px;">No discount rules configured.</td></tr>`;
                return;
            }

            const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));

            tbody.innerHTML = rules.map(r => {
                const statusClass = r.status === 'ACTIVE' ? 'status-active' : 'status-scheduled';
                const valueText = r.type === 'PERCENTAGE' ? `${Number(r.value || 0)}% Off` : `₹${Number(r.value || 0).toLocaleString()} Fixed Off`;

                return `
                    <tr>
                        <td>
                            <strong style="font-size: 0.9rem; color: var(--text-main);">${esc(r.name)}</strong>
                            <div style="font-size: 0.75rem; color: var(--text-muted);">${esc(r.description || '')}</div>
                        </td>
                        <td>
                            <span class="badge-pill" style="background: rgba(16, 185, 129, 0.12); color: #10b981; font-weight: 800;">
                                ${esc(valueText)}
                            </span>
                        </td>
                        <td>
                            <span class="product-tag" style="font-size: 0.7rem;">${esc(r.targetSegment)}</span>
                        </td>
                        <td>
                            <span style="font-size: 0.82rem;">${esc(r.targetCategory)}</span>
                        </td>
                        <td>
                            <span style="font-size: 0.82rem; font-weight: 600;">${r.minDurationDays ? Number(r.minDurationDays) + '+ Days' : 'Any'}</span>
                        </td>
                        <td>
                            <span style="font-size: 0.78rem; color: var(--text-muted);">${esc(r.startDate)} to ${esc(r.endDate)}</span>
                        </td>
                        <td>
                            <span class="card-status-badge ${statusClass}">${esc(r.status)}</span>
                        </td>
                        <td style="text-align: right; white-space: nowrap;">
                            <div style="display: flex; gap: 6px; justify-content: flex-end;">
                                <button class="btn btn-secondary" onclick="openEditRuleModal('${esc(r.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.75rem;">
                                    ✏️
                                </button>
                                <button class="btn btn-secondary" onclick="deleteDiscountRule('${esc(r.id)}')" style="padding: 0.35rem 0.65rem; font-size: 0.75rem; color: #ef4444;" title="Delete discount rule">
                                    🗑️
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');
        }
