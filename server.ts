import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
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
} from './src/db/schema.ts';
import { ensureInitialSeed, isSampleDataPurged, purgeSampleData } from './src/db/seed.ts';
import {
  requireRole,
  requireStaffAuth,
  syncFirebaseUser,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  generateSecurePassword,
  hashPassword,
  signEmployeeToken,
  verifyPassword,
} from './src/lib/security.ts';
import {
  SIZES,
  STYLES,
  STYLE_PHOTOS,
  type GarmentStyle,
  type OrderStatus,
  type StaffRole,
} from './src/shared/catalogConstants.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '5mb' }));

// Helper to check client purge header & seed safely
async function maybeSeed(req: express.Request) {
  const clientPurged = req.headers['x-sample-purged'] === 'true';
  await ensureInitialSeed(clientPurged);
}

// ============================================================================
// SYSTEM & AUTHENTICATION ROUTES
// ============================================================================

app.get('/api/system/status', async (req, res) => {
  try {
    await maybeSeed(req);
    const purged = await isSampleDataPurged();
    const [sampleModels] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(models)
      .where(eq(models.isSample, true));
    const [totalModels] = await db.select({ count: sql<number>`count(*)::int` }).from(models);
    const [totalVariants] = await db.select({ count: sql<number>`count(*)::int` }).from(variants);
    const settings = await db.select().from(appSettings);
    const settingsMap = new Map(settings.map((s) => [s.key, s.value]));

    res.json({
      sampleDataPurged: purged,
      hasSampleData: (sampleModels?.count ?? 0) > 0,
      totalModels: totalModels?.count ?? 0,
      totalVariants: totalVariants?.count ?? 0,
      supabaseConfigured: Boolean(settingsMap.get('supabase_url') && settingsMap.get('supabase_key')),
      supabaseUrl: settingsMap.get('supabase_url') || '',
    });
  } catch (error) {
    console.error('Failed to get system status:', error);
    res.status(500).json({ error: 'No se pudo consultar el estado del sistema.' });
  }
});

app.post('/api/auth/google-sync', async (req, res) => {
  try {
    await maybeSeed(req);
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Token de Google requerido.' });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const decoded = await adminAuth.verifyIdToken(token);
    const requestedRole = req.body?.role as StaffRole | undefined;
    const validRole: StaffRole =
      requestedRole && ['admin', 'almacen', 'ventas'].includes(requestedRole)
        ? requestedRole
        : 'admin';

    const user = await syncFirebaseUser(
      decoded.uid,
      decoded.email || 'usuario@ropaartesanal.mx',
      decoded.name,
      validRole,
    );

    res.json({
      staff: {
        type: 'firebase',
        id: decoded.uid,
        name: user.displayName || user.email,
        email: user.email,
        role: validRole,
      },
    });
  } catch (error) {
    console.error('Google sync failed:', error);
    res.status(401).json({ error: 'No se pudo verificar la cuenta de Google.' });
  }
});

app.post('/api/auth/employee-login', async (req, res) => {
  try {
    await maybeSeed(req);
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      res.status(400).json({ error: 'Ingresa tu usuario y contraseña.' });
      return;
    }

    const rows = await db
      .select()
      .from(employees)
      .where(eq(employees.username, username))
      .limit(1);
    const emp = rows[0];

    if (!emp || !emp.active || !verifyPassword(password, emp.passwordHash)) {
      res.status(401).json({ error: 'Usuario o contraseña incorrectos, o cuenta desactivada.' });
      return;
    }

    const token = signEmployeeToken({
      employeeId: emp.id,
      username: emp.username,
      fullName: emp.fullName,
      role: emp.role as StaffRole,
    });

    res.json({
      token,
      staff: {
        type: 'employee',
        id: String(emp.id),
        name: emp.fullName,
        username: emp.username,
        email: emp.email || undefined,
        role: emp.role as StaffRole,
      },
    });
  } catch (error) {
    console.error('Employee login failed:', error);
    res.status(500).json({ error: 'No se pudo iniciar sesión.' });
  }
});

app.post('/api/auth/demo-access', async (req, res) => {
  try {
    await maybeSeed(req);
    const role = req.body?.role as StaffRole;
    if (!['admin', 'almacen', 'ventas'].includes(role)) {
      res.status(400).json({ error: 'Rol no válido.' });
      return;
    }
    const rows = await db
      .select()
      .from(employees)
      .where(and(eq(employees.role, role), eq(employees.active, true)))
      .limit(1);

    let emp = rows[0];
    if (!emp) {
      // If sample employees were purged, create a clean local admin/staff operator record if needed
      const fallbackUser = `operador.${role}`;
      const existingFallback = await db
        .select()
        .from(employees)
        .where(eq(employees.username, fallbackUser))
        .limit(1);
      if (existingFallback[0]) {
        emp = existingFallback[0];
      } else {
        const [created] = await db
          .insert(employees)
          .values({
            fullName:
              role === 'admin'
                ? 'Administrador Principal'
                : role === 'almacen'
                  ? 'Encargado de Almacén'
                  : 'Asesor de Ventas',
            username: fallbackUser,
            passwordHash: hashPassword(generateSecurePassword(12)),
            role,
            phone: '529990000000',
            active: true,
            isSample: false,
          })
          .returning();
        emp = created;
      }
    }

    const token = signEmployeeToken({
      employeeId: emp.id,
      username: emp.username,
      fullName: emp.fullName,
      role: emp.role as StaffRole,
    });

    res.json({
      token,
      staff: {
        type: 'employee',
        id: String(emp.id),
        name: emp.fullName,
        username: emp.username,
        email: emp.email || undefined,
        role: emp.role as StaffRole,
      },
    });
  } catch (error) {
    console.error('Demo access failed:', error);
    res.status(500).json({ error: 'No se pudo iniciar acceso rápido.' });
  }
});

