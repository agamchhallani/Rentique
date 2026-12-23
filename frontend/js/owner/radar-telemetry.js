(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define([], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.RentFlowRadar = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const SAMPLE_DATASETS = {
        default: {
            name: 'Pan-India Active Metro & Destination Sample',
            totalSearchVolume: 148520,
            unmetGapRate: '28.4%',
            opportunityIndex: 'High Yield',
            categories: [
                {
                    name: 'Travel & Outdoor Equipment',
                    searchVolume: 34200,
                    availableListings: 18,
                    gapScore: 89,
                    momentum: '+34% WoW',
                    status: 'CRITICAL SUPPLY SHORTAGE',
                    topSearches: ['All-weather Yurts', 'Campfire Dutch Ovens', 'Expedition Kayaks'],
                    rationale: 'Surge in high-altitude weekend glamping retreats. Average search-to-booking conversion is 4.8x platform baseline, but current fleet exhausts available stock by Wednesday mornings.'
                },
                {
                    name: 'Cameras & Photography',
                    searchVolume: 42100,
                    availableListings: 32,
                    gapScore: 78,
                    momentum: '+19% WoW',
                    status: 'HIGH WEEKEND PEAK',
                    topSearches: ['Sony FX3 Cinema Kit', 'Leica M11', 'Wireless Audio Transmitters'],
                    rationale: 'Wedding season and commercial indie shoots generate high Friday-to-Monday reservation conflicts. Adding 8-10 Cinema Rigs projected to capture ₹3.8L monthly incremental revenue.'
                },
                {
                    name: 'Event & Wedding Equipment',
                    searchVolume: 29500,
                    availableListings: 24,
                    gapScore: 82,
                    momentum: '+42% WoW',
                    status: 'VERY HIGH DEMAND',
                    topSearches: ['DMX Wireless Uplighting', 'Column PA Systems', 'Heavy Fog Generators'],
                    rationale: 'Destination banquet celebrations frequently query full-venue acoustic packages. Customers currently compromise by renting components across multiple third-party suppliers.'
                },
                {
                    name: 'Computers & Gaming',
                    searchVolume: 19800,
                    availableListings: 14,
                    gapScore: 71,
                    momentum: '+15% WoW',
                    status: 'STEADY SHORTAGE',
                    topSearches: ['RTX 4090 Mobile Workstation', 'Apple Mac Studio', 'Triple-Screen Racing Sim'],
                    rationale: 'High demand from visiting visual effects artists and competitive esports bootcamps in tech hubs.'
                },
                {
                    name: 'Home Appliances',
                    searchVolume: 12400,
                    availableListings: 22,
                    gapScore: 48,
                    momentum: '+8% WoW',
                    status: 'MODERATE SUPPLY',
                    topSearches: ['Dyson Hot+Cool Purifiers', 'Breville Oracle Touch Espresso'],
                    rationale: 'Expat relocations and luxury staycations prefer plug-and-play air filtration during winter air quality dips.'
                }
            ],
            inventoryOpportunities: [
                {
                    rank: 1,
                    productTitle: 'Sony FE 24-70mm f/2.8 GM II Zoom Lens',
                    targetCategory: 'Cameras & Photography',
                    searchesPerWeek: 3120,
                    activeListingRatio: '0.14 listings/search',
                    estDailyRent: 1200,
                    estMonthlyYield: 24000,
                    projectedPaybackDays: 62,
                    whySuggested: 'Queried in 84% of Sony FX3 camera rentals as a primary bundle component. Currently rented out 100% of weekends.'
                },
                {
                    rank: 2,
                    productTitle: 'EcoFlow Delta Pro Portable Solar Power Station (3600Wh)',
                    targetCategory: 'Travel & Outdoor Equipment',
                    searchesPerWeek: 2840,
                    activeListingRatio: '0.08 listings/search',
                    estDailyRent: 1800,
                    estMonthlyYield: 36000,
                    projectedPaybackDays: 55,
                    whySuggested: 'Massive unmet demand from glamping travelers and outdoor film directors needing off-grid AC power.'
                },
                {
                    rank: 3,
                    productTitle: '12-Pack Wireless DMX RGBAW+UV Battery Uplights',
                    targetCategory: 'Event & Wedding Equipment',
                    searchesPerWeek: 1950,
                    activeListingRatio: '0.11 listings/search',
                    estDailyRent: 3200,
                    estMonthlyYield: 48000,
                    projectedPaybackDays: 45,
                    whySuggested: 'Event planners seek wireless wash fixtures to eliminate tripping hazards and reduce setup labour.'
                },
                {
                    rank: 4,
                    productTitle: 'DJI RS 4 Pro Gimbal Stabilizer Combo',
                    targetCategory: 'Cameras & Photography',
                    searchesPerWeek: 2410,
                    activeListingRatio: '0.19 listings/search',
                    estDailyRent: 950,
                    estMonthlyYield: 19000,
                    projectedPaybackDays: 50,
                    whySuggested: 'Frequently searched as an add-on alongside pro cameras; currently causes basket abandons when unavailable.'
                }
            ],
            regionalHotspots: [
                { city: 'Mumbai / MMR', leadCategory: 'Cameras & Cinema Gear', share: '38%', index: 94 },
                { city: 'Bengaluru', leadCategory: 'Computers & Smart Appliances', share: '24%', index: 88 },
                { city: 'Goa & Western Ghats', leadCategory: 'Travel, Canoes & Glamping', share: '21%', index: 91 },
                { city: 'Delhi NCR', leadCategory: 'Event & Wedding Staging', share: '17%', index: 85 }
            ]
        }
    };

    return {
        getSampleData: function () {
            return SAMPLE_DATASETS.default;
        },
        calculateOpportunityScore: function (searchVolume, activeListings) {
            const ratio = searchVolume / Math.max(1, activeListings);
            return Math.min(100, Math.round(ratio * 1.5));
        }
    };
}));
