function renderCharts() {
    if (!reportsData) return;
    const isDark = document.body.classList.contains('dark-theme');
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)';
    const textColor = isDark ? '#e7e5e4' : '#44403c';

    const ctxRev = document.getElementById('revenueTrendChart');
    if (ctxRev) {
        if (revenueChartInstance) revenueChartInstance.destroy();

        const series = reportsData.revenueTrendSeries || {
            labels: ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7'],
            currentPeriod: [12000, 15000, 11000, 14000, 18000, 16000, 22000],
            previousPeriod: [10000, 12000, 9500, 11500, 15000, 13000, 19000]
        };

        revenueChartInstance = new Chart(ctxRev, {
            type: 'line',
            data: {
                labels: series.labels,
                datasets: [
                    {
                        label: 'Selected Period (₹)',
                        data: series.currentPeriod,
                        borderColor: '#d4af37',
                        backgroundColor: 'rgba(212, 175, 55, 0.12)',
                        fill: true,
                        tension: 0.35,
                        borderWidth: 2.5,
                        pointBackgroundColor: '#d4af37',
                        pointBorderColor: '#ffffff',
                        pointHoverRadius: 6
                    },
                    {
                        label: 'Previous Baseline (₹)',
                        data: series.previousPeriod,
                        borderColor: 'rgba(168, 162, 158, 0.65)',
                        borderDash: [5, 5],
                        fill: false,
                        tension: 0.35,
                        borderWidth: 1.8,
                        pointRadius: 2
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { intersect: false, mode: 'index' },
                plugins: {
                    legend: {
                        labels: { color: textColor, font: { family: 'Plus Jakarta Sans', size: 11 } }
                    },
                    tooltip: {
                        callbacks: {
                            label: function (c) {
                                return `${c.dataset.label}: ₹${c.parsed.y.toLocaleString()}`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { color: gridColor },
                        ticks: { color: textColor, font: { family: 'Plus Jakarta Sans', size: 10 } }
                    },
                    y: {
                        grid: { color: gridColor },
                        ticks: {
                            color: textColor,
                            font: { family: 'Plus Jakarta Sans', size: 10 },
                            callback: v => '₹' + v.toLocaleString()
                        }
                    }
                }
            }
        });
    }

    const ctxSeg = document.getElementById('segmentDonutChart');
    if (ctxSeg) {
        if (segmentChartInstance) segmentChartInstance.destroy();
        const segs = reportsData.revenueBreakdown ? reportsData.revenueBreakdown.bySegment : {
            'VIP Luxe Member': 59620,
            'Corporate Client': 23600,
            'Standard Retail': 12000
        };

        segmentChartInstance = new Chart(ctxSeg, {
            type: 'doughnut',
            data: {
                labels: Object.keys(segs),
                datasets: [{
                    data: Object.values(segs),
                    backgroundColor: ['#d4af37', '#3b82f6', '#94a3b8'],
                    borderWidth: 2,
                    borderColor: isDark ? '#1a1612' : '#ffffff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: textColor, font: { family: 'Plus Jakarta Sans', size: 11 }, padding: 12 }
                    },
                    tooltip: {
                        callbacks: {
                            label: function (c) {
                                return ` ${c.label}: ₹${c.parsed.toLocaleString()}`;
                            }
                        }
                    }
                },
                cutout: '68%'
            }
        });
    }

    const ctxUtil = document.getElementById('utilizationDonutChart');
    if (ctxUtil) {
        if (utilizationChartInstance) utilizationChartInstance.destroy();
        const u = reportsData.utilizationData || {
            availableUnits: 27,
            rentedUnits: 2,
            maintenanceUnits: 3
        };

        utilizationChartInstance = new Chart(ctxUtil, {
            type: 'doughnut',
            data: {
                labels: ['Available', 'With Customer', 'Maintenance'],
                datasets: [{
                    data: [u.availableUnits || 27, u.rentedUnits || 2, u.maintenanceUnits || 3],
                    backgroundColor: ['#10b981', '#3b82f6', '#f59e0b'],
                    borderWidth: 2,
                    borderColor: isDark ? '#1a1612' : '#ffffff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: function (c) {
                                return ` ${c.label}: ${c.parsed} units`;
                            }
                        }
                    }
                },
                cutout: '72%'
            }
        });
    }
}

function renderUtilizationSection(u) {
    if (!u) return;
    document.getElementById('util-count-available').innerText = `${u.availableUnits || 0} units`;
    document.getElementById('util-count-rented').innerText = `${u.rentedUnits || 0} units`;
    document.getElementById('util-count-maintenance').innerText = `${u.maintenanceUnits || 0} units`;

    const catList = document.getElementById('category-utilization-list');
    if (!u.categoryBreakdown || !catList) return;

    const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));

    catList.innerHTML = Object.values(u.categoryBreakdown).map(cat => `
        <div>
            <div style="display: flex; justify-content: space-between; font-size: 0.82rem; margin-bottom: 2px;">
                <span style="font-weight: 600;">${esc(cat.category)}</span>
                <strong>${Number(cat.utilization || 0)}% (${Number(cat.rentedUnits || 0)}/${Number(cat.totalUnits || 0)} active)</strong>
            </div>
            <div class="util-bar-bg">
                <div class="util-bar-fill" style="width: ${Math.max(0, Math.min(100, Number(cat.utilization || 0)))}%;"></div>
            </div>
        </div>
    `).join('');
}