app.post('/api/system/supabase-config', requireStaffAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const supabaseUrl = String(req.body?.supabaseUrl || '').trim();
    const supabaseKey = String(req.body?.supabaseKey || '').trim();

    if (supabaseUrl) {
      await db
        .insert(appSettings)
        .values({ key: 'supabase_url', value: supabaseUrl })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value: supabaseUrl, updatedAt: new Date() },
        });
    }
    if (supabaseKey) {
      await db
        .insert(appSettings)
        .values({ key: 'supabase_key', value: supabaseKey })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value: supabaseKey, updatedAt: new Date() },
        });
    }

    res.json({ ok: true, supabaseConfigured: Boolean(supabaseUrl && supabaseKey) });
  } catch (error) {
    console.error('Supabase config save failed:', error);
    res.status(500).json({ error: 'No se pudo guardar la configuración de Supabase.' });
  }
});

app.post('/api/system/purge-sample-data', requireStaffAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const purgeAll = Boolean(req.body?.purgeAll);
    const supabaseUrl = typeof req.body?.supabaseUrl === 'string' ? req.body.supabaseUrl : undefined;
    const supabaseKey = typeof req.body?.supabaseKey === 'string' ? req.body.supabaseKey : undefined;

    const result = await purgeSampleData({ purgeAll, supabaseUrl, supabaseKey });
    res.json(result);
  } catch (error) {
    console.error('Purge sample data failed:', error);
    res.status(500).json({ error: 'No se pudieron borrar los datos de muestra.' });
  }
});

// ============================================================================
// PUBLIC STOREFRONT ROUTES (CLIENTE)
// ============================================================================

app.get('/api/store/catalog', async (req, res) => {
  try {
    await maybeSeed(req);
    const allModels = await db
      .select()
      .from(models)
      .where(eq(models.active, true))
      .orderBy(models.code);
    const allVariants = await db.select().from(variants);

    const variantsByModel = new Map<number, Array<typeof variants.$inferSelect>>();
    for (const v of allVariants) {
      const list = variantsByModel.get(v.modelId) || [];
      list.push(v);
      variantsByModel.set(v.modelId, list);
    }

    const catalog = allModels.map((m) => ({
      ...m,
      variants: variantsByModel.get(m.id) || [],
    }));

    res.json({ models: catalog });
  } catch (error) {
    console.error('Failed to load store catalog:', error);
    res.status(500).json({ error: 'No se pudo cargar el catálogo.' });
  }
});

async function createOrderCore(params: {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  channel: string;
  paymentMethod: string;
  deliveryType: string;
  shippingAddress?: string;
  notes?: string;
  amountPaid?: number;
  performedBy: string;
  items: Array<{ variantId: number; quantity: number }>;
}) {
  if (!params.items || params.items.length === 0) {
    throw new Error('Debes incluir al menos una prenda en el pedido.');
  }

  const variantIds = params.items.map((i) => i.variantId);
  const variantRows = await db
    .select()
    .from(variants)
    .where(inArray(variants.id, variantIds));
  const variantMap = new Map(variantRows.map((v) => [v.id, v]));

  const modelIds = [...new Set(variantRows.map((v) => v.modelId))];
  const modelRows = await db.select().from(models).where(inArray(models.id, modelIds));
  const modelMap = new Map(modelRows.map((m) => [m.id, m]));

  let subtotal = 0;
  const preparedItems: Array<{
    variant: typeof variants.$inferSelect;
    modelName: string;
    quantity: number;
    lineTotal: number;
  }> = [];

  for (const item of params.items) {
    const qty = Math.max(1, Math.floor(Number(item.quantity)));
    const v = variantMap.get(item.variantId);
    if (!v) throw new Error('Una de las variantes seleccionadas ya no existe.');
    if (v.stockAvailable < qty) {
      const mod = modelMap.get(v.modelId);
      throw new Error(
        `Stock insuficiente para ${mod?.name || v.sku} (${v.sku}). Disponible: ${v.stockAvailable}.`,
      );
    }
    const lineTotal = v.price * qty;
    subtotal += lineTotal;
    preparedItems.push({
      variant: v,
      modelName: modelMap.get(v.modelId)?.name || v.sku,
      quantity: qty,
      lineTotal,
    });
  }

  const shippingCost = params.deliveryType === 'envio' ? (subtotal >= 2500 ? 0 : 180) : 0;
  const total = subtotal + shippingCost;
  const amountPaid = Math.max(0, Math.min(total, Math.round(Number(params.amountPaid || 0))));
  const initialStatus: OrderStatus =
    amountPaid >= total && total > 0
      ? 'en_confeccion'
      : amountPaid > 0
        ? 'anticipo_pagado'
        : 'nuevo';

  // Upsert / locate customer by phone
  const cleanPhone = params.customerPhone.trim();
  const existingCustomer = await db
    .select()
    .from(customers)
    .where(eq(customers.phone, cleanPhone))
    .limit(1);

  let customerId: number;
  if (existingCustomer[0]) {
    customerId = existingCustomer[0].id;
    await db
      .update(customers)
      .set({
        fullName: params.customerName.trim(),
        email: params.customerEmail?.trim() || existingCustomer[0].email,
        address: params.shippingAddress?.trim() || existingCustomer[0].address,
        frequentSize: preparedItems[0].variant.size,
      })
      .where(eq(customers.id, customerId));
  } else {
    const [createdCustomer] = await db
      .insert(customers)
      .values({
        fullName: params.customerName.trim(),
        phone: cleanPhone,
        email: params.customerEmail?.trim() || null,
        address: params.shippingAddress?.trim() || null,
        frequentSize: preparedItems[0].variant.size,
        isSample: false,
      })
      .returning();
    customerId = createdCustomer.id;
  }

  // Generate unique folio
  const [countRes] = await db.select({ count: sql<number>`count(*)::int` }).from(orders);
  const seq = (countRes?.count ?? 0) + 1;
  const randomSuffix = Math.floor(10 + Math.random() * 89);
  const folio = `RA-2026-${String(seq).padStart(4, '0')}-${randomSuffix}`;

  const [newOrder] = await db
    .insert(orders)
    .values({
      folio,
      customerId,
      customerName: params.customerName.trim(),
      customerPhone: cleanPhone,
      customerEmail: params.customerEmail?.trim() || null,
      channel: params.channel,
      status: initialStatus,
      subtotal,
      shippingCost,
      total,
      amountPaid,
      paymentMethod: params.paymentMethod,
      deliveryType: params.deliveryType,
      shippingAddress:
        params.deliveryType === 'envio'
          ? params.shippingAddress?.trim() || 'Por confirmar'
          : 'Entrega en tienda Mérida',
      notes: params.notes?.trim() || null,
      isSample: false,
    })
    .returning();

  const insertedOrderItems = await db
    .insert(orderItems)
    .values(
      preparedItems.map((pi) => ({
        orderId: newOrder.id,
        variantId: pi.variant.id,
        modelId: pi.variant.modelId,
        modelName: pi.modelName,
        sku: pi.variant.sku,
        style: pi.variant.style,
        size: pi.variant.size,
        quantity: pi.quantity,
        unitPrice: pi.variant.price,
        unitCost: pi.variant.unitCost,
        lineTotal: pi.lineTotal,
      })),
    )
    .returning();

  // Automatic stock reservation (apartado) for each exact variant
  for (const pi of preparedItems) {
    await db
      .update(variants)
      .set({
        stockAvailable: sql`${variants.stockAvailable} - ${pi.quantity}`,
        stockReserved: sql`${variants.stockReserved} + ${pi.quantity}`,
        updatedAt: new Date(),
      })
      .where(eq(variants.id, pi.variant.id));

    await db.insert(inventoryMovements).values({
      variantId: pi.variant.id,
      type: 'apartado_pedido',
      quantity: -pi.quantity,
      notes: `Apartado automático por pedido ${folio} (${params.customerName.trim()})`,
      referenceFolio: folio,
      performedBy: params.performedBy,
      isSample: false,
    });
  }

  // Record income transaction if paid / deposit received
  if (amountPaid > 0) {
    await db.insert(financialTransactions).values({
      type: 'ingreso',
      category: amountPaid >= total ? 'venta_tienda' : 'anticipo',
      amount: amountPaid,
      paymentMethod: params.paymentMethod === 'whatsapp_pendiente' ? 'transferencia' : params.paymentMethod,
      description: `${amountPaid >= total ? 'Pago completo' : 'Anticipo'} pedido ${folio} - ${params.customerName.trim()}`,
      orderId: newOrder.id,
      orderFolio: folio,
      transactionDate: new Date().toISOString().slice(0, 10),
      recordedBy: params.performedBy,
      isSample: false,
    });
  }

  return { ...newOrder, items: insertedOrderItems };
}

