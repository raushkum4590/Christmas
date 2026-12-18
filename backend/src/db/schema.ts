import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', ['admin', 'viewer']);
export const paymentMethodEnum = pgEnum('payment_method', ['cash', 'upi', 'bank_transfer', 'cheque']);

/** Money is stored as NUMERIC(12,2) (exact decimal) and surfaced to JS as a number. */
const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: 'number' });
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 120 }).notNull(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRoleEnum('role').notNull().default('viewer'),
  createdAt: createdAt(),
});

export const contributionRequirements = pgTable(
  'contribution_requirements',
  {
    id: serial('id').primaryKey(),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description'),
    targetAmount: money('target_amount').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check('requirements_target_non_negative', sql`${t.targetAmount} >= 0`)],
);

export const contributors = pgTable(
  'contributors',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 150 }).notNull(),
    phone: varchar('phone', { length: 30 }),
    createdAt: createdAt(),
  },
  (t) => [index('contributors_name_idx').on(t.name)],
);

export const contributions = pgTable(
  'contributions',
  {
    id: serial('id').primaryKey(),
    requirementId: integer('requirement_id')
      .notNull()
      .references(() => contributionRequirements.id, { onDelete: 'restrict' }),
    contributorId: integer('contributor_id')
      .notNull()
      .references(() => contributors.id, { onDelete: 'restrict' }),
    amount: money('amount').notNull(),
    paymentMethod: paymentMethodEnum('payment_method').notNull().default('cash'),
    contributionDate: date('contribution_date').notNull(),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('contributions_requirement_idx').on(t.requirementId),
    index('contributions_contributor_idx').on(t.contributorId),
    index('contributions_date_idx').on(t.contributionDate),
    check('contributions_amount_positive', sql`${t.amount} > 0`),
  ],
);

export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    title: varchar('title', { length: 200 }).notNull(),
    category: varchar('category', { length: 50 }).notNull(),
    amount: money('amount').notNull(),
    paidTo: varchar('paid_to', { length: 200 }),
    paymentMethod: paymentMethodEnum('payment_method').notNull().default('cash'),
    expenseDate: date('expense_date').notNull(),
    description: text('description'),
    receiptUrl: text('receipt_url'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('expenses_category_idx').on(t.category),
    index('expenses_date_idx').on(t.expenseDate),
    check('expenses_amount_positive', sql`${t.amount} > 0`),
  ],
);

export const syncLogs = pgTable(
  'sync_logs',
  {
    id: serial('id').primaryKey(),
    syncType: varchar('sync_type', { length: 20 }).notNull(), // manual | auto
    status: varchar('status', { length: 20 }).notNull(), // success | failed | skipped
    message: text('message'),
    syncedAt: timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sync_logs_synced_at_idx').on(t.syncedAt)],
);

/** Simple key/value store for the Settings page (church name, event year, auto-sync toggle). */
export const appSettings = pgTable('app_settings', {
  key: varchar('key', { length: 64 }).primaryKey(),
  value: text('value').notNull(),
  updatedAt: updatedAt(),
});

export type User = typeof users.$inferSelect;
export type Requirement = typeof contributionRequirements.$inferSelect;
export type Contributor = typeof contributors.$inferSelect;
export type Contribution = typeof contributions.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type SyncLog = typeof syncLogs.$inferSelect;
