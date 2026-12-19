import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appSettings,
  customers,
  employees,
  financialTransactions,
  inventoryMovements,
  models,
  orderItems,
  orders,
  variants,
} from './schema.ts';
import {
  SAMPLE_MODELS_42,
  SIZES,
  STYLE_PHOTOS,
  STYLES,
  type GarmentStyle,
} from '../shared/catalogConstants.ts';
import { hashPassword } from '../lib/security.ts';

let seedPromise: Promise<void> | null = null;

function dateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function timestampDaysAgo(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

export async function isSampleDataPurged(): Promise<boolean> {
  const rows = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, 'sample_data_purged'))
    .limit(1);
  return rows[0]?.value === 'true';
}

export async function ensureInitialSeed(clientMarkedPurged = false): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      if (clientMarkedPurged) {
        await db
          .insert(appSettings)
          .values({ key: 'sample_data_purged', value: 'true' })
          .onConflictDoUpdate({
            target: appSettings.key,
            set: { value: 'true', updatedAt: new Date() },
          });
        return;
      }

      const settings = await db.select().from(appSettings);
      const map = new Map(settings.map((s) => [s.key, s.value]));
      if (map.get('sample_data_purged') === 'true' || map.get('sample_data_initialized') === 'true') {
        return;
      }

      const existingModels = await db.select({ id: models.id }).from(models).limit(1);
      if (existingModels.length > 0) {
        await db
          .insert(appSettings)
          .values({ key: 'sample_data_initialized', value: 'true' })
          .onConflictDoNothing();
        return;
      }

      // 1. Seed 42 models
      const insertedModels = await db
        .insert(models)
        .values(
          SAMPLE_MODELS_42.map((m) => ({
            code: m.code,
            name: m.name,
            description: m.description,
            embroideryType: m.embroideryType,
            material: m.material,
            basePriceBlusa: m.baseBlusa,
            basePriceHipil: m.baseHipil,
            basePriceHipilTipoTerno: m.baseHipilTipoTerno,
            basePriceTerno: m.baseTerno,
            photos: [
              STYLE_PHOTOS.hipil,
              STYLE_PHOTOS.blusa,
              STYLE_PHOTOS.hipil_tipo_terno,
              STYLE_PHOTOS.terno,
            ],
            featured: m.featured,
            active: true,
            isSample: true,
          })),
        )
        .returning();

      // 2. Seed all 42 * 4 * 7 = 1,176 variants in chunks
      const allVariantRows: Array<typeof variants.$inferInsert> = [];
      insertedModels.forEach((model, mIdx) => {
        const basePrices: Record<GarmentStyle, number> = {
          blusa: model.basePriceBlusa,
          hipil: model.basePriceHipil,
          hipil_tipo_terno: model.basePriceHipilTipoTerno,
          terno: model.basePriceTerno,
        };

        STYLES.forEach((styleObj, sIdx) => {
          SIZES.forEach((sizeObj, szIdx) => {
            const hashNum = (mIdx * 31 + sIdx * 13 + szIdx * 7) % 19;
            // Realistic stock distribution: most have 4-14, some low stock (1-2), a few 0
            let stockAvailable = 4 + (hashNum % 10);
            if (mIdx < 6 && szIdx === 2 && sIdx <= 1) stockAvailable = 2; // High demand M low stock
            if (mIdx === 0 && sIdx === 3 && szIdx === 3) stockAvailable = 1; // Terno L low stock
            if (mIdx === 2 && sIdx === 0 && szIdx === 1) stockAvailable = 0; // Out of stock example
            if (mIdx === 4 && sIdx === 2 && szIdx === 4) stockAvailable = 0; // Out of stock example

            const price = basePrices[styleObj.id] + sizeObj.priceDelta;
            const unitCost = Math.round(price * styleObj.defaultCostRatio);
            const sku = `${model.code.replace('MOD-', 'M')}-${styleObj.shortCode}-${sizeObj.id}`;

            allVariantRows.push({
              modelId: model.id,
              style: styleObj.id,
              size: sizeObj.id,
              sku,
              price,
              unitCost,
              stockAvailable,
              stockReserved: mIdx < 5 && szIdx === 2 && sIdx === 1 ? 1 : 0,
              minStockAlert: 3,
              isSample: true,
            });
          });
        });
      });

      const insertedVariants: Array<typeof variants.$inferSelect> = [];
      const chunkSize = 200;
      for (let i = 0; i < allVariantRows.length; i += chunkSize) {
        const batch = await db
          .insert(variants)
          .values(allVariantRows.slice(i, i + chunkSize))
          .returning();
        insertedVariants.push(...batch);
      }

      // 3. Seed sample employees (for role access & employee module showcase)
      await db
        .insert(employees)
        .values([
          {
            fullName: 'María Elena Pech',
            username: 'admin.merida',
            passwordHash: hashPassword('Artesanal2026!'),
            role: 'admin',
            phone: '529991234567',
            email: 'direccion@ropaartesanal.mx',
            active: true,
            isSample: true,
          },
          {
            fullName: 'Carlos Armando Uc',
            username: 'almacen.taller',
            passwordHash: hashPassword('Almacen2026!'),
            role: 'almacen',
            phone: '529992345678',
            email: 'almacen@ropaartesanal.mx',
            active: true,
            isSample: true,
          },
          {
            fullName: 'Sofía Guadalupe Canul',
            username: 'ventas.boutique',
            passwordHash: hashPassword('Ventas2026!'),
            role: 'ventas',
            phone: '529993456789',
            email: 'ventas@ropaartesanal.mx',
            active: true,
            isSample: true,
          },
          {
            fullName: 'Lucía Beatriz Tun',
            username: 'ventas.whatsapp',
            passwordHash: hashPassword('WhatsApp2026!'),
            role: 'ventas',
            phone: '529994567890',
            email: 'pedidos@ropaartesanal.mx',
            active: true,
            isSample: true,
          },
        ])
        .onConflictDoNothing();

      // 4. Seed CRM customers
      const insertedCustomers = await db
        .insert(customers)
        .values([
          { fullName: 'Ana Sofía Cámara', phone: '9991452210', email: 'ana.camara@correo.mx', address: 'Calle 60 #412, Centro', city: 'Mérida', state: 'Yucatán', postalCode: '97000', frequentSize: 'M', notes: 'Prefiere lino blanco y entregas en tienda.', isSample: true },
          { fullName: 'Fernanda Morales Ruiz', phone: '5548921134', email: 'fer.morales@correo.mx', address: 'Av. Álvaro Obregón 185, Roma Norte', city: 'Ciudad de México', state: 'CDMX', postalCode: '06700', frequentSize: 'S', notes: 'Compra ternos para eventos culturales.', isSample: true },
          { fullName: 'Valeria Castillo Pacheco', phone: '9982134488', email: 'valeria.cp@correo.mx', address: 'Sm 15 Mz 4 Lt 12, Av. Cobá', city: 'Cancún', state: 'Quintana Roo', postalCode: '77500', frequentSize: 'L', notes: 'Clienta frecuente de blusas bordadas.', isSample: true },
          { fullName: 'Gabriela Zapata Herrera', phone: '9992887612', email: 'gaby.zapata@correo.mx', address: 'Calle 21 #118, Col. México', city: 'Mérida', state: 'Yucatán', postalCode: '97125', frequentSize: 'M', notes: 'Solicita empaque de regalo.', isSample: true },
          { fullName: 'Patricia Domínguez Vela', phone: '3314569087', email: 'paty.vela@correo.mx', address: 'Av. Chapultepec Sur 220', city: 'Guadalajara', state: 'Jalisco', postalCode: '44160', frequentSize: 'XL', notes: 'Envíos por DHL Express.', isSample: true },
          { fullName: 'Mariana Alcocer Díaz', phone: '9993104455', email: 'mariana.alcocer@correo.mx', address: 'Fracc. Las Américas Calle 53 #890', city: 'Mérida', state: 'Yucatán', postalCode: '97302', frequentSize: 'S', notes: 'Pedidos para grupo folklórico.', isSample: true },
          { fullName: 'Rocío Escalante Burgos', phone: '8119823341', email: 'rocio.escalante@correo.mx', address: 'Calzada del Valle 310, Del Valle', city: 'San Pedro Garza García', state: 'Nuevo León', postalCode: '66220', frequentSize: 'M', notes: 'Prefiere Hipil tipo Terno.', isSample: true },
          { fullName: 'Claudia Peniche Solís', phone: '9811245670', email: 'claudia.peniche@correo.mx', address: 'Calle 10 #254, Centro Histórico', city: 'Campeche', state: 'Campeche', postalCode: '24000', frequentSize: 'L', notes: 'Paga por transferencia SPEI.', isSample: true },
        ])
        .returning();

      // Helper to find variant
      const findVar = (modelIdx: number, style: GarmentStyle, size: string) => {
        const m = insertedModels[modelIdx % insertedModels.length];
        return (
          insertedVariants.find((v) => v.modelId === m.id && v.style === style && v.size === size) ||
          insertedVariants[0]
        );
      };

      // 5. Seed 16 realistic orders across the last 28 days
      const sampleOrderDefs: Array<{
        daysAgo: number;
        custIdx: number;
        channel: string;
        status: string;
        paymentMethod: string;
        deliveryType: string;
        carrier?: string;
        trackingNumber?: string;
        paidRatio: number;
        items: Array<{ modelIdx: number; style: GarmentStyle; size: string; qty: number }>;
      }> = [
        { daysAgo: 0, custIdx: 0, channel: 'tienda_online', status: 'nuevo', paymentMethod: 'transferencia', deliveryType: 'tienda', paidRatio: 0, items: [{ modelIdx: 0, style: 'hipil', size: 'M', qty: 1 }, { modelIdx: 1, style: 'blusa', size: 'M', qty: 2 }] },
        { daysAgo: 1, custIdx: 1, channel: 'whatsapp', status: 'anticipo_pagado', paymentMethod: 'transferencia', deliveryType: 'envio', carrier: 'DHL Express', paidRatio: 0.5, items: [{ modelIdx: 2, style: 'terno', size: 'S', qty: 1 }] },
        { daysAgo: 2, custIdx: 2, channel: 'tienda_online', status: 'en_confeccion', paymentMethod: 'tarjeta', deliveryType: 'envio', carrier: 'Estafeta', paidRatio: 1, items: [{ modelIdx: 7, style: 'hipil_tipo_terno', size: 'L', qty: 1 }, { modelIdx: 3, style: 'blusa', size: 'L', qty: 1 }] },
        { daysAgo: 3, custIdx: 3, channel: 'mostrador', status: 'listo_envio', paymentMethod: 'efectivo', deliveryType: 'tienda', paidRatio: 1, items: [{ modelIdx: 15, style: 'hipil', size: 'M', qty: 1 }] },
        { daysAgo: 4, custIdx: 4, channel: 'tienda_online', status: 'enviado', paymentMethod: 'tarjeta', deliveryType: 'envio', carrier: 'DHL Express', trackingNumber: 'DHL-8841209341', paidRatio: 1, items: [{ modelIdx: 24, style: 'terno', size: 'XL', qty: 1 }] },
        { daysAgo: 5, custIdx: 5, channel: 'whatsapp', status: 'entregado', paymentMethod: 'transferencia', deliveryType: 'tienda', paidRatio: 1, items: [{ modelIdx: 0, style: 'blusa', size: 'S', qty: 3 }, { modelIdx: 4, style: 'hipil', size: 'S', qty: 2 }] },
        { daysAgo: 7, custIdx: 6, channel: 'tienda_online', status: 'entregado', paymentMethod: 'tarjeta', deliveryType: 'envio', carrier: 'FedEx', trackingNumber: 'FDX-7719023482', paidRatio: 1, items: [{ modelIdx: 41, style: 'hipil_tipo_terno', size: 'M', qty: 1 }] },
        { daysAgo: 9, custIdx: 7, channel: 'telefono', status: 'entregado', paymentMethod: 'transferencia', deliveryType: 'envio', carrier: 'Estafeta', trackingNumber: 'EST-552019483', paidRatio: 1, items: [{ modelIdx: 5, style: 'hipil', size: 'L', qty: 2 }, { modelIdx: 8, style: 'blusa', size: 'L', qty: 1 }] },
        { daysAgo: 11, custIdx: 0, channel: 'mostrador', status: 'entregado', paymentMethod: 'efectivo', deliveryType: 'tienda', paidRatio: 1, items: [{ modelIdx: 1, style: 'hipil_tipo_terno', size: 'M', qty: 1 }] },
        { daysAgo: 14, custIdx: 1, channel: 'tienda_online', status: 'entregado', paymentMethod: 'tarjeta', deliveryType: 'envio', carrier: 'DHL Express', trackingNumber: 'DHL-8839102211', paidRatio: 1, items: [{ modelIdx: 15, style: 'terno', size: 'S', qty: 1 }, { modelIdx: 6, style: 'blusa', size: 'S', qty: 1 }] },
        { daysAgo: 17, custIdx: 2, channel: 'whatsapp', status: 'entregado', paymentMethod: 'transferencia', deliveryType: 'envio', carrier: 'Paquetexpress', trackingNumber: 'PQX-9930122', paidRatio: 1, items: [{ modelIdx: 12, style: 'hipil', size: 'L', qty: 1 }, { modelIdx: 16, style: 'blusa', size: 'M', qty: 2 }] },
        { daysAgo: 20, custIdx: 4, channel: 'tienda_online', status: 'entregado', paymentMethod: 'tarjeta', deliveryType: 'envio', carrier: 'DHL Express', trackingNumber: 'DHL-8834401920', paidRatio: 1, items: [{ modelIdx: 19, style: 'hipil_tipo_terno', size: 'XL', qty: 1 }] },
        { daysAgo: 23, custIdx: 5, channel: 'mostrador', status: 'entregado', paymentMethod: 'efectivo', deliveryType: 'tienda', paidRatio: 1, items: [{ modelIdx: 2, style: 'blusa', size: 'M', qty: 2 }, { modelIdx: 3, style: 'hipil', size: 'M', qty: 1 }] },
        { daysAgo: 26, custIdx: 6, channel: 'tienda_online', status: 'entregado', paymentMethod: 'transferencia', deliveryType: 'envio', carrier: 'FedEx', trackingNumber: 'FDX-7710023991', paidRatio: 1, items: [{ modelIdx: 41, style: 'terno', size: 'M', qty: 1 }] },
        { daysAgo: 28, custIdx: 3, channel: 'whatsapp', status: 'cancelado', paymentMethod: 'whatsapp_pendiente', deliveryType: 'tienda', paidRatio: 0, items: [{ modelIdx: 10, style: 'blusa', size: 'XS', qty: 1 }] },
      ];

      const financeRows: Array<typeof financialTransactions.$inferInsert> = [];
      const movementRows: Array<typeof inventoryMovements.$inferInsert> = [];

      for (let i = 0; i < sampleOrderDefs.length; i++) {
        const def = sampleOrderDefs[i];
        const cust = insertedCustomers[def.custIdx];
        const folio = `RA-2026-${String(i + 1).padStart(4, '0')}`;
        const shippingCost = def.deliveryType === 'envio' ? 180 : 0;

        let subtotal = 0;
        const resolvedItems = def.items.map((it) => {
          const v = findVar(it.modelIdx, it.style, it.size);
          const m = insertedModels.find((mod) => mod.id === v.modelId)!;
          const lineTotal = v.price * it.qty;
          subtotal += lineTotal;
          return { variant: v, model: m, qty: it.qty, lineTotal };
        });

        const total = subtotal + shippingCost;
        const amountPaid = Math.round(total * def.paidRatio);
        const createdDate = timestampDaysAgo(def.daysAgo);

        const [orderRow] = await db
          .insert(orders)
          .values({
            folio,
            customerId: cust.id,
            customerName: cust.fullName,
            customerPhone: cust.phone,
            customerEmail: cust.email,
            channel: def.channel,
            status: def.status,
            subtotal,
            shippingCost,
            total,
            amountPaid,
            paymentMethod: def.paymentMethod,
            deliveryType: def.deliveryType,
            shippingAddress: def.deliveryType === 'envio' ? `${cust.address}, ${cust.city}, ${cust.state} CP ${cust.postalCode}` : 'Entrega en boutique Mérida',
            carrier: def.carrier || null,
            trackingNumber: def.trackingNumber || null,
            notes: def.status === 'anticipo_pagado' ? 'Anticipo 50% confirmado por comprobante.' : null,
            isSample: true,
            createdAt: createdDate,
            updatedAt: createdDate,
          })
          .returning();

        await db.insert(orderItems).values(
          resolvedItems.map((ri) => ({
            orderId: orderRow.id,
            variantId: ri.variant.id,
            modelId: ri.model.id,
            modelName: ri.model.name,
            sku: ri.variant.sku,
            style: ri.variant.style,
            size: ri.variant.size,
            quantity: ri.qty,
            unitPrice: ri.variant.price,
            unitCost: ri.variant.unitCost,
            lineTotal: ri.lineTotal,
          })),
        );

        if (amountPaid > 0 && def.status !== 'cancelado') {
          financeRows.push({
            type: 'ingreso',
            category: def.paidRatio < 1 ? 'anticipo' : 'venta_tienda',
            amount: amountPaid,
            paymentMethod: def.paymentMethod === 'whatsapp_pendiente' ? 'transferencia' : def.paymentMethod,
            description: `${def.paidRatio < 1 ? 'Anticipo' : 'Pago'} pedido ${folio} - ${cust.fullName}`,
            orderId: orderRow.id,
            orderFolio: folio,
            transactionDate: dateDaysAgo(def.daysAgo),
            recordedBy: 'Sofía Guadalupe Canul',
            isSample: true,
            createdAt: createdDate,
          });
        }

        if (i < 8) {
          const firstVar = resolvedItems[0].variant;
          movementRows.push({
            variantId: firstVar.id,
            type: def.status === 'entregado' ? 'salida_venta' : 'apartado_pedido',
            quantity: -resolvedItems[0].qty,
            notes: `Movimiento asociado al pedido ${folio}`,
            referenceFolio: folio,
            performedBy: 'Sistema de Pedidos',
            isSample: true,
            createdAt: createdDate,
          });
        }
      }

      // 6. Seed operating expenses (Egresos) + production workshop entries
      const expenseSeed: Array<{ daysAgo: number; category: string; amount: number; method: string; desc: string }> = [
        { daysAgo: 1, category: 'telas', amount: 6400, method: 'transferencia', desc: 'Compra de 45 metros de lino blanco flameado' },
        { daysAgo: 3, category: 'bordados', amount: 4200, method: 'efectivo', desc: 'Pago a maestras bordadoras de Maní (lote Xocbichuy)' },
        { daysAgo: 5, category: 'envios', amount: 1260, method: 'tarjeta', desc: 'Guías prepagadas DHL Express y Estafeta' },
        { daysAgo: 8, category: 'mano_obra', amount: 5800, method: 'transferencia', desc: 'Nómina semanal taller de corte y confección' },
        { daysAgo: 12, category: 'insumos', amount: 1850, method: 'efectivo', desc: 'Encaje de bolillo, hilos perlé y botones nácar' },
        { daysAgo: 15, category: 'gastos_operativos', amount: 4500, method: 'transferencia', desc: 'Renta y energía eléctrica boutique Mérida' },
        { daysAgo: 18, category: 'bordados', amount: 3900, method: 'efectivo', desc: 'Bordado fino de ternos de gala (lote Kimbilá)' },
        { daysAgo: 22, category: 'telas', amount: 5200, method: 'transferencia', desc: 'Rollo de algodón peinado y manta tradicional' },
        { daysAgo: 25, category: 'mano_obra', amount: 5600, method: 'transferencia', desc: 'Nómina quincenal taller de confección' },
      ];

      expenseSeed.forEach((e) => {
        financeRows.push({
          type: 'egreso',
          category: e.category,
          amount: e.amount,
          paymentMethod: e.method,
          description: e.desc,
          orderId: null,
          orderFolio: null,
          transactionDate: dateDaysAgo(e.daysAgo),
          recordedBy: 'María Elena Pech',
          isSample: true,
          createdAt: timestampDaysAgo(e.daysAgo),
        });
      });

      if (financeRows.length > 0) {
        await db.insert(financialTransactions).values(financeRows);
      }

      // Add workshop intake movements
      for (let k = 0; k < 5; k++) {
        const v = insertedVariants[k * 12];
        if (v) {
          movementRows.push({
            variantId: v.id,
            type: 'entrada_taller',
            quantity: 6,
            notes: `Ingreso de lote terminado desde taller de bordado`,
            referenceFolio: `LOTE-2026-0${k + 1}`,
            performedBy: 'Carlos Armando Uc',
            isSample: true,
            createdAt: timestampDaysAgo(k * 2 + 1),
          });
        }
      }

      if (movementRows.length > 0) {
        await db.insert(inventoryMovements).values(movementRows);
      }

      await db
        .insert(appSettings)
        .values({ key: 'sample_data_initialized', value: 'true' })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value: 'true', updatedAt: new Date() },
        });
    } finally {
      seedPromise = null;
    }
  })();

  return seedPromise;
}