app.post('/api/store/orders', async (req, res) => {
  try {
    await maybeSeed(req);
    const {
      customerName,
      customerPhone,
      customerEmail,
      paymentMethod,
      deliveryType,
      shippingAddress,
      notes,
      items,
      payNow,
    } = req.body || {};

    if (!customerName || !customerPhone) {
      res.status(400).json({ error: 'Nombre y teléfono de contacto son obligatorios.' });
      return;
    }

    // If customer chooses tarjeta or online transfer confirmation, compute subtotal for full payment if payNow is true
    let amountPaid = 0;
    if (payNow && Array.isArray(items) && items.length > 0) {
      const vIds = items.map((i: { variantId: number }) => Number(i.variantId));
      const vRows = await db.select().from(variants).where(inArray(variants.id, vIds));
      const map = new Map(vRows.map((v) => [v.id, v.price]));
      const sub = items.reduce(
        (acc: number, it: { variantId: number; quantity: number }) =>
          acc + (map.get(Number(it.variantId)) || 0) * Math.max(1, Number(it.quantity)),
        0,
      );
      const ship = deliveryType === 'envio' ? (sub >= 2500 ? 0 : 180) : 0;
      amountPaid = sub + ship;
    }

    const order = await createOrderCore({
      customerName,
      customerPhone,
      customerEmail,
      channel: 'tienda_online',
      paymentMethod: paymentMethod || 'whatsapp_pendiente',
      deliveryType: deliveryType || 'envio',
      shippingAddress,
      notes,
      amountPaid,
      performedBy: 'Tienda en Línea',
      items,
    });

    res.status(201).json({ order });
  } catch (error) {
    console.error('Store order creation failed:', error);
    const msg = error instanceof Error ? error.message : 'No se pudo registrar el pedido.';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/store/orders/track/:folio', async (req, res) => {
  try {
    await maybeSeed(req);
    const folio = req.params.folio.trim().toUpperCase();
    const rows = await db
      .select()
      .from(orders)
      .where(sql`upper(${orders.folio}) = ${folio}`)
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'No encontramos un pedido con ese número de folio.' });
      return;
    }

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, rows[0].id));
    res.json({
      order: {
        folio: rows[0].folio,
        customerName: rows[0].customerName,
        status: rows[0].status,
        channel: rows[0].channel,
        subtotal: rows[0].subtotal,
        shippingCost: rows[0].shippingCost,
        total: rows[0].total,
        amountPaid: rows[0].amountPaid,
        deliveryType: rows[0].deliveryType,
        carrier: rows[0].carrier,
        trackingNumber: rows[0].trackingNumber,
        createdAt: rows[0].createdAt,
        updatedAt: rows[0].updatedAt,
        items,
      },
    });
  } catch (error) {
    console.error('Track order failed:', error);
    res.status(500).json({ error: 'No se pudo consultar el seguimiento del pedido.' });
  }
});

// ============================================================================
// INVENTORY & MASTER CATALOG ROUTES (ALMACÉN + ADMIN)
// ============================================================================

