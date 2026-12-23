document.addEventListener('DOMContentLoaded', () => {
            const catalog = window.RentiqueCatalog || window.RentFlowCatalog;
            const container = document.getElementById('occasions-directory-list');

            if (!catalog || !catalog.occasions) return;

            container.innerHTML = catalog.occasions.map(occ => {
                const prods = catalog.products || catalog.rawProducts || [];
                const sampleMatches = prods.filter(p =>
                    (p.occasionTags && p.occasionTags.includes(occ.id)) ||
                    (p.occasions && p.occasions.includes(occ.id))
                );

                return `
                    <article class="occasion-hero-card">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
                            <div style="display: flex; align-items: center; gap: 12px;">
                                <span style="font-size: 2.2rem; line-height: 1;">${occ.icon}</span>
                                <div>
                                    <h3 style="font-size: 1.25rem; font-weight: 700; margin: 0;">${occ.name}</h3>
                                    <span style="font-size: 0.75rem; color: var(--gold-600); font-weight: 700;">Curated Occasion Set</span>
                                </div>
                            </div>
                            <span class="product-tag" style="font-size: 0.72rem;">${sampleMatches.length} Verified Items</span>
                        </div>
                        <p style="font-size: 0.88rem; color: var(--text-muted); margin-bottom: 16px; line-height: 1.5;">
                            ${occ.description}
                        </p>

                        <div style="margin-bottom: 16px; flex: 1;">
                            <strong style="font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); display: block; margin-bottom: 6px;">
                                Typical Cross-Category Essentials:
                            </strong>
                            <div>
                                <span class="bundle-badge">Decor &amp; Lighting</span>
                                <span class="bundle-badge">Sound &amp; DJ</span>
                                <span class="bundle-badge">Attire &amp; Styling</span>
                                <span class="bundle-badge">Photography Gear</span>
                                <span class="bundle-badge">Seating &amp; Stage</span>
                            </div>
                        </div>

                        <div style="display: flex; gap: 8px; border-top: 1px solid var(--border-subtle); padding-top: 14px; margin-top: auto;">
                            <a href="/products.html?occasion=${occ.id}" class="btn btn-primary" style="flex: 1; text-align: center; padding: 9px;">
                                View Rentals →
                            </a>
                            <a href="/checklist.html?occasion=${occ.id}" class="btn btn-secondary" style="padding: 9px 12px;" title="Build Checklist">
                                📋 Checklist
                            </a>
                        </div>
                    </article>
                `;
            }).join('');
        });
