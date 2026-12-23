(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define(['./rentflow-catalog'], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('../catalog/rentflow-catalog'));
    } else {
        root.RentFlowBasketBuilder = factory(root.RentFlowCatalog);
    }
}(typeof self !== 'undefined' ? self : this, function (RentFlowCatalog) {
    'use strict';

    const PRESETS = [
        {
            title: '🎉 Birthday & Private Celebration',
            prompt: 'I am organizing a birthday party for 50 people. I need chairs, tables, party lighting, and high-output sound speakers. My total budget is ₹15,000.',
            budget: 15000,
            durationDays: 1,
            categoryHint: 'event-wedding'
        },
        {
            title: '🏢 Student Hostel Move-In Essentials',
            prompt: 'I am moving into a student hostel for the semester. Suggest essential furniture, air purifier, and study workstation for one month within ₹8,000.',
            budget: 8000,
            durationDays: 30,
            categoryHint: 'furniture'
        },
        {
            title: '🏕️ 4-Person Alpine Camping Expedition',
            prompt: 'Weekend wilderness camping for 4 people. Need weatherproof yurt tent, campfire cast-iron cooking feast, and lakeside canoes for 3 days under ₹16,000.',
            budget: 16000,
            durationDays: 3,
            categoryHint: 'travel-outdoor'
        },
        {
            title: '🎬 Indie 4K Commercial Film Production',
            prompt: 'I need a professional full-frame 4K cinema camera rig with wireless audio and venue laser projector for a 3-day brand film shoot within ₹25,000.',
            budget: 25000,
            durationDays: 3,
            categoryHint: 'cameras'
        }
    ];

    function parseRequirement(text, explicitBudget, explicitDays) {
        const isObj = typeof text === 'object' && text !== null;
        const textStr = isObj ? `${text.customNotes || ''} ${text.eventCategory || ''}` : (typeof text === 'string' ? text : '');
        const lower = textStr.toLowerCase();

        let budget = isObj && text.budget ? Number(text.budget) : (explicitBudget ? Number(explicitBudget) : null);
        if (!budget) {
            const rupeeMatch = lower.match(/(?:₹|rs\.?|inr|budget\s*(?:of|is|:)?\s*(?:₹|rs\.?)?)\s*([0-9,]+)(?:\s*(k|lac|lakh))?/i);
            if (rupeeMatch) {
                let num = parseFloat(rupeeMatch[1].replace(/,/g, ''));
                if (rupeeMatch[2] && rupeeMatch[2].toLowerCase() === 'k') num *= 1000;
                if (rupeeMatch[2] && (rupeeMatch[2].toLowerCase() === 'lac' || rupeeMatch[2].toLowerCase() === 'lakh')) num *= 100000;
                budget = num;
            } else {
                const rawNum = lower.match(/\b([1-9][0-9]{3,6})\b/);
                if (rawNum) budget = parseFloat(rawNum[1]);
            }
        }
        if (!budget || isNaN(budget) || budget <= 0) budget = 15000;

        let days = isObj && text.durationDays ? Number(text.durationDays) : (explicitDays ? Number(explicitDays) : null);
        if (!days) {
            const monthMatch = lower.match(/(\d+)\s*month/);
            const weekMatch = lower.match(/(\d+)\s*week/);
            const dayMatch = lower.match(/(\d+)\s*day/);
            const weekendMatch = lower.includes('weekend');

            if (monthMatch) days = parseInt(monthMatch[1], 10) * 30;
            else if (weekMatch) days = parseInt(weekMatch[1], 10) * 7;
            else if (dayMatch) days = parseInt(dayMatch[1], 10);
            else if (weekendMatch) days = 3;
            else days = 3;
        }
        if (days < 1) days = 1;

        let people = isObj && text.attendees ? Number(text.attendees) : null;
        if (!people) {
            const peopleMatch = lower.match(/(\d+)\s*(?:people|guests|persons|adults)/);
            if (peopleMatch) people = parseInt(peopleMatch[1], 10);
        }

        return {
            originalText: textStr,
            budget,
            days,
            people
        };
    }

    function generateBasket(requirementText, explicitBudget, explicitDays) {
        const parsed = parseRequirement(requirementText, explicitBudget, explicitDays);
        const allProducts = RentFlowCatalog ? RentFlowCatalog.rawProducts : [];
        const isObj = typeof requirementText === 'object' && requirementText !== null;
        const textStr = isObj ? `${requirementText.customNotes || ''} ${requirementText.eventCategory || ''}` : (typeof requirementText === 'string' ? requirementText : '');
        const lower = textStr.toLowerCase();

        const selectedItems = [];

        const rules = [
            {
                keywords: ['party', 'birthday', 'wedding', 'event', 'speaker', 'sound', 'audio', 'mic'],
                productId: 'EVT-01',
                qty: 1,
                reason: 'High-output 4,000W column audio system with 4 wireless mics covers banquet speeches and background music.'
            },
            {
                keywords: ['party', 'birthday', 'wedding', 'event', 'light', 'lighting', 'uplight', 'decor'],
                productId: 'EVT-02',
                qty: 1,
                reason: '12-piece wireless DMX uplighting package produces warm ambient glow and transforms venue aesthetics.'
            },
            {
                keywords: ['chair', 'table', 'furniture', 'dining', 'banquet', 'people', 'seat'],
                productId: 'FURN-02',
                qty: Math.max(1, Math.min(3, Math.ceil((parsed.people || 16) / 8))),
                reason: 'Solid Burma teak 8-seater dining suites provide elegant VIP seating for guests.'
            },
            {
                keywords: ['projector', 'screen', 'slideshow', 'film', 'screening', 'video'],
                productId: 'PRJ-01',
                qty: 1,
                reason: 'Ultra Short Throw 4K laser projector casts brilliant 120" celebration montage videos without casting shadows.'
            },
            {
                keywords: ['camp', 'camping', 'glamping', 'tent', 'yurt', 'outdoor', 'mountain', 'wilderness'],
                productId: '2',
                qty: Math.max(1, Math.ceil((parsed.people || 4) / 4)),
                reason: '4-person luxury canvas yurt with stove flue jack ensures comfortable 4-season shelter.'
            },
            {
                keywords: ['camp', 'camping', 'cooking', 'bbq', 'grill', 'food', 'fire', 'feast'],
                productId: '3',
                qty: 1,
                reason: 'Cast-iron dutch oven & tripod kit allows gourmet campfire meals without relying on restaurants.'
            },
            {
                keywords: ['canoe', 'boat', 'lake', 'water', 'kayak', 'paddle'],
                productId: '4',
                qty: 1,
                reason: 'Handcrafted 16ft twin cedar canoes provide tranquil lake exploration with safety vests included.'
            },
            {
                keywords: ['camera', 'film', 'video', 'shoot', 'sony', 'fx3', 'photo', 'commercial', '4k'],
                productId: '1',
                qty: 1,
                reason: 'Full-frame Sony FX3 cinema line camera rig with 24-70mm GM lens delivers 4K 120p professional quality.'
            },
            {
                keywords: ['drone', 'aerial', 'dji', 'inspire', 'overhead'],
                productId: 'ELEC-02',
                qty: 1,
                reason: 'Full-frame 8K cinema drone captures high-production-value establishing shots.'
            },
            {
                keywords: ['hostel', 'student', 'apartment', 'sofa', 'couch', 'lounge', 'living'],
                productId: 'FURN-01',
                qty: 1,
                reason: 'Reconfigurable modular velvet lounge offers multi-functional seating and study daybed.'
            },
            {
                keywords: ['hostel', 'student', 'air', 'purifier', 'dyson', 'heater'],
                productId: 'APP-01',
                qty: 1,
                reason: '3-in-1 HEPA H13 air purifier and oscillating heater keeps compact dorms healthy and comfortable.'
            },
            {
                keywords: ['laptop', 'pc', 'computer', 'workstation', 'gaming', 'edit', 'study'],
                productId: 'COMP-01',
                qty: 1,
                reason: 'Razer Blade 18 workstation with RTX 4090 handles heavy 3D CAD, programming, and gaming.'
            },
            {
                keywords: ['coffee', 'espresso', 'breville', 'breakfast', 'kitchen'],
                productId: 'APP-02',
                qty: 1,
                reason: 'Automated touch-screen espresso workstation ensures barista-quality coffee on demand.'
            }
        ];

        const matchedProductIds = new Set();
        for (const rule of rules) {
            if (matchedProductIds.has(rule.productId)) continue;
            const matches = rule.keywords.some(kw => lower.includes(kw));
            if (matches) {
                const prod = allProducts.find(p => p.id === rule.productId);
                if (prod) {
                    matchedProductIds.add(rule.productId);
                    selectedItems.push({
                        productId: prod.id,
                        name: prod.name,
                        category: prod.category,
                        imageUrl: prod.imageUrl,
                        dailyRate: prod.dailyRate || prod.price,
                        securityDeposit: prod.securityDeposit || 0,
                        quantity: rule.qty,
                        selectionReason: rule.reason,
                        isAiSuggested: true
                    });
                }
            }
        }

        if (selectedItems.length === 0) {
            const fallbackIds = ['1', '2', 'APP-01'];
            for (const fId of fallbackIds) {
                const prod = allProducts.find(p => p.id === fId);
                if (prod) {
                    selectedItems.push({
                        productId: prod.id,
                        name: prod.name,
                        category: prod.category,
                        imageUrl: prod.imageUrl,
                        dailyRate: prod.dailyRate || prod.price,
                        securityDeposit: prod.securityDeposit || 0,
                        quantity: 1,
                        selectionReason: 'Recommended versatile luxury asset based on platform demand.',
                        isAiSuggested: true
                    });
                }
            }
        }

        return recalculateBasket(selectedItems, parsed.days, parsed.budget);
    }

    function recalculateBasket(items, durationDays, budgetTarget) {
        const days = Math.max(1, Number(durationDays) || 1);
        const budget = Number(budgetTarget) || 0;
        const discountTier = RentFlowCatalog ? RentFlowCatalog.getDurationDiscount(days) : { discountPercent: 0, label: 'Standard' };

        let totalBaseRent = 0;
        let totalSecurityDeposit = 0;

        const evaluatedItems = items.map(item => {
            const qty = Math.max(1, Number(item.quantity) || 1);
            const daily = Number(item.dailyRate) || 0;
            const deposit = Number(item.securityDeposit) || 0;

            const baseItemRent = daily * days * qty;
            const itemDiscount = Math.round(baseItemRent * (discountTier.discountPercent / 100));
            const netItemRent = baseItemRent - itemDiscount;
            const itemDeposit = deposit * qty;

            totalBaseRent += netItemRent;
            totalSecurityDeposit += itemDeposit;

            return {
                ...item,
                quantity: qty,
                baseItemRent,
                itemDiscount,
                netItemRent,
                itemDeposit,
                lineTotal: netItemRent + itemDeposit
            };
        });

        const estimatedTotal = totalBaseRent + totalSecurityDeposit;
        const rentalOnlyCost = totalBaseRent;
        const isOverBudget = budget > 0 && rentalOnlyCost > budget;
        const budgetVariance = rentalOnlyCost - budget;

        const suggestedAlternatives = [];
        if (isOverBudget) {
            evaluatedItems.forEach(item => {
                if (item.netItemRent > budget * 0.4) {
                    suggestedAlternatives.push({
                        originalId: item.productId,
                        originalName: item.name,
                        message: `Item accounts for ₹${item.netItemRent.toLocaleString()} (${Math.round((item.netItemRent / rentalOnlyCost) * 100)}% of rental cost). Consider lowering quantity to 1 or replacing with compact alternative.`
                    });
                }
            });
        }

        return {
            items: evaluatedItems,
            durationDays: days,
            budget,
            discountTier,
            totalBaseRent,
            totalSecurityDeposit,
            rentalOnlyCost,
            estimatedTotal,
            isOverBudget,
            budgetVariance,
            suggestedAlternatives
        };
    }

    return {
        presets: PRESETS,
        parseRequirement,
        generateBasket,
        recalculateBasket
    };
}));