app.get('/api/inventory/overview', requireStaffAuth, requireRole('admin', 'almacen', 'ventas'), async (req: AuthRequest, res) => {
  try {
    await maybeSeed(req);
    const allModels = await db.select().from(models).orderBy(models.code);
    const allVariants = await db.select().from(variants).orderBy(variants.sku);
    const recentMovements = await db
      .select()
      .from(inventoryMovements)
      .orderBy(desc(inventoryMovements.createdAt))
      .limit(100);

    const modelNameMap = new Map(allModels.map((m) => [m.id, m.name]));
    const variantMap = new Map(allVariants.map((v) => [v.id, v]));

    let totalAvailable = 0;
    let totalReserved = 0;
    let totalCostValuation = 0;
    let totalRetailValuation = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const v of allVariants) {
      totalAvailable += v.stockAvailable;
      totalReserved += v.stockReserved;
      totalCostValuation += (v.stockAvailable + v.stockReserved) * v.unitCost;
      totalRetailValuation += (v.stockAvailable + v.stockReserved) * v.price;
      if (v.stockAvailable === 0) outOfStockCount++;
      else if (v.stockAvailable <= v.minStockAlert) lowStockCount++;
    }

    const enrichedMovements = recentMovements.map((mv) => {
      const v = variantMap.get(mv.variantId);
      return {
        ...mv,
        sku: v?.sku || 'N/A',
        style: v?.style || '',
        size: v?.size || '',
        modelName: v ? modelNameMap.get(v.modelId) || '' : '',
      };
    });

    res.json({
      models: allModels,
      variants: allVariants,
      movements: enrichedMovements,
      summary: {
        totalModels: allModels.length,
        totalVariants: allVariants.length,
        totalAvailable,
        totalReserved,
        lowStockCount,
        outOfStockCount,
        totalCostValuation,
        totalRetailValuation,
      },
    });
  } catch (error) {
    console.error('Inventory overview failed:', error);
    res.status(500).json({ error: 'No se pudo cargar el inventario.' });
  }
});

app.post('/api/inventory/models', requireStaffAuth, requireRole('admin', 'almacen'), async (req: AuthRequest, res) => {
  try {
    const {
      code,
      name,
      description,
      embroideryType,
      material,
      basePriceBlusa,
      basePriceHipil,
      basePriceHipilTipoTerno,
      basePriceTerno,
      initialStock,
      photos,
      featured,
    } = req.body || {};

    if (!code || !name) {
      res.status(400).json({ error: 'Código y nombre del modelo son obligatorios.' });
      return;
    }

    const cleanCode = String(code).trim().toUpperCase();
    const prices: Record<GarmentStyle, number> = {
      blusa: Math.max(100, Number(basePriceBlusa) || 650),
      hipil: Math.max(100, Number(basePriceHipil) || 1200),
      hipil_tipo_terno: Math.max(100, Number(basePriceHipilTipoTerno) || 2100),
      terno: Math.max(100, Number(basePriceTerno) || 4500),
    };

    const [createdModel] = await db
      .insert(models)
      .values({
        code: cleanCode,
        name: String(name).trim(),
        description: String(description || 'Prenda artesanal yucateca bordada.').trim(),
        embroideryType: String(embroideryType || 'Punto de cruz (Xocbichuy)').trim(),
        material: String(material || 'Lino 100% artesanal').trim(),
        basePriceBlusa: prices.blusa,
        basePriceHipil: prices.hipil,
        basePriceHipilTipoTerno: prices.hipil_tipo_terno,
        basePriceTerno: prices.terno,
        photos:
          Array.isArray(photos) && photos.length > 0
            ? photos
            : [
                STYLE_PHOTOS.hipil,
                STYLE_PHOTOS.blusa,
                STYLE_PHOTOS.hipil_tipo_terno,
                STYLE_PHOTOS.terno,
              ],
        featured: Boolean(featured),
        active: true,
        isSample: false,
      })
      .returning();

    const initStockNum = Math.max(0, Math.floor(Number(initialStock ?? 5)));
    const newVariants: Array<typeof variants.$inferInsert> = [];
    for (const st of STYLES) {
      for (const sz of SIZES) {
        const price = prices[st.id] + sz.priceDelta;
        const unitCost = Math.round(price * st.defaultCostRatio);
        const sku = `${cleanCode.replace('MOD-', 'M')}-${st.shortCode}-${sz.id}`;
        newVariants.push({
          modelId: createdModel.id,
          style: st.id,
          size: sz.id,
          sku,
          price,
          unitCost,
          stockAvailable: initStockNum,
          stockReserved: 0,
          minStockAlert: 3,
          isSample: false,
        });
      }
    }

    const createdVariants = await db.insert(variants).values(newVariants).returning();
    res.status(201).json({ model: createdModel, variants: createdVariants });
  } catch (error) {
    console.error('Create model failed:', error);
    res.status(400).json({ error: 'No se pudo crear el modelo. Verifica que el código no esté duplicado.' });
  }
});

app.put('/api/inventory/models/:id', requireStaffAuth, requireRole('admin', 'almacen'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const {
      name,
      description,
      embroideryType,
      material,
      basePriceBlusa,
      basePriceHipil,
      basePriceHipilTipoTerno,
      basePriceTerno,
      photos,
      featured,
      active,
      syncVariantPrices,
    } = req.body || {};

    const [updated] = await db
      .update(models)
      .set({
        name: String(name).trim(),
        description: String(description).trim(),
        embroideryType: String(embroideryType).trim(),
        material: String(material).trim(),
        basePriceBlusa: Number(basePriceBlusa),
        basePriceHipil: Number(basePriceHipil),
        basePriceHipilTipoTerno: Number(basePriceHipilTipoTerno),
        basePriceTerno: Number(basePriceTerno),
        ...(Array.isArray(photos) && photos.length > 0 ? { photos } : {}),
        featured: Boolean(featured),
        active: active !== false,
      })
      .where(eq(models.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Modelo no encontrado.' });
      return;
    }

    if (syncVariantPrices) {
      const prices: Record<GarmentStyle, number> = {
        blusa: updated.basePriceBlusa,
        hipil: updated.basePriceHipil,
        hipil_tipo_terno: updated.basePriceHipilTipoTerno,
        terno: updated.basePriceTerno,
      };
      for (const st of STYLES) {
        for (const sz of SIZES) {
          const newPrice = prices[st.id] + sz.priceDelta;
          await db
            .update(variants)
            .set({ price: newPrice, updatedAt: new Date() })
            .where(and(eq(variants.modelId, id), eq(variants.style, st.id), eq(variants.size, sz.id)));
        }
      }
    }

    res.json({ model: updated });
  } catch (error) {
    console.error('Update model failed:', error);
    res.status(500).json({ error: 'No se pudo actualizar el modelo.' });
  }
});

