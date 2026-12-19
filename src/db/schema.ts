import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('admin'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const employees = pgTable('employees', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull(), // 'admin' | 'almacen' | 'ventas'
  phone: text('phone').notNull(),
  email: text('email'),
  active: boolean('active').notNull().default(true),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const models = pgTable('models', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // MOD-01 ... MOD-42
  name: text('name').notNull(),
  description: text('description').notNull(),
  embroideryType: text('embroidery_type').notNull(),
  material: text('material').notNull(),
  basePriceBlusa: integer('base_price_blusa').notNull(),
  basePriceHipil: integer('base_price_hipil').notNull(),
  basePriceHipilTipoTerno: integer('base_price_hipil_tipo_terno').notNull(),
  basePriceTerno: integer('base_price_terno').notNull(),
  photos: jsonb('photos').$type<string[]>().notNull(),
  featured: boolean('featured').notNull().default(false),
  active: boolean('active').notNull().default(true),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const variants = pgTable('variants', {
  id: serial('id').primaryKey(),
  modelId: integer('model_id')
    .references(() => models.id, { onDelete: 'cascade' })
    .notNull(),
  style: text('style').notNull(), // 'blusa' | 'hipil' | 'hipil_tipo_terno' | 'terno'
  size: text('size').notNull(), // 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL' | '3XL'
  sku: text('sku').notNull().unique(),
  price: integer('price').notNull(),
  unitCost: integer('unit_cost').notNull(),
  stockAvailable: integer('stock_available').notNull().default(0),
  stockReserved: integer('stock_reserved').notNull().default(0),
  minStockAlert: integer('min_stock_alert').notNull().default(3),
  isSample: boolean('is_sample').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const inventoryMovements = pgTable('inventory_movements', {
  id: serial('id').primaryKey(),
  variantId: integer('variant_id')
    .references(() => variants.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(), // 'entrada_taller' | 'salida_venta' | 'apartado_pedido' | 'liberacion_apartado' | 'cambio_talla' | 'merma' | 'ajuste'
  quantity: integer('quantity').notNull(),
  notes: text('notes').notNull(),
  referenceFolio: text('reference_folio'),
  performedBy: text('performed_by').notNull(),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  address: text('address'),
  city: text('city'),
  state: text('state'),
  postalCode: text('postal_code'),
  frequentSize: text('frequent_size'),
  notes: text('notes'),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  folio: text('folio').notNull().unique(),
  customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  customerEmail: text('customer_email'),
  channel: text('channel').notNull().default('tienda_online'), // 'tienda_online' | 'whatsapp' | 'mostrador' | 'telefono'
  status: text('status').notNull().default('nuevo'), // 'nuevo' | 'anticipo_pagado' | 'en_confeccion' | 'listo_envio' | 'enviado' | 'entregado' | 'cancelado'
  subtotal: integer('subtotal').notNull(),
  shippingCost: integer('shipping_cost').notNull().default(0),
  total: integer('total').notNull(),
  amountPaid: integer('amount_paid').notNull().default(0),
  paymentMethod: text('payment_method').notNull().default('transferencia'),
  deliveryType: text('delivery_type').notNull().default('envio'), // 'envio' | 'tienda'
  shippingAddress: text('shipping_address'),
  carrier: text('carrier'),
  trackingNumber: text('tracking_number'),
  notes: text('notes'),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  variantId: integer('variant_id').references(() => variants.id, { onDelete: 'set null' }),
  modelId: integer('model_id').references(() => models.id, { onDelete: 'set null' }),
  modelName: text('model_name').notNull(),
  sku: text('sku').notNull(),
  style: text('style').notNull(),
  size: text('size').notNull(),
  quantity: integer('quantity').notNull(),
  unitPrice: integer('unit_price').notNull(),
  unitCost: integer('unit_cost').notNull().default(0),
  lineTotal: integer('line_total').notNull(),
});

export const financialTransactions = pgTable('financial_transactions', {
  id: serial('id').primaryKey(),
  type: text('type').notNull(), // 'ingreso' | 'egreso'
  category: text('category').notNull(),
  amount: integer('amount').notNull(),
  paymentMethod: text('payment_method').notNull().default('transferencia'),
  description: text('description').notNull(),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  orderFolio: text('order_folio'),
  transactionDate: text('transaction_date').notNull(), // YYYY-MM-DD
  recordedBy: text('recorded_by').notNull(),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const modelsRelations = relations(models, ({ many }) => ({
  variants: many(variants),
}));

export const variantsRelations = relations(variants, ({ one, many }) => ({
  model: one(models, {
    fields: [variants.modelId],
    references: [models.id],
  }),
  movements: many(inventoryMovements),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
}));
