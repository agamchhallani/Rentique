(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define([], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.RentiqueCatalogStorage = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const CART_STORAGE_KEY = 'rentique_unified_cart';

    function getCart() {
        try {
            const raw = localStorage.getItem(CART_STORAGE_KEY) || localStorage.getItem('rentflow_unified_cart');
            return raw ? JSON.parse(raw) : [];
        } catch (e) {
            console.warn('Could not read cart from localStorage', e);
            return [];
        }
    }

    function saveCart(cart) {
        try {
            localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
            localStorage.setItem('rentflow_unified_cart', JSON.stringify(cart));
            window.dispatchEvent(new CustomEvent('rentique:cart-updated', { detail: { cart } }));
            window.dispatchEvent(new CustomEvent('rentflow:cart-updated', { detail: { cart } }));
        } catch (e) {
            console.warn('Could not save cart to localStorage', e);
        }
    }

    function addToCart(item) {
        const cart = getCart();
        const existingIdx = cart.findIndex(c => c.productId === item.productId);
        if (existingIdx >= 0) {
            cart[existingIdx].quantity = (cart[existingIdx].quantity || 1) + (item.quantity || 1);
        } else {
            cart.push({
                productId: item.productId,
                name: item.name,
                price: item.price || item.dailyRate,
                dailyRate: item.dailyRate || item.price,
                securityDeposit: item.securityDeposit || 0,
                deliveryFee: item.deliveryFee || 0,
                quantity: item.quantity || 1,
                startDate: item.startDate || null,
                endDate: item.endDate || null,
                durationDays: item.durationDays || 3,
                imageUrl: item.imageUrl || '',
                isAiSuggested: !!item.isAiSuggested,
                selectionReason: item.selectionReason || ''
            });
        }
        saveCart(cart);
        return cart;
    }

    function removeFromCart(productId) {
        const cart = getCart().filter(c => c.productId !== productId);
        saveCart(cart);
        return cart;
    }

    function updateCartQuantity(productId, quantity) {
        const cart = getCart();
        const item = cart.find(c => c.productId === productId);
        if (item) {
            if (quantity <= 0) {
                return removeFromCart(productId);
            }
            item.quantity = quantity;
            saveCart(cart);
        }
        return cart;
    }

    function clearCart() {
        saveCart([]);
    }

    const WISHLIST_KEY = 'rentique_wishlist';

    function getWishlist() {
        try {
            const raw = localStorage.getItem(WISHLIST_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch (e) {
            return [];
        }
    }

    function toggleWishlist(productId) {
        let list = getWishlist();
        const strId = String(productId);
        const idx = list.indexOf(strId);
        if (idx >= 0) {
            list.splice(idx, 1);
        } else {
            list.push(strId);
        }
        localStorage.setItem(WISHLIST_KEY, JSON.stringify(list));
        window.dispatchEvent(new CustomEvent('rentique:wishlist-updated', { detail: { wishlist: list } }));
        return list;
    }

    function isInWishlist(productId) {
        return getWishlist().includes(String(productId));
    }

    const REMINDERS_KEY = 'rentique_reminders';

    function getReminders() {
        try {
            const raw = localStorage.getItem(REMINDERS_KEY);
            return raw ? JSON.parse(raw) : [
                {
                    id: 'rem-1',
                    occasionName: 'Rohan & Ananya Wedding',
                    eventDate: '2026-11-20',
                    location: 'Pune',
                    guests: 250,
                    budget: 85000,
                    leadDays: 7,
                    notes: 'Mandap truss, Bose line array, Kundan choker and guest seating.',
                    status: 'active'
                },
                {
                    id: 'rem-2',
                    occasionName: 'College Farewell Gala',
                    eventDate: '2026-12-05',
                    location: 'Mumbai',
                    guests: 180,
                    budget: 35000,
                    leadDays: 3,
                    notes: 'Black tuxedos, 4K camera rig, 360 photo booth & red carpet.',
                    status: 'active'
                }
            ];
        } catch (e) {
            return [];
        }
    }

    function saveReminders(reminders) {
        localStorage.setItem(REMINDERS_KEY, JSON.stringify(reminders));
        window.dispatchEvent(new CustomEvent('rentique:reminders-updated', { detail: { reminders } }));
    }

    function addReminder(reminder) {
        const list = getReminders();
        const newRem = {
            id: 'rem_' + Date.now(),
            occasionName: reminder.occasionName || 'Upcoming Event',
            eventDate: reminder.eventDate,
            location: reminder.location || 'All Locations',
            guests: Number(reminder.guests) || 50,
            budget: Number(reminder.budget) || 15000,
            leadDays: Number(reminder.leadDays) || 3,
            notes: reminder.notes || '',
            status: 'active',
            createdAt: new Date().toISOString()
        };
        list.push(newRem);
        saveReminders(list);
        return newRem;
    }

    function deleteReminder(id) {
        const list = getReminders().filter(r => r.id !== id);
        saveReminders(list);
        return list;
    }

    const CHECKLISTS_KEY = 'rentique_checklists';

    function getChecklistTemplate(occasionId) {
        const defaults = [
            { category: 'Audio & Acoustics', title: 'High-output Sound Array & Wireless Mics', status: 'needed', suggestedProduct: 'EVT-02' },
            { category: 'Staging & Ambience', title: 'Carpet & Stage Lighting Setup', status: 'needed', suggestedProduct: 'EVT-01' },
            { category: 'Visuals & Memories', title: 'Professional 4K Video Camera or Photo Booth', status: 'needed', suggestedProduct: '1' },
            { category: 'Hospitality & Dining', title: 'Buffet Warmers & Chafing Dish Set', status: 'already', suggestedProduct: 'KTCH-01' },
            { category: 'Wardrobe & Styling', title: 'Occasion Designer Attire & Accessories', status: 'needed', suggestedProduct: 'CLTH-01' }
        ];
        return defaults;
    }

    function getChecklist(occasionId) {
        try {
            const raw = localStorage.getItem(CHECKLISTS_KEY);
            const all = raw ? JSON.parse(raw) : {};
            return all[occasionId] || getChecklistTemplate(occasionId);
        } catch (e) {
            return getChecklistTemplate(occasionId);
        }
    }

    function saveChecklist(occasionId, items) {
        try {
            const raw = localStorage.getItem(CHECKLISTS_KEY);
            const all = raw ? JSON.parse(raw) : {};
            all[occasionId] = items;
            localStorage.setItem(CHECKLISTS_KEY, JSON.stringify(all));
        } catch (e) {
            console.warn('Could not save checklist', e);
        }
    }

    const GROUP_PLANS_KEY = 'rentique_group_plans';

    function getGroupPlans() {
        try {
            const raw = localStorage.getItem(GROUP_PLANS_KEY);
            return raw ? JSON.parse(raw) : [
                {
                    id: 'grp-demo-01',
                    eventName: 'Engineering Batch 2026 Farewell',
                    organizerName: 'Aarav Mehta',
                    eventDate: '2026-11-28',
                    location: 'Mumbai',
                    budget: 25000,
                    members: ['Aarav (Organizer)', 'Pooja', 'Rohan', 'Tanvi', 'Kabir'],
                    suggestions: [
                        { id: 'sug-1', productId: 'PRTY-01', name: '360 Spin Video Booth', price: 4800, votes: 4, suggestedBy: 'Tanvi' },
                        { id: 'sug-2', productId: 'EVT-02', name: 'Bose L1 Pro32 Sound Array', price: 4200, votes: 5, suggestedBy: 'Rohan' },
                        { id: 'sug-3', productId: '1', name: 'Sony FX3 Cinema Rig', price: 3500, votes: 3, suggestedBy: 'Kabir' }
                    ],
                    status: 'voting'
                }
            ];
        } catch (e) {
            return [];
        }
    }

    function saveGroupPlans(plans) {
        localStorage.setItem(GROUP_PLANS_KEY, JSON.stringify(plans));
        window.dispatchEvent(new CustomEvent('rentique:group-plans-updated', { detail: { plans } }));
    }

    function getGroupPlanById(id) {
        return getGroupPlans().find(p => p.id === id) || null;
    }

    function createGroupPlan(plan) {
        const list = getGroupPlans();
        const newPlan = {
            id: 'grp_' + Date.now().toString(36),
            eventName: plan.eventName || 'Shared Event Plan',
            organizerName: plan.organizerName || 'Host',
            eventDate: plan.eventDate || '',
            location: plan.location || 'Mumbai',
            budget: Number(plan.budget) || 20000,
            members: [plan.organizerName || 'Host'],
            suggestions: [],
            status: 'planning',
            createdAt: new Date().toISOString()
        };
        list.push(newPlan);
        saveGroupPlans(list);
        return newPlan;
    }

    function voteGroupSuggestion(planId, suggestionId) {
        const list = getGroupPlans();
        const plan = list.find(p => p.id === planId);
        if (plan) {
            const sug = (plan.suggestions || []).find(s => s.id === suggestionId);
            if (sug) {
                sug.votes = (sug.votes || 0) + 1;
                saveGroupPlans(list);
                return sug;
            }
        }
        return null;
    }

    const DEMAND_REQUESTS_KEY = 'rentique_demand_requests';

    function getDemandRequests() {
        try {
            const raw = localStorage.getItem(DEMAND_REQUESTS_KEY);
            return raw ? JSON.parse(raw) : [
                { id: 'dmd-1', query: 'DJI Inspire 3 Drone Kit', category: 'Electronics', city: 'Solapur', occasion: 'Pre-Wedding Shoot', requestCount: 14, dateRequested: '2026-10-20' },
                { id: 'dmd-2', query: 'Maharashtrian Paithani Peacock Saree', category: 'Occasion-Based Clothing', city: 'Pune', occasion: 'Wedding', requestCount: 28, dateRequested: '2026-10-18' },
                { id: 'dmd-3', query: 'Commercial Slush / Snow Machine', category: 'Party Items', city: 'Mumbai', occasion: 'Birthday Party', requestCount: 9, dateRequested: '2026-10-19' }
            ];
        } catch (e) {
            return [];
        }
    }

    function saveDemandRequest(req) {
        const list = getDemandRequests();
        const existing = list.find(r => r.query.toLowerCase() === req.query.toLowerCase() && r.city.toLowerCase() === (req.city || '').toLowerCase());
        if (existing) {
            existing.requestCount += 1;
        } else {
            const now = new Date();
            const pad2 = (n) => String(n).padStart(2, '0');
            list.unshift({
                id: 'dmd_' + Date.now(),
                query: req.query,
                category: req.category || 'General',
                city: req.city || 'All Cities',
                occasion: req.occasion || 'General Celebration',
                requestCount: 1,
                dateRequested: `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
            });
        }
        localStorage.setItem(DEMAND_REQUESTS_KEY, JSON.stringify(list));
        return list;
    }

    return {
        getCart,
        saveCart,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        getWishlist,
        toggleWishlist,
        isInWishlist,
        getReminders,
        saveReminders,
        addReminder,
        deleteReminder,
        getChecklistTemplate,
        getChecklist,
        saveChecklist,
        getGroupPlans,
        saveGroupPlans,
        getGroupPlanById,
        createGroupPlan,
        voteGroupSuggestion,
        getDemandRequests,
        saveDemandRequest
    };
}));