app.delete('/api/inventory/models/:id', requireStaffAuth, requireRole('admin', 'almacen'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(models).where(eq(models.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete model failed:', error);
    res.status(500).json({ error: 'No se pudo eliminar el modelo.' });
  }
});

app.put('/api/inventory/variants/:id', requireStaffAuth, requireRole('admin', 'almacen'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { price, unitCost, minStockAlert, stockAvailable } = req.body || {};
    const [updated] = await db
      .update(variants)
      .set({
        ...(price !== undefined ? { price: Math.max(0, Number(price)) } : {}),
        ...(unitCost !== undefined ? { unitCost: Math.max(0, Number(unitCost)) } : {}),
        ...(minStockAlert !== undefined ? { minStockAlert: Math.max(0, Number(minStockAlert)) } : {}),
        ...(stockAvailable !== undefined ? { stockAvailable: Math.max(0, Number(stockAvailable)) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(variants.id, id))
      .returning();

    res.json({ variant: updated });
  } catch (error) {
    console.error('Update variant failed:', error);
    res.status(500).json({ error: 'No se pudo actualizar la variante.' });
  }
});

app.post('/api/inventory/movements', requireStaffAuth, requireRole('admin', 'almacen'), async (req: AuthRequest, res) => {
  try {
    const { variantId, type, quantity, notes, referenceFolio } = req.body || {};
    const vId = Number(variantId);
    const rawQty = Math.abs(Math.floor(Number(quantity)));
    if (!vId || !rawQty) {
      res.status(400).json({ error: 'Selecciona una variante y una cantidad mayor a cero.' });
      return;
    }

    const [current] = await db.select().from(variants).where(eq(variants.id, vId)).limit(1);
    if (!current) {
      res.status(404).json({ error: 'Variante no encontrada.' });
      return;
    }

    const isAddition = type === 'entrada_taller' || type === 'liberacion_apartado';
    const isDirectDelta = type === 'ajuste' || type === 'cambio_talla';
    const signedDelta = isDirectDelta
      ? Number(quantity)
      : isAddition
        ? rawQty
        : -rawQty;

    const nextStock = Math.max(0, current.stockAvailable + signedDelta);
    const [updatedVariant] = await db
      .update(variants)
      .set({ stockAvailable: nextStock, updatedAt: new Date() })
      .where(eq(variants.id, vId))
      .returning();

    const [movement] = await db
      .insert(inventoryMovements)
      .values({
        variantId: vId,
        type: String(type),
        quantity: signedDelta,
        notes: String(notes || 'Movimiento manual de almacén').trim(),
        referenceFolio: referenceFolio ? String(referenceFolio).trim() : null,
        performedBy: req.staff?.name || 'Almacén',
        isSample: false,
      })
      .returning();

    res.status(201).json({ variant: updatedVariant, movement });
  } catch (error) {
    console.error('Inventory movement failed:', error);
    res.status(500).json({ error: 'No se pudo registrar el movimiento de inventario.' });
  }
});

// ============================================================================
// SALES, ORDERS & CRM ROUTES (VENTAS + ADMIN)
// ============================================================================

app.get('/api/sales/orders', requireStaffAuth, requireRole('admin', 'ventas', 'almacen'), async (req: AuthRequest, res) => {
  try {
    await maybeSeed(req);
    const allOrders = await db.select().from(orders).orderBy(desc(orders.createdAt));
    const allItems = await db.select().from(orderItems);
    const itemsByOrder = new Map<number, Array<typeof orderItems.$inferSelect>>();
    for (const it of allItems) {
      const list = itemsByOrder.get(it.orderId) || [];
      list.push(it);
      itemsByOrder.set(it.orderId, list);
    }

    res.json({
      orders: allOrders.map((o) => ({
        ...o,
        items: itemsByOrder.get(o.id) || [],
      })),
    });
  } catch (error) {
    console.error('Fetch orders failed:', error);
    res.status(500).json({ error: 'No se pudieron cargar los pedidos.' });
  }
});

app.post('/api/sales/orders', requireStaffAuth, requireRole('admin', 'ventas'), async (req: AuthRequest, res) => {
  try {
    const {
      customerName,
      customerPhone,
      customerEmail,
      channel,
      paymentMethod,
      deliveryType,
      shippingAddress,
      notes,
      amountPaid,
      items,
    } = req.body || {};

    if (!customerName || !customerPhone) {
      res.status(400).json({ error: 'Nombre y teléfono del cliente son obligatorios.' });
      return;
    }

    const order = await createOrderCore({
      customerName,
      customerPhone,
      customerEmail,
      channel: channel || 'whatsapp',
      paymentMethod: paymentMethod || 'transferencia',
      deliveryType: deliveryType || 'envio',
      shippingAddress,
      notes,
      amountPaid: Number(amountPaid || 0),
      performedBy: req.staff?.name || 'Ventas',
      items,
    });

    res.status(201).json({ order });
  } catch (error) {
    console.error('Manual order creation failed:', error);
    const msg = error instanceof Error ? error.message : 'No se pudo registrar el pedido.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/sales/orders/:id/status', requireStaffAuth, requireRole('admin', 'ventas', 'almacen'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const nextStatus = String(req.body?.status || '') as OrderStatus;
    const validStatuses: OrderStatus[] = [
      'nuevo',
      'anticipo_pagado',
      'en_confeccion',
      'listo_envio',
      'enviado',
      'entregado',
      'cancelado',
    ];
    if (!validStatuses.includes(nextStatus)) {
      res.status(400).json({ error: 'Estatus de pedido inválido.' });
      return;
    }

    const [current] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!current) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));

    // Handle stock transitions cleanly
    if (nextStatus === 'cancelado' && current.status !== 'cancelado' && current.status !== 'entregado') {
      for (const it of items) {
        if (!it.variantId) continue;
        await db
          .update(variants)
          .set({
            stockAvailable: sql`${variants.stockAvailable} + ${it.quantity}`,
            stockReserved: sql`GREATEST(0, ${variants.stockReserved} - ${it.quantity})`,
            updatedAt: new Date(),
          })
          .where(eq(variants.id, it.variantId));

        await db.insert(inventoryMovements).values({
          variantId: it.variantId,
          type: 'liberacion_apartado',
          quantity: it.quantity,
          notes: `Devolución al inventario por cancelación de pedido ${current.folio}`,
          referenceFolio: current.folio,
          performedBy: req.staff?.name || 'Ventas',
          isSample: false,
        });
      }
    } else if (nextStatus === 'entregado' && current.status !== 'entregado') {
      for (const it of items) {
        if (!it.variantId) continue;
        await db
          .update(variants)
          .set({
            stockReserved: sql`GREATEST(0, ${variants.stockReserved} - ${it.quantity})`,
            updatedAt: new Date(),
          })
          .where(eq(variants.id, it.variantId));

        await db.insert(inventoryMovements).values({
          variantId: it.variantId,
          type: 'salida_venta',
          quantity: -it.quantity,
          notes: `Entrega definitiva del pedido ${current.folio}`,
          referenceFolio: current.folio,
          performedBy: req.staff?.name || 'Ventas',
          isSample: false,
        });
      }
    }

    const [updated] = await db
      .update(orders)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();

    res.json({ order: { ...updated, items } });
  } catch (error) {
    console.error('Update order status failed:', error);
    res.status(500).json({ error: 'No se pudo actualizar el estatus del pedido.' });
  }
});

app.post('/api/sales/orders/:id/payment', requireStaffAuth, requireRole('admin', 'ventas'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const amount = Math.round(Number(req.body?.amount || 0));
    const paymentMethod = String(req.body?.paymentMethod || 'transferencia');
    const notes = String(req.body?.notes || '').trim();

    if (amount <= 0) {
      res.status(400).json({ error: 'El monto del pago debe ser mayor a cero.' });
      return;
    }

    const [current] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!current) {
      res.status(404).json({ error: 'Pedido no encontrado.' });
      return;
    }

    const newPaid = Math.min(current.total, current.amountPaid + amount);
    const nextStatus =
      current.status === 'nuevo'
        ? newPaid >= current.total
          ? 'en_confeccion'
          : 'anticipo_pagado'
        : current.status;

    const [updated] = await db
      .update(orders)
      .set({
        amountPaid: newPaid,
        paymentMethod,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, id))
      .returning();

    await db.insert(financialTransactions).values({
      type: 'ingreso',
      category: newPaid >= current.total ? 'liquidacion_pedido' : 'anticipo',
      amount,
      paymentMethod,
      description: notes || `Pago/Abono pedido ${current.folio} - ${current.customerName}`,
      orderId: current.id,
      orderFolio: current.folio,
      transactionDate: new Date().toISOString().slice(0, 10),
      recordedBy: req.staff?.name || 'Ventas',
      isSample: false,
    });

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
    res.json({ order: { ...updated, items } });
  } catch (error) {
    console.error('Record payment failed:', error);
    res.status(500).json({ error: 'No se pudo registrar el pago.' });
  }
});

