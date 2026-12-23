document.addEventListener('DOMContentLoaded', () => {
            const catalog = window.RentiqueCatalog || window.RentFlowCatalog || {};
            const occSelect = document.getElementById('rem-occasion-type');
            const listContainer = document.getElementById('reminders-list');
            const countBadge = document.getElementById('reminders-count');
            const dateInput = document.getElementById('rem-date');

            const _localYmd = (dt) => {
                const pad = (n) => String(n).padStart(2, '0');
                return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
            };

            if (dateInput) {
                const d = new Date();
                d.setDate(d.getDate() + 14);
                dateInput.value = _localYmd(d);
            }

            if (occSelect && Array.isArray(catalog.occasions)) {
                catalog.occasions.forEach(occ => {
                    const opt = document.createElement('option');
                    opt.value = occ.id;
                    opt.textContent = `${occ.icon} ${occ.name}`;
                    occSelect.appendChild(opt);
                });
            }

            function getSavedReminders() {
                try {
                    return JSON.parse(localStorage.getItem('rentique_reminders') || '[]');
                } catch (e) {
                    return [];
                }
            }

            function saveReminders(items) {
                localStorage.setItem('rentique_reminders', JSON.stringify(items));
                renderReminders();
            }

            function renderReminders() {
                const reminders = getSavedReminders();
                countBadge.innerText = `${reminders.length} Scheduled`;

                if (reminders.length === 0) {
                    listContainer.innerHTML = `
                        <div style="grid-column: 1 / -1; text-align: center; padding: 3rem; background: var(--bg-surface); border: 1px dashed var(--border-color); border-radius: var(--radius);">
                            <div style="font-size: 2.5rem; margin-bottom: 8px;">🔔</div>
                            <p style="color: var(--text-muted); font-size: 1rem;">No occasion reminders scheduled yet. Add your upcoming birthdays, shoots, or celebrations above!</p>
                        </div>
                    `;
                    return;
                }

                const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));

                listContainer.innerHTML = reminders.map(r => {
                    const occObj = catalog.occasions.find(o => o.id === r.occasionType) || { name: 'Special Celebration', icon: '✨' };
                    const daysRemaining = Math.ceil((new Date(r.eventDate) - new Date()) / (1000 * 60 * 60 * 24));

                    return `
                        <div class="reminder-card">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px;">
                                <div style="display: flex; align-items: center; gap: 10px;">
                                    <span style="font-size: 1.8rem;">${esc(occObj.icon)}</span>
                                    <div>
                                        <h4 style="font-size: 1.15rem; font-weight: 700; margin: 0;">${esc(r.title)}</h4>
                                        <span style="font-size: 0.78rem; color: var(--gold-600); font-weight: 600;">${esc(occObj.name)}</span>
                                    </div>
                                </div>
                                <span class="badge" style="font-size: 0.75rem;">
                                    ${daysRemaining > 0 ? `${daysRemaining} Days Left` : 'Event Day'}
                                </span>
                            </div>

                            <div style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 16px; line-height: 1.6;">
                                📅 <strong>${esc(r.eventDate)}</strong> • 📍 ${esc(r.location)} <br>
                                🔔 Alerts configured: 7d, 3d, and 1d prior
                            </div>

                            <div style="display: flex; gap: 8px; border-top: 1px solid var(--border-subtle); padding-top: 14px;">
                                <a href="products.html?occasion=${encodeURIComponent(r.occasionType)}&startDate=${encodeURIComponent(r.eventDate)}" class="btn btn-primary" style="flex: 1; text-align: center; padding: 8px; font-size: 0.82rem;">
                                    Explore Occasion Gear →
                                </a>
                                <a href="checklist.html?occasion=${encodeURIComponent(r.occasionType)}" class="btn btn-secondary" style="padding: 8px 12px; font-size: 0.82rem;" title="Checklist">
                                    📋
                                </a>
                                <button type="button" class="btn btn-secondary" onclick="window.deleteReminder('${r.id}')" style="padding: 8px 12px; color: #ef4444;" title="Delete">
                                    ✕
                                </button>
                            </div>
                        </div>
                    `;
                }).join('');
            }

            window.handleSaveReminder = () => {
                const title = document.getElementById('rem-title').value.trim();
                const occasionType = occSelect.value;
                const eventDate = document.getElementById('rem-date').value;
                const location = document.getElementById('rem-location').value.trim();
                const budget = document.getElementById('rem-budget').value;

                if (!title || !eventDate) {
                    return alert("Please enter both the occasion title and date.");
                }

                const newReminder = {
                    id: `rem-${Date.now()}`,
                    title,
                    occasionType,
                    eventDate,
                    location,
                    budget: budget ? parseFloat(budget) : null,
                    createdAt: new Date().toISOString()
                };

                const current = getSavedReminders();
                current.push(newReminder);
                saveReminders(current);

                if (catalog.addNotification) {
                    catalog.addNotification(`Scheduled reminder for "${title}" on ${eventDate}.`);
                }

                alert(`Reminder scheduled for "${title}"! Rentique will notify you before the event.`);
                document.getElementById('rem-title').value = '';
            };

            window.deleteReminder = (id) => {
                if (confirm("Cancel this reminder?")) {
                    const current = getSavedReminders().filter(r => r.id !== id);
                    saveReminders(current);
                }
            };

            if (getSavedReminders().length === 0) {
                const sampleDate = new Date();
                sampleDate.setDate(sampleDate.getDate() + 10);
                saveReminders([{
                    id: 'rem-demo-1',
                    title: 'College Farewell Night 2026',
                    occasionType: 'farewell',
                    eventDate: _localYmd(sampleDate),
                    location: 'Pune',
                    budget: 25000,
                    createdAt: new Date().toISOString()
                }]);
            } else {
                renderReminders();
            }
        });
