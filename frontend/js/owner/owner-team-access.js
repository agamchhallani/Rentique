(function () {
    'use strict';

    function esc(v) {
        if (window.RentiqueEscapeHtml) return window.RentiqueEscapeHtml(v);
        return String(v ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getAuthToken() {
        return localStorage.getItem('rentique_token') || localStorage.getItem('rentflow_token') || '';
    }

    function getCurrentEmail() {
        return (localStorage.getItem('rentique_user') || localStorage.getItem('rentflow_user') || '').trim().toLowerCase();
    }

    async function initOwnerTeamAccess() {
        const root = document.getElementById('owner-team-access-root');
        if (!root) return;

        const token = getAuthToken();
        if (!token) {
            root.innerHTML = '';
            return;
        }

        try {
            const res = await fetch('/api/auth/owner/team', {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.status === 401 || res.status === 403) {
                root.innerHTML = `
                    <section class="dashboard-mockup" style="margin-top: 2rem; text-align: left;" aria-label="Owner Access Control">
                        <div class="mockup-header">
                            <span>🔒 Staff &amp; Storefront Access</span>
                            <span class="product-tag">Owner Login Required</span>
                        </div>
                        <p style="margin: 0.75rem 0 0; font-size: 0.88rem; color: var(--text-muted);">
                            Adding Staff or Storefront Partner accounts is unlocked strictly after signing in with a verified Owner or Admin account.
                        </p>
                    </section>
                `;
                return;
            }

            if (!res.ok) return;
            const data = await res.json();
            renderManager(root, data.members || []);
        } catch (err) {
            console.warn('Owner team access check skipped:', err.message);
        }
    }

    function renderMembersHtml(members) {
        if (!Array.isArray(members) || members.length === 0) {
            return '<div style="padding: 14px; color: var(--text-muted); font-size: 0.86rem;">No Staff or Storefront Partner accounts added yet.</div>';
        }
        const selfEmail = getCurrentEmail();
        return members.map(m => {
            const isStaff = m.role === 'STAFF' || m.accessType === 'STAFF';
            const badgeText = isStaff ? '🛠️ Staff Operations' : '🛍️ Storefront Owner';
            const canRevoke = String(m.email || '').toLowerCase() !== selfEmail;
            return `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: var(--radius-sm, 10px); flex-wrap: wrap; gap: 10px;">
                    <div>
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                            <strong style="font-size: 0.94rem;">${esc(m.name)}</strong>
                            <span style="font-size: 0.72rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: rgba(212,175,55,0.16); color: var(--gold-600); border: 1px solid rgba(212,175,55,0.3);">${badgeText}</span>
                        </div>
                        <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 2px;">
                            ${esc(m.email)}${m.storefrontName ? ` • Outlet: ${esc(m.storefrontName)}` : ''}
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 8px;">
                        <a href="${isStaff ? '/admin-operations.html' : '/products.html'}" class="btn btn-secondary" style="padding: 5px 10px; font-size: 0.76rem;">
                            ${isStaff ? 'Staff Desk →' : 'Storefront →'}
                        </a>
                        ${canRevoke ? `<button type="button" class="btn btn-secondary owner-revoke-btn" data-email="${esc(m.email)}" style="padding: 5px 10px; font-size: 0.76rem; color: #dc2626; border-color: rgba(239,68,68,0.35);">Revoke</button>` : '<span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 600;">Active Session</span>'}
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderManager(root, initialMembers) {
        root.innerHTML = `
            <section id="owner-team-access-section" class="dashboard-mockup" style="margin-top: 2.25rem; max-width: 1000px; text-align: left;" aria-labelledby="owner-team-heading">
                <div class="mockup-header" style="flex-wrap: wrap; gap: 10px;">
                    <div>
                        <h2 id="owner-team-heading" style="font-size: 1.08rem; font-weight: 800; display: inline; margin: 0;">👥 Owner Access: Add Staff &amp; Storefront</h2>
                        <span style="font-size: 0.76rem; color: var(--gold-600); margin-left: 8px; font-weight: 700;">Verified Owner Session Only</span>
                    </div>
                    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                        <a href="/admin-operations.html" class="btn btn-secondary" style="padding: 5px 12px; font-size: 0.78rem;">🛠️ Open Staff Console</a>
                        <a href="/products.html" class="btn btn-secondary" style="padding: 5px 12px; font-size: 0.78rem;">🛍️ Open Storefront</a>
                    </div>
                </div>

                <form id="owner-add-team-form" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-top: 14px;">
                    <input type="text" id="team-member-name" class="auth-input" placeholder="Full Name (e.g. Kabir Joshi)" required minlength="2" maxlength="80" style="margin-bottom: 0;">
                    <input type="email" id="team-member-email" class="auth-input" placeholder="Login Email (e.g. staff@store.com)" required style="margin-bottom: 0;">
                    <select id="team-access-type" class="auth-input" style="margin-bottom: 0; cursor: pointer;" aria-label="Access Role Type">
                        <option value="STAFF">🛠️ Staff Operations Access</option>
                        <option value="STOREFRONT">🛍️ Storefront Partner (Owner Access)</option>
                    </select>
                    <input type="text" id="team-storefront-name" class="auth-input" placeholder="Storefront / Outlet Name" maxlength="80" style="margin-bottom: 0;">
                    <input type="password" id="team-member-password" class="auth-input" placeholder="Initial Password (min 6 chars)" required minlength="6" maxlength="128" style="margin-bottom: 0;">
                    <button type="submit" id="btn-grant-team-access" class="btn btn-primary" style="padding: 10px 16px; font-weight: 700;">+ Create Access</button>
                </form>

                <div id="owner-team-feedback" style="display: none; margin-top: 12px; padding: 10px 14px; border-radius: 8px; font-size: 0.84rem; font-weight: 600;"></div>

                <div style="margin-top: 1.25rem; border-top: 1px solid var(--border-color); padding-top: 1rem;">
                    <div style="font-size: 0.82rem; font-weight: 700; color: var(--text-muted); margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.05em;">
                        Authorized Staff &amp; Storefront Accounts
                    </div>
                    <div id="owner-team-roster" style="display: flex; flex-direction: column; gap: 8px;">
                        ${renderMembersHtml(initialMembers)}
                    </div>
                </div>
            </section>
        `;

        const form = document.getElementById('owner-add-team-form');
        const feedback = document.getElementById('owner-team-feedback');
        const roster = document.getElementById('owner-team-roster');

        const showMsg = (msg, ok) => {
            if (!feedback) return;
            feedback.innerText = msg;
            feedback.style.display = 'block';
            feedback.style.background = ok ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)';
            feedback.style.border = ok ? '1px solid #10b981' : '1px solid #ef4444';
            feedback.style.color = ok ? '#059669' : '#dc2626';
        };

        const refreshRoster = async () => {
            const token = getAuthToken();
            if (!token || !roster) return;
            const r = await fetch('/api/auth/owner/team', { headers: { Authorization: `Bearer ${token}` } });
            if (r.ok) {
                const d = await r.json();
                roster.innerHTML = renderMembersHtml(d.members || []);
            }
        };

        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const token = getAuthToken();
                const btn = document.getElementById('btn-grant-team-access');
                if (!token) return showMsg('Owner authentication required.', false);

                const payload = {
                    name: document.getElementById('team-member-name')?.value.trim(),
                    email: document.getElementById('team-member-email')?.value.trim(),
                    accessType: document.getElementById('team-access-type')?.value || 'STAFF',
                    storefrontName: document.getElementById('team-storefront-name')?.value.trim(),
                    password: document.getElementById('team-member-password')?.value || ''
                };

                if (btn) {
                    btn.disabled = true;
                    btn.innerText = 'Creating...';
                }

                try {
                    const res = await fetch('/api/auth/owner/team', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${token}`
                        },
                        body: JSON.stringify(payload)
                    });
                    const data = await res.json();
                    if (!res.ok || !data.success) {
                        showMsg(data.message || 'Could not create access.', false);
                    } else {
                        showMsg(`✓ ${data.message} They can now sign in via /login.html.`, true);
                        form.reset();
                        await refreshRoster();
                    }
                } catch (err) {
                    showMsg('Network error creating access.', false);
                } finally {
                    if (btn) {
                        btn.disabled = false;
                        btn.innerText = '+ Create Access';
                    }
                }
            });
        }

        if (roster) {
            roster.addEventListener('click', async (e) => {
                const btn = e.target.closest('.owner-revoke-btn');
                if (!btn) return;
                const targetEmail = btn.getAttribute('data-email');
                const token = getAuthToken();
                if (!targetEmail || !token) return;

                btn.disabled = true;
                try {
                    const res = await fetch(`/api/auth/owner/team/${encodeURIComponent(targetEmail)}`, {
                        method: 'DELETE',
                        headers: { Authorization: `Bearer ${token}` }
                    });
                    const data = await res.json();
                    if (!res.ok || !data.success) {
                        showMsg(data.message || 'Failed to revoke access.', false);
                        btn.disabled = false;
                    } else {
                        showMsg(`✓ ${data.message}`, true);
                        await refreshRoster();
                    }
                } catch (_) {
                    showMsg('Network error revoking access.', false);
                    btn.disabled = false;
                }
            });
        }
    }

    document.addEventListener('DOMContentLoaded', initOwnerTeamAccess);
}());
