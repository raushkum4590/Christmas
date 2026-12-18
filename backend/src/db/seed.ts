/**
 * Seeds an admin account and (optionally) realistic sample data.
 *
 *   npm run db:seed              -> create/update the admin user; add sample data only if the DB has no requirements
 *   npm run db:seed -- --reset   -> wipe contributions/requirements/contributors/expenses/sync logs, then add sample data
 *   npm run db:seed -- --admin-only
 */
import bcrypt from 'bcryptjs';
import { count } from 'drizzle-orm';
import { db, pool } from './index.js';
import { appSettings, contributionRequirements, contributions, contributors, expenses, syncLogs, users } from './schema.js';

const args = new Set(process.argv.slice(2));
const reset = args.has('--reset');
const adminOnly = args.has('--admin-only');

const year = new Date().getFullYear();
const d = (month: number, day: number) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL ?? 'admin@church.local').toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? 'ChangeMe@123';
  const name = process.env.ADMIN_NAME ?? 'Administrator';
  if (!process.env.ADMIN_PASSWORD) console.warn('[seed] ADMIN_PASSWORD not set - using the default "ChangeMe@123". Change it after signing in.');

  await db
    .insert(users)
    .values({ name, email, role: 'admin', passwordHash: await bcrypt.hash(password, 12) })
    .onConflictDoUpdate({ target: users.email, set: { role: 'admin', name } });
  console.log(`[seed] admin user ready: ${email}`);
}

