async function initProductPage() {
            const pathname = window.location.pathname;
            const pathParts = pathname.split('/').filter(Boolean);
            let productId = null;

            if (pathParts.length >= 2 && pathParts[0] === 'product') {
                productId = pathParts[1];
            } else {
                const urlParams = new URLSearchParams(window.location.search);
                productId = urlParams.get('id') || '1';
            }

            let product = null;
            let currentBillingPeriod = 'daily';
            let selectedQuantity = 1;
            let selectedAccessories = {};
            let calCurrentMonth = new Date().getMonth();
            let calCurrentYear = new Date().getFullYear();

            try {
                const res = await fetch(`/api/products/${productId}`);
                if (!res.ok) throw new Error("Product not found");
                product = await res.json();
            } catch (err) {

                try {
                    const allRes = await fetch('/api/products');
                    if (allRes.ok) {
                        const allRaw = await allRes.json();
                        const allProds = Array.isArray(allRaw) ? allRaw : (Array.isArray(allRaw?.products) ? allRaw.products : []);
                        if (allProds.length > 0) {
                            product = allProds.find(p => String(p.id) === String(productId) || String(p._id) === String(productId)) || allProds[0];
                        }
                    }
                } catch (e2) {
                    console.log("Local catalog fallback active");
                }
            }

            const catSource = window.RentiqueCatalog || window.RentFlowCatalog;
            if (!product && catSource) {
                const list = (catSource.rawProducts && catSource.rawProducts.length)
                    ? catSource.rawProducts
                    : (typeof catSource.getAllProductsSync === 'function' ? catSource.getAllProductsSync() : []);
                product = list.find(p => String(p.id) === String(productId) || String(p._id) === String(productId)) || list[0];
            }

            const loadingEl = document.getElementById('loading-state');
            const errorEl = document.getElementById('error-state');
            const contentEl = document.getElementById('configurator-content');

            if (!product) {
                if (loadingEl) loadingEl.style.display = 'none';
                if (errorEl) errorEl.style.display = 'block';
                return;
            }

            if (loadingEl) loadingEl.style.display = 'none';
            if (contentEl) contentEl.style.display = 'block';

            document.title = `${product.name} • Rentique`;
            if (window.RentiqueSEO && typeof window.RentiqueSEO.setProductSchema === 'function') {
                window.RentiqueSEO.setProductSchema(product);
            }
            document.getElementById('product-title').innerText = product.name;
            document.getElementById('product-category-tag').innerText = product.category || 'Luxury Fleet';
            document.getElementById('detail-category').innerText = product.category || 'Rental Asset';
            document.getElementById('product-description').innerText = product.description;
            document.getElementById('stock-units-display').innerText = `${product.availableUnits || product.stockCount} Available`;
            document.getElementById('units-available-label').innerText = `${product.availableUnits || product.stockCount} Units Available`;
            document.getElementById('qty-max-display').innerText = product.availableUnits || product.stockCount;
            document.getElementById('buffer-hours-label').innerText = product.maintenanceBufferHours || 4;

            const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
            const safeUrl = (u) => esc(window.RentiqueSafeUrl ? window.RentiqueSafeUrl(u, 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg') : (u || ''));

            const galleryImages = (product.gallery && product.gallery.length > 0)
                ? product.gallery
                : [product.imageUrl || 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg'];

            const mainImg = document.getElementById('main-product-img');
            mainImg.src = window.RentiqueSafeUrl ? window.RentiqueSafeUrl(galleryImages[0], galleryImages[0]) : galleryImages[0];
            mainImg.alt = product.name;

            const thumbsContainer = document.getElementById('gallery-thumbs-container');
            thumbsContainer.innerHTML = galleryImages.map((imgUrl, idx) => `
                <div class="gallery-thumb ${idx === 0 ? 'active' : ''}" data-src="${safeUrl(imgUrl)}">
                    <img src="${safeUrl(imgUrl)}" alt="${esc(product.name)} angle ${idx + 1}">
                </div>
            `).join('');

            thumbsContainer.querySelectorAll('.gallery-thumb').forEach(thumb => {
                thumb.addEventListener('click', () => {
                    thumbsContainer.querySelectorAll('.gallery-thumb').forEach(t => t.classList.remove('active'));
                    thumb.classList.add('active');
                    mainImg.src = thumb.getAttribute('data-src');
                });
            });

            const hourlyEl = document.getElementById('rate-hourly');
            const dailyEl = document.getElementById('rate-daily');
            const weeklyEl = document.getElementById('rate-weekly');
            const monthlyEl = document.getElementById('rate-monthly');
            if (hourlyEl) hourlyEl.innerText = `₹${(product.hourlyRate || 500).toLocaleString()}`;
            if (dailyEl) dailyEl.innerText = `₹${(product.dailyRate || 3500).toLocaleString()}`;
            if (weeklyEl) weeklyEl.innerText = `₹${(product.weeklyRate || 18000).toLocaleString()}`;
            if (monthlyEl) monthlyEl.innerText = `₹${(product.monthlyRate || 65000).toLocaleString()}`;
            const sidebarUnitRateEl = document.getElementById('sidebar-unit-rate');
            if (sidebarUnitRateEl) sidebarUnitRateEl.innerText = `₹${(product.dailyRate || 3500).toLocaleString()}`;

            const specsContainer = document.getElementById('specs-grid-container');
            const specs = product.specifications || [
                { label: 'Category Tier', value: product.category },
                { label: 'Total Fleet Size', value: `${product.stockCount} units` },
                { label: 'Security Escrow', value: `₹${(product.securityDeposit || 5000).toLocaleString()} (Refundable)` },
                { label: 'Turnaround Buffer', value: `${product.maintenanceBufferHours || 4} Hours Turnaround` }
            ];
            specsContainer.innerHTML = specs.map(s => `
                <div class="spec-item">
                    <div class="spec-label">${esc(s.label)}</div>
                    <div class="spec-value">${esc(s.value)}</div>
                </div>
            `).join('');

            const accessories = product.accessories || [];
            const accContainer = document.getElementById('accessories-list-container');
            if (accessories.length > 0) {
                accContainer.innerHTML = accessories.map(acc => `
                    <div class="accessory-card" id="card-${esc(acc.id)}">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <span style="font-size: 1.6rem;">${esc(acc.icon || '📦')}</span>
                            <div>
                                <strong style="font-size: 0.92rem; color: var(--text-main); display: block;">${esc(acc.name)}</strong>
                                <span style="font-size: 0.78rem; color: var(--gold-600); font-weight: 700;">+ ₹${Number(acc.dailyPrice || 0).toLocaleString()} / day</span>
                            </div>
                        </div>
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <button type="button" class="btn btn-secondary toggle-acc-btn" data-id="${esc(acc.id)}" style="padding: 6px 14px; font-size: 0.8rem;">
                                + Add
                            </button>
                        </div>
                    </div>
                `).join('');

                accContainer.querySelectorAll('.toggle-acc-btn').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const id = btn.getAttribute('data-id');
                        const card = document.getElementById(`card-${id}`);
                        if (selectedAccessories[id]) {
                            delete selectedAccessories[id];
                            btn.innerText = '+ Add';
                            btn.className = 'btn btn-secondary toggle-acc-btn';
                            card.classList.remove('selected');
                        } else {
                            selectedAccessories[id] = 1;
                            btn.innerText = 'Added ✓';
                            btn.className = 'btn btn-primary toggle-acc-btn';
                            card.classList.add('selected');
                        }
                        recalculateEstimate();
                    });
                });
            } else {
                accContainer.innerHTML = `
                    <p style="color: var(--text-muted); font-size: 0.88rem; padding: 8px 0;">
                        Standard packaging includes all default factory cables, carrying case, and protective packaging.
                    </p>
                `;
            }

            const {
                toDateInputValue,
                parseLocalDate,
                getDaysBetween
            } = window.RentiqueProductDates;

            const getReservedStatus = (targetDate) => window.RentiqueProductDates.getReservedStatus(targetDate, {
                productId: product.id,
                calMonth: calCurrentMonth,
                calYear: calCurrentYear
            });
            const isRangeOverlappingReserved = (sDate, eDate) => window.RentiqueProductDates.isRangeOverlappingReserved(sDate, eDate, {
                productId: product.id,
                calMonth: calCurrentMonth,
                calYear: calCurrentYear
            });
            const getNextAvailableDate = (fromDate) => window.RentiqueProductDates.getNextAvailableDate(fromDate, {
                productId: product.id,
                calMonth: calCurrentMonth,
                calYear: calCurrentYear
            });

            const urlParams = new URLSearchParams(window.location.search);
            const now = new Date();
            now.setHours(0, 0, 0, 0);
            let selectedDurationDays = urlParams.get('days') ? parseInt(urlParams.get('days'), 10) : 4;
            if (isNaN(selectedDurationDays) || selectedDurationDays < 1) selectedDurationDays = 4;

            let initStart = new Date(now);
            if (urlParams.get('startDate')) {
                const parsedS = parseLocalDate(urlParams.get('startDate'));
                if (!isNaN(parsedS.getTime()) && parsedS >= now) {
                    initStart = parsedS;
                }
            }

            let initEnd = new Date(initStart);
            if (urlParams.get('endDate')) {
                const parsedE = parseLocalDate(urlParams.get('endDate'));
                if (!isNaN(parsedE.getTime()) && parsedE >= initStart) {
                    initEnd = parsedE;
                    const diffDays = Math.round((initEnd - initStart) / (1000 * 60 * 60 * 24)) + 1;
                    if (diffDays >= 1) selectedDurationDays = diffDays;
                } else {
                    initEnd.setDate(initStart.getDate() + (selectedDurationDays - 1));
                }
            } else {
                initEnd.setDate(initStart.getDate() + (selectedDurationDays - 1));
            }

            calCurrentMonth = initStart.getMonth();
            calCurrentYear = initStart.getFullYear();

            const startDateInput = document.getElementById('input-start-date');
            const startTimeInput = document.getElementById('input-start-time');
            const endDateInput = document.getElementById('input-end-date');
            const endTimeInput = document.getElementById('input-end-time');

            if (getReservedStatus(initStart).isBlocked) {
                initStart = getNextAvailableDate(initStart);
            }
            if (isRangeOverlappingReserved(initStart, initEnd).overlap) {
                const conflict = isRangeOverlappingReserved(initStart, initEnd);
                const maxAllowed = new Date(conflict.blockedDate);
                maxAllowed.setDate(maxAllowed.getDate() - 1);
                if (maxAllowed >= initStart) {
                    initEnd = maxAllowed;
                } else {
                    initStart = getNextAvailableDate(conflict.blockedDate);
                    initEnd = new Date(initStart);
                    initEnd.setDate(initStart.getDate() + (selectedDurationDays - 1));
                }
            }

            startDateInput.value = toDateInputValue(initStart);
            startDateInput.min = toDateInputValue(now);
            endDateInput.value = toDateInputValue(initEnd);
            endDateInput.min = toDateInputValue(initStart);

            let calendarSelectionState = 'idle';
            let calendarPendingStart = null;

            function updateDurationUI() {
                const curDays = getDaysBetween(startDateInput.value, endDateInput.value);
                selectedDurationDays = curDays;

                const calDisplay = document.getElementById('cal-duration-display');
                if (calDisplay) calDisplay.innerText = `${curDays} Day${curDays > 1 ? 's' : ''}`;

                const sideDisplay = document.getElementById('sidebar-duration-display');
                if (sideDisplay) sideDisplay.innerText = curDays;

                document.querySelectorAll('.cal-preset-btn').forEach(btn => {
                    const bDays = parseInt(btn.getAttribute('data-days'), 10);
                    btn.classList.toggle('active', bDays === curDays);
                });

                if (typeof syncPeriodFromDuration === 'function') {
                    syncPeriodFromDuration(curDays);
                }
            }

            function setDesiredDuration(days) {
                const d = Math.max(1, Math.min(90, parseInt(days, 10) || 1));
                let sDate = new Date(startDateInput.value || new Date());
                sDate.setHours(0,0,0,0);

                if (getReservedStatus(sDate).isBlocked) {
                    sDate = getNextAvailableDate(sDate);
                    startDateInput.value = toDateInputValue(sDate);
                }

                let newEnd = new Date(sDate);
                newEnd.setDate(sDate.getDate() + (d - 1));

                const conflict = isRangeOverlappingReserved(sDate, newEnd);
                if (conflict.overlap) {
                    const maxEnd = new Date(conflict.blockedDate);
                    maxEnd.setDate(maxEnd.getDate() - 1);
                    if (maxEnd >= sDate) {
                        newEnd = maxEnd;
                        selectedDurationDays = getDaysBetween(sDate, newEnd);
                        const hintText = document.getElementById('cal-hint-text');
                        if (hintText) {
                            hintText.innerHTML = `⚠️ <strong>Duration limited to ${selectedDurationDays} day(s)</strong> due to active reservation starting ${conflict.blockedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.`;
                        }
                    } else {
                        sDate = getNextAvailableDate(conflict.blockedDate);
                        startDateInput.value = toDateInputValue(sDate);
                        newEnd = new Date(sDate);
                        newEnd.setDate(sDate.getDate() + (d - 1));
                        selectedDurationDays = d;
                    }
                } else {
                    selectedDurationDays = d;
                }

                endDateInput.value = toDateInputValue(newEnd);
                calendarSelectionState = 'idle';
                calendarPendingStart = null;

                const hintText = document.getElementById('cal-hint-text');
                if (hintText && !hintText.innerText.includes('limited')) {
                    hintText.innerHTML = `✓ <strong>Duration set to ${selectedDurationDays} Day${selectedDurationDays > 1 ? 's' : ''}</strong> (${toDateInputValue(sDate)} to ${toDateInputValue(newEnd)}). Click any date on calendar to relocate pickup.`;
                }

                updateDurationUI();
                recalculateEstimate();
            }

            document.getElementById('cal-duration-dec')?.addEventListener('click', () => setDesiredDuration(selectedDurationDays - 1));
            document.getElementById('cal-duration-inc')?.addEventListener('click', () => setDesiredDuration(selectedDurationDays + 1));
            document.getElementById('sidebar-duration-dec')?.addEventListener('click', () => setDesiredDuration(selectedDurationDays - 1));
            document.getElementById('sidebar-duration-inc')?.addEventListener('click', () => setDesiredDuration(selectedDurationDays + 1));

            document.querySelectorAll('.cal-preset-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const days = parseInt(btn.getAttribute('data-days'), 10);
                    setDesiredDuration(days);
                });
            });

            const qtyDisplay = document.getElementById('qty-display');
            const btnDec = document.getElementById('qty-decrement-btn');
            const btnInc = document.getElementById('qty-increment-btn');
            const maxUnits = product.availableUnits || product.stockCount || 1;

            const updateQty = (delta) => {
                const nextVal = selectedQuantity + delta;
                if (nextVal >= 1 && nextVal <= maxUnits) {
                    selectedQuantity = nextVal;
                    qtyDisplay.innerText = selectedQuantity;
                    btnDec.disabled = (selectedQuantity <= 1);
                    btnInc.disabled = (selectedQuantity >= maxUnits);
                    recalculateEstimate();
                }
            };

            btnDec.addEventListener('click', () => updateQty(-1));
            btnInc.addEventListener('click', () => updateQty(1));
            btnDec.disabled = true;

            function updateBillingPeriodVisibility(curDays) {
                const showWeekly = curDays > 7;
                const weeklyBtn = document.querySelector('.billing-period-btn[data-period="weekly"]');
                const weeklyCard = document.getElementById('tier-weekly-card');
                if (weeklyBtn) weeklyBtn.style.display = showWeekly ? '' : 'none';
                if (weeklyCard) weeklyCard.style.display = showWeekly ? '' : 'none';

                if (!showWeekly && currentBillingPeriod !== 'daily') {
                    currentBillingPeriod = 'daily';
                }
            }

            function selectBillingPeriod(period, triggerRecalc = true) {
                const curDays = getDaysBetween(startDateInput.value, endDateInput.value);
                if (period === 'weekly' && curDays <= 7) {
                    period = 'daily';
                }
                if (!['daily', 'weekly'].includes(period)) period = 'daily';
                currentBillingPeriod = period;

                updateBillingPeriodVisibility(curDays);

                const billingButtons = document.querySelectorAll('.billing-period-btn');
                billingButtons.forEach(btn => {
                    const match = btn.getAttribute('data-period') === period;
                    btn.classList.toggle('btn-primary', match);
                    btn.classList.toggle('btn-secondary', !match);
                });

                document.querySelectorAll('.price-matrix-card').forEach(c => c.classList.remove('active'));
                const targetCard = document.getElementById(`tier-${period}-card`);
                if (targetCard) targetCard.classList.add('active');

                let rate = (product && product.dailyRate) ? product.dailyRate : 3500;
                let sub = 'per day';
                if (period === 'weekly') {
                    rate = (product && product.weeklyRate) ? product.weeklyRate : 18000;
                    sub = 'per week';
                }

                const sidebarRateEl = document.getElementById('sidebar-unit-rate');
                const sidebarSubEl = document.getElementById('sidebar-rate-sub');
                if (sidebarRateEl) sidebarRateEl.innerText = `₹${rate.toLocaleString()}`;
                if (sidebarSubEl) sidebarSubEl.innerText = sub;

                if (triggerRecalc) {
                    recalculateEstimate();
                }
            }

            function syncPeriodFromDuration(curDays) {
                updateBillingPeriodVisibility(curDays);
                const target = (curDays > 7 && currentBillingPeriod === 'weekly') ? 'weekly' : 'daily';
                selectBillingPeriod(target, false);
            }

            const billingButtons = document.querySelectorAll('.billing-period-btn');
            billingButtons.forEach(btn => {
                btn.addEventListener('click', () => {
                    const period = btn.getAttribute('data-period');
                    selectBillingPeriod(period);
                });
            });

            const tierCardMap = [
                { id: 'tier-daily-card', period: 'daily' },
                { id: 'tier-weekly-card', period: 'weekly' }
            ];

            tierCardMap.forEach(item => {
                const el = document.getElementById(item.id);
                if (el) {
                    el.addEventListener('click', () => {
                        selectBillingPeriod(item.period);
                    });
                    el.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            selectBillingPeriod(item.period);
                        }
                    });
                }
            });

            const recalculateEstimate = async () => {
                const sDate = startDateInput.value;
                const sTime = startTimeInput.value || '10:00';
                const eDate = endDateInput.value;
                const eTime = endTimeInput.value || '18:00';

                const startDateTime = new Date(`${sDate}T${sTime}:00`);
                const endDateTime = new Date(`${eDate}T${eTime}:00`);
                const validationBox = document.getElementById('date-validation-msg');

                if (isNaN(startDateTime.getTime()) || isNaN(endDateTime.getTime())) {
                    return;
                }

                if (endDateTime <= startDateTime) {
                    validationBox.style.display = 'block';
                    validationBox.style.background = 'rgba(239, 68, 68, 0.1)';
                    validationBox.style.border = '1px solid #ef4444';
                    validationBox.style.color = '#ef4444';
                    validationBox.innerText = '⚠ Return date and time must be later than pickup date and time.';
                    document.getElementById('btn-continue-quotation').disabled = true;
                    return;
                }

                const conflictCheck = isRangeOverlappingReserved(startDateTime, endDateTime);
                if (conflictCheck.overlap) {
                    validationBox.style.display = 'block';
                    validationBox.style.background = 'rgba(239, 68, 68, 0.12)';
                    validationBox.style.border = '1.5px solid #ef4444';
                    validationBox.style.color = '#dc2626';
                    validationBox.style.fontWeight = '600';
                    const blockedDateStr = conflictCheck.blockedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                    const _esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
                    validationBox.innerHTML = `🔒 <strong>Reservation Blocked:</strong> Selected schedule overlaps with ${_esc(blockedDateStr)}, which is already reserved by another buyer (${_esc(conflictCheck.label)}). Another buyer cannot select this date.`;
                    const btnCont = document.getElementById('btn-continue-quotation');
                    if (btnCont) btnCont.disabled = true;
                    renderCalendar();
                    return;
                }

                validationBox.style.display = 'none';
                document.getElementById('btn-continue-quotation').disabled = false;

                try {
                    const checkRes = await fetch('/api/products/check-availability', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            productId: product.id,
                            startDate: startDateTime.toISOString(),
                            endDate: endDateTime.toISOString(),
                            quantity: selectedQuantity
                        })
                    });
                    if (checkRes.ok) {
                        const checkData = await checkRes.json();
                        const avail = checkData.availableUnitsForDates;
                        document.getElementById('units-available-label').innerText = `${avail} Units Available for Dates`;
                        if (!checkData.canBook) {
                            validationBox.style.display = 'block';
                            validationBox.style.background = 'rgba(245, 158, 11, 0.1)';
                            validationBox.style.border = '1px solid #d97706';
                            validationBox.style.color = '#d97706';
                            validationBox.innerText = `⚠ Only ${avail} unit(s) available for these specific dates due to active reservations.`;
                        }
                    }
                } catch (e) {
                    console.log("Availability check demo fallback active");
                }

                const diffMs = endDateTime - startDateTime;
                const diffHours = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60)));
                const diffDays = Math.max(1, Math.ceil(diffHours / 24));

                document.getElementById('calculated-duration-badge').innerText =
                    `${diffDays} Day${diffDays > 1 ? 's' : ''} (${diffHours} Hours)`;

                updateDurationUI();

                let baseRental = 0;
                let discountPercent = 0;
                let discountName = '';

                if (currentBillingPeriod === 'weekly') {
                    const weeks = Math.max(1, Math.ceil(diffDays / 7));
                    baseRental = (product.weeklyRate || 18000) * weeks * selectedQuantity;
                } else {
                    baseRental = (product.dailyRate || 3500) * diffDays * selectedQuantity;

                    if (diffDays >= 14) {
                        discountPercent = 25;
                        discountName = 'Extended Lease Discount (25%)';
                    } else if (diffDays >= 7) {
                        discountPercent = 18;
                        discountName = 'Weekly Saver Tier (18%)';
                    } else if (diffDays >= 3) {
                        discountPercent = 10;
                        discountName = '3-Day Dynamic Discount (10%)';
                    } else if (diffDays >= 2) {
                        discountPercent = 5;
                        discountName = 'Weekend Multi-Day Discount (5%)';
                    }
                }

                const discountAmount = Math.round(baseRental * (discountPercent / 100));
                const discountedBase = baseRental - discountAmount;

                let accessoriesSubtotal = 0;
                let accCount = 0;
                accessories.forEach(acc => {
                    if (selectedAccessories[acc.id]) {
                        accessoriesSubtotal += acc.dailyPrice * diffDays * selectedAccessories[acc.id];
                        accCount++;
                    }
                });

                const unitDeposit = product.securityDeposit || 5000;
                const totalDeposit = unitDeposit * selectedQuantity;

                const netRentalTotal = discountedBase + accessoriesSubtotal;
                const grandTotal = netRentalTotal + totalDeposit;

                document.getElementById('breakdown-base-label').innerText =
                    `Base Equipment (${selectedQuantity} Unit${selectedQuantity > 1 ? 's' : ''} × ${diffDays} Days)`;
                document.getElementById('breakdown-base-val').innerText = `₹${baseRental.toLocaleString()}`;

                const discountRow = document.getElementById('row-tier-discount');
                if (discountPercent > 0) {
                    discountRow.style.display = 'flex';
                    document.getElementById('breakdown-discount-label').innerText = discountName;
                    document.getElementById('breakdown-discount-val').innerText = `- ₹${discountAmount.toLocaleString()}`;
                } else {
                    discountRow.style.display = 'none';
                }

                const accRow = document.getElementById('row-accessories');
                if (accCount > 0) {
                    accRow.style.display = 'flex';
                    document.getElementById('breakdown-acc-label').innerText = `Accessories (${accCount} item${accCount > 1 ? 's' : ''} for ${diffDays} days)`;
                    document.getElementById('breakdown-acc-val').innerText = `+ ₹${accessoriesSubtotal.toLocaleString()}`;
                } else {
                    accRow.style.display = 'none';
                }

                document.getElementById('breakdown-rental-subtotal').innerText = `₹${netRentalTotal.toLocaleString()}`;
                document.getElementById('breakdown-deposit-val').innerText = `₹${totalDeposit.toLocaleString()}`;
                document.getElementById('breakdown-grand-total').innerText = `₹${grandTotal.toLocaleString()}`;

                const aiBox = document.getElementById('ai-smart-recommendation-box');
                const aiText = document.getElementById('ai-recommendation-text');

                if (diffDays === 2) {
                    const extraCostForDay3 = Math.round((product.dailyRate * 3 * 0.90) - (product.dailyRate * 2 * 0.95));
                    aiBox.style.display = 'flex';
                    aiText.innerHTML = `Extend your reservation by 1 day (3 Days total) to unlock the <strong>10% Dynamic Discount</strong> — gain 24 extra hours for only ₹${extraCostForDay3.toLocaleString()} net difference!`;
                } else if (diffDays >= 5 && diffDays <= 6) {
                    const extraDays = 7 - diffDays;
                    aiBox.style.display = 'flex';
                    aiText.innerHTML = `Switch to the <strong>7-Day Weekly Saver Plan (18% Discount)</strong> to enjoy ${extraDays} additional day(s) at peak value rate.`;
                } else if (diffDays >= 7) {
                    aiBox.style.display = 'flex';
                    aiText.innerHTML = `You have unlocked the <strong>18% Weekly Saver Tier</strong>. Equipment includes priority handover dispatch and verified sensor testing.`;
                } else {
                    aiBox.style.display = 'flex';
                    aiText.innerHTML = `Standard rental period active. Bookings of 3+ days automatically apply tiered dynamic pricing.`;
                }

                renderCalendar();
            };

            const calContainer = document.getElementById('calendar-days-container');
            const calTitle = document.getElementById('cal-month-title');

            const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

            const renderCalendar = () => {
                calTitle.innerText = `${monthNames[calCurrentMonth]} ${calCurrentYear}`;

                const prevBtn = document.getElementById('cal-prev-btn');
                if (prevBtn) {
                    const isAtMinMonth = calCurrentYear < now.getFullYear() ||
                        (calCurrentYear === now.getFullYear() && calCurrentMonth <= now.getMonth());
                    prevBtn.disabled = isAtMinMonth;
                    prevBtn.style.opacity = isAtMinMonth ? '0.4' : '1';
                    prevBtn.style.cursor = isAtMinMonth ? 'not-allowed' : 'pointer';
                }

                const firstDayIndex = new Date(calCurrentYear, calCurrentMonth, 1).getDay();
                const totalDays = new Date(calCurrentYear, calCurrentMonth + 1, 0).getDate();

                const sDate = parseLocalDate(startDateInput.value);
                const eDate = parseLocalDate(endDateInput.value);

                let html = `
                    <div class="cal-day-header">Su</div>
                    <div class="cal-day-header">Mo</div>
                    <div class="cal-day-header">Tu</div>
                    <div class="cal-day-header">We</div>
                    <div class="cal-day-header">Th</div>
                    <div class="cal-day-header">Fr</div>
                    <div class="cal-day-header">Sa</div>
                `;

                for (let i = 0; i < firstDayIndex; i++) {
                    html += `<div></div>`;
                }

                for (let day = 1; day <= totalDays; day++) {
                    const thisDate = new Date(calCurrentYear, calCurrentMonth, day);
                    thisDate.setHours(0,0,0,0);

                    const isPast = thisDate < now;
                    const isToday = thisDate.getTime() === now.getTime();
                    const resStatus = getReservedStatus(thisDate);

                    let cellClass = 'cal-day-cell';
                    if (isToday) cellClass += ' today-cell';
                    let tooltip = isToday ? 'Today (Available)' : 'Available';

                    if (isPast) {
                        cellClass += ' past-date disabled-date';
                        tooltip = 'Past date (Cannot Select)';
                    } else if (resStatus.isBlocked) {
                        if (resStatus.type === 'reserved') {
                            cellClass += ' reserved disabled-date';
                            tooltip = '🔒 Already Reserved by Another Buyer (Cannot Select)';
                        } else {
                            cellClass += ' buffer disabled-date';
                            tooltip = '⏱️ Turnaround Maintenance Buffer (Cannot Select)';
                        }
                    } else if (thisDate >= sDate && thisDate <= eDate) {
                        cellClass += ' selected-range';
                        if (calendarSelectionState === 'pending_end' && calendarPendingStart && thisDate.getTime() === calendarPendingStart.getTime()) {
                            cellClass += ' pending-start';
                        }
                        tooltip = 'Selected Booking';
                    } else {
                        cellClass += ' available';
                    }

                    html += `<div class="${cellClass}" title="${tooltip}" data-day="${day}">${day}</div>`;
                }

                calContainer.innerHTML = html;

                calContainer.querySelectorAll('.cal-day-cell').forEach(cell => {
                    cell.addEventListener('click', () => {
                        const day = parseInt(cell.getAttribute('data-day'), 10);
                        if (!day) return;
                        const picked = new Date(calCurrentYear, calCurrentMonth, day);
                        picked.setHours(0,0,0,0);
                        const hintText = document.getElementById('cal-hint-text');

                        if (picked < now) {
                            if (hintText) {
                                hintText.innerHTML = `<span style="color: #dc2626; font-weight: 700;">⚠ Past Date:</span> Live bookings start from today (${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}).`;
                            }
                            return;
                        }

                        const status = getReservedStatus(picked);
                        if (status.isBlocked) {
                            const dateStr = picked.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                            const _esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
                            if (hintText) {
                                hintText.innerHTML = `<span style="color: #dc2626; font-weight: 700;">🔒 Unavailable Date:</span> ${_esc(dateStr)} is already booked by another buyer (${_esc(status.label)}). Another buyer cannot select this date.`;
                            }
                            cell.classList.add('range-conflict');
                            setTimeout(() => cell.classList.remove('range-conflict'), 700);
                            return;
                        }

                        if (calendarSelectionState === 'idle') {
                            calendarPendingStart = picked;
                            calendarSelectionState = 'pending_end';
                            startDateInput.value = toDateInputValue(picked);

                            let newEnd = new Date(picked);
                            newEnd.setDate(picked.getDate() + (selectedDurationDays - 1));

                            const conflict = isRangeOverlappingReserved(picked, newEnd);
                            if (conflict.overlap) {
                                const maxAllowedEnd = new Date(conflict.blockedDate);
                                maxAllowedEnd.setDate(maxAllowedEnd.getDate() - 1);
                                if (maxAllowedEnd >= picked) {
                                    newEnd = maxAllowedEnd;
                                    selectedDurationDays = getDaysBetween(picked, newEnd);
                                    if (hintText) {
                                        hintText.innerHTML = `<strong>Pickup: ${picked.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</strong>. (Limited to ${selectedDurationDays}d before reserved dates). Now click return date.`;
                                    }
                                } else {
                                    newEnd = new Date(picked);
                                    selectedDurationDays = 1;
                                }
                            } else {
                                if (hintText) {
                                    const formattedStart = picked.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                                    hintText.innerHTML = `<strong>Pickup: ${formattedStart}</strong>. Click return date on calendar to customize range, or use duration buttons above.`;
                                }
                            }

                            endDateInput.value = toDateInputValue(newEnd);
                            recalculateEstimate();
                        } else {
                            if (picked >= calendarPendingStart) {
                                const rangeConflict = isRangeOverlappingReserved(calendarPendingStart, picked);
                                if (rangeConflict.overlap) {
                                    const blockedStr = rangeConflict.blockedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                                    if (hintText) {
                                        hintText.innerHTML = `<span style="color: #dc2626; font-weight: 700;">❌ Reservation Conflict:</span> Your selection crosses ${blockedStr}, which is reserved by another buyer. Please select a return date before ${blockedStr}.`;
                                    }
                                    calContainer.querySelectorAll('.cal-day-cell.reserved, .cal-day-cell.buffer').forEach(c => {
                                        c.classList.add('range-conflict');
                                        setTimeout(() => c.classList.remove('range-conflict'), 800);
                                    });
                                    return;
                                }

                                endDateInput.value = toDateInputValue(picked);
                                const days = getDaysBetween(startDateInput.value, endDateInput.value);
                                selectedDurationDays = days;
                                calendarSelectionState = 'idle';
                                calendarPendingStart = null;

                                if (hintText) {
                                    const sFormatted = new Date(startDateInput.value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                                    const eFormatted = picked.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                                    hintText.innerHTML = `✓ <strong>Selected: ${sFormatted} – ${eFormatted} (${days} Day${days > 1 ? 's' : ''})</strong>. Click any date to adjust pickup.`;
                                }
                                updateDurationUI();
                                recalculateEstimate();
                            } else {
                                calendarPendingStart = picked;
                                startDateInput.value = toDateInputValue(picked);
                                let newEnd = new Date(picked);
                                newEnd.setDate(picked.getDate() + (selectedDurationDays - 1));

                                const conflict = isRangeOverlappingReserved(picked, newEnd);
                                if (conflict.overlap) {
                                    const maxAllowedEnd = new Date(conflict.blockedDate);
                                    maxAllowedEnd.setDate(maxAllowedEnd.getDate() - 1);
                                    if (maxAllowedEnd >= picked) {
                                        newEnd = maxAllowedEnd;
                                        selectedDurationDays = getDaysBetween(picked, newEnd);
                                    }
                                }

                                endDateInput.value = toDateInputValue(newEnd);
                                if (hintText) {
                                    const formattedStart = picked.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                                    hintText.innerHTML = `<strong>Pickup changed to: ${formattedStart}</strong>. Now click your return date.`;
                                }
                                recalculateEstimate();
                            }
                        }
                    });

                    cell.addEventListener('mouseenter', () => {
                        if (calendarSelectionState === 'pending_end' && calendarPendingStart) {
                            const day = parseInt(cell.getAttribute('data-day'), 10);
                            if (!day) return;
                            const hoverDate = new Date(calCurrentYear, calCurrentMonth, day);
                            hoverDate.setHours(0,0,0,0);

                            if (hoverDate >= calendarPendingStart) {
                                const hasConflict = isRangeOverlappingReserved(calendarPendingStart, hoverDate).overlap;
                                calContainer.querySelectorAll('.cal-day-cell').forEach(c => {
                                    const cDay = parseInt(c.getAttribute('data-day'), 10);
                                    if (cDay) {
                                        const cDate = new Date(calCurrentYear, calCurrentMonth, cDay);
                                        cDate.setHours(0,0,0,0);
                                        if (cDate >= calendarPendingStart && cDate <= hoverDate) {
                                            if (hasConflict) {
                                                c.classList.add('range-conflict');
                                                c.classList.remove('range-hover');
                                            } else {
                                                c.classList.add('range-hover');
                                                c.classList.remove('range-conflict');
                                            }
                                        } else {
                                            c.classList.remove('range-hover');
                                            c.classList.remove('range-conflict');
                                        }
                                    }
                                });
                            }
                        }
                    });
                });

                calContainer.addEventListener('mouseleave', () => {
                    calContainer.querySelectorAll('.cal-day-cell.range-hover, .cal-day-cell.range-conflict').forEach(c => {
                        c.classList.remove('range-hover');
                        c.classList.remove('range-conflict');
                    });
                });
            };

            [startDateInput, startTimeInput, endDateInput, endTimeInput].forEach(el => {
                el.addEventListener('change', () => {
                    const sPicked = parseLocalDate(startDateInput.value);
                    if (sPicked < now) {
                        startDateInput.value = toDateInputValue(now);
                    }
                    endDateInput.min = startDateInput.value;
                    if (parseLocalDate(endDateInput.value) < parseLocalDate(startDateInput.value)) {
                        endDateInput.value = startDateInput.value;
                    }
                    const syncedStart = parseLocalDate(startDateInput.value);
                    calCurrentMonth = syncedStart.getMonth();
                    calCurrentYear = syncedStart.getFullYear();
                    calendarSelectionState = 'idle';
                    calendarPendingStart = null;
                    updateDurationUI();
                    recalculateEstimate();
                });
            });

            document.getElementById('cal-prev-btn').addEventListener('click', () => {
                if (calCurrentYear < now.getFullYear() || (calCurrentYear === now.getFullYear() && calCurrentMonth <= now.getMonth())) {
                    return;
                }
                calCurrentMonth--;
                if (calCurrentMonth < 0) { calCurrentMonth = 11; calCurrentYear--; }
                renderCalendar();
            });

            document.getElementById('cal-next-btn').addEventListener('click', () => {
                calCurrentMonth++;
                if (calCurrentMonth > 11) { calCurrentMonth = 0; calCurrentYear++; }
                renderCalendar();
            });

            document.getElementById('btn-recalculate-estimate').addEventListener('click', () => {
                recalculateEstimate();
                const btn = document.getElementById('btn-recalculate-estimate');
                btn.innerText = '✓ Verified with Live Fleet Store';
                setTimeout(() => { btn.innerText = '↻ Refresh Live Availability'; }, 1500);
            });

            const quoteOverlay = document.getElementById('quotation-summary-overlay');
            const btnContinue = document.getElementById('btn-continue-quotation');
            const closeQuoteModal = document.getElementById('close-quote-modal');
            const btnEditConfig = document.getElementById('btn-edit-config');
            const btnConfirmToCheckout = document.getElementById('btn-confirm-to-checkout');

            btnContinue.addEventListener('click', () => {
                const s = startDateInput.value;
                const e = endDateInput.value;
                const conflict = isRangeOverlappingReserved(s, e);
                if (conflict.overlap) {
                    alert(`🔒 Reservation Conflict: Dates include ${conflict.blockedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, which is already reserved by another buyer (${conflict.label}). Please select an available schedule.`);
                    return;
                }
                const diffDays = Math.max(1, Math.ceil((new Date(e) - new Date(s)) / (1000 * 60 * 60 * 24)));

                document.getElementById('modal-product-title').innerText = product.name;
                document.getElementById('modal-dates-display').innerText =
                    `Rental Period: ${s} to ${e} (${diffDays} Days)`;
                document.getElementById('modal-units-display').innerText =
                    `Reserved Units: ${selectedQuantity} • Category: ${product.category}`;

                document.getElementById('modal-rental-subtotal').innerText =
                    document.getElementById('breakdown-rental-subtotal').innerText;
                document.getElementById('modal-deposit').innerText =
                    document.getElementById('breakdown-deposit-val').innerText;
                document.getElementById('modal-total').innerText =
                    document.getElementById('breakdown-grand-total').innerText;

                sessionStorage.setItem('rentflow_active_quotation', JSON.stringify({
                    productId: product.id,
                    productName: product.name,
                    category: product.category,
                    startDate: s,
                    endDate: e,
                    quantity: selectedQuantity,
                    accessories: selectedAccessories,
                    rentalSubtotal: document.getElementById('breakdown-rental-subtotal').innerText,
                    securityDeposit: document.getElementById('breakdown-deposit-val').innerText,
                    estimatedTotal: document.getElementById('breakdown-grand-total').innerText
                }));

                quoteOverlay.classList.add('active');
            });

            closeQuoteModal.addEventListener('click', () => quoteOverlay.classList.remove('active'));
            btnEditConfig.addEventListener('click', () => quoteOverlay.classList.remove('active'));
            quoteOverlay.addEventListener('click', (e) => {
                if (e.target === quoteOverlay) quoteOverlay.classList.remove('active');
            });

            btnConfirmToCheckout.addEventListener('click', async () => {
                const authToken = localStorage.getItem('rentique_token') || localStorage.getItem('rentflow_token');
                const authUser = localStorage.getItem('rentique_user') || localStorage.getItem('rentflow_user');
                if (!authToken || !authUser) {
                    alert('Please log in first to buy this product.');
                    window.location.href = `/login.html?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
                    return;
                }

                await window.RentiqueQuotationModal.createQuotationAndRedirect({
                    button: btnConfirmToCheckout,
                    productId: product.id,
                    quantity: selectedQuantity,
                    startDate: startDateInput.value,
                    endDate: endDateInput.value
                });
            });

            updateDurationUI();
            recalculateEstimate();
        }

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initProductPage);
        } else {
            initProductPage();
        }