export async function purgeSampleData(options: {
  purgeAll?: boolean;
  supabaseUrl?: string;
  supabaseKey?: string;
}) {
  const { purgeAll = false, supabaseUrl, supabaseKey } = options;

  // Delete sample data (or full business data) in safe foreign-key order
  if (purgeAll) {
    await db.delete(orderItems);
    await db.delete(financialTransactions);
    await db.delete(inventoryMovements);
    await db.delete(orders);
    await db.delete(customers);
    await db.delete(variants);
    await db.delete(models);
    await db.delete(employees).where(eq(employees.isSample, true));
  } else {
    // Delete sample orders (cascades order_items)
    await db.delete(financialTransactions).where(eq(financialTransactions.isSample, true));
    await db.delete(inventoryMovements).where(eq(inventoryMovements.isSample, true));
    await db.delete(orders).where(eq(orders.isSample, true));
    await db.delete(customers).where(eq(customers.isSample, true));
    await db.delete(variants).where(eq(variants.isSample, true));
    await db.delete(models).where(eq(models.isSample, true));
    await db.delete(employees).where(eq(employees.isSample, true));
  }

  // Persist permanent flag in PostgreSQL so sample data NEVER re-seeds
  await db
    .insert(appSettings)
    .values({ key: 'sample_data_purged', value: 'true' })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: 'true', updatedAt: new Date() },
    });

  // Also check stored Supabase config if not explicitly passed
  let effectiveUrl = supabaseUrl?.trim();
  let effectiveKey = supabaseKey?.trim();
  if (!effectiveUrl || !effectiveKey) {
    const settings = await db.select().from(appSettings);
    const map = new Map(settings.map((s) => [s.key, s.value]));
    effectiveUrl = effectiveUrl || map.get('supabase_url') || process.env['SUPABASE_URL'] || '';
    effectiveKey = effectiveKey || map.get('supabase_key') || process.env['SUPABASE_SERVICE_ROLE_KEY'] || '';
  }

  const supabaseReport: { attempted: boolean; clearedTables: string[]; errors: string[] } = {
    attempted: false,
    clearedTables: [],
    errors: [],
  };

  if (effectiveUrl && effectiveKey) {
    supabaseReport.attempted = true;
    const baseUrl = effectiveUrl.replace(/\/+$/, '');
    const tables = [
      'financial_transactions',
      'inventory_movements',
      'orders',
      'customers',
      'variants',
      'models',
      'employees',
    ];
    for (const table of tables) {
      try {
        const resp = await fetch(`${baseUrl}/rest/v1/${table}?is_sample=eq.true`, {
          method: 'DELETE',
          headers: {
            apikey: effectiveKey,
            Authorization: `Bearer ${effectiveKey}`,
            Prefer: 'return=minimal',
          },
        });
        if (resp.ok || resp.status === 404) {
          supabaseReport.clearedTables.push(table);
        } else {
          supabaseReport.errors.push(`${table}: HTTP ${resp.status}`);
        }
      } catch (err) {
        supabaseReport.errors.push(`${table}: ${err instanceof Error ? err.message : 'Error de red'}`);
      }
    }
  }

  return {
    purged: true,
    supabaseReport,
  };
}