async function seedSampleData() {
  const people = await db
    .insert(contributors)
    .values([
      { name: 'Person A', phone: null },
      { name: 'Person B', phone: null },
      { name: 'John Samuel', phone: '9800000001' },
      { name: 'Mary Joseph', phone: '9800000002' },
      { name: 'David Paul', phone: '9800000003' },
      { name: 'Grace Thomas', phone: '9800000004' },
      { name: 'Peter Daniel', phone: '9800000005' },
      { name: 'Ruth Abraham', phone: '9800000006' },
      { name: 'Youth Fellowship', phone: null },
    ])
    .returning();
  const p = Object.fromEntries(people.map((x) => [x.name, x.id])) as Record<string, number>;

  const reqs = await db
    .insert(contributionRequirements)
    .values([
      { title: 'Christmas Decoration', description: 'Stars, ribbons and altar decoration', targetAmount: 200 },
      { title: 'Christmas Tree & Lights', description: 'Tree, fairy lights and outdoor illumination', targetAmount: 6000 },
      { title: 'Gifts for Sunday School Children', description: 'Gift bags for around 80 children', targetAmount: 12000 },
      { title: 'Christmas Feast', description: 'Lunch for the congregation after the Christmas service', targetAmount: 20000 },
      { title: 'Carol Singing & Programme', description: 'Carol round transport, costumes and programme printing', targetAmount: 7000 },
      { title: 'Sound System', description: 'Rental for the Christmas Eve service', targetAmount: 4800 },
    ])
    .returning();
  const r = Object.fromEntries(reqs.map((x) => [x.title, x.id])) as Record<string, number>;

  await db.insert(contributions).values([
    // The specification example: one requirement split between two contributors.
    { requirementId: r['Christmas Decoration']!, contributorId: p['Person A']!, amount: 100, paymentMethod: 'cash', contributionDate: d(11, 30), notes: 'Half share' },
    { requirementId: r['Christmas Decoration']!, contributorId: p['Person B']!, amount: 100, paymentMethod: 'upi', contributionDate: d(12, 1), notes: 'Half share' },

    { requirementId: r['Christmas Tree & Lights']!, contributorId: p['John Samuel']!, amount: 3000, paymentMethod: 'upi', contributionDate: d(12, 2), notes: null },
    { requirementId: r['Christmas Tree & Lights']!, contributorId: p['Mary Joseph']!, amount: 3000, paymentMethod: 'bank_transfer', contributionDate: d(12, 3), notes: null },

    // One person contributing multiple times + partial payments.
    { requirementId: r['Gifts for Sunday School Children']!, contributorId: p['David Paul']!, amount: 2500, paymentMethod: 'cash', contributionDate: d(12, 1), notes: 'First instalment' },
    { requirementId: r['Gifts for Sunday School Children']!, contributorId: p['David Paul']!, amount: 2500, paymentMethod: 'cash', contributionDate: d(12, 8), notes: 'Second instalment' },
    { requirementId: r['Gifts for Sunday School Children']!, contributorId: p['Grace Thomas']!, amount: 2000, paymentMethod: 'upi', contributionDate: d(12, 5), notes: null },

    { requirementId: r['Christmas Feast']!, contributorId: p['Peter Daniel']!, amount: 10000, paymentMethod: 'bank_transfer', contributionDate: d(11, 25), notes: null },
    { requirementId: r['Christmas Feast']!, contributorId: p['Ruth Abraham']!, amount: 5000, paymentMethod: 'upi', contributionDate: d(12, 6), notes: null },
    { requirementId: r['Christmas Feast']!, contributorId: p['John Samuel']!, amount: 2000, paymentMethod: 'cash', contributionDate: d(12, 9), notes: null },

    { requirementId: r['Carol Singing & Programme']!, contributorId: p['Youth Fellowship']!, amount: 3500, paymentMethod: 'cash', contributionDate: d(12, 7), notes: 'Collected at youth meeting' },
    // Sound System intentionally has no contributions yet (status: Pending).
  ]);

  await db.insert(expenses).values([
    { title: 'Decoration ribbons and stars', category: 'Decoration', amount: 1450, paidTo: 'City Decor Store', paymentMethod: 'cash', expenseDate: d(12, 2), description: 'Paper stars, ribbons, tape' },
    { title: 'Christmas tree (8 ft)', category: 'Decoration', amount: 2800, paidTo: 'Green Nursery', paymentMethod: 'upi', expenseDate: d(12, 4), description: null },
    { title: 'LED fairy lights', category: 'Lighting', amount: 1900, paidTo: 'Bright Electricals', paymentMethod: 'upi', expenseDate: d(12, 4), description: '10 strings, warm white' },
    { title: 'Gift wrapping materials', category: 'Christmas Gifts', amount: 750, paidTo: 'Stationery Mart', paymentMethod: 'cash', expenseDate: d(12, 6), description: null },
    { title: 'Programme booklets', category: 'Printing', amount: 1200, paidTo: 'Grace Printers', paymentMethod: 'bank_transfer', expenseDate: d(12, 8), description: '200 copies' },
    { title: 'Carol round van hire', category: 'Transportation', amount: 1600, paidTo: 'Local Travels', paymentMethod: 'cash', expenseDate: d(12, 10), description: '2 evenings' },
    { title: 'Tea and snacks for choir practice', category: 'Food and Refreshments', amount: 650, paidTo: 'Bakery', paymentMethod: 'cash', expenseDate: d(11, 28), description: null },
  ]);

  console.log(`[seed] sample data inserted: ${reqs.length} requirements, ${people.length} contributors, 11 contributions, 7 expenses`);
}

async function main() {
  await seedAdmin();
  if (adminOnly) return;

  if (reset) {
    await db.transaction(async (tx) => {
      await tx.delete(contributions);
      await tx.delete(contributionRequirements);
      await tx.delete(contributors);
      await tx.delete(expenses);
      await tx.delete(syncLogs);
    });
    console.log('[seed] existing data cleared (--reset)');
  } else {
    const [row] = await db.select({ n: count() }).from(contributionRequirements);
    if ((row?.n ?? 0) > 0) {
      console.log('[seed] requirements already exist - skipping sample data (use --reset to replace it)');
      return;
    }
  }

  await db
    .insert(appSettings)
    .values([
      { key: 'churchName', value: 'Our Church' },
      { key: 'eventYear', value: String(year) },
      { key: 'autoSync', value: 'true' },
    ])
    .onConflictDoNothing();
  await seedSampleData();
}

main()
  .catch((err) => {
    console.error('[seed] failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
