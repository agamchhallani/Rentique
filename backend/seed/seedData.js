const mongoose = require('mongoose');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../../API_KEYS_VAULT/.env') });
dotenv.config({ path: path.resolve(__dirname, '../../rentflow-secrets/.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const User = require('../models/User');
const Product = require('../models/Product');
const InventoryUnit = require('../models/InventoryUnit');
const Pricelist = require('../models/Pricelist');
const DiscountRule = require('../models/DiscountRule');
const Order = require('../models/Order');
const Payment = require('../models/Payment');
const SystemSetting = require('../models/SystemSetting');
const { connectDB } = require('../config/db');
const { addDays, addHours } = require('../utils/dateUtils');
const logger = require('../utils/logger');

const SEED_PRODUCTS = [
  {
    sku: 'CAM-FX3-001',
    name: 'Pro Cinema Camera Rig (Sony FX3)',
    category: 'Cinema & Video',
    description: 'Full-frame cinema line with 24-70mm f/2.8 GM lens, dual XLR audio handle, Tilta cage, and 4x V-mount batteries. 4K 120fps recording with active cooling.',
    imageUrl: 'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg',
    gallery: [
      'https://cdn.21st.dev/assets/mirror/31/31ee902b46038d690f949a8be82c4b5673d554eac7456974c04950d78b4efe3d.jpg',
      'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80'
    ],
    stockCount: 4,
    hourlyRate: 500,
    dailyRate: 3500,
    weeklyRate: 18000,
    monthlyRate: 65000,
    securityDeposit: 5000,
    maintenanceBufferHours: 4,
    specifications: [
      { label: 'Sensor', value: '12.1MP Full-Frame Exmor R CMOS' },
      { label: 'Video Quality', value: '4K DCI up to 120fps (10-bit 4:2:2)' },
      { label: 'Turnaround Buffer', value: '4 Hours Mandatory Diagnostics' }
    ],
    accessories: [
      { id: 'acc-1', name: 'Sony FE 70-200mm f/2.8 GM OSS II Lens', dailyPrice: 950, category: 'Lenses' },
      { id: 'acc-2', name: 'Manfrotto Nitrotech Fluid Video Head Tripod', dailyPrice: 450, category: 'Support' }
    ],
    tags: ['cinema', 'sony', '4k', 'filmmaking']
  },
  {
    sku: 'GLAMP-YURT-002',
    name: 'Luxury 4-Person Glamping Canvas Yurt',
    category: 'Glamping & Outdoors',
    description: 'All-weather 5-meter double-wall breathable cotton canvas yurt. Includes wood-burning stove port, heavy-duty groundsheet, and interior atmospheric solar lanterns.',
    imageUrl: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80'
    ],
    stockCount: 3,
    hourlyRate: 700,
    dailyRate: 4800,
    weeklyRate: 24000,
    monthlyRate: 78000,
    securityDeposit: 3000,
    maintenanceBufferHours: 6,
    specifications: [
      { label: 'Diameter', value: '5.0 Meters (16.4 ft)' },
      { label: 'Capacity', value: '4-6 Adults Comfortably' },
      { label: 'Fabric', value: '300 GSM Waterproof Treated Cotton Canvas' }
    ],
    accessories: [
      { id: 'acc-3', name: 'Winnerwell Nomad Titanium Wood Stove', dailyPrice: 650, category: 'Heating' }
    ],
    tags: ['glamping', 'tent', 'canvas', 'outdoor']
  },
  {
    sku: 'CAMP-FEAST-003',
    name: 'Campfire Artisan Cast Iron Cooking Kit',
    category: 'Glamping & Outdoors',
    description: 'Comprehensive 12-piece camp culinary set with Dutch oven, dual-sided griddle, tripod grill stand, leather heat gauntlets, and canvas roll.',
    imageUrl: 'https://images.unsplash.com/photo-1478131143081-80f7f84ca84d?auto=format&fit=crop&w=800&q=80',
    gallery: ['https://images.unsplash.com/photo-1478131143081-80f7f84ca84d?auto=format&fit=crop&w=800&q=80'],
    stockCount: 5,
    hourlyRate: 300,
    dailyRate: 2200,
    weeklyRate: 11000,
    monthlyRate: 36000,
    securityDeposit: 1500,
    maintenanceBufferHours: 2,
    specifications: [
      { label: 'Pieces', value: '12 Pre-Seasoned Cast Iron Cookware' }
    ],
    tags: ['cooking', 'bbq', 'camp', 'feasting']
  },
  {
    sku: 'SND-L1PRO-004',
    name: 'Bose L1 Pro32 Portable Line Array System',
    category: 'Audio & Acoustics',
    description: 'Flagship portable PA with 32 articulated neodymium drivers, 180-degree horizontal coverage, Sub2 powered bass module, and integrated Bluetooth mixer.',
    imageUrl: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=800&q=80',
    gallery: ['https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=800&q=80'],
    stockCount: 3,
    hourlyRate: 600,
    dailyRate: 4200,
    weeklyRate: 21000,
    monthlyRate: 70000,
    securityDeposit: 4000,
    maintenanceBufferHours: 3,
    specifications: [
      { label: 'Output', value: '128 dB Peak SPL' },
      { label: 'Coverage', value: '180° Horizontal x 0° Vertical' }
    ],
    tags: ['audio', 'bose', 'speaker', 'party', 'concert']
  },
  {
    sku: 'LGT-DMX-006',
    name: 'DMX Party & Concert Lighting Rig',
    category: 'Party & Lighting',
    description: '4x high-speed moving head beam fixtures, 2x RGBW laser arrays, wireless DMX transmitter dongle, and programmable iPad controller.',
    imageUrl: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=800&q=80',
    gallery: ['https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=800&q=80'],
    stockCount: 3,
    hourlyRate: 500,
    dailyRate: 3200,
    weeklyRate: 16000,
    monthlyRate: 52000,
    securityDeposit: 3500,
    maintenanceBufferHours: 4,
    specifications: [
      { label: 'Fixtures', value: '4 Moving Heads + 2 RGBW Lasers' }
    ],
    tags: ['lighting', 'dmx', 'club', 'event', 'party']
  },
  {
    sku: 'WTR-CANOE-005',
    name: 'Twin Cedar Strip Touring Canoes',
    category: 'Watercraft & Adventure',
    description: 'Handcrafted 16ft red cedar strip canoe pair with ash thwart, woven cane seats, cherry paddles, and Yakima roof rack tie-down system.',
    imageUrl: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=800&q=80',
    gallery: ['https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=800&q=80'],
    stockCount: 2,
    hourlyRate: 750,
    dailyRate: 5200,
    weeklyRate: 26000,
    monthlyRate: 85000,
    securityDeposit: 6000,
    maintenanceBufferHours: 4,
    specifications: [
      { label: 'Length', value: '16 Feet (4.88 m)' },
      { label: 'Capacity', value: '850 lbs (2 Adults + Cargo per canoe)' }
    ],
    tags: ['canoe', 'lake', 'watercraft', 'adventure']
  }
];

async function seed() {
  logger.info('🌱 Starting RentFlow Master Database Seeding...');
  const connected = await connectDB();
  if (!connected) {
    logger.error('❌ Could not connect to MongoDB Atlas. Ensure MONGODB_URI is provided in rentflow-secrets/.env');
    process.exit(1);
  }

  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    InventoryUnit.deleteMany({}),
    Pricelist.deleteMany({}),
    DiscountRule.deleteMany({}),
    Order.deleteMany({}),
    Payment.deleteMany({}),
    SystemSetting.deleteMany({})
  ]);

  logger.info('🧹 Purged existing collections.');

  await SystemSetting.create({
    notificationLeadTimeDays: 2,
    maintenanceBufferHours: 4,
    defaultLateFeePercentDaily: 15,
    activeCurrency: 'INR (₹)'
  });

  const adminUser = await User.create({
    email: 'admin@rentflow.io',
    phone: '+91 99000 11111',
    name: 'Chief Fleet Admin',
    role: 'ADMIN',
    customerSegment: 'Corporate'
  });

  const vipUser = await User.create({
    email: 'alex@rentflow.io',
    phone: '+91 98888 22222',
    name: 'Alex Vance (Luxe VIP)',
    role: 'CUSTOMER',
    customerSegment: 'VIP'
  });

  const corpUser = await User.create({
    email: 'sarah@filmpro.com',
    phone: '+91 97777 33333',
    name: 'Sarah Connor (FilmPro Studio)',
    role: 'CUSTOMER',
    customerSegment: 'Corporate'
  });

  const staffUser = await User.create({
    email: 'depot@rentflow.io',
    phone: '+91 96666 44444',
    name: 'Depot Logistics Dispatcher',
    role: 'STAFF',
    customerSegment: 'Standard'
  });

  logger.info('👥 Seeded test accounts: Admin, Staff, VIP Member (Alex), Corporate Client (Sarah).');

  const createdProducts = [];
  for (const prodData of SEED_PRODUCTS) {
    const product = await Product.create(prodData);
    createdProducts.push(product);

    const units = [];
    for (let u = 1; u <= product.stockCount; u++) {
      const unitCode = product.sku.split('-').slice(0, 2).join('-');
      units.push({
        unitId: `${unitCode}-U${u}`,
        productId: product._id,
        serialNumber: `SN-${product.sku.substring(0, 4)}-${Math.floor(100000 + Math.random() * 900000)}`,
        status: 'AVAILABLE',
        conditionGrade: 'MINT',
        location: 'Depot Central Bay 1'
      });
    }
    await InventoryUnit.insertMany(units);
  }

  logger.info(`📦 Seeded ${createdProducts.length} luxury products with serialized units.`);

  await Pricelist.insertMany([
    {
      name: 'Standard Retail Rate Sheet',
      segment: 'Standard',
      discountPercent: 0,
      validFrom: new Date('2026-01-01'),
      validTo: new Date('2027-12-31')
    },
    {
      name: 'VIP Luxe Member 10% Markdown',
      segment: 'VIP',
      discountPercent: 10,
      validFrom: new Date('2026-01-01'),
      validTo: new Date('2027-12-31')
    },
    {
      name: 'Corporate Studio Fleet Agreement',
      segment: 'Corporate',
      discountPercent: 15,
      validFrom: new Date('2026-01-01'),
      validTo: new Date('2027-12-31')
    }
  ]);

  await DiscountRule.insertMany([
    {
      name: 'Weekly Expedition Saver',
      type: 'PERCENTAGE',
      value: 18,
      minDurationDays: 7,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2027-12-31')
    },
    {
      name: 'Commercial Production Fleet Rebate',
      type: 'FIXED',
      value: 5000,
      targetSegment: 'Corporate',
      minDurationDays: 14,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2027-12-31')
    }
  ]);

  const fx3 = createdProducts.find(p => p.sku === 'CAM-FX3-001');
  const yurt = createdProducts.find(p => p.sku === 'GLAMP-YURT-002');
  const bose = createdProducts.find(p => p.sku === 'SND-L1PRO-004');

  const now = new Date();

  const ord1 = await Order.create({
    orderNumber: 'ORD-88201',
    userId: vipUser._id,
    customerDetails: { name: vipUser.name, email: vipUser.email, phone: vipUser.phone },
    items: [{
      productId: fx3._id,
      productName: fx3.name,
      unitId: 'CAM-FX3-U1',
      serialNumber: 'SN-CAM-982143',
      quantity: 1
    }],
    status: 'RESERVED',
    startDate: addDays(now, 1),
    endDate: addDays(now, 4),
    bufferEndDate: addHours(addDays(now, 4), 4),
    pricing: {
      subtotal: 10500,
      discounts: 1050,
      securityDeposit: 5000,
      totalAmount: 14450,
      amountPaid: 14450,
      balanceDue: 0
    },
    paymentOption: 'FULL_UPFRONT',
    contractSignedAt: now
  });

  await InventoryUnit.updateOne({ unitId: 'CAM-FX3-U1' }, { status: 'RESERVED', currentOrderId: ord1._id });

  const ord2 = await Order.create({
    orderNumber: 'ORD-77102',
    userId: corpUser._id,
    customerDetails: { name: corpUser.name, email: corpUser.email, phone: corpUser.phone },
    items: [{
      productId: yurt._id,
      productName: yurt.name,
      unitId: 'GLAMP-YURT-U1',
      serialNumber: 'SN-GLAM-440219',
      quantity: 1
    }],
    status: 'WITH_CUSTOMER',
    startDate: addDays(now, -3),
    endDate: addDays(now, 1),
    bufferEndDate: addHours(addDays(now, 1), 6),
    actualPickupDate: addDays(now, -3),
    pricing: {
      subtotal: 19200,
      discounts: 2880,
      securityDeposit: 0,
      totalAmount: 16320,
      amountPaid: 16320,
      balanceDue: 0
    },
    paymentOption: 'FULL_UPFRONT'
  });

  await InventoryUnit.updateOne({ unitId: 'GLAMP-YURT-U1' }, { status: 'WITH_CUSTOMER', currentOrderId: ord2._id });

  const ord3 = await Order.create({
    orderNumber: 'ORD-66014',
    userId: vipUser._id,
    customerDetails: { name: 'Late Renter Demo', email: 'overdue@rentflow.io', phone: '+91 91234 56789' },
    items: [{
      productId: bose._id,
      productName: bose.name,
      unitId: 'SND-L1PRO-U1',
      serialNumber: 'SN-SND-110022',
      quantity: 1
    }],
    status: 'OVERDUE',
    startDate: addDays(now, -5),
    endDate: addDays(now, -2),
    bufferEndDate: addHours(addDays(now, -2), 3),
    actualPickupDate: addDays(now, -5),
    pricing: {
      subtotal: 12600,
      discounts: 1260,
      securityDeposit: 4000,
      totalAmount: 15340,
      amountPaid: 15340,
      balanceDue: 0,
      lateFeeAccrued: 1260
    },
    paymentOption: 'FULL_UPFRONT'
  });

  await InventoryUnit.updateOne({ unitId: 'SND-L1PRO-U1' }, { status: 'OVERDUE', currentOrderId: ord3._id });

  await Order.create({
    orderNumber: 'ORD-55099',
    userId: corpUser._id,
    customerDetails: { name: corpUser.name, email: corpUser.email, phone: corpUser.phone },
    items: [{
      productId: fx3._id,
      productName: fx3.name,
      unitId: 'CAM-FX3-U2',
      quantity: 1
    }],
    status: 'RETURNED',
    startDate: addDays(now, -15),
    endDate: addDays(now, -8),
    bufferEndDate: addHours(addDays(now, -8), 4),
    actualPickupDate: addDays(now, -15),
    actualReturnDate: addDays(now, -8),
    pricing: {
      subtotal: 24500,
      discounts: 4410,
      securityDeposit: 0,
      totalAmount: 20090,
      amountPaid: 20090,
      balanceDue: 0,
      depositRefunded: 0
    },
    paymentOption: 'FULL_UPFRONT',
    returnInspection: {
      intakeCondition: 'Pristine',
      notes: 'Clean check-in verified.',
      technicianName: 'Dave - Senior Tech'
    }
  });

  logger.info('🎉 Seed completed successfully! Database is primed with products, units, pricelists, and active demo orders.');
  process.exit(0);
}

if (require.main === module) {
  seed();
}

module.exports = { seed, SEED_PRODUCTS };
