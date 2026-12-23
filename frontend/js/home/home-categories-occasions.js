document.addEventListener('DOMContentLoaded', () => {
    const catalog = window.RentiqueCatalog || window.RentFlowCatalog;
    if (!catalog) return;

    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));

    const categoriesContainer = document.getElementById('categories-grid-container');
    if (categoriesContainer && Array.isArray(catalog.categories)) {
        categoriesContainer.innerHTML = catalog.categories.map((cat) => `
            <a href="products.html?category=${encodeURIComponent(cat.id)}" class="category-tile" title="Rent ${esc(cat.name)} on Rentique" aria-label="Browse ${esc(cat.name)} rentals">
                <div class="tile-icon" aria-hidden="true">${esc(cat.icon)}</div>
                <div class="tile-name">${esc(cat.name)}</div>
                <div class="tile-count">${Number(cat.subcategories?.length || 0)} Subtypes</div>
            </a>
        `).join('');
    }

    const occasionsContainer = document.getElementById('occasions-grid-container');
    if (occasionsContainer && Array.isArray(catalog.occasions)) {
        occasionsContainer.innerHTML = catalog.occasions.slice(0, 8).map((occ) => `
            <a href="products.html?occasion=${encodeURIComponent(occ.id)}" class="occasion-card" title="${esc(occ.name)} rental packages" aria-label="Explore ${esc(occ.name)} rentals">
                <div class="occasion-icon" aria-hidden="true">${esc(occ.icon)}</div>
                <div class="occasion-name">${esc(occ.name)}</div>
                <div class="occasion-desc">${esc(occ.description)}</div>
                <div style="font-size: 0.72rem; color: var(--gold-600); font-weight: 700; margin-top: 10px;">
                    Explore curated set →
                </div>
            </a>
        `).join('');
    }
});
