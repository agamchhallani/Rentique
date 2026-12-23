(function (root) {
    'use strict';

    const OWNER_SYNC_STORAGE_KEY = 'rentique_owner_sync';
    const ORDER_BROADCAST_CHANNEL = 'rentique_orders';

    function onOrderUpdate(callback, options) {
        if (typeof callback !== 'function') return function () {};
        const opts = options || {};
        let debounceTimer = null;

        const scheduleRefresh = function (payload) {
            if (debounceTimer) clearTimeout(debounceTimer);
            debounceTimer = setTimeout(function () {
                callback(payload || { source: 'sync' });
            }, opts.debounceMs || 60);
        };

        const handleStorage = function (event) {
            if (event && event.key === OWNER_SYNC_STORAGE_KEY) {
                scheduleRefresh({ source: 'storage', key: event.key });
            }
        };

        const handleVisibility = function () {
            if (document.visibilityState === 'visible') {
                scheduleRefresh({ source: 'visibility' });
            }
        };

        window.addEventListener('storage', handleStorage);
        document.addEventListener('visibilitychange', handleVisibility);

        let channel = null;
        if (typeof BroadcastChannel !== 'undefined') {
            try {
                channel = new BroadcastChannel(ORDER_BROADCAST_CHANNEL);
                channel.onmessage = function (msg) {
                    scheduleRefresh({ source: 'broadcast', data: msg ? msg.data : null });
                };
            } catch (_) {
                channel = null;
            }
        }

        return function cleanup() {
            if (debounceTimer) clearTimeout(debounceTimer);
            window.removeEventListener('storage', handleStorage);
            document.removeEventListener('visibilitychange', handleVisibility);
            if (channel) {
                try { channel.close(); } catch (_) { }
            }
        };
    }

    function notifyOrderChange(detail) {
        try {
            localStorage.setItem(OWNER_SYNC_STORAGE_KEY, JSON.stringify({
                ts: Date.now(),
                detail: detail || null
            }));
        } catch (_) { }

        if (typeof BroadcastChannel !== 'undefined') {
            try {
                const bc = new BroadcastChannel(ORDER_BROADCAST_CHANNEL);
                bc.postMessage({ type: 'ORDER_SYNC', ts: Date.now(), detail: detail || null });
                bc.close();
            } catch (_) { }
        }
    }

    root.RentiqueOwnerSync = {
        OWNER_SYNC_STORAGE_KEY: OWNER_SYNC_STORAGE_KEY,
        ORDER_BROADCAST_CHANNEL: ORDER_BROADCAST_CHANNEL,
        onOrderUpdate: onOrderUpdate,
        notifyOrderChange: notifyOrderChange
    };
}(typeof self !== 'undefined' ? self : this));
