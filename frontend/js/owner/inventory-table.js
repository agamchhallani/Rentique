function populateCategories() {
    const sel = document.getElementById('filter-category');
    if (!sel) return;
    sel.innerHTML = '<option value="ALL">All Categories</option>';
    (inventoryState.categories || []).forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.innerText = cat;
        sel.appendChild(opt);
    });
}

function getFilteredProducts() {
    const query = (document.getElementById('inventory-search')?.value || '').toLowerCase().trim();
    const cat = document.getElementById('filter-category')?.value || 'ALL';
    const avail = document.getElementById('filter-availability')?.value || 'ALL';
    const rentable = document.getElementById('filter-rentable')?.value || 'ALL';
    const stock = document.getElementById('filter-stock')?.value || 'ALL';
    const sort = document.getElementById('sort-select')?.value || 'NAME_ASC';

    let result = [...(inventoryState.products || [])];

    if (query) {
        result = result.filter(p =>
            p.name.toLowerCase().includes(query) ||
            (p.sku && p.sku.toLowerCase().includes(query)) ||
            p.id.toLowerCase().includes(query) ||
            (p.category && p.category.toLowerCase().includes(query))
        );
    }

    if (cat !== 'ALL') result = result.filter(p => p.category === cat);

    if (avail === 'AVAILABLE') result = result.filter(p => p.availableUnits > 0);
    else if (avail === 'OUT') result = result.filter(p => p.availableUnits === 0);
    else if (avail === 'MAINTENANCE') result = result.filter(p => p.maintenanceUnits > 0);

    if (rentable === 'RENTABLE') result = result.filter(p => p.isRentable);
    else if (rentable === 'INTERNAL') result = result.filter(p => !p.isRentable);

    if (stock === 'IN_STOCK') result = result.filter(p => p.stockCount > 0);
    else if (stock === 'LOW_STOCK') result = result.filter(p => p.stockCount <= 2 && p.stockCount > 0);

    if (sort === 'NAME_ASC') result.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'NAME_DESC') result.sort((a, b) => b.name.localeCompare(a.name));
    else if (sort === 'AVAILABLE_DESC') result.sort((a, b) => (b.availableUnits || 0) - (a.availableUnits || 0));
    else if (sort === 'STOCK_DESC') result.sort((a, b) => (b.stockCount || 0) - (a.stockCount || 0));

    return result;
}

