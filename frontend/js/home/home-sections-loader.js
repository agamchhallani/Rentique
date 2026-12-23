(function (root) {
    'use strict';

    async function loadHomeSections() {
        const targets = document.querySelectorAll('[data-home-section]');
        if (!targets.length) return;
        await Promise.all(
            Array.from(targets).map(async (el) => {
                const src = el.getAttribute('data-home-section');
                if (!src || !/^(\/)?pages\/[a-zA-Z0-9_/-]+\.html$/.test(src.trim())) return;
                try {
                    const res = await fetch(src);
                    if (res.ok) el.innerHTML = await res.text();
                } catch (_) { }
            })
        );
    }

    root.RentiqueHomeSections = { loadHomeSections };
}(typeof self !== 'undefined' ? self : this));
