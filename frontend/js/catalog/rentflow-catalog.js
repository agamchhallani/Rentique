(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define(['./catalog-data', './catalog-storage', './catalog-filters'], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory(
            require('./catalog-data'),
            require('./catalog-storage'),
            require('./catalog-filters')
        );
    } else {
        const cat = factory(
            root.RentiqueCatalogData,
            root.RentiqueCatalogStorage,
            root.RentiqueCatalogFilters
        );
        root.RentiqueCatalog = cat;
        root.RentFlowCatalog = cat;
    }
}(typeof self !== 'undefined' ? self : this, function (catalogData, catalogStorage, catalogFilters) {
    'use strict';

    const CATEGORIES = (catalogData && catalogData.CATEGORIES) || [];
    const OCCASIONS = (catalogData && catalogData.OCCASIONS) || [];
    const PRODUCTS = (catalogData && catalogData.PRODUCTS) || [];
    const DURATION_TIERS = (catalogData && catalogData.DURATION_TIERS) || [
        { minDays: 14, discountPercent: 25, label: 'Extended Lease (25% Off)' },
        { minDays: 7, discountPercent: 18, label: 'Weekly Saver (18% Off)' },
        { minDays: 3, discountPercent: 10, label: 'Multi-Day (10% Off)' },
        { minDays: 1, discountPercent: 0, label: 'Standard Rate' }
    ];

    function getDurationDiscount(days) {
        const count = Math.max(1, Math.round(days || 1));
        for (const tier of DURATION_TIERS) {
            if (count >= tier.minDays) return tier;
        }
        return { minDays: 1, discountPercent: 0, label: 'Standard Rate' };
    }

    function calculateQuotation(product, durationDays, quantity = 1, selectedAccessories = []) {
        if (!product) return null;
        const days = Math.max(1, Number(durationDays) || 1);
        const qty = Math.max(1, Number(quantity) || 1);
        const dailyRate = Number(product.dailyRate ?? product.price) || 0;
        const baseSubtotal = dailyRate * days * qty;

        const discountTier = getDurationDiscount(days);
        const discountAmount = Math.round(baseSubtotal * (discountTier.discountPercent / 100));
        const discountedSubtotal = baseSubtotal - discountAmount;

        let accessoriesTotal = 0;
        if (Array.isArray(selectedAccessories) && selectedAccessories.length > 0) {
            for (const accId of selectedAccessories) {
                const acc = (product.accessories || []).find(a => a.id === accId);
                if (acc) accessoriesTotal += (acc.dailyPrice || 0) * days * qty;
            }
        }

        const rentalSubtotal = discountedSubtotal + accessoriesTotal;
        const securityDeposit = (product.securityDeposit || 0) * qty;
        const deliveryFee = product.deliveryFee || 0;
        const estimatedTotal = rentalSubtotal + securityDeposit + deliveryFee;

        return {
            productId: product.id,
            productName: product.name,
            durationDays: days,
            quantity: qty,
            dailyRate,
            baseSubtotal,
            discountPercent: discountTier.discountPercent,
            discountTierLabel: discountTier.label,
            discountAmount,
            discountedSubtotal,
            accessoriesTotal,
            rentalSubtotal,
            securityDeposit,
            deliveryFee,
            estimatedTotal,
            maintenanceBufferHours: product.maintenanceBufferHours || 4
        };
    }

    function filterProductsSync(productsList, filters = {}) {
        if (catalogFilters && typeof catalogFilters.filterProductsSync === 'function') {
            return catalogFilters.filterProductsSync(productsList, filters);
        }
        return Array.isArray(productsList) && productsList.length > 0 ? [...productsList] : [...PRODUCTS];
    }

    async function getAllProducts() {
        try {
            const res = await fetch('/api/products');
            if (res.ok) {
                const raw = await res.json();
                const data = Array.isArray(raw) ? raw : (Array.isArray(raw?.products) ? raw.products : []);
                if (data.length > 0) {
                    const masterMap = new Map();
                    PRODUCTS.forEach(p => masterMap.set(String(p.id), p));
                    const legacyToOfficial = {
                        'cinema & video': 'electronics',
                        'glamping & outdoors': 'travel-essentials',
                        'water sports': 'travel-essentials',
                        'watercraft & adventure': 'travel-essentials',
                        'audio & acoustics': 'event-wedding',
                        'party & lighting': 'party-items',
                        'outdoor cooking': 'kitchen-household',
                        'wellness & spa': 'home-garden'
                    };
                    data.forEach(item => {
                        if (!item || typeof item !== 'object') return;
                        const rawId = item.id ?? item._id;
                        if (rawId === undefined || rawId === null || rawId === '') return;
                        const id = String(rawId);
                        const itemSku = String(item.sku || '').toUpperCase();
                        const existingBySku = itemSku ? Array.from(masterMap.entries()).find(([, v]) => String(v.sku || '').toUpperCase() === itemSku) : null;
                        const matchKey = masterMap.has(id) ? id : (existingBySku ? existingBySku[0] : id);

                        const rawCatLower = String(item.category || '').toLowerCase().trim();
                        const catObj = CATEGORIES.find(
                            c => c.name.toLowerCase() === rawCatLower || c.id === (item.categoryId || '') || c.id === legacyToOfficial[rawCatLower]
                        );
                        if (catObj && !item.categoryId) item.categoryId = catObj.id;

                        if (masterMap.has(matchKey)) {
                            const existing = masterMap.get(matchKey);
                            masterMap.set(matchKey, {
                                ...existing,
                                ...item,
                                id: existing.id,
                                categoryId: existing.categoryId || item.categoryId,
                                category: existing.category || item.category,
                                imageUrl: existing.imageUrl || item.imageUrl
                            });
                        } else {
                            masterMap.set(matchKey, item);
                        }
                    });
                    return Array.from(masterMap.values());
                }
            }
        } catch (e) {

        }
        return PRODUCTS;
    }

    async function filterProducts(filters = {}) {
        const products = await getAllProducts();
        return filterProductsSync(products, filters);
    }

    return {
        brandName: 'Rentique',
        tagline: 'THE CURATED SHARING NETWORK',
        categories: CATEGORIES,
        occasions: OCCASIONS,
        products: PRODUCTS,
        rawProducts: PRODUCTS,
        durationTiers: DURATION_TIERS,

        getAllCategories: () => CATEGORIES,
        getAllOccasions: () => OCCASIONS,
        getAllProducts,
        getProductById: async function (id) {
            const prods = await getAllProducts();
            return prods.find(p => String(p.id) === String(id)) || null;
        },
        getProductsByCategory: async function (categoryId) {
            return filterProducts({ category: categoryId });
        },
        getProductsByOccasion: async function (occasionId) {
            return filterProducts({ occasion: occasionId });
        },
        searchProducts: async function (query) {
            return filterProducts({ search: query });
        },
        filterProductsSync,
        filterProducts,

        checkAvailability: function (productId) {
            const p = PRODUCTS.find(prod => String(prod.id) === String(productId));
            if (!p) return { available: false, message: 'Item not found' };
            const availableUnits = p.availableUnits !== undefined ? p.availableUnits : p.stockCount;
            return {
                available: availableUnits > 0,
                availableUnits,
                totalStock: p.stockCount,
                bufferHours: p.maintenanceBufferHours || 4,
                message: availableUnits > 0 ? `${availableUnits} units ready for dispatch` : 'Currently fully booked for selected window'
            };
        },
        getDurationDiscount,
        calculateQuotation,

        ...(catalogStorage || {})
    };
}));
