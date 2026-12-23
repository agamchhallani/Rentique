function renderMostRentedTable(list) {
    const tbody = document.getElementById('most-rented-table-body');
    if (!tbody) return;
    if (!list || list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; padding: 30px; color: var(--text-muted);">No rental bookings match the selected filters.</td></tr>';
        return;
    }

    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
    const safeUrl = (u) => esc(window.RentiqueSafeUrl ? window.RentiqueSafeUrl(u, 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg') : (u || 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg'));

    tbody.innerHTML = list.map(item => {
        const rankClass = item.rank === 1 ? 'top-1' : item.rank === 2 ? 'top-2' : item.rank === 3 ? 'top-3' : '';
        return `
            <tr>
                <td style="text-align: center;"><span class="rank-badge ${rankClass}">#${Number(item.rank || 0)}</span></td>
                <td>
                    <div class="product-cell">
                        <img src="${safeUrl(item.imageUrl)}" alt="${esc(item.name)}" loading="lazy" class="product-thumb">
                        <div>
                            <div style="font-weight: 700; color: var(--text-main);">${esc(item.name)}</div>
                            <div style="font-size: 0.74rem; color: var(--text-muted);">ID: PRD-00${esc(item.id)}</div>
                        </div>
                    </div>
                </td>
                <td><span class="badge-pill badge-std">${esc(item.category)}</span></td>
                <td style="text-align: center; font-weight: 700;">${Number(item.bookings || 0)} orders</td>
                <td style="text-align: center; color: var(--text-muted);">${Number(item.rentalDays || 0)} days</td>
                <td style="text-align: right; font-weight: 800; color: var(--gold-700);">₹${Number(item.revenue || 0).toLocaleString()}</td>
                <td style="text-align: center;"><span class="badge-pill" style="background: rgba(16, 185, 129, 0.12); color: #10b981;">● Active Catalog</span></td>
            </tr>
        `;
    }).join('');
}

function renderTopCustomersTable(list) {
    const tbody = document.getElementById('top-customers-table-body');
    if (!tbody) return;
    if (!list || list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 30px; color: var(--text-muted);">No client activity recorded in this period.</td></tr>';
        return;
    }

    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
    tbody.innerHTML = list.map(c => {
        const segBadge = c.segment === 'VIP Luxe Member' ? 'badge-vip' : c.segment === 'Corporate Client' ? 'badge-corp' : 'badge-std';
        return `
            <tr>
                <td style="font-weight: 700;">${esc(c.name)}</td>
                <td><span class="badge-pill ${segBadge}">${esc(c.segment)}</span></td>
                <td style="text-align: center; font-weight: 700;">${Number(c.bookings || 0)} bookings</td>
                <td><span style="font-size: 0.8rem; color: var(--text-muted);">${esc(c.favoriteCategory)}</span></td>
                <td style="text-align: right; font-weight: 800; color: var(--gold-700);">₹${Number(c.totalSpend || 0).toLocaleString()}</td>
                <td style="text-align: center;"><span class="badge-pill" style="background: rgba(212, 175, 55, 0.12); color: var(--gold-700);">Verified Client</span></td>
            </tr>
        `;
    }).join('');
}

function sortCustomers(field) {
    if (!reportsData || !reportsData.topCustomers) return;
    const sorted = [...reportsData.topCustomers];
    if (field === 'spend') sorted.sort((a, b) => b.totalSpend - a.totalSpend);
    else sorted.sort((a, b) => b.bookings - a.bookings);
    renderTopCustomersTable(sorted);
}

function renderOperationsHub(ops) {
    if (!ops) return;
    document.getElementById('ops-completed').innerText = ops.completedRentals || 0;
    document.getElementById('ops-active').innerText = ops.activeRentals || 0;
    document.getElementById('ops-returns').innerText = ops.upcomingReturns || 0;
    document.getElementById('ops-overdue').innerText = ops.overdueRentals || 0;
    document.getElementById('ops-deposits').innerText = '₹' + (ops.totalDepositsHeld || 0).toLocaleString();
    document.getElementById('ops-pending').innerText = '₹' + (ops.totalPendingBalance || 0).toLocaleString();
}

function openExportModal() {
    document.getElementById('modal-export').classList.add('active');
}

function closeExportModal() {
    document.getElementById('modal-export')?.classList.remove('active');
}

function downloadCsvExport() {
    const cat = document.getElementById('filter-category')?.value || 'ALL';
    const seg = document.getElementById('filter-segment')?.value || 'ALL';
    const params = new URLSearchParams({ category: cat, segment: seg });
    const url = `/api/admin/reports/export-csv?${params.toString()}`;
    if (window.RentiqueDownloadCsv) {
        window.RentiqueDownloadCsv(url, 'rentique-executive-report.csv');
    } else {
        alert('Please sign in with an Owner or Staff account to export reports.');
    }
    closeExportModal();
}

function downloadJsonExport() {
    if (!reportsData) return;
    const blob = new Blob([JSON.stringify(reportsData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const localDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    a.href = url;
    a.download = `rentflow-analytics-${activePeriod}-${localDate}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    closeExportModal();
}

function printExecutiveReport() {
    closeExportModal();
    setTimeout(() => {
        window.print();
    }, 300);
}
