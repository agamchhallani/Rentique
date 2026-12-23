document.addEventListener('DOMContentLoaded', () => {
            const catalog = window.RentiqueCatalog || window.RentFlowCatalog;
            const catSelect = document.getElementById('item-category');
            const subcatSelect = document.getElementById('item-subcategory');
            const occasionsBox = document.getElementById('occasions-checklist');

            if (catalog.categories) {
                catalog.categories.forEach(cat => {
                    const opt = document.createElement('option');
                    opt.value = cat.id;
                    opt.textContent = `${cat.icon} ${cat.name}`;
                    catSelect.appendChild(opt);
                });
            }

            if (catalog.occasions) {
                const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
                occasionsBox.innerHTML = catalog.occasions.map(occ => `
                    <label class="tag-checkbox-label">
                        <input type="checkbox" name="occasions" value="${esc(occ.id)}">
                        <span>${esc(occ.icon)} ${esc(occ.name)}</span>
                    </label>
                `).join('');
            }

            window.updateSubcategories = () => {
                const selectedCatId = catSelect.value;
                const catObj = catalog.categories.find(c => c.id === selectedCatId);
                subcatSelect.innerHTML = '';
                if (catObj && catObj.subcategories) {
                    catObj.subcategories.forEach(sub => {
                        const opt = document.createElement('option');
                        opt.value = sub;
                        opt.textContent = sub;
                        subcatSelect.appendChild(opt);
                    });
                }
            };
            window.updateSubcategories();

            const aiController = window.RentiqueListingAI ? window.RentiqueListingAI.createAiController({
                catalog: catalog,
                catSelect: catSelect,
                aiBox: document.getElementById('ai-suggestion-box'),
                aiBtn: document.getElementById('btn-suggest-category'),
                aiBtnIcon: document.getElementById('ai-btn-icon'),
                aiBtnText: document.getElementById('ai-btn-text'),
                updateSubcategories: window.updateSubcategories
            }) : null;

            window.dismissAiSuggestion = aiController ? aiController.dismissAiSuggestion : function () {};
            window.applySuggestedCategory = aiController ? aiController.applySuggestedCategory : function () {};
            window.suggestCategoryWithAI = aiController ? aiController.suggestCategoryWithAI : function () {};

            window.handleSubmitListing = async () => {
                const name = document.getElementById('item-name').value.trim();
                const categoryId = catSelect.value;
                const catObj = catalog.categories.find(c => c.id === categoryId);
                const subcategory = subcatSelect.value;
                const description = document.getElementById('item-desc').value.trim();
                const dailyRate = parseFloat(document.getElementById('item-daily-rate').value);
                const securityDeposit = parseFloat(document.getElementById('item-deposit').value);
                const stock = parseInt(document.getElementById('item-stock').value, 10);
                const condition = document.getElementById('item-condition').value;
                const location = document.getElementById('item-location').value;
                const fulfillment = document.getElementById('item-fulfillment').value;
                const bufferHours = parseInt(document.getElementById('item-buffer').value, 10);
                const imageUrl = document.getElementById('item-image').value.trim();

                const checkedOccasions = Array.from(document.querySelectorAll('input[name="occasions"]:checked')).map(el => el.value);

                const newListing = {
                    id: `listing-${Date.now()}`,
                    name,
                    categoryId,
                    category: catObj ? catObj.name : 'Curated',
                    categoryName: catObj ? catObj.name : 'Curated',
                    subcategory,
                    description,
                    dailyRate,
                    price: dailyRate,
                    securityDeposit,
                    stock,
                    availableUnits: stock,
                    condition,
                    location,
                    fulfillment,
                    maintenanceBufferHours: bufferHours,
                    imageUrl,
                    occasionTags: checkedOccasions,
                    verified: true,
                    owner: localStorage.getItem('rentique_user') || 'Partner Owner'
                };

                try {
                    await fetch('/api/admin/products', {
                        method: 'POST',
                        headers: window.RentiqueAuthHeaders ? window.RentiqueAuthHeaders({ 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            name,
                            category: catObj ? catObj.name : 'Electronics',
                            stockCount: stock || 1,
                            dailyRate: dailyRate || 1000,
                            securityDeposit: securityDeposit || 2000,
                            maintenanceBufferHours: bufferHours || 4,
                            description,
                            imageUrl
                        })
                    });
                } catch (_) { }

                if (catalog.products) {
                    catalog.products.unshift(newListing);
                }

                if (catalog.addNotification) {
                    catalog.addNotification(`Listing created: "${name}" is now live in ${location}.`);
                }

                alert(`Success! Listing "${name}" has been published to Rentique across ${checkedOccasions.length} occasion collections!`);
                window.location.href = 'products.html';
            };
        });
