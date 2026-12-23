(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define([], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.RentiqueCatalogData = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const CATEGORIES = [
        {
            id: 'furniture',
            name: 'Furniture',
            icon: '🛋️',
            description: 'Beds, study tables, dining tables, sofas, recliners, ergonomic chairs, wardrobes & swings',
            subcategories: ['Beds', 'Study & Computer Tables', 'Dining Tables', 'Sofas & Recliners', 'Bean Bags', 'Office & Gaming Chairs', 'Wardrobes & Cupboards', 'Bookshelves', 'TV Units', 'Dressing Tables', 'Folding Tables & Diwans', 'Swings & Jhulas']
        },
        {
            id: 'home-appliances',
            name: 'Home Appliances',
            icon: '❄️',
            description: 'Refrigerators, washing machines, ACs, air fryers, water purifiers, microwaves & inverters',
            subcategories: ['Refrigerators & Mini Fridges', 'Washing Machines', 'Air Conditioners & Coolers', 'Fans & Room Heaters', 'Water Purifiers & Geysers', 'Microwaves & Air Fryers', 'Induction Cooktops', 'Mixer Grinders & Kettles', 'Vacuum Cleaners', 'Air Purifiers', 'Inverters & UPS']
        },
        {
            id: 'event-wedding',
            name: 'Event & Wedding Items',
            icon: '🎉',
            description: 'Tents, mandaps, stage setups, sound systems, DJ sets, LED screens, backdrops & catering utensils',
            subcategories: ['Tents, Pandals & Mandaps', 'Stage Setups & Sofas', 'Carpets & Red Carpets', 'Sound Systems & DJ Sets', 'Microphones & Speakers', 'LED & Fairy Lights', 'Generators & LED Screens', 'Projectors', 'Backdrops & Flower Stands', 'Catering Utensils & Buffet Warmers', 'Pooja Items & Aarti Thalis']
        },
        {
            id: 'bikes-scooters-cycles',
            name: 'Bikes, Scooters & Cycles',
            icon: '🚴',
            description: 'Geared bikes, electric scooters, e-bikes, mountain bicycles, cars, tempos & riding gear',
            subcategories: ['Geared Bikes & Scooters', 'Electric Scooters & E-Bikes', 'Adult & Mountain Bicycles', 'Children Bicycles', 'Cars & Tempo Vehicles', 'Helmets & Riding Jackets', 'Gloves & Luggage Racks']
        },
        {
            id: 'electronics',
            name: 'Electronics',
            icon: '⚡',
            description: 'Laptops, tablets, 4K cameras, lenses, gaming consoles, VR headsets, monitors & podcast mics',
            subcategories: ['Laptops & Desktops', 'Monitors & Tablets', 'Smartphones & Smartwatches', 'Cameras, Lenses & Tripods', 'Gaming Consoles & VR Headsets', 'Bluetooth Speakers & Soundbars', 'Televisions & Projectors', 'Podcast Microphones & Ring Lights', 'Power Banks & Hard Drives', 'E-readers & Extension Boards']
        },
        {
            id: 'party-items',
            name: 'Party Items',
            icon: '🎈',
            description: 'Costumes, props, balloon arch kits, birthday decor, photo booths, karaoke sets & disco lights',
            subcategories: ['Costumes & Masks', 'Photo Booths & Selfie Frames', 'Balloons & Arch Kits', 'Birthday Decor Sets', 'Karaoke Sets & Party Speakers', 'Disco Lights & Confetti Machines', 'Board Games, Carrom & Chess', 'Badminton & Cricket Kits', 'Bouncy Castles', 'Themed Party Kits']
        },
        {
            id: 'home-garden',
            name: 'Home & Garden Equipment',
            icon: '🌱',
            description: 'Planters, garden tools, vertical garden stands, shade nets, compost bins & lawn mowers',
            subcategories: ['Pots, Planters & Grow Bags', 'Vertical Garden Stands', 'Gardening Tools & Shears', 'Watering Cans, Sprayers & Drip Kits', 'Compost Bins & Moisture Meters', 'Shade Nets & Grow Lights', 'Garden Benches & Swings', 'Solar Garden Lights', 'Lawn Mowers, Trimmers & Leaf Blowers']
        },
        {
            id: 'books-study',
            name: 'Books & Study Material',
            icon: '📚',
            description: 'Textbooks, UPSC/GATE/NEET guides, college books, novels, scientific calculators & study tools',
            subcategories: ['UPSC, GATE, JEE & NEET Books', 'College & University Textbooks', 'Reference Books & Notes', 'Novels, Comics & Manga', 'Scientific Calculators & Drawing Tools', 'Lab Manuals, Aprons & Stethoscopes', 'Study Lamps & Reading Stands']
        },
        {
            id: 'travel-essentials',
            name: 'Travel Essentials',
            icon: '🧳',
            description: 'Suitcases, rucksacks, camping tents, trekking gear, sleeping bags, winter wear & GPS devices',
            subcategories: ['Suitcases & Trolley Bags', 'Backpacks & Rucksacks', 'Camping Tents & Sleeping Bags', 'Trekking Shoes & Poles', 'Camping Stoves & Cookware', 'Thermal & Winter Wear', 'Action Cameras, Tripods & Gimbals', 'Portable Wi-Fi, GPS & Solar Chargers', 'Car Roof Carriers & Jump-Start Cables', 'Baby Strollers & Travel Cots']
        },
        {
            id: 'musical-instruments',
            name: 'Musical Instruments',
            icon: '🎸',
            description: 'Acoustic/electric guitars, keyboards, harmoniums, tablas, drums, flutes, violins & DJ controllers',
            subcategories: ['Acoustic & Electric Guitars', 'Keyboards & Digital Pianos', 'Harmoniums, Tablas & Dholaks', 'Drum Sets & Cajons', 'Flutes & Violins', 'Sitars, Mandolins & Saxophones', 'Microphones & Audio Interfaces', 'DJ Controllers & Guitar Pedals', 'Amplifiers & Monitor Speakers']
        },
        {
            id: 'beauty-styling',
            name: 'Beauty & Personal Styling',
            icon: '💄',
            description: 'Illuminated mirrors, hair straighteners, curlers, face steamers, bridal vanity boxes & ring lights',
            subcategories: ['Illuminated Makeup Mirrors', 'Hair Straighteners, Dryers & Curlers', 'Face Steamers & Facial Massagers', 'Bridal Makeup Vanity Boxes', 'Hair Extensions & Styling Tools', 'Nail-Art Kits & Airbrush Machines', 'Makeup Ring Lights']
        },
        {
            id: 'jewellery-accessories',
            name: 'Jewellery & Accessories',
            icon: '💎',
            description: 'Bridal sets, chokers, kundan, polki, rani haar, jhumkas, maang tikkas, kadas & silver jewellery',
            subcategories: ['Bridal Sets & Chokers', 'Kundan & Polki Sets', 'Rani Haar & Temple Jewellery', 'Jhumkas, Chandbalis & Studs', 'Maang Tikkas & Matha Pattis', 'Bangles, Kadas & Bracelets', 'Nose Rings & Naths', 'Kamarbandhs & Anklets', 'Men Chains, Kadas, Kalgi & Safa Pins']
        },
        {
            id: 'decoration-aesthetic',
            name: 'Decoration & Aesthetic',
            icon: '✨',
            description: 'Neon signs, aesthetic mirrors, tapestries, fairy lights, rugs, floor lamps, vases & festival decor',
            subcategories: ['Neon Signs & Aesthetic Mirrors', 'Fairy Lights & String Lights', 'Wall Tapestries & Macrame', 'Rugs, Carpets & Cushions', 'Floor & Table Lamps', 'Indoor Plants & Artificial Florals', 'Candles & Designer Stands', 'Torans, Diyas & Festival Decor', 'Photo Wall & Room Makeover Kits']
        },
        {
            id: 'occasion-clothing',
            name: 'Occasion-Based Clothing',
            icon: '👗',
            description: 'Bridal lehengas, sherwanis, designer silk sarees, tuxedos, blazer sets & photoshoot couture',
            subcategories: ['Bridal & Wedding Lehengas', 'Designer & Silk Sarees', 'Groom Sherwanis & Indo-Western Sets', 'Tuxedos, Suits & Blazers', 'Haldi & Mehendi Outfits', 'Sangeet Outfits & Shararas', 'Kurtas, Nehru Jackets & Safas', 'Cocktail Dresses & Gowns', 'Costumes, Dance Wear & Children Fancy Dress', 'Traditional Footwear, Mojaris & Accessories']
        },
        {
            id: 'kitchen-household',
            name: 'Kitchen & Household Equipment',
            icon: '🍳',
            description: 'Cookware sets, pressure cookers, large serving vessels, dining sets, dispensers & cleaning tools',
            subcategories: ['Cookware Sets & Frypans', 'Pressure Cookers & Handis', 'Large Cooking Vessels & Cauldron Pots', 'Serving Equipment & Chafing Dishes', 'Dining Sets & Glassware', 'Beverage Dispensers', 'Cleaning Machines & Vacuum Tools', 'Household Ladders & Tool Kits']
        },
        {
            id: 'others',
            name: 'Others',
            icon: '⚡',
            description: 'Fitness treadmills, dumbbells, wheelchairs, oxygen concentrators, pet carriers & power tools',
            subcategories: ['Fitness Treadmills & Dumbbells', 'Yoga Mats & Gym Rigs', 'Wheelchairs, Walkers & Medical Monitors', 'Oxygen Concentrators', 'Pet Carriers & Travel Crates', 'Power Drills, Grinders & Saws', 'Art Supplies & Easels', 'Baby Products & Custom Listings']
        }
    ];

    const OCCASIONS = [
        {
            id: 'birthday-party',
            name: 'Birthday Party',
            icon: '🎂',
            description: 'High-output party speakers, balloon arch kits, disco lighting, photo booths, extra seating & food warmers.',
            recommendedCategories: ['Party Items', 'Event & Wedding Items', 'Electronics', 'Decoration & Aesthetic', 'Kitchen & Household Equipment']
        },
        {
            id: 'anniversary',
            name: 'Anniversary',
            icon: '🥂',
            description: 'Fine diamond jewellery, designer evening wear, romantic ambient lighting, soundbars & luxury glamping getaways.',
            recommendedCategories: ['Occasion-Based Clothing', 'Jewellery & Accessories', 'Decoration & Aesthetic', 'Electronics', 'Travel Essentials']
        },
        {
            id: 'engagement',
            name: 'Engagement',
            icon: '💍',
            description: 'Heritage Kundan choker sets, silk sherwanis, designer lehengas, floral backdrops, velvet stage sofas & 4K cameras.',
            recommendedCategories: ['Jewellery & Accessories', 'Occasion-Based Clothing', 'Event & Wedding Items', 'Electronics', 'Decoration & Aesthetic']
        },
        {
            id: 'wedding',
            name: 'Wedding',
            icon: '💒',
            description: 'Royal bridal lehengas, groom sherwanis, temple jewellery, mandap stage trussing, line arrays & large catering warmers.',
            recommendedCategories: ['Occasion-Based Clothing', 'Jewellery & Accessories', 'Event & Wedding Items', 'Decoration & Aesthetic', 'Electronics', 'Kitchen & Household Equipment']
        },
        {
            id: 'haldi',
            name: 'Haldi',
            icon: '🌼',
            description: 'Marigold floral backdrops, carved brass urlis, lightweight yellow ethnic wear, floral jewellery & acoustic speakers.',
            recommendedCategories: ['Occasion-Based Clothing', 'Jewellery & Accessories', 'Decoration & Aesthetic', 'Event & Wedding Items']
        },
        {
            id: 'mehendi',
            name: 'Mehendi',
            icon: '🌿',
            description: 'Vibrant marigold decor, low seating diwans, designer shararas, illuminated vanity stations & festive playlist sound systems.',
            recommendedCategories: ['Occasion-Based Clothing', 'Decoration & Aesthetic', 'Furniture', 'Beauty & Personal Styling', 'Electronics']
        },
        {
            id: 'sangeet',
            name: 'Sangeet',
            icon: '🎶',
            description: 'DJ sound towers, wireless handheld mics, moving head beam lights, Indo-western dance attire & confetti cannons.',
            recommendedCategories: ['Event & Wedding Items', 'Musical Instruments', 'Electronics', 'Occasion-Based Clothing', 'Party Items']
        },
        {
            id: 'baby-shower',
            name: 'Baby Shower',
            icon: '🍼',
            description: 'Pastel balloon backdrops, aesthetic accent armchairs, fairy lighting, selfie frames & cake presentation stands.',
            recommendedCategories: ['Party Items', 'Decoration & Aesthetic', 'Furniture', 'Electronics']
        },
        {
            id: 'college-party',
            name: 'College Party',
            icon: '🎉',
            description: 'High-output party speakers, strobe lights, projection screens, board games, carrom & beverage coolers.',
            recommendedCategories: ['Party Items', 'Electronics', 'Musical Instruments', 'Home Appliances']
        },
        {
            id: 'college-farewell',
            name: 'College Farewell',
            icon: '🎓',
            description: 'Classic black tuxedos, designer farewell sarees, cinema cameras, red carpets, stage podiums & instant polaroid printers.',
            recommendedCategories: ['Occasion-Based Clothing', 'Electronics', 'Event & Wedding Items', 'Jewellery & Accessories']
        },
        {
            id: 'photoshoot',
            name: 'Photoshoot',
            icon: '📸',
            description: 'Full-frame cinema cameras, master prime lenses, continuous LED studio lights, softboxes & haute couture gowns.',
            recommendedCategories: ['Electronics', 'Beauty & Personal Styling', 'Occasion-Based Clothing', 'Jewellery & Accessories']
        },
        {
            id: 'pre-wedding-shoot',
            name: 'Pre-Wedding Shoot',
            icon: '✨',
            description: 'Professional 4K drones, cinema rigs, romantic couture, luxury glamping tents, scenic props & portable styling kits.',
            recommendedCategories: ['Electronics', 'Occasion-Based Clothing', 'Travel Essentials', 'Beauty & Personal Styling', 'Jewellery & Accessories']
        },
        {
            id: 'housewarming',
            name: 'Housewarming',
            icon: '🏡',
            description: 'Brass pooja sets, traditional torans, extra banquet seating, buffet warmers, sound systems & aesthetic floor lamps.',
            recommendedCategories: ['Event & Wedding Items', 'Furniture', 'Decoration & Aesthetic', 'Kitchen & Household Equipment', 'Electronics']
        },
        {
            id: 'festivals',
            name: 'Festivals',
            icon: '🪔',
            description: 'Diwali fairy lights, festive mandaps, Navratri chaniya cholis, dholaks, pooja thalis & authentic traditional attire.',
            recommendedCategories: ['Occasion-Based Clothing', 'Decoration & Aesthetic', 'Musical Instruments', 'Event & Wedding Items', 'Kitchen & Household Equipment']
        },
        {
            id: 'special-celebrations',
            name: 'Special Celebrations',
            icon: '🌟',
            description: 'Champagne towers, luxury glamping canvas yurts, outdoor patio heaters, barbecue grills & party staging.',
            recommendedCategories: ['Travel Essentials', 'Party Items', 'Home & Garden Equipment', 'Event & Wedding Items', 'Kitchen & Household Equipment']
        }
    ];

    const PRODUCTS = [

        {
            id: '1',
            sku: 'CAM-FX3-001',
            name: 'Pro Cinema Camera Rig (Sony FX3)',
            category: 'Electronics',
            categoryId: 'electronics',
            subcategory: 'Cameras, Lenses & Tripods',
            occasions: ['Wedding', 'Photoshoot', 'Pre-Wedding Shoot', 'College Farewell', 'Special Celebrations'],
            condition: 'Like new',
            city: 'Mumbai',
            location: 'Bandra West, Mumbai',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 250,
            owner: { name: 'Apex Cine Depot', verified: true, rating: 4.9, reviewCount: 68, type: 'business' },
            price: 3500,
            hourlyRate: 500,
            dailyRate: 3500,
            weeklyRate: 18000,
            monthlyRate: 65000,
            securityDeposit: 5000,
            stockCount: 5,
            availableUnits: 4,
            stock: 4,
            maintenanceBufferHours: 4,
            lateFeeFormula: '15% of daily rate per day (₹525/day)',
            imageUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
            gallery: [
                'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
                'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=800&q=80'
            ],
            description: 'Full-frame cinema line with 24-70mm f/2.8 GM lens, dual XLR audio handle, Tilta cage, and 4 V-mount batteries. Calibrated for 4K 120fps recording with active cooling.',
            specifications: [
                { label: 'Sensor', value: '12.1MP Full-Frame Exmor R CMOS' },
                { label: 'Video Quality', value: '4K DCI up to 120fps (10-bit 4:2:2)' },
                { label: 'Dynamic Range', value: '15+ Stops with S-Log3 / S-Cinetone' },
                { label: 'Audio Interface', value: 'Dual XLR / TRS combo audio handle' },
                { label: 'Buffer Window', value: '4 Hours Mandatory Turnaround' }
            ],
            accessories: [
                { id: 'acc-1', name: 'Sony FE 70-200mm f/2.8 GM OSS II Telephoto Lens', category: 'Lenses', dailyPrice: 950, icon: '🔭' },
                { id: 'acc-2', name: 'Manfrotto Nitrotech Fluid Video Head & Carbon Tripod', category: 'Support', dailyPrice: 450, icon: '📐' },
                { id: 'acc-3', name: 'Atomos Ninja V+ 8K HDR Monitor-Recorder Kit (1TB SSD)', category: 'Monitors', dailyPrice: 650, icon: '🖥️' }
            ],
            tags: ['camera', 'sony', 'cinema', '4k', 'video', 'fx3', 'filmmaking']
        },

        {
            id: '2',
            sku: 'GLP-YRT-002',
            name: 'Luxury 4-Person Glamping Canvas Yurt',
            category: 'Travel Essentials',
            categoryId: 'travel-essentials',
            subcategory: 'Camping Tents & Sleeping Bags',
            occasions: ['Anniversary', 'Pre-Wedding Shoot', 'Special Celebrations'],
            condition: 'New',
            city: 'Pune',
            location: 'Koregaon Park, Pune',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 300,
            owner: { name: 'Terra Glamp Escapes', verified: true, rating: 5.0, reviewCount: 42, type: 'business' },
            price: 4800,
            hourlyRate: 400,
            dailyRate: 4800,
            weeklyRate: 25000,
            monthlyRate: 85000,
            securityDeposit: 3000,
            stockCount: 8,
            availableUnits: 7,
            stock: 7,
            maintenanceBufferHours: 6,
            lateFeeFormula: '₹800/day late fee',
            imageUrl: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80',
            gallery: [
                'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80',
                'https://images.unsplash.com/photo-1478131143081-80f7f84ca84d?auto=format&fit=crop&w=800&q=80'
            ],
            description: 'Double-walled weatherproof treated canvas yurt with heated memory-foam mattress support, stargazing canopy window, and stove flue jack. Built for 4-season alpine and forest luxury escapes.',
            specifications: [
                { label: 'Diameter', value: '4.0 Meters (13.1 ft) Round' },
                { label: 'Capacity', value: '4 Adults with Expedition Gear' },
                { label: 'Material', value: '320 GSM Breathable Ripstop Cotton' },
                { label: 'Weather Rating', value: '100% Waterproof (5000mm Hydrostatic)' }
            ],
            accessories: [
                { id: 'acc-4', name: 'Cast-Iron Camp Wood Stove with Flue Chimney', category: 'Heating', dailyPrice: 550, icon: '🔥' },
                { id: 'acc-5', name: 'Rechargeable Solar Ambient Fairy String Lighting Pack', category: 'Lighting', dailyPrice: 200, icon: '💡' }
            ],
            tags: ['glamping', 'tent', 'outdoor', 'yurt', 'camping', 'luxury']
        },

        {
            id: 'FURN-01',
            sku: 'FUR-SOF-003',
            name: 'Chesterfield Tufted Top-Grain Leather 3-Seater Sofa',
            category: 'Furniture',
            categoryId: 'furniture',
            subcategory: 'Sofas & Recliners',
            occasions: ['Housewarming', 'Anniversary', 'Photoshoot', 'Special Celebrations'],
            condition: 'Like new',
            city: 'Mumbai',
            location: 'Juhu, Mumbai',
            deliveryOptions: ['Home Delivery'],
            deliveryFee: 500,
            owner: { name: 'Heritage Living Co.', verified: true, rating: 4.8, reviewCount: 31, type: 'business' },
            price: 1800,
            hourlyRate: 250,
            dailyRate: 1800,
            weeklyRate: 8500,
            monthlyRate: 28000,
            securityDeposit: 3000,
            stockCount: 4,
            availableUnits: 3,
            stock: 3,
            maintenanceBufferHours: 4,
            imageUrl: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=800&q=80'],
            description: 'Deep button-tufted cognac leather Chesterfield sofa with solid mahogany turned legs and high-density foam cushioning. Elegant centerpiece for luxury events, executive lounges, and photo productions.',
            specifications: [
                { label: 'Dimensions', value: '88" W x 38" D x 32" H' },
                { label: 'Upholstery', value: 'Italian Full-Grain Aniline Leather' }
            ],
            accessories: [{ id: 'acc-f1', name: 'Matching Leather Ottoman Stool', category: 'Furniture', dailyPrice: 350, icon: '🛋️' }],
            tags: ['sofa', 'furniture', 'chesterfield', 'leather', 'living', 'luxury']
        },

        {
            id: 'FURN-02',
            sku: 'FUR-JHU-004',
            name: 'Royal Carved Teakwood & Brass Jhula Swing with Silk Cushions',
            category: 'Furniture',
            categoryId: 'furniture',
            subcategory: 'Swings & Jhulas',
            occasions: ['Wedding', 'Haldi', 'Mehendi', 'Housewarming', 'Festivals'],
            condition: 'New',
            city: 'Solapur',
            location: 'Hotgi Road, Solapur',
            deliveryOptions: ['Home Delivery'],
            deliveryFee: 400,
            owner: { name: 'Solapur Royale Rentals', verified: true, rating: 4.9, reviewCount: 54, type: 'business' },
            price: 3200,
            hourlyRate: 450,
            dailyRate: 3200,
            weeklyRate: 15000,
            monthlyRate: 48000,
            securityDeposit: 5000,
            stockCount: 3,
            availableUnits: 2,
            stock: 2,
            maintenanceBufferHours: 5,
            imageUrl: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=800&q=80'],
            description: 'Hand-carved Sheesham & Teak wood traditional Indian jhula with polished brass peacock chains, velvet bolster pillows, and yellow silk seating. Essential for Haldi, Mehendi, and traditional ceremonies.',
            specifications: [
                { label: 'Load Capacity', value: 'Up to 300 kg (2-3 Adults)' },
                { label: 'Chains', value: 'Pure Cast Brass Peacock Carvings' }
            ],
            accessories: [{ id: 'acc-j1', name: 'Fresh Marigold Floral Garland Wrap Kit', category: 'Decor', dailyPrice: 400, icon: '🌼' }],
            tags: ['jhula', 'swing', 'wedding', 'haldi', 'mehendi', 'furniture', 'brass']
        },

        {
            id: 'APP-01',
            sku: 'APP-DYS-005',
            name: 'Dyson Purifier Hot+Cool Formaldehyde HP09 Air Purifier',
            category: 'Home Appliances',
            categoryId: 'home-appliances',
            subcategory: 'Air Purifiers',
            occasions: ['Housewarming', 'Birthday Party', 'Special Celebrations'],
            condition: 'Like new',
            city: 'Bengaluru',
            location: 'Indiranagar, Bengaluru',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 150,
            owner: { name: 'SmartHome Fleet Tech', verified: true, rating: 4.9, reviewCount: 77, type: 'business' },
            price: 850,
            hourlyRate: 120,
            dailyRate: 850,
            weeklyRate: 4200,
            monthlyRate: 14000,
            securityDeposit: 2500,
            stockCount: 6,
            availableUnits: 5,
            stock: 5,
            maintenanceBufferHours: 2,
            imageUrl: 'https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1585771724684-38269d6639fd?auto=format&fit=crop&w=800&q=80'],
            description: 'HEPA H13 sealed air purifier, heater, and cooling fan. Captures 99.95% of ultrafine particles, allergens, and smoke while regulating luxury venue climate silently.',
            specifications: [
                { label: 'Coverage', value: 'Up to 450 sq ft Room Size' },
                { label: 'Filtration', value: 'HEPA H13 + Catalytic Formaldehyde filter' }
            ],
            accessories: [],
            tags: ['air purifier', 'dyson', 'heater', 'appliances', 'clean air']
        },

        {
            id: 'EVT-01',
            sku: 'EVT-MAN-006',
            name: 'Waterproof Royal Mandap & Hexagonal Trussing Setup',
            category: 'Event & Wedding Items',
            categoryId: 'event-wedding',
            subcategory: 'Tents, Pandals & Mandaps',
            occasions: ['Wedding', 'Engagement', 'Festivals'],
            condition: 'Like new',
            city: 'Pune',
            location: 'Baner, Pune',
            deliveryOptions: ['Home Delivery'],
            deliveryFee: 1500,
            owner: { name: 'Shree Utsav Mandap Decorators', verified: true, rating: 4.9, reviewCount: 110, type: 'business' },
            price: 8500,
            hourlyRate: 1100,
            dailyRate: 8500,
            weeklyRate: 42000,
            monthlyRate: 135000,
            securityDeposit: 10000,
            stockCount: 4,
            availableUnits: 3,
            stock: 3,
            maintenanceBufferHours: 8,
            imageUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80'],
            description: '24ft x 24ft heavy-duty aircraft aluminum truss structure with fire-retardant ivory draping, crystal chandeliers, floral pillars, and sacred fire havan pit insulation.',
            specifications: [
                { label: 'Dimensions', value: '24ft x 24ft with 14ft height clearance' },
                { label: 'Certification', value: 'Wind-rated & Fire Retardant Fabric' }
            ],
            accessories: [
                { id: 'acc-e1', name: 'Carved Royal Wooden Mandap Stools Set (4 Units)', category: 'Furniture', dailyPrice: 800, icon: '🪑' }
            ],
            tags: ['mandap', 'wedding', 'event', 'tent', 'decor', 'marriage']
        },

        {
            id: 'EVT-02',
            sku: 'EVT-BOS-007',
            name: 'Bose L1 Pro32 Line Array Sound System with Sub2 Bass Module',
            category: 'Event & Wedding Items',
            categoryId: 'event-wedding',
            subcategory: 'Sound Systems & DJ Sets',
            occasions: ['Wedding', 'Sangeet', 'Birthday Party', 'College Party', 'College Farewell', 'Engagement'],
            condition: 'New',
            city: 'Mumbai',
            location: 'Andheri West, Mumbai',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 350,
            owner: { name: 'Acoustic Prodigy AV Fleet', verified: true, rating: 5.0, reviewCount: 92, type: 'business' },
            price: 4200,
            hourlyRate: 600,
            dailyRate: 4200,
            weeklyRate: 21000,
            monthlyRate: 68000,
            securityDeposit: 6000,
            stockCount: 4,
            availableUnits: 3,
            stock: 3,
            maintenanceBufferHours: 4,
            imageUrl: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=800&q=80'],
            description: '32 articulated neodymium drivers providing 180-degree horizontal coverage and deep bass down to 37 Hz. Powers crisp speech and dance music for audiences up to 350 guests.',
            specifications: [
                { label: 'Coverage', value: '180° Horizontal x 0° Vertical' },
                { label: 'Subwoofer', value: 'Bose Sub2 Powered Bass Module' },
                { label: 'Mixer', value: 'Built-in 3-channel mixer with Bluetooth' }
            ],
            accessories: [
                { id: 'acc-b1', name: 'Sennheiser EW-D Wireless Vocal Microphone Pair', category: 'Audio', dailyPrice: 650, icon: '🎤' }
            ],
            tags: ['sound', 'speaker', 'bose', 'audio', 'dj', 'wedding', 'sangeet', 'party']
        },

        {
            id: 'BIKE-01',
            sku: 'BIK-ENF-008',
            name: 'Royal Enfield Hunter 350 Retro Urban Cruiser',
            category: 'Bikes, Scooters & Cycles',
            categoryId: 'bikes-scooters-cycles',
            subcategory: 'Geared Bikes & Scooters',
            occasions: ['Special Celebrations', 'Photoshoot', 'Pre-Wedding Shoot'],
            condition: 'Like new',
            city: 'Pune',
            location: 'Viman Nagar, Pune',
            deliveryOptions: ['Self-Pickup'],
            deliveryFee: 0,
            owner: { name: 'MotoTouring Luxe Fleet', verified: true, rating: 4.9, reviewCount: 38, type: 'business' },
            price: 1200,
            hourlyRate: 180,
            dailyRate: 1200,
            weeklyRate: 6500,
            monthlyRate: 21000,
            securityDeposit: 3000,
            stockCount: 3,
            availableUnits: 2,
            stock: 2,
            maintenanceBufferHours: 3,
            imageUrl: 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=800&q=80'],
            description: '349cc single-cylinder J-series engine motorcycle in Dapper Grey. Includes dual-channel ABS, retro exhaust note, luggage rack, and sanitized DOT-certified helmets.',
            specifications: [
                { label: 'Engine', value: '349cc 4-Stroke Air-Oil Cooled' },
                { label: 'Safety', value: 'Dual-Channel ABS with Disc Brakes' }
            ],
            accessories: [{ id: 'acc-bk1', name: 'Rynox Storm Evo Motorcycle Riding Jacket & Gloves', category: 'Gear', dailyPrice: 250, icon: '🧥' }],
            tags: ['bike', 'royalenfield', 'cruiser', 'motorcycle', 'scooter', 'ride']
        },

        {
            id: 'PRTY-01',
            sku: 'PRT-360-009',
            name: 'Automatic 360-Degree Video Spin Booth with RGB Ring Light',
            category: 'Party Items',
            categoryId: 'party-items',
            subcategory: 'Photo Booths & Selfie Frames',
            occasions: ['Birthday Party', 'Wedding', 'College Farewell', 'Sangeet', 'College Party'],
            condition: 'New',
            city: 'Mumbai',
            location: 'Lower Parel, Mumbai',
            deliveryOptions: ['Home Delivery'],
            deliveryFee: 400,
            owner: { name: 'SpinMagic Studios', verified: true, rating: 5.0, reviewCount: 88, type: 'business' },
            price: 4800,
            hourlyRate: 700,
            dailyRate: 4800,
            weeklyRate: 24000,
            monthlyRate: 75000,
            securityDeposit: 5000,
            stockCount: 3,
            availableUnits: 2,
            stock: 2,
            maintenanceBufferHours: 4,
            imageUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=800&q=80'],
            description: '100cm motorized tempered glass revolving platform supporting 3-4 persons. Captures instant slow-motion videos with automatic AirDrop/QR download and custom overlay graphics.',
            specifications: [
                { label: 'Platform Size', value: '100cm Diameter (3-4 People capacity)' },
                { label: 'Camera Arm', value: 'Telescopic angle-adjustable motor arm' }
            ],
            accessories: [{ id: 'acc-pr1', name: 'VIP Gold Stanchion Posts & Red Velvet Ropes Set', category: 'Decor', dailyPrice: 600, icon: '✨' }],
            tags: ['photobooth', '360', 'party', 'video', 'birthday', 'sangeet', 'wedding']
        },

        {
            id: 'GRDN-01',
            sku: 'GDN-MOW-010',
            name: 'Husqvarna Automower 415X Smart Robotic Lawn Mower',
            category: 'Home & Garden Equipment',
            categoryId: 'home-garden',
            subcategory: 'Lawn Mowers, Trimmers & Leaf Blowers',
            occasions: ['Housewarming', 'Special Celebrations'],
            condition: 'Like new',
            city: 'Bengaluru',
            location: 'Whitefield, Bengaluru',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 200,
            owner: { name: 'Verdant Green Tech', verified: true, rating: 4.8, reviewCount: 19, type: 'business' },
            price: 950,
            hourlyRate: 150,
            dailyRate: 950,
            weeklyRate: 4600,
            monthlyRate: 15000,
            securityDeposit: 2500,
            stockCount: 3,
            availableUnits: 3,
            stock: 3,
            maintenanceBufferHours: 2,
            imageUrl: 'https://images.unsplash.com/photo-1592417817098-8f3d6910985b?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1592417817098-8f3d6910985b?auto=format&fit=crop&w=800&q=80'],
            description: 'GPS-assisted robotic mower designed for precision manicuring of estates up to 1500 sq meters. Features whisper-quiet operation and obstacle avoidance sensors.',
            specifications: [
                { label: 'Working Area', value: 'Up to 1,500 m² (0.37 acres)' },
                { label: 'Navigation', value: 'GPS-assisted Smart Navigation' }
            ],
            accessories: [],
            tags: ['garden', 'mower', 'lawn', 'tools', 'husqvarna', 'grass']
        },

        {
            id: 'BOOK-01',
            sku: 'BOK-UPS-011',
            name: 'Comprehensive UPSC Civil Services Complete Master Reference Library',
            category: 'Books & Study Material',
            categoryId: 'books-study',
            subcategory: 'UPSC, GATE, JEE & NEET Books',
            occasions: ['College Farewell', 'Special Celebrations'],
            condition: 'Like new',
            city: 'Delhi',
            location: 'Mukherjee Nagar, Delhi',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 100,
            owner: { name: 'Scholars Guild Books', verified: true, rating: 4.9, reviewCount: 145, type: 'business' },
            price: 250,
            hourlyRate: 50,
            dailyRate: 250,
            weeklyRate: 1200,
            monthlyRate: 3800,
            securityDeposit: 1000,
            stockCount: 10,
            availableUnits: 8,
            stock: 8,
            maintenanceBufferHours: 1,
            imageUrl: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=800&q=80'],
            description: 'Complete 24-volume master collection including Laxmikanth Polity, Ramesh Singh Economy, Spectrum Modern History, GC Leong Geography, and 10 years of solved question papers.',
            specifications: [
                { label: 'Volumes', value: '24 Paperback Standard Reference Editions' },
                { label: 'Condition', value: 'Spiral-Bound Notes & Unmarked Textbooks' }
            ],
            accessories: [],
            tags: ['upsc', 'books', 'study', 'ias', 'notes', 'education']
        },

        {
            id: 'MUS-01',
            sku: 'MUS-PIA-012',
            name: 'Yamaha Clavinova CLP-745 Weighted 88-Key Digital Grand Piano',
            category: 'Musical Instruments',
            categoryId: 'musical-instruments',
            subcategory: 'Keyboards & Digital Pianos',
            occasions: ['Wedding', 'Sangeet', 'Anniversary', 'Special Celebrations', 'Photoshoot'],
            condition: 'Like new',
            city: 'Mumbai',
            location: 'Colaba, Mumbai',
            deliveryOptions: ['Home Delivery'],
            deliveryFee: 600,
            owner: { name: 'Harmonics Symphony Rentals', verified: true, rating: 5.0, reviewCount: 46, type: 'business' },
            price: 2500,
            hourlyRate: 350,
            dailyRate: 2500,
            weeklyRate: 12500,
            monthlyRate: 42000,
            securityDeposit: 4500,
            stockCount: 3,
            availableUnits: 2,
            stock: 2,
            maintenanceBufferHours: 4,
            imageUrl: 'https://images.unsplash.com/photo-1520523839898-507121c172a7?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1520523839898-507121c172a7?auto=format&fit=crop&w=800&q=80'],
            description: 'GrandTouch-S wooden keyboard mechanism with binaural CFX and Bösendorfer Imperial concert grand acoustic samples. Finished in polished ebony for opulent gala and wedding performances.',
            specifications: [
                { label: 'Keyboard', value: '88 Wooden GrandTouch-S Keys with Escapement' },
                { label: 'Amplification', value: '50W + 50W x 2 Stereo Multi-Channel System' }
            ],
            accessories: [{ id: 'acc-m1', name: 'Height-Adjustable Tufted Velvet Piano Bench', category: 'Accessories', dailyPrice: 200, icon: '🪑' }],
            tags: ['piano', 'yamaha', 'musical', 'keyboard', 'wedding', 'sangeet']
        },

        {
            id: 'BTY-01',
            sku: 'BTY-DYS-013',
            name: 'Dyson Airwrap Multi-Styler Complete Long Special Edition',
            category: 'Beauty & Personal Styling',
            categoryId: 'beauty-styling',
            subcategory: 'Hair Straighteners, Dryers & Curlers',
            occasions: ['Wedding', 'Pre-Wedding Shoot', 'Sangeet', 'College Farewell', 'Engagement'],
            condition: 'New',
            city: 'Pune',
            location: 'Aundh, Pune',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 150,
            owner: { name: 'Luxe Vanity Stylists', verified: true, rating: 4.9, reviewCount: 63, type: 'business' },
            price: 850,
            hourlyRate: 140,
            dailyRate: 850,
            weeklyRate: 4200,
            monthlyRate: 14000,
            securityDeposit: 2500,
            stockCount: 5,
            availableUnits: 4,
            stock: 4,
            maintenanceBufferHours: 3,
            imageUrl: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=800&q=80'],
            description: 'Coanda airflow styling barrels without extreme heat damage. Includes 30mm/40mm long barrels, smoothing dryer, firm smoothing brush, and Prussian blue velvet storage presentation case.',
            specifications: [
                { label: 'Technology', value: 'V9 Digital Motor with Intelligent Heat Control' },
                { label: 'Sanitization', value: 'UV-C Sterilized & Sanitized between bookings' }
            ],
            accessories: [],
            tags: ['dyson', 'airwrap', 'hair', 'styling', 'beauty', 'bridal', 'wedding']
        },

        {
            id: 'JWL-01',
            sku: 'JWL-KND-014',
            name: 'Royal Heritage Kundan Polki Choker Set with Emerald Drops & Matha Patti',
            category: 'Jewellery & Accessories',
            categoryId: 'jewellery-accessories',
            subcategory: 'Kundan & Polki Sets',
            occasions: ['Wedding', 'Engagement', 'Sangeet', 'Reception'],
            condition: 'New',
            city: 'Solapur',
            location: 'Budhwar Peth, Solapur',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 200,
            owner: { name: 'Kundan Heritage Vault', verified: true, rating: 5.0, reviewCount: 94, type: 'business' },
            price: 3200,
            hourlyRate: 450,
            dailyRate: 3200,
            weeklyRate: 16000,
            monthlyRate: 52000,
            securityDeposit: 6000,
            stockCount: 3,
            availableUnits: 2,
            stock: 2,
            maintenanceBufferHours: 6,
            imageUrl: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=800&q=80'],
            description: '22K gold-plated handcrafted Jadau Kundan choker necklace adorned with Columbian emerald beads, accompanied by matching chandelier jhumkas, a maang tikka, and a bridal matha patti.',
            specifications: [
                { label: 'Craftsmanship', value: 'Authentic Jaipur Meenakari & Jadau Kundan' },
                { label: 'Set Contents', value: 'Choker, Long Haar, Jhumkas, Tikka & Matha Patti' }
            ],
            accessories: [{ id: 'acc-j2', name: 'Matching Kundan Haathphool & Adjustable Ring Pair', category: 'Jewellery', dailyPrice: 450, icon: '💍' }],
            tags: ['jewellery', 'kundan', 'polki', 'necklace', 'choker', 'wedding', 'bridal']
        },

        {
            id: 'DEC-01',
            sku: 'DEC-URL-015',
            name: 'Handcrafted Antique Brass Urli & Carved Floral Backdrop Fountain Kit',
            category: 'Decoration & Aesthetic',
            categoryId: 'decoration-aesthetic',
            subcategory: 'Torans, Diyas & Festival Decor',
            occasions: ['Haldi', 'Mehendi', 'Housewarming', 'Festivals', 'Wedding'],
            condition: 'Like new',
            city: 'Solapur',
            location: 'Railway Lines, Solapur',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 250,
            owner: { name: 'Shringar Festive Art', verified: true, rating: 4.9, reviewCount: 51, type: 'business' },
            price: 1800,
            hourlyRate: 250,
            dailyRate: 1800,
            weeklyRate: 8500,
            monthlyRate: 27000,
            securityDeposit: 2500,
            stockCount: 5,
            availableUnits: 4,
            stock: 4,
            maintenanceBufferHours: 3,
            imageUrl: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80'],
            description: '36-inch hand-hammered pure brass urli vessel with lotus floating candles, recirculating water pump fountain, brass diyas, and a 10ft yellow marigold backdrop curtain.',
            specifications: [
                { label: 'Urli Diameter', value: '36 Inches Hand-Hammered Heavy Brass' },
                { label: 'Backdrop', value: '10ft x 8ft Marigold & Jasmine Floral Grid' }
            ],
            accessories: [],
            tags: ['decor', 'haldi', 'mehendi', 'urli', 'brass', 'festivals', 'housewarming']
        },

        {
            id: 'CLTH-01',
            sku: 'CLT-LEH-016',
            name: 'Crimson Velvet Zardozi Embroidered Royal Bridal Lehenga Set',
            category: 'Occasion-Based Clothing',
            categoryId: 'occasion-clothing',
            subcategory: 'Bridal & Wedding Lehengas',
            occasions: ['Wedding', 'Reception'],
            condition: 'New',
            city: 'Mumbai',
            location: 'Santacruz West, Mumbai',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 200,
            owner: { name: 'Vow Couture Bridal Closet', verified: true, rating: 5.0, reviewCount: 89, type: 'business' },
            price: 5500,
            hourlyRate: 800,
            dailyRate: 5500,
            weeklyRate: 27000,
            monthlyRate: 85000,
            securityDeposit: 8000,
            stockCount: 3,
            availableUnits: 2,
            stock: 2,
            maintenanceBufferHours: 8,
            imageUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80'],
            description: 'Heritage micro-velvet kalidar lehenga featuring intricate dabka, zardozi, and resham floral embroidery. Includes matching blouse and dual dupattas (organza veil + velvet shoulder drape).',
            specifications: [
                { label: 'Size', value: 'Custom Alterable (Waist 28" - 36", Bust 32" - 38")' },
                { label: 'Hygiene', value: 'Professional Dry Cleaned & UV Sanitized' }
            ],
            accessories: [{ id: 'acc-c1', name: 'Embroidered Velvet Bridal Potli Bag', category: 'Accessories', dailyPrice: 250, icon: '👛' }],
            tags: ['clothing', 'lehenga', 'bridal', 'wedding', 'saree', 'couture']
        },

        {
            id: 'KTCH-01',
            sku: 'KTC-BUF-017',
            name: 'Stainless Steel Roll-Top Chafing Dish & Buffet Food Warmer Set (6 Units)',
            category: 'Kitchen & Household Equipment',
            categoryId: 'kitchen-household',
            subcategory: 'Serving Equipment & Chafing Dishes',
            occasions: ['Birthday Party', 'Housewarming', 'Wedding', 'Anniversary'],
            condition: 'Like new',
            city: 'Solapur',
            location: 'Lashkar, Solapur',
            deliveryOptions: ['Home Delivery'],
            deliveryFee: 300,
            owner: { name: 'CaterPro Fleet Services', verified: true, rating: 4.8, reviewCount: 65, type: 'business' },
            price: 1800,
            hourlyRate: 250,
            dailyRate: 1800,
            weeklyRate: 8500,
            monthlyRate: 26000,
            securityDeposit: 3000,
            stockCount: 5,
            availableUnits: 4,
            stock: 4,
            maintenanceBufferHours: 3,
            imageUrl: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80'],
            description: 'Commercial 9-liter food-grade stainless steel roll-top buffet warmers with glass windows, fuel can holders, water pans, and serving tongs. Keeps banquet cuisines hot and fresh.',
            specifications: [
                { label: 'Set Size', value: '6 Units x 9-Quart Full Size Chafer Pans' },
                { label: 'Material', value: 'Mirror-Polished 18/10 Stainless Steel' }
            ],
            accessories: [],
            tags: ['catering', 'chafing', 'kitchen', 'buffet', 'food warmer', 'party']
        },

        {
            id: 'OTHR-01',
            sku: 'OTH-WHL-018',
            name: 'Ultra-Lightweight Aircraft Aluminum Transport Wheelchair',
            category: 'Others',
            categoryId: 'others',
            subcategory: 'Wheelchairs, Walkers & Medical Monitors',
            occasions: ['Housewarming', 'Special Celebrations'],
            condition: 'New',
            city: 'Pune',
            location: 'Shivajinagar, Pune',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 150,
            owner: { name: 'CareFirst Mobility Assistance', verified: true, rating: 5.0, reviewCount: 40, type: 'business' },
            price: 350,
            hourlyRate: 60,
            dailyRate: 350,
            weeklyRate: 1800,
            monthlyRate: 5500,
            securityDeposit: 1000,
            stockCount: 6,
            availableUnits: 5,
            stock: 5,
            maintenanceBufferHours: 2,
            imageUrl: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=800&q=80'],
            description: 'Foldable 11kg compact transport chair with puncture-proof composite wheels, attendant handbrakes, and memory foam cushioned seat for family celebrations and accessible travel.',
            specifications: [
                { label: 'Weight', value: '11.2 kg Foldable Frame' },
                { label: 'Weight Capacity', value: 'Up to 125 kg' }
            ],
            accessories: [],
            tags: ['wheelchair', 'mobility', 'medical', 'accessibility', 'others']
        },

        {
            id: 'ELEC-02',
            sku: 'ELC-MAC-019',
            name: 'Apple MacBook Pro 16" M3 Max Studio Rig (64GB RAM, 2TB SSD)',
            category: 'Electronics',
            categoryId: 'electronics',
            subcategory: 'Laptops & Desktops',
            occasions: ['College Farewell', 'Photoshoot', 'Special Celebrations'],
            condition: 'New',
            city: 'Bengaluru',
            location: 'Koramangala, Bengaluru',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 150,
            owner: { name: 'Silicon Pro Labs', verified: true, rating: 5.0, reviewCount: 52, type: 'business' },
            price: 2400,
            hourlyRate: 350,
            dailyRate: 2400,
            weeklyRate: 12000,
            monthlyRate: 39000,
            securityDeposit: 6000,
            stockCount: 4,
            availableUnits: 3,
            stock: 3,
            maintenanceBufferHours: 3,
            imageUrl: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80'],
            description: 'Top-spec Apple Silicon M3 Max 16-Core CPU with 40-Core GPU, Liquid Retina XDR display, and Final Cut Pro / Adobe Suite installed. Ideal for on-set 4K video editing, color grading, and heavy rendering.',
            specifications: [
                { label: 'Chip', value: 'Apple M3 Max (16-Core CPU, 40-Core GPU)' },
                { label: 'Memory & Storage', value: '64GB Unified Memory / 2TB Fast NVMe SSD' }
            ],
            accessories: [],
            tags: ['macbook', 'apple', 'laptop', 'electronics', 'editing', 'm3max']
        },

        {
            id: 'APP-02',
            sku: 'APP-REF-020',
            name: 'Samsung 324L Double-Door Smart Inverter Frost-Free Refrigerator',
            category: 'Home Appliances',
            categoryId: 'home-appliances',
            subcategory: 'Refrigerators & Mini Fridges',
            occasions: ['Housewarming', 'Birthday Party', 'Special Celebrations'],
            condition: 'Like new',
            city: 'Solapur',
            location: 'Samrat Chowk, Solapur',
            deliveryOptions: ['Home Delivery'],
            deliveryFee: 350,
            owner: { name: 'Solapur Home Comforts', verified: true, rating: 4.8, reviewCount: 43, type: 'business' },
            price: 650,
            hourlyRate: 100,
            dailyRate: 650,
            weeklyRate: 3200,
            monthlyRate: 10500,
            securityDeposit: 2000,
            stockCount: 5,
            availableUnits: 4,
            stock: 4,
            maintenanceBufferHours: 3,
            imageUrl: 'https://images.unsplash.com/photo-1571175443880-49e1d25b2bc5?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1571175443880-49e1d25b2bc5?auto=format&fit=crop&w=800&q=80'],
            description: '324-liter 5-in-1 convertible frost-free refrigerator with digital inverter cooling and twin cooling plus system. Cleaned and pre-chilled for housewarmings and family functions.',
            specifications: [
                { label: 'Capacity', value: '324 Liters Convertible' },
                { label: 'Cooling', value: 'Twin Cooling Plus with Multi-Air Flow' }
            ],
            accessories: [],
            tags: ['fridge', 'refrigerator', 'samsung', 'appliances', 'home', 'kitchen']
        },

        {
            id: 'BIKE-02',
            sku: 'BIK-ATH-021',
            name: 'Ather 450X Gen 3 High-Performance Electric Smart Scooter',
            category: 'Bikes, Scooters & Cycles',
            categoryId: 'bikes-scooters-cycles',
            subcategory: 'Electric Scooters & E-Bikes',
            occasions: ['Special Celebrations', 'Photoshoot'],
            condition: 'New',
            city: 'Pune',
            location: 'FC Road, Pune',
            deliveryOptions: ['Self-Pickup'],
            deliveryFee: 0,
            owner: { name: 'ElectroMotion City Hub', verified: true, rating: 4.9, reviewCount: 57, type: 'business' },
            price: 750,
            hourlyRate: 120,
            dailyRate: 750,
            weeklyRate: 3900,
            monthlyRate: 12500,
            securityDeposit: 2000,
            stockCount: 5,
            availableUnits: 4,
            stock: 4,
            maintenanceBufferHours: 2,
            imageUrl: 'https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&w=800&q=80'],
            description: 'Warp-mode enabled high-speed electric scooter with 3.7 kWh battery (146 km TrueRange). Features Google Maps dashboard navigation, fast portable charger, and 2 sanitized helmets.',
            specifications: [
                { label: 'Range', value: '146 km Certified Range per charge' },
                { label: 'Top Speed', value: '90 km/h (0-40 km/h in 3.3s)' }
            ],
            accessories: [],
            tags: ['ather', 'electric scooter', 'bike', 'scooter', 'ev', 'ride']
        },

        {
            id: 'TRV-02',
            sku: 'TRV-DEL-022',
            name: 'Delsey Paris Helium Aero 3-Piece Hardside Polycarbonate Trolley Set',
            category: 'Travel Essentials',
            categoryId: 'travel-essentials',
            subcategory: 'Suitcases & Trolley Bags',
            occasions: ['Wedding', 'Pre-Wedding Shoot', 'Special Celebrations'],
            condition: 'Like new',
            city: 'Mumbai',
            location: 'Bandra, Mumbai',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 150,
            owner: { name: 'Voyager Luxe Luggage', verified: true, rating: 5.0, reviewCount: 36, type: 'business' },
            price: 550,
            hourlyRate: 90,
            dailyRate: 550,
            weeklyRate: 2600,
            monthlyRate: 8500,
            securityDeposit: 1500,
            stockCount: 6,
            availableUnits: 5,
            stock: 5,
            maintenanceBufferHours: 2,
            imageUrl: 'https://images.unsplash.com/photo-1565026057447-bc90a3dceb87?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1565026057447-bc90a3dceb87?auto=format&fit=crop&w=800&q=80'],
            description: 'Durable 100% virgin polycarbonate hard shells in titanium metallic finish. Includes Cabin (21"), Medium (25"), and Large (29") cases with double-spinner wheels and TSA combination locks.',
            specifications: [
                { label: 'Set Includes', value: 'Cabin 21" (45L), Medium 25" (75L), Large 29" (115L)' },
                { label: 'Security', value: 'Integrated TSA 3-Dial Locks & Securitech Dual Zippers' }
            ],
            accessories: [],
            tags: ['luggage', 'suitcase', 'travel', 'bags', 'trolley', 'delsey']
        },

        {
            id: 'MUS-02',
            sku: 'MUS-FEN-023',
            name: 'Fender American Ultra Stratocaster with Fender Mustang GTX Amp',
            category: 'Musical Instruments',
            categoryId: 'musical-instruments',
            subcategory: 'Acoustic & Electric Guitars',
            occasions: ['Sangeet', 'College Party', 'Wedding', 'Special Celebrations'],
            condition: 'New',
            city: 'Pune',
            location: 'Koregaon Park, Pune',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 200,
            owner: { name: 'Cadence Pro Sound & Strings', verified: true, rating: 5.0, reviewCount: 61, type: 'business' },
            price: 1800,
            hourlyRate: 260,
            dailyRate: 1800,
            weeklyRate: 9000,
            monthlyRate: 28000,
            securityDeposit: 3500,
            stockCount: 3,
            availableUnits: 2,
            stock: 2,
            maintenanceBufferHours: 3,
            imageUrl: 'https://images.unsplash.com/photo-1516924962500-2b4b3b99ea02?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1516924962500-2b4b3b99ea02?auto=format&fit=crop&w=800&q=80'],
            description: 'USA-crafted American Ultra Stratocaster in Cobra Blue with Ultra Noiseless pickups, S-1 switch, and 50W Mustang GTX modeling amplifier with 200 built-in effects and footswitch.',
            specifications: [
                { label: 'Pickups', value: 'Ultra Noiseless Vintage Strat Single-Coils' },
                { label: 'Amplifier', value: 'Fender Mustang GTX50 50W Modeling Amp' }
            ],
            accessories: [],
            tags: ['guitar', 'fender', 'electric guitar', 'music', 'instruments', 'band']
        },

        {
            id: 'CLTH-02',
            sku: 'CLT-SHR-024',
            name: 'Ivory Hand-Embroidered Raw Silk Groom Sherwani with Silk Safa & Stole',
            category: 'Occasion-Based Clothing',
            categoryId: 'occasion-clothing',
            subcategory: 'Groom Sherwanis & Indo-Western Sets',
            occasions: ['Wedding', 'Engagement', 'Reception'],
            condition: 'New',
            city: 'Solapur',
            location: 'Navi Peth, Solapur',
            deliveryOptions: ['Home Delivery', 'Self-Pickup'],
            deliveryFee: 200,
            owner: { name: 'Maharaja Heritage Menswear', verified: true, rating: 4.9, reviewCount: 47, type: 'business' },
            price: 3800,
            hourlyRate: 500,
            dailyRate: 3800,
            weeklyRate: 18000,
            monthlyRate: 56000,
            securityDeposit: 5000,
            stockCount: 4,
            availableUnits: 3,
            stock: 3,
            maintenanceBufferHours: 6,
            imageUrl: 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80',
            gallery: ['https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=800&q=80'],
            description: 'Ivory pure raw silk royal groom sherwani adorned with micro-pearls and subtle zardozi work along the mandarin collar. Complete with churidar, embroidered zari stole, and ruby kalgi turban.',
            specifications: [
                { label: 'Fabric', value: '100% Handwoven Bhagalpuri Raw Silk' },
                { label: 'Size', value: 'Size 38 to 44 (Tailor basting included)' }
            ],
            accessories: [],
            tags: ['sherwani', 'groom', 'wedding', 'clothing', 'menswear', 'traditional']
        }
    ];

    const DURATION_TIERS = [
        { minDays: 14, discountPercent: 25, label: 'Extended Lease (25% Off)' },
        { minDays: 7, discountPercent: 18, label: 'Weekly Saver (18% Off)' },
        { minDays: 3, discountPercent: 10, label: 'Multi-Day (10% Off)' },
        { minDays: 1, discountPercent: 0, label: 'Standard Rate' }
    ];

    return {
        CATEGORIES,
        OCCASIONS,
        PRODUCTS,
        DURATION_TIERS
    };
}));