app.patch('/api/sales/orders/:id/shipping', requireStaffAuth, requireRole('admin', 'ventas', 'almacen'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { deliveryType, shippingAddress, carrier, trackingNumber } = req.body || {};
    const [updated] = await db
      .update(orders)
      .set({
        ...(deliveryType ? { deliveryType: String(deliveryType) } : {}),
        ...(shippingAddress !== undefined ? { shippingAddress: String(shippingAddress).trim() } : {}),
        ...(carrier !== undefined ? { carrier: String(carrier).trim() || null } : {}),
        ...(trackingNumber !== undefined ? { trackingNumber: String(trackingNumber).trim() || null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(orders.id, id))
      .returning();

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
    res.json({ order: { ...updated, items } });
  } catch (error) {
    console.error('Update shipping failed:', error);
    res.status(500).json({ error: 'No se pudo actualizar la información de envío.' });
  }
});

app.get('/api/sales/customers', requireStaffAuth, requireRole('admin', 'ventas'), async (req: AuthRequest, res) => {
  try {
    await maybeSeed(req);
    const allCustomers = await db.select().from(customers).orderBy(desc(customers.createdAt));
    const allOrders = await db.select().from(orders);

    const enriched = allCustomers.map((c) => {
      const custOrders = allOrders.filter((o) => o.customerId === c.id && o.status !== 'cancelado');
      const totalSpent = custOrders.reduce((s, o) => s + o.total, 0);
      return {
        ...c,
        orderCount: custOrders.length,
        totalSpent,
        lastOrderDate: custOrders[0]?.createdAt || null,
      };
    });

    res.json({ customers: enriched });
  } catch (error) {
    console.error('Fetch customers failed:', error);
    res.status(500).json({ error: 'No se pudo cargar el directorio de clientes.' });
  }
});

app.post('/api/sales/customers', requireStaffAuth, requireRole('admin', 'ventas'), async (req: AuthRequest, res) => {
  try {
    const { fullName, phone, email, address, city, state, postalCode, frequentSize, notes } = req.body || {};
    if (!fullName || !phone) {
      res.status(400).json({ error: 'Nombre y teléfono son obligatorios.' });
      return;
    }
    const [created] = await db
      .insert(customers)
      .values({
        fullName: String(fullName).trim(),
        phone: String(phone).trim(),
        email: email ? String(email).trim() : null,
        address: address ? String(address).trim() : null,
        city: city ? String(city).trim() : null,
        state: state ? String(state).trim() : null,
        postalCode: postalCode ? String(postalCode).trim() : null,
        frequentSize: frequentSize ? String(frequentSize).trim() : null,
        notes: notes ? String(notes).trim() : null,
        isSample: false,
      })
      .returning();

    res.status(201).json({ customer: created });
  } catch (error) {
    console.error('Create customer failed:', error);
    res.status(500).json({ error: 'No se pudo registrar el cliente.' });
  }
});

// ============================================================================
// ADMIN ANALYTICS, FINANCES & EMPLOYEES ROUTES
// ============================================================================

app.get('/api/admin/dashboard', requireStaffAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    await maybeSeed(req);
    const period = String(req.query.period || 'month'); // 'day' | 'week' | 'month' | 'all'
    const now = new Date();
    const cutoff = new Date(now);
    if (period === 'day') cutoff.setDate(now.getDate() - 1);
    else if (period === 'week') cutoff.setDate(now.getDate() - 7);
    else if (period === 'month') cutoff.setDate(now.getDate() - 30);
    else cutoff.setFullYear(2000);

    const cutoffStr = cutoff.toISOString().slice(0, 10);

    const allModels = await db.select().from(models).orderBy(models.code);
    const allVariants = await db.select().from(variants);
    const allOrders = await db.select().from(orders);
    const allItems = await db.select().from(orderItems);
    const allTx = await db.select().from(financialTransactions);

    const validOrders = allOrders.filter(
      (o) => o.status !== 'cancelado' && new Date(o.createdAt) >= cutoff,
    );
    const validOrderIds = new Set(validOrders.map((o) => o.id));
    const periodItems = allItems.filter((it) => validOrderIds.has(it.orderId));
    const periodTx = allTx.filter((t) => t.transactionDate >= cutoffStr);

    const totalSales = validOrders.reduce((s, o) => s + o.total, 0);
    const totalIncome = periodTx
      .filter((t) => t.type === 'ingreso')
      .reduce((s, t) => s + t.amount, 0);
    const totalExpenses = periodTx
      .filter((t) => t.type === 'egreso')
      .reduce((s, t) => s + t.amount, 0);
    const estimatedCogs = periodItems.reduce((s, it) => s + it.unitCost * it.quantity, 0);
    const netProfit = totalIncome - totalExpenses;
    const grossMargin = totalSales - estimatedCogs;
    const unitsSold = periodItems.reduce((s, it) => s + it.quantity, 0);

    // Chart time-series (Ingresos vs Egresos by date)
    const seriesMap = new Map<string, { date: string; ingresos: number; egresos: number; ventas: number }>();
    for (const t of periodTx) {
      const entry = seriesMap.get(t.transactionDate) || {
        date: t.transactionDate,
        ingresos: 0,
        egresos: 0,
        ventas: 0,
      };
      if (t.type === 'ingreso') entry.ingresos += t.amount;
      else entry.egresos += t.amount;
      seriesMap.set(t.transactionDate, entry);
    }
    for (const o of validOrders) {
      const d = new Date(o.createdAt).toISOString().slice(0, 10);
      const entry = seriesMap.get(d) || { date: d, ingresos: 0, egresos: 0, ventas: 0 };
      entry.ventas += o.total;
      seriesMap.set(d, entry);
    }
    const timeSeries = [...seriesMap.values()].sort((a, b) => a.date.localeCompare(b.date));

    // Product Matrix Breakdown:
    // 1. By Style (4 styles)
    const styleMatrix = STYLES.map((st) => {
      const stItems = periodItems.filter((it) => it.style === st.id);
      const stVariants = allVariants.filter((v) => v.style === st.id);
      return {
        style: st.id,
        label: st.label,
        unitsSold: stItems.reduce((s, it) => s + it.quantity, 0),
        revenue: stItems.reduce((s, it) => s + it.lineTotal, 0),
        stockAvailable: stVariants.reduce((s, v) => s + v.stockAvailable, 0),
        lowStockVariants: stVariants.filter((v) => v.stockAvailable <= v.minStockAlert).length,
      };
    });

    // 2. By Size (7 sizes)
    const sizeMatrix = SIZES.map((sz) => {
      const szItems = periodItems.filter((it) => it.size === sz.id);
      const szVariants = allVariants.filter((v) => v.size === sz.id);
      return {
        size: sz.id,
        label: sz.label,
        unitsSold: szItems.reduce((s, it) => s + it.quantity, 0),
        revenue: szItems.reduce((s, it) => s + it.lineTotal, 0),
        stockAvailable: szVariants.reduce((s, v) => s + v.stockAvailable, 0),
        lowStockVariants: szVariants.filter((v) => v.stockAvailable <= v.minStockAlert).length,
      };
    });

    // 3. By Model (all 42 models)
    const modelMatrix = allModels.map((m) => {
      const mItems = periodItems.filter((it) => it.modelId === m.id);
      const mVariants = allVariants.filter((v) => v.modelId === m.id);
      const byStyle: Record<string, number> = { blusa: 0, hipil: 0, hipil_tipo_terno: 0, terno: 0 };
      for (const it of mItems) {
        byStyle[it.style] = (byStyle[it.style] || 0) + it.quantity;
      }
      return {
        id: m.id,
        code: m.code,
        name: m.name,
        unitsSold: mItems.reduce((s, it) => s + it.quantity, 0),
        revenue: mItems.reduce((s, it) => s + it.lineTotal, 0),
        stockAvailable: mVariants.reduce((s, v) => s + v.stockAvailable, 0),
        stockReserved: mVariants.reduce((s, v) => s + v.stockReserved, 0),
        lowStockCount: mVariants.filter((v) => v.stockAvailable <= v.minStockAlert).length,
        byStyle,
      };
    });

    const sortedByRotation = [...modelMatrix].sort((a, b) => b.unitsSold - a.unitsSold);
    const topRotation = sortedByRotation.slice(0, 6);
    const lowestRotation = [...modelMatrix].sort((a, b) => a.unitsSold - b.unitsSold).slice(0, 6);

    const inventoryCostValue = allVariants.reduce(
      (s, v) => s + (v.stockAvailable + v.stockReserved) * v.unitCost,
      0,
    );
    const inventoryRetailValue = allVariants.reduce(
      (s, v) => s + (v.stockAvailable + v.stockReserved) * v.price,
      0,
    );

    res.json({
      period,
      kpis: {
        totalSales,
        totalIncome,
        totalExpenses,
        netProfit,
        grossMargin,
        unitsSold,
        orderCount: validOrders.length,
        pendingOrders: allOrders.filter(
          (o) => !['entregado', 'cancelado'].includes(o.status),
        ).length,
        lowStockCount: allVariants.filter((v) => v.stockAvailable <= v.minStockAlert).length,
        inventoryCostValue,
        inventoryRetailValue,
      },
      timeSeries,
      styleMatrix,
      sizeMatrix,
      modelMatrix,
      topRotation,
      lowestRotation,
    });
  } catch (error) {
    console.error('Admin dashboard failed:', error);
    res.status(500).json({ error: 'No se pudieron calcular las estadísticas.' });
  }
});