function renderInventoryTable() {
    const tbody = document.getElementById('inventory-table-body');
    if (!tbody) return;
    const filtered = getFilteredProducts();

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="10" style="text-align: center; padding: 50px 20px;">
                    <div style="font-size: 2rem; margin-bottom: 8px;">🔍</div>
                    <div style="font-weight: 700; font-size: 1.1rem; margin-bottom: 4px;">No Fleet Assets Found</div>
                    <div style="color: var(--text-muted); font-size: 0.88rem; margin-bottom: 14px;">Try clearing your search terms or active filters.</div>
                    <button class="btn btn-secondary" onclick="clearFilters()">Reset All Filters</button>
                </td>
            </tr>
        `;
        return;
    }

    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
    const safeUrl = (u) => esc(window.RentiqueSafeUrl ? window.RentiqueSafeUrl(u, 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg') : (u || 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg'));

    tbody.innerHTML = filtered.map(p => {
        const img = p.imageUrl || p.gallery?.[0] || 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg';
        const isRentableBadge = p.isRentable
            ? '<span class="badge-pill badge-available">Rentable</span>'
            : '<span class="badge-pill badge-maintenance">Internal</span>';

        const bufferHours = Number(p.maintenanceBufferHours !== undefined ? p.maintenanceBufferHours : 4);

        return `
            <tr>
                <td>
                    <div class="item-cell">
                        <img src="${safeUrl(img)}" alt="${esc(p.name)}" loading="lazy" class="item-thumb" onerror="this.src='https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80'">
                        <div class="item-title-box">
                            <div style="font-weight: 700; font-size: 0.94rem;">${esc(p.name)}</div>
                            <span class="product-tag" style="font-size: 0.68rem; padding: 2px 8px;">${esc(p.category)}</span>
                        </div>
                    </div>
                </td>
                <td><span class="item-sku">${esc(p.sku || 'SKU-' + p.id)}</span></td>
                <td style="font-weight: 700;">${Number(p.totalStock || p.stockCount || 1)} Units</td>
                <td><span class="badge-pill badge-available">${Number(p.availableUnits || 0)} Ready</span></td>
                <td><span class="badge-pill ${p.reservedUnits ? 'badge-reserved' : ''}">${Number(p.reservedUnits || 0)}${p.pendingUnits > 0 ? ` (${Number(p.pendingUnits)} held)` : ''}</span></td>
                <td><span class="badge-pill ${p.withCustomerUnits ? 'badge-customer' : ''}">${Number(p.withCustomerUnits || 0)}</span></td>
                <td>${isRentableBadge}</td>
                <td>
                    <div style="font-weight: 700;">₹${Number(p.dailyRate || p.price || 0).toLocaleString()} <span style="font-size: 0.75rem; color: var(--text-muted); font-weight: normal;">/day</span></div>
                    <div style="font-size: 0.74rem; color: var(--text-muted);">₹${Number(p.hourlyRate || Math.round((p.dailyRate || 0) / 7)).toLocaleString()}/hr • ₹${Number(p.weeklyRate || (p.dailyRate || 0) * 5).toLocaleString()}/wk</div>
                </td>
                <td>
                    <div class="buffer-tag" onclick="quickEditBuffer('${esc(p.id)}', ${bufferHours})" title="Click to adjust turnaround sanitization buffer">
                        <span>⏱️</span> ${bufferHours} Hours
                    </div>
                </td>
                <td style="text-align: right; white-space: nowrap;">
                    <div style="display: flex; gap: 6px; justify-content: flex-end;">
                        <button class="btn btn-secondary" onclick="openUnitsModal('${esc(p.id)}')" style="padding: 0.4rem 0.75rem; font-size: 0.78rem;" title="Manage individual serial units">
                            🔢 Units (${p.units ? p.units.length : Number(p.stockCount || 0)})
                        </button>
                        <button class="btn btn-secondary" onclick="openEditProductModal('${esc(p.id)}')" style="padding: 0.4rem 0.75rem; font-size: 0.78rem;" title="Edit product rates and specifications">
                            ✏️ Edit
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function applyFilters() {
    renderInventoryTable();
}

function clearFilters() {
    document.getElementById('inventory-search').value = '';
    document.getElementById('filter-category').value = 'ALL';
    document.getElementById('filter-availability').value = 'ALL';
    document.getElementById('filter-rentable').value = 'ALL';
    document.getElementById('filter-stock').value = 'ALL';
    document.getElementById('sort-select').value = 'NAME_ASC';
    renderInventoryTable();
}

function switchView(view) {
    inventoryState.activeView = view;
    if (view === 'LIST') {
        document.getElementById('view-container-list').style.display = 'block';
        document.getElementById('view-container-calendar').style.display = 'none';
        document.getElementById('btn-view-list').classList.add('active');
        document.getElementById('btn-view-calendar').classList.remove('active');
    } else {
        document.getElementById('view-container-list').style.display = 'none';
        document.getElementById('view-container-calendar').style.display = 'block';
        document.getElementById('btn-view-list').classList.remove('active');
        document.getElementById('btn-view-calendar').classList.add('active');
        renderGanttGrid();
    }
}

function exportLedgerCsv() {
    if (window.RentiqueDownloadCsv) {
        window.RentiqueDownloadCsv('/api/admin/reports/export-csv', 'rentique-inventory-ledger.csv');
    } else {
        alert('Please sign in with an Owner or Staff account to export reports.');
    }
}
