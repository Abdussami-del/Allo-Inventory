import { PrismaClient } from '@prisma/client';

/**
 * Database Seed Script
 * 
 * Creates sample data for development and demo purposes:
 * - 6 products (electronics/gadgets with realistic names)
 * - 3 warehouses (geographically distributed)
 * - Stock entries with intentionally LOW quantities for some items
 *   to make the concurrency contention visible during demos
 * 
 * Run with: npx prisma db seed
 */

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Clear existing data (in correct order to avoid FK constraints)
  await prisma.reservation.deleteMany();
  await prisma.stock.deleteMany();
  await prisma.product.deleteMany();
  await prisma.warehouse.deleteMany();

  // --- Products ---
  const products = await Promise.all([
    prisma.product.create({
      data: {
        name: 'MacBook Pro 16" M4',
        description: 'Apple MacBook Pro with M4 Max chip, 48GB RAM, 1TB SSD. The ultimate laptop for professional workflows.',
        price: 3499.00,
        imageUrl: '/products/macbook.svg',
      },
    }),
    prisma.product.create({
      data: {
        name: 'Sony WH-1000XM6',
        description: 'Industry-leading noise cancelling wireless headphones with 40-hour battery life and multipoint connection.',
        price: 399.99,
        imageUrl: '/products/headphones.svg',
      },
    }),
    prisma.product.create({
      data: {
        name: 'iPhone 17 Pro Max',
        description: '6.9" Super Retina XDR display, A19 Pro chip, 48MP camera system with 10x optical zoom.',
        price: 1299.00,
        imageUrl: '/products/iphone.svg',
      },
    }),
    prisma.product.create({
      data: {
        name: 'Samsung Galaxy Tab S10 Ultra',
        description: '14.6" Dynamic AMOLED 2X display, Snapdragon 8 Gen 4, S Pen included. Perfect for creative professionals.',
        price: 1199.99,
        imageUrl: '/products/tablet.svg',
      },
    }),
    prisma.product.create({
      data: {
        name: 'DJI Mavic Air 4',
        description: 'Compact foldable drone with 8K video, 48-min flight time, and omnidirectional obstacle sensing.',
        price: 1099.00,
        imageUrl: '/products/drone.svg',
      },
    }),
    prisma.product.create({
      data: {
        name: 'Logitech MX Master 4S',
        description: 'Advanced wireless mouse with MagSpeed scroll, USB-C, and cross-computer control for up to 3 devices.',
        price: 109.99,
        imageUrl: '/products/mouse.svg',
      },
    }),
  ]);

  console.log(`✅ Created ${products.length} products`);

  // --- Warehouses ---
  const warehouses = await Promise.all([
    prisma.warehouse.create({
      data: {
        name: 'NYC Fulfillment Center',
        location: 'New York, NY',
      },
    }),
    prisma.warehouse.create({
      data: {
        name: 'LA Distribution Hub',
        location: 'Los Angeles, CA',
      },
    }),
    prisma.warehouse.create({
      data: {
        name: 'Chicago Logistics Center',
        location: 'Chicago, IL',
      },
    }),
  ]);

  console.log(`✅ Created ${warehouses.length} warehouses`);

  // --- Stock ---
  // Intentionally set some products with LOW stock to demonstrate contention
  const stockEntries = [];
  const stockLevels: Record<number, number[]> = {
    // [NYC, LA, Chicago] quantities per product
    0: [5, 3, 2],     // MacBook - LOW stock (great for demo)
    1: [25, 30, 20],   // Sony headphones - medium stock
    2: [3, 2, 1],      // iPhone - VERY LOW (best for concurrency demo)
    3: [15, 10, 12],   // Samsung Tab - medium stock
    4: [2, 1, 3],      // DJI Drone - LOW stock
    5: [50, 45, 60],   // Logitech Mouse - HIGH stock
  };

  for (let pi = 0; pi < products.length; pi++) {
    for (let wi = 0; wi < warehouses.length; wi++) {
      stockEntries.push(
        prisma.stock.create({
          data: {
            productId: products[pi].id,
            warehouseId: warehouses[wi].id,
            onHand: stockLevels[pi][wi],
            reserved: 0,
          },
        })
      );
    }
  }

  await Promise.all(stockEntries);
  console.log(`✅ Created ${stockEntries.length} stock entries`);

  console.log('🎉 Seeding complete!');
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
