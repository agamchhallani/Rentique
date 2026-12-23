document.addEventListener('DOMContentLoaded', () => {
            const catalog = window.RentiqueCatalog || window.RentFlowCatalog;
            const container = document.getElementById('notifications-container');

            function getNotifications() {
                try {
                    const saved = localStorage.getItem('rentique_notifications');
                    if (saved) return JSON.parse(saved);
                } catch(e) {}

                return [
                    { id: 'notif-1', message: 'Welcome to Rentique • THE CURATED SHARING NETWORK! Explore 16 curated categories.', type: 'info', read: false, time: 'Just now' },
                    { id: 'notif-2', message: 'Demand Radar alert: 3 new camera requests logged in Solapur.', type: 'radar', read: false, time: '2 hours ago' },
                    { id: 'notif-3', message: 'Occasion reminder: Your scheduled event "College Farewell" is approaching.', type: 'reminder', read: true, time: 'Yesterday' }
                ];
            }

            function saveNotifications(notifs) {
                localStorage.setItem('rentique_notifications', JSON.stringify(notifs));
                renderNotifications();
            }

            function renderNotifications() {
                const esc = window.RentiqueEscapeHtml || (v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
                const notifs = getNotifications();
                if (notifs.length === 0) {
                    container.innerHTML = `
                        <div style="text-align: center; padding: 4rem 1rem; background: var(--bg-surface); border: 1px dashed var(--border-color); border-radius: var(--radius);">
                            <div style="font-size: 2.5rem; margin-bottom: 8px;">🔔</div>
                            <p style="color: var(--text-muted); font-size: 1rem;">No notifications right now.</p>
                        </div>
                    `;
                    return;
                }

                container.innerHTML = notifs.map(n => `
                    <div class="notification-card ${n.read ? '' : 'unread'}">
                        <div style="display: flex; align-items: center; gap: 14px;">
                            <span style="font-size: 1.5rem;">${n.type === 'radar' ? '📡' : n.type === 'reminder' ? '📅' : '✨'}</span>
                            <div>
                                <div style="font-size: 0.95rem; font-weight: 600; color: var(--text-main);">${esc(n.message)}</div>
                                <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 3px;">${esc(n.time || 'Recently')}</div>
                            </div>
                        </div>
                        <div>
                            ${n.read ? '' : '<span style="font-size: 0.75rem; color: var(--gold-600); font-weight: 700;">NEW</span>'}
                        </div>
                    </div>
                `).join('');
            }

            window.markAllRead = () => {
                const notifs = getNotifications().map(n => ({ ...n, read: true }));
                saveNotifications(notifs);
            };

            window.clearAllNotifs = () => {
                saveNotifications([]);
            };

            renderNotifications();
        });
