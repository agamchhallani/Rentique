(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define([], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./catalog-data'));
    } else {
        root.RentiqueCatalogFilters = factory(root.RentiqueCatalogData);
    }
}(typeof self !== 'undefined' ? self : this, function (catalogData) {
    'use strict';

    const PRODUCTS = (catalogData && catalogData.PRODUCTS) || [];

    function filterProductsSync(productsList, filters = {}) {
        let products = Array.isArray(productsList) && productsList.length > 0 ? [...productsList] : [...PRODUCTS];

        const searchStr = (filters.query || filters.search || '').trim().toLowerCase();
        if (searchStr) {

            const tokens = searchStr.split(/[\s,+/&|#\-_]+/).filter(t => t.length > 0);

            if (tokens.length > 0) {
                const scored = [];

                products.forEach(p => {
                    const name = (p.name || '').toLowerCase();
                    const cat = (p.category || '').toLowerCase();
                    const sub = (p.subcategory || '').toLowerCase();
                    const desc = (p.description || '').toLowerCase();
                    const tags = Array.isArray(p.tags) ? p.tags.map(t => String(t).toLowerCase()).join(' ') : (p.tags || '').toLowerCase();
                    const occ = Array.isArray(p.occasions) ? p.occasions.map(o => String(o).toLowerCase()).join(' ') : (p.occasions || '').toLowerCase();
                    const sku = (p.sku || '').toLowerCase();
                    const specs = Array.isArray(p.specifications) ? p.specifications.map(s => `${s.label || ''} ${s.value || ''}`.toLowerCase()).join(' ') : '';

                    const corpus = `${name} ${cat} ${sub} ${desc} ${tags} ${occ} ${sku} ${specs}`;

                    let matchCount = 0;
                    let score = 0;

                    if (corpus.includes(searchStr)) score += 50;
                    if (name.includes(searchStr)) score += 100;

                    tokens.forEach(tok => {
                        let matched = false;
                        if (name.includes(tok)) { score += 35; matched = true; }
                        if (tags.includes(tok)) { score += 25; matched = true; }
                        if (sub.includes(tok) || cat.includes(tok)) { score += 20; matched = true; }
                        if (occ.includes(tok)) { score += 15; matched = true; }
                        if (desc.includes(tok) || sku.includes(tok) || specs.includes(tok)) { score += 10; matched = true; }

                        if (matched) matchCount++;
                    });

                    if (matchCount === tokens.length || corpus.includes(searchStr) || score >= 35) {
                        scored.push({ p, score });
                    }
                });

                scored.sort((a, b) => b.score - a.score);
                products = scored.map(item => item.p);
            }
        }

        const cat = (filters.category || '').toLowerCase().trim();
        if (cat && cat !== 'all' && cat !== 'All') {
            const LEGACY_CATEGORY_MAP = {
                'cinema & video': 'electronics',
                'glamping & outdoors': 'travel-essentials',
                'water sports': 'travel-essentials',
                'watercraft & adventure': 'travel-essentials',
                'audio & acoustics': 'event-wedding',
                'party & lighting': 'party-items',
                'outdoor cooking': 'kitchen-household',
                'wellness & spa': 'home-garden'
            };
            const normalizeSlug = (v) => String(v || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            const targetSlug = normalizeSlug(cat);

            const catMatches = products.filter(p => {
                const pCatId = normalizeSlug(p.categoryId);
                const pCatName = String(p.category || p.categoryName || '').toLowerCase().trim();
                const mappedLegacyId = LEGACY_CATEGORY_MAP[pCatName] || '';
                const effectiveSlug = pCatId || mappedLegacyId || normalizeSlug(pCatName);
                const pSub = String(p.subcategory || '').toLowerCase();

                if (effectiveSlug && effectiveSlug === targetSlug) return true;
                if (pCatName && pCatName === cat) return true;
                if (targetSlug.length >= 3 && pSub && pSub.includes(targetSlug)) return true;
                return false;
            });

            if (catMatches.length > 0 || !searchStr) {
                products = catMatches;
            }
        }

        const occ = (filters.occasion || '').toLowerCase().trim();
        if (occ && occ !== 'all' && occ !== 'All') {
            products = products.filter(p =>
                (p.occasions || []).some(o => o.toLowerCase().includes(occ) || occ.includes(o.toLowerCase()))
            );
        }

        const loc = (filters.location || filters.city || '').toLowerCase().trim();
        if (loc && loc !== 'all' && loc !== 'All') {
            const locAliases = [loc];
            if (loc === 'bangalore' || loc === 'bengaluru') { locAliases.push('bangalore', 'bengaluru'); }
            if (loc.includes('delhi')) { locAliases.push('delhi', 'delhi ncr', 'ncr'); }

            products = products.filter(p => {
                const pCity = (p.city || '').toLowerCase();
                const pLoc = (p.location || '').toLowerCase();
                return locAliases.some(alias => pCity.includes(alias) || pLoc.includes(alias));
            });
        }

        if (filters.minPrice !== undefined && filters.minPrice !== null && filters.minPrice !== '') {
            const min = Number(filters.minPrice);
            if (!isNaN(min)) {
                products = products.filter(p => (p.dailyRate || p.price || 0) >= min);
            }
        }
        if (filters.maxPrice !== undefined && filters.maxPrice !== null && filters.maxPrice !== '') {
            const max = Number(filters.maxPrice);
            if (!isNaN(max)) {
                products = products.filter(p => (p.dailyRate || p.price || 0) <= max);
            }
        }

        if (filters.deposit || filters.maxDeposit) {
            const dep = filters.deposit || filters.maxDeposit;
            if (dep === 'zero') {
                products = products.filter(p => (p.securityDeposit || 0) === 0);
            } else if (dep === 'low') {
                products = products.filter(p => (p.securityDeposit || 0) <= 2500);
            } else if (!isNaN(Number(dep))) {
                products = products.filter(p => (p.securityDeposit || 0) <= Number(dep));
            }
        }

        if (filters.condition && filters.condition !== 'all' && filters.condition !== 'All') {
            products = products.filter(p => (p.condition || 'Like new').toLowerCase() === filters.condition.toLowerCase());
        }

        if (filters.delivery && filters.delivery !== 'all' && filters.delivery !== 'All') {
            products = products.filter(p => (p.deliveryOptions || []).some(d => d.toLowerCase().includes(filters.delivery.toLowerCase())));
        } else if (filters.deliveryOption && filters.deliveryOption !== 'all' && filters.deliveryOption !== 'All') {
            products = products.filter(p => (p.deliveryOptions || []).includes(filters.deliveryOption));
        }

        if (filters.verifiedOnly) {
            products = products.filter(p => p.owner && p.owner.verified);
        }

        if (filters.sort) {
            switch (filters.sort) {
                case 'price_asc':
                    products.sort((a, b) => (a.dailyRate || a.price || 0) - (b.dailyRate || b.price || 0));
                    break;
                case 'price_desc':
                    products.sort((a, b) => (b.dailyRate || b.price || 0) - (a.dailyRate || a.price || 0));
                    break;
                case 'rating':
                case 'top_rated':
                    products.sort((a, b) => ((b.owner && b.owner.rating) || 4.5) - ((a.owner && a.owner.rating) || 4.5));
                    break;
                case 'newest':
                    products.sort((a, b) => (b.id || '').localeCompare(a.id || ''));
                    break;
                default:
                    break;
            }
        }

        return products;
    }

    return {
        filterProductsSync
    };
}));
