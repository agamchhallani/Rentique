document.addEventListener('DOMContentLoaded', async () => {

            const user = localStorage.getItem('rentique_user') || localStorage.getItem('rentflow_user');
            const role = (localStorage.getItem('rentique_role') || localStorage.getItem('rentflow_role') || '').toLowerCase();
            const isOwner = Boolean(user && (role === 'seller' || role === 'owner' || role === 'admin' || role === 'staff'));

            if (!isOwner) {

                window.location.replace('products.html');
                return;
            }

            const urlParams = new URLSearchParams(window.location.search);
            const preTitle = urlParams.get('title');
            const preCategory = urlParams.get('category');
            const preRate = urlParams.get('rate');

            const pName = document.getElementById('p-name');
            const pPrice = document.getElementById('p-price');
            const catSelect = document.getElementById('p-category');

            if (pName && preTitle) pName.value = preTitle;
            if (pPrice && preRate) pPrice.value = preRate;
            if (catSelect && preCategory) {
                for (let i = 0; i < catSelect.options.length; i++) {
                    if (catSelect.options[i].text.toLowerCase().includes(preCategory.toLowerCase())) {
                        catSelect.selectedIndex = i;
                        break;
                    }
                }
            }

            const revEl = document.getElementById('admin-revenue');
            const rentEl = document.getElementById('admin-rentals');
            const prodEl = document.getElementById('admin-total-products');

            const loadStats = async () => {
                try {
                    const res = await fetch('/api/admin/stats', {
                        headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders() : {}
                    });
                    if (res.ok) {
                        const stats = await res.json();
                        if (revEl) revEl.innerText = '₹' + Number(stats.totalRevenue || 0).toLocaleString();
                        if (rentEl) rentEl.innerText = `${stats.activeRentals || 0} Units`;
                        if (prodEl) prodEl.innerText = `${stats.totalProducts || 0} Items`;
                    } else {
                        throw new Error('Fallback to demo metrics');
                    }
                } catch (e) {
                    if (revEl) revEl.innerText = '₹0';
                    if (rentEl) rentEl.innerText = '0 Units';
                    if (prodEl) prodEl.innerText = '24 Items';
                }
            };
            await loadStats();
            window.addEventListener('storage', (e) => {
                if (e.key === 'rentique_owner_sync') loadStats();
            });
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') loadStats();
            });
            if (typeof BroadcastChannel !== 'undefined') {
                const ch = new BroadcastChannel('rentique_orders');
                ch.onmessage = () => loadStats();
            }

            const addForm = document.getElementById('add-product-form');
            if (addForm) {
                addForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = document.getElementById('p-name').value;
                const price = document.getElementById('p-price').value;
                const stock = document.getElementById('p-stock').value;
                const category = document.getElementById('p-category').value;

                try {
                    await fetch('/api/admin/products', {
                        method: 'POST',
                        headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ name, price, stock, category })
                    });
                } catch (err) {
                    console.log("Demo asset published locally");
                }

                const msg = document.getElementById('admin-msg');
                msg.style.display = 'block';
                setTimeout(() => msg.style.display = 'none', 3000);
                e.target.reset();

                const currCount = parseInt(document.getElementById('admin-total-products').innerText, 10) || 19;
                document.getElementById('admin-total-products').innerText = `${currCount + 1} Items`;
                });
            }
        });