app.get('/api/admin/finances', requireStaffAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    await maybeSeed(req);
    const rows = await db
      .select()
      .from(financialTransactions)
      .orderBy(desc(financialTransactions.transactionDate), desc(financialTransactions.createdAt));

    const totalIngresos = rows.filter((r) => r.type === 'ingreso').reduce((s, r) => s + r.amount, 0);
    const totalEgresos = rows.filter((r) => r.type === 'egreso').reduce((s, r) => s + r.amount, 0);

    res.json({
      transactions: rows,
      summary: {
        totalIngresos,
        totalEgresos,
        balance: totalIngresos - totalEgresos,
      },
    });
  } catch (error) {
    console.error('Fetch finances failed:', error);
    res.status(500).json({ error: 'No se pudieron cargar los movimientos financieros.' });
  }
});

app.post('/api/admin/finances', requireStaffAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const { type, category, amount, paymentMethod, description, transactionDate, orderFolio } = req.body || {};
    if (!['ingreso', 'egreso'].includes(type) || !category || !description || Number(amount) <= 0) {
      res.status(400).json({ error: 'Completa tipo, categoría, descripción y monto válido.' });
      return;
    }

    const [created] = await db
      .insert(financialTransactions)
      .values({
        type,
        category: String(category),
        amount: Math.round(Number(amount)),
        paymentMethod: String(paymentMethod || 'transferencia'),
        description: String(description).trim(),
        orderFolio: orderFolio ? String(orderFolio).trim() : null,
        transactionDate: transactionDate || new Date().toISOString().slice(0, 10),
        recordedBy: req.staff?.name || 'Administrador',
        isSample: false,
      })
      .returning();

    res.status(201).json({ transaction: created });
  } catch (error) {
    console.error('Create finance transaction failed:', error);
    res.status(500).json({ error: 'No se pudo registrar el movimiento financiero.' });
  }
});

