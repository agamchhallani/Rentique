        let inventoryState = {
            products: [],
            summary: {},
            categories: [],
            calendarTimeline: [],
            activeView: 'LIST',
            ganttStartOffset: 0
        };

        const BASE_DATE = new Date();
        BASE_DATE.setHours(0, 0, 0, 0);

        document.addEventListener('DOMContentLoaded', async () => {
            const todayBtnLabel = document.getElementById('gantt-today-btn-label');
            if (todayBtnLabel) {
                todayBtnLabel.innerText = `Today (${BASE_DATE.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`;
            }
            await fetchInventoryData();
            await fetchCalendarData();
        });

        async function fetchInventoryData() {
            try {
                const res = await fetch('/api/admin/inventory', {
                    headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = await res.json();
                if (data.success) {
                    inventoryState.products = data.products;
                    inventoryState.summary = data.summary;
                    inventoryState.categories = data.categories;

                    renderSummaryMetrics();
                    populateCategoryDropdown();
                    renderInventoryTable();
                }
            } catch (err) {
                console.error("Error loading inventory:", err);
                document.getElementById('inventory-table-body').innerHTML = `
                    <tr>
                        <td colspan="10" style="text-align: center; padding: 40px; color: #ef4444;">
                            ⚠️ Failed to connect to inventory backend. <button class="btn btn-secondary" onclick="fetchInventoryData()" style="margin-left: 10px;">Retry</button>
                        </td>
                    </tr>
                `;
            }
        }

        async function fetchCalendarData() {
            try {
                const res = await fetch('/api/admin/inventory/calendar', {
                    headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = await res.json();
                if (data.success) {
                    inventoryState.calendarTimeline = data.units;
                    if (inventoryState.activeView === 'CALENDAR') {
                        renderGanttGrid();
                    }
                }
            } catch (err) {
                console.error("Error loading calendar:", err);
            }
        }

        function renderSummaryMetrics() {
            const s = inventoryState.summary;
            document.getElementById('stat-total-products').innerText = s.totalProducts || 0;
            document.getElementById('stat-total-units').innerText = s.totalPhysicalUnits || 0;
            document.getElementById('stat-available-units').innerText = s.availableUnits || 0;
            document.getElementById('stat-reserved-units').innerText = s.reservedUnits || 0;
            document.getElementById('stat-customer-units').innerText = s.withCustomerUnits || 0;
            document.getElementById('stat-overdue-units').innerText = s.overdueUnits || 0;
        }

        function populateCategoryDropdown() {
            const sel = document.getElementById('filter-category');
            sel.innerHTML = '<option value="ALL">All Categories</option>';
            inventoryState.categories.forEach(cat => {
                const opt = document.createElement('option');
                opt.value = cat;
                opt.innerText = cat;
                sel.appendChild(opt);
            });
        }

if (typeof window !== 'undefined' && window.RentiqueOwnerSync) {
    window.RentiqueOwnerSync.onOrderUpdate(async function () {
        if (typeof fetchInventoryData === 'function') await fetchInventoryData();
        if (typeof fetchCalendarData === 'function') await fetchCalendarData();
    });
}
