        let reportsData = null;
        let activePeriod = '30days';
        let revenueChartInstance = null;
        let segmentChartInstance = null;
        let utilizationChartInstance = null;

        document.addEventListener('DOMContentLoaded', () => {
            const today = new Date();
            const weekAgo = new Date(today);
            weekAgo.setDate(today.getDate() - 7);
            const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const startInput = document.getElementById('custom-start-date');
            const endInput = document.getElementById('custom-end-date');
            if (startInput) startInput.value = fmt(weekAgo);
            if (endInput) endInput.value = fmt(today);

            initThemeToggle();
            fetchReports();
        });

        function initThemeToggle() {
            const btn = document.getElementById('theme-toggle');
            if (!btn) return;
            const saved = localStorage.getItem('rentflow_theme') || 'light';
            if (saved === 'dark') document.body.classList.add('dark-theme');
            btn.innerText = document.body.classList.contains('dark-theme') ? '🌙' : '☀️';

            btn.addEventListener('click', () => {
                document.body.classList.toggle('dark-theme');
                const isDark = document.body.classList.contains('dark-theme');
                btn.innerText = isDark ? '🌙' : '☀️';
                localStorage.setItem('rentflow_theme', isDark ? 'dark' : 'light');
                renderCharts();
            });
        }

        function selectPeriod(period, btnEl) {
            activePeriod = period;
            document.querySelectorAll('.period-btn').forEach(b => b.classList.remove('active'));
            if (btnEl) btnEl.classList.add('active');

            const customBox = document.getElementById('custom-date-box');
            if (period === 'custom') {
                customBox.classList.add('active');
            } else {
                customBox.classList.remove('active');
                fetchReports();
            }
        }

        function applyCustomDateRange() {
            const s = document.getElementById('custom-start-date').value;
            const e = document.getElementById('custom-end-date').value;
            if (!s || !e) {
                alert("Please select both start and end dates.");
                return;
            }
            if (new Date(s) > new Date(e)) {
                alert("Start date cannot be after end date.");
                return;
            }
            fetchReports();
        }

        function applySecondaryFilters() {
            fetchReports();
        }

        function resetAllFilters() {
            document.getElementById('filter-category').value = 'ALL';
            document.getElementById('filter-segment').value = 'ALL';
            selectPeriod('30days', document.querySelectorAll('.period-btn')[2]);
        }

        function refreshDashboardData() {
            fetchReports();
        }

        async function fetchReports() {
            const cat = document.getElementById('filter-category').value;
            const seg = document.getElementById('filter-segment').value;
            const s = document.getElementById('custom-start-date').value;
            const e = document.getElementById('custom-end-date').value;

            const params = new URLSearchParams({ period: activePeriod, category: cat, segment: seg });
            if (activePeriod === 'custom') {
                params.set('startDate', s);
                params.set('endDate', e);
            }
            const url = `/api/admin/reports?${params.toString()}`;

            try {
                const res = await fetch(url, {
                    headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = await res.json();
                if (data.success) {
                    reportsData = data;
                    renderKpiCards(data.kpis);
                    renderCharts();
                    renderMostRentedTable(data.mostRented);
                    renderUtilizationSection(data.utilizationData);
                    renderTopCustomersTable(data.topCustomers);
                    renderOperationsHub(data.operationsSummary);
                }
            } catch (err) {
                console.error("Error fetching reports:", err);
            }
        }

        function renderKpiCards(k) {
            if (!k) return;
            document.getElementById('kpi-revenue').innerText = '₹' + (k.totalRevenue || 0).toLocaleString();
            document.getElementById('kpi-bookings').innerText = k.totalBookings || 0;
            document.getElementById('kpi-active').innerText = k.activeRentals || 0;
            document.getElementById('kpi-utilization').innerText = (k.utilization || 0) + '%';
            document.getElementById('kpi-avg-val').innerText = '₹' + (k.avgRentalValue || 0).toLocaleString();
            document.getElementById('kpi-overdue').innerText = k.overdueRentals || 0;

            if (k.trends) {
                document.getElementById('kpi-revenue-trend').innerText = k.trends.revenue.value + ' ↑';
                document.getElementById('kpi-bookings-trend').innerText = k.trends.bookings.value + ' ↑';
                document.getElementById('kpi-active-trend').innerText = k.trends.active.value + ' ↑';
                document.getElementById('kpi-util-trend').innerText = k.trends.utilization.value + ' ↑';
                document.getElementById('kpi-avg-trend').innerText = k.trends.avgValue.value + ' ↑';
                document.getElementById('kpi-overdue-trend').innerText = k.trends.overdue.value + ' ↓';
            }
        }

        if (typeof window !== 'undefined' && window.RentiqueOwnerSync) {
            window.RentiqueOwnerSync.onOrderUpdate(function () {
                if (typeof refreshDashboardData === 'function') refreshDashboardData();
            });
        }
