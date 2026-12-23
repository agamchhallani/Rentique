document.addEventListener('DOMContentLoaded', () => {
            const catalog = window.RentiqueCatalog || window.RentFlowCatalog || {};
            const occasionSelect = document.getElementById('event-occasion');
            const dateInput = document.getElementById('event-date');
            const tbody = document.getElementById('checklist-tbody');
            const progressPercentEl = document.getElementById('progress-percent');
            const titleDisplay = document.getElementById('checklist-title-display');

            const _localYmd = (d) => {
                const pad = (n) => String(n).padStart(2, '0');
                return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
            };

            if (dateInput) {
                const nextWeek = new Date();
                nextWeek.setDate(nextWeek.getDate() + 7);
                dateInput.value = _localYmd(nextWeek);
            }

            if (occasionSelect && Array.isArray(catalog.occasions)) {
                catalog.occasions.forEach(occ => {
                    const opt = document.createElement('option');
                    opt.value = occ.id;
                    opt.textContent = `${occ.icon} ${occ.name}`;
                    occasionSelect.appendChild(opt);
                });
            }

            const urlParams = new URLSearchParams(window.location.search);
            if (occasionSelect && urlParams.get('occasion')) {
                occasionSelect.value = urlParams.get('occasion');
            }

            const occasionTemplates = {
                'birthday-party': [
                    { name: 'Sound System & Bluetooth Party Speaker', cat: 'Event & Wedding Items', catId: 'event-wedding', qty: '1 Set', status: 'needed' },
                    { name: 'Fairy Lights & Aesthetic Backdrop', cat: 'Decoration & Aesthetic', catId: 'decoration-aesthetic', qty: '2 Sets', status: 'needed' },
                    { name: 'Bistro Chairs & Folding Buffet Tables', cat: 'Furniture', catId: 'furniture', qty: '20 Chairs + 3 Tables', status: 'needed' },
                    { name: 'Projector & Screen for Video Montage', cat: 'Electronics', catId: 'electronics', qty: '1 Kit', status: 'needed' },
                    { name: 'Photo Booth Props & Polaroid Camera', cat: 'Party Items', catId: 'party-items', qty: '1 Set', status: 'already' }
                ],
                'wedding-engagement': [
                    { name: 'Bridal Designer Lehenga / Sherwani Set', cat: 'Occasion-Based Clothing', catId: 'occasion-clothing', qty: '1 Complete Set', status: 'needed' },
                    { name: 'Kundan & Polki Bridal Jewellery Set', cat: 'Jewellery & Accessories', catId: 'jewellery-accessories', qty: '1 Full Set', status: 'needed' },
                    { name: 'Grand Mandap Setup & Red Carpet', cat: 'Event & Wedding Items', catId: 'event-wedding', qty: '1 Mandap + 2 Carpets', status: 'needed' },
                    { name: '4K Cinema Sony FX3 Camera & Gimbal', cat: 'Electronics', catId: 'electronics', qty: '2 Rigs', status: 'needed' },
                    { name: 'Buffet Warmers & Large Catering Vessels', cat: 'Kitchen & Household Equipment', catId: 'kitchen-household', qty: '6 Warmers', status: 'needed' }
                ],
                'farewell-freshers': [
                    { name: 'High-Power DJ Set & Dual Wireless Mics', cat: 'Event & Wedding Items', catId: 'event-wedding', qty: '1 DJ Rig', status: 'needed' },
                    { name: 'Formal Suits & Designer Tuxedos', cat: 'Occasion-Based Clothing', catId: 'occasion-clothing', qty: '5 Outfits', status: 'needed' },
                    { name: 'Fog Machine & Party Strobe Lights', cat: 'Party Items', catId: 'party-items', qty: '1 Machine + 4 Lights', status: 'needed' },
                    { name: 'Pro Sony Camera for Group Photoshoot', cat: 'Electronics', catId: 'electronics', qty: '1 Kit', status: 'needed' }
                ],
                'photoshoot': [
                    { name: 'Sony FX3 Cinema Line Full-Frame Rig', cat: 'Electronics', catId: 'electronics', qty: '1 Rig', status: 'needed' },
                    { name: '70-200mm f/2.8 GM Telephoto Lens', cat: 'Electronics', catId: 'electronics', qty: '1 Lens', status: 'needed' },
                    { name: 'Continuous LED Video Lights & Softboxes', cat: 'Electronics', catId: 'electronics', qty: '2 Lights', status: 'needed' },
                    { name: 'Designer Couture Gown / Saree', cat: 'Occasion-Based Clothing', catId: 'occasion-clothing', qty: '2 Outfits', status: 'needed' }
                ]
            };

            let currentChecklist = [];

            window.generateChecklist = () => {
                const occ = occasionSelect.value;
                const occObj = catalog.occasions.find(o => o.id === occ);
                titleDisplay.innerText = `${occObj ? occObj.name : 'Occasion'} Checklist`;

                let template = occasionTemplates[occ];
                if (!template) {
                    const lowerOcc = String(occ || '').toLowerCase();
                    if (lowerOcc.includes('wedding') || lowerOcc.includes('bridal')) template = occasionTemplates['wedding-engagement'];
                    else if (lowerOcc.includes('birthday')) template = occasionTemplates['birthday-party'];
                    else if (lowerOcc.includes('farewell') || lowerOcc.includes('college')) template = occasionTemplates['farewell-freshers'];
                    else if (lowerOcc.includes('photo')) template = occasionTemplates['photoshoot'];
                }
                if (!template) {
                    template = [
                        { name: 'Sound System & Microphones', cat: 'Event & Wedding Items', catId: 'event-wedding', qty: '1 Set', status: 'needed' },
                        { name: 'Atmosphere Lighting & Backdrops', cat: 'Decoration & Aesthetic', catId: 'decoration-aesthetic', qty: '1 Set', status: 'needed' },
                        { name: 'Guest Seating & Tables', cat: 'Furniture', catId: 'furniture', qty: 'As Needed', status: 'needed' },
                        { name: 'Capture Gear (Camera / Tripod)', cat: 'Electronics', catId: 'electronics', qty: '1 Kit', status: 'needed' }
                    ];
                }

                currentChecklist = template.map((item, i) => ({ ...item, id: `chk-${Date.now()}-${i}` }));
                renderChecklistRows();
            };

            function renderChecklistRows() {
                tbody.innerHTML = currentChecklist.map((item, idx) => {
                    const statusClass =
                        item.status === 'arranged' ? 'status-arranged' :
                        item.status === 'already' ? 'status-already' :
                        item.status === 'not-needed' ? 'status-not-needed' : 'status-needed';

                    return `
                        <tr>
                            <td>
                                <strong style="color: var(--text-main); font-size: 0.95rem;">${item.name}</strong>
                            </td>
                            <td>
                                <span class="badge-tag">${item.cat}</span>
                            </td>
                            <td>
                                <span style="font-weight: 600;">${item.qty}</span>
                            </td>
                            <td>
                                <select class="status-badge-select ${statusClass}" onchange="window.updateItemStatus('${item.id}', this.value)">
                                    <option value="needed" ${item.status === 'needed' ? 'selected' : ''}>⏳ Needed</option>
                                    <option value="arranged" ${item.status === 'arranged' ? 'selected' : ''}>✓ Arranged</option>
                                    <option value="already" ${item.status === 'already' ? 'selected' : ''}>🏠 Already Have</option>
                                    <option value="not-needed" ${item.status === 'not-needed' ? 'selected' : ''}>✕ Not Required</option>
                                </select>
                            </td>
                            <td style="text-align: right;">
                                <div style="display: flex; gap: 6px; justify-content: flex-end;">
                                    <a href="products.html?category=${item.catId}&q=${encodeURIComponent(item.name.split(' ')[0])}" class="btn btn-secondary" style="padding: 5px 10px; font-size: 0.78rem;">
                                        Find Rentals ➔
                                    </a>
                                    <button type="button" onclick="window.removeItem('${item.id}')" style="background: none; border: none; color: var(--text-dim); cursor: pointer;" title="Remove">✕</button>
                                </div>
                            </td>
                        </tr>
                    `;
                }).join('');

                updateProgress();
            }

            function updateProgress() {
                if (currentChecklist.length === 0) {
                    progressPercentEl.innerText = '0%';
                    return;
                }
                const completed = currentChecklist.filter(i => i.status === 'arranged' || i.status === 'already').length;
                const pct = Math.round((completed / currentChecklist.length) * 100);
                progressPercentEl.innerText = `${pct}% Arranged (${completed}/${currentChecklist.length})`;
            }

            window.updateItemStatus = (id, newStatus) => {
                const item = currentChecklist.find(i => i.id === id);
                if (item) {
                    item.status = newStatus;
                    renderChecklistRows();
                }
            };

            window.removeItem = (id) => {
                currentChecklist = currentChecklist.filter(i => i.id !== id);
                renderChecklistRows();
            };

            window.addNewCustomItem = () => {
                const name = prompt("Enter equipment or rental requirement:");
                if (!name || !name.trim()) return;
                currentChecklist.push({
                    id: `chk-custom-${Date.now()}`,
                    name: name.trim(),
                    cat: 'Custom Rental',
                    catId: 'others',
                    qty: '1 Unit',
                    status: 'needed'
                });
                renderChecklistRows();
            };

            window.sendNeededToShoppingBag = () => {
                const needed = currentChecklist.filter(i => i.status === 'needed').map(i => i.name).join(', ');
                if (!needed) {
                    return alert("All items are already arranged or marked not needed!");
                }
                const occasion = occasionSelect.options[occasionSelect.selectedIndex].text;
                const date = dateInput.value;
                const loc = document.getElementById('event-location').value;
                const promptQuery = `I need rental equipment for a ${occasion} on ${date} in ${loc}: ${needed}.`;
                window.location.href = `basket-builder.html?q=${encodeURIComponent(promptQuery)}`;
            };

            window.generateChecklist();
        });