app.delete('/api/admin/finances/:id', requireStaffAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(financialTransactions).where(eq(financialTransactions.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete finance transaction failed:', error);
    res.status(500).json({ error: 'No se pudo eliminar el movimiento.' });
  }
});

// Employees Module
app.get('/api/admin/employees', requireStaffAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    await maybeSeed(req);
    const rows = await db
      .select({
        id: employees.id,
        fullName: employees.fullName,
        username: employees.username,
        role: employees.role,
        phone: employees.phone,
        email: employees.email,
        active: employees.active,
        isSample: employees.isSample,
        createdAt: employees.createdAt,
      })
      .from(employees)
      .orderBy(desc(employees.createdAt));

    res.json({ employees: rows });
  } catch (error) {
    console.error('Fetch employees failed:', error);
    res.status(500).json({ error: 'No se pudieron cargar los empleados.' });
  }
});

app.post('/api/admin/employees', requireStaffAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const { fullName, username, role, phone, email, customPassword } = req.body || {};
    if (!fullName || !username || !phone || !['admin', 'almacen', 'ventas'].includes(role)) {
      res.status(400).json({ error: 'Nombre, usuario, teléfono y rol válido son obligatorios.' });
      return;
    }

    const cleanUsername = String(username)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    const plainPassword =
      typeof customPassword === 'string' && customPassword.trim().length >= 6
        ? customPassword.trim()
        : generateSecurePassword(10);

    const [created] = await db
      .insert(employees)
      .values({
        fullName: String(fullName).trim(),
        username: cleanUsername,
        passwordHash: hashPassword(plainPassword),
        role: String(role),
        phone: String(phone).trim(),
        email: email ? String(email).trim() : null,
        active: true,
        isSample: false,
      })
      .returning({
        id: employees.id,
        fullName: employees.fullName,
        username: employees.username,
        role: employees.role,
        phone: employees.phone,
        email: employees.email,
        active: employees.active,
        isSample: employees.isSample,
        createdAt: employees.createdAt,
      });

    res.status(201).json({
      employee: created,
      generatedPassword: plainPassword,
    });
  } catch (error) {
    console.error('Create employee failed:', error);
    res.status(400).json({ error: 'No se pudo registrar el empleado. Verifica que el usuario no exista ya.' });
  }
});

app.patch('/api/admin/employees/:id', requireStaffAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { fullName, role, phone, email, active } = req.body || {};
    const [updated] = await db
      .update(employees)
      .set({
        ...(fullName ? { fullName: String(fullName).trim() } : {}),
        ...(role && ['admin', 'almacen', 'ventas'].includes(role) ? { role } : {}),
        ...(phone ? { phone: String(phone).trim() } : {}),
        ...(email !== undefined ? { email: email ? String(email).trim() : null } : {}),
        ...(active !== undefined ? { active: Boolean(active) } : {}),
      })
      .where(eq(employees.id, id))
      .returning({
        id: employees.id,
        fullName: employees.fullName,
        username: employees.username,
        role: employees.role,
        phone: employees.phone,
        email: employees.email,
        active: employees.active,
        isSample: employees.isSample,
        createdAt: employees.createdAt,
      });

    res.json({ employee: updated });
  } catch (error) {
    console.error('Update employee failed:', error);
    res.status(500).json({ error: 'No se pudo actualizar el empleado.' });
  }
});

app.post('/api/admin/employees/:id/reset-password', requireStaffAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const plainPassword = generateSecurePassword(10);
    const [updated] = await db
      .update(employees)
      .set({ passwordHash: hashPassword(plainPassword) })
      .where(eq(employees.id, id))
      .returning({
        id: employees.id,
        fullName: employees.fullName,
        username: employees.username,
        role: employees.role,
        phone: employees.phone,
      });

    if (!updated) {
      res.status(404).json({ error: 'Empleado no encontrado.' });
      return;
    }

    res.json({ employee: updated, generatedPassword: plainPassword });
  } catch (error) {
    console.error('Reset password failed:', error);
    res.status(500).json({ error: 'No se pudo regenerar la contraseña.' });
  }
});

app.delete('/api/admin/employees/:id', requireStaffAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(employees).where(eq(employees.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete employee failed:', error);
    res.status(500).json({ error: 'No se pudo eliminar el empleado.' });
  }
});

// ============================================================================
// VITE DEV / PRODUCTION SERVER BOOTSTRAP
// ============================================================================

async function startServer() {
  const PORT = Number(process.env['PORT'] || 3000);

  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ropa Artesanal server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
