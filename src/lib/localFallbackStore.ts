import {
  SAMPLE_MODELS_42,
  SIZES,
  STYLES,
  STYLE_PHOTOS,
  type GarmentSize,
  type GarmentStyle,
  type OrderStatus,
  type StaffRole,
} from '../shared/catalogConstants';

const FALLBACK_DB_KEY = 'ropa_artesanal_offline_db_v1';
const SAMPLE_PURGED_KEY = 'ropa_artesanal_sample_purged';

interface FallbackState {
  nextIds: {
    model: number;
    variant: number;
    movement: number;
    customer: number;
    order: number;
    orderItem: number;
    tx: number;
    employee: number;
  };
  sampleDataPurged: boolean;
  supabaseUrl: string;
  supabaseKey: string;
  models: Array<{
    id: number;
    code: string;
    name: string;
    description: string;
    embroideryType: string;
    material: string;
    basePriceBlusa: number;
    basePriceHipil: number;
    basePriceHipilTipoTerno: number;
    basePriceTerno: number;
    photos: string[];
    featured: boolean;
    active: boolean;
    isSample: boolean;
    createdAt: string;
  }>;
  variants: Array<{
    id: number;
    modelId: number;
    style: GarmentStyle;
    size: GarmentSize;
    sku: string;
    price: number;
    unitCost: number;
    stockAvailable: number;
    stockReserved: number;
    minStockAlert: number;
    isSample: boolean;
  }>;
  movements: Array<{
    id: number;
    variantId: number;
    type: string;
    quantity: number;
    notes: string;
    referenceFolio: string | null;
    performedBy: string;
    isSample: boolean;
    createdAt: string;
  }>;
  customers: Array<{
    id: number;
    fullName: string;
    phone: string;
    email: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    frequentSize: string | null;
    notes: string | null;
    isSample: boolean;
    createdAt: string;
  }>;
  orders: Array<{
    id: number;
    folio: string;
    customerId: number | null;
    customerName: string;
    customerPhone: string;
    customerEmail: string | null;
    channel: string;
    status: string;
    subtotal: number;
    shippingCost: number;
    total: number;
    amountPaid: number;
    paymentMethod: string;
    deliveryType: string;
    shippingAddress: string | null;
    carrier: string | null;
    trackingNumber: string | null;
    notes: string | null;
    isSample: boolean;
    createdAt: string;
    updatedAt: string;
    items: Array<{
      id: number;
      orderId: number;
      variantId: number | null;
      modelId: number | null;
      modelName: string;
      sku: string;
      style: string;
      size: string;
      quantity: number;
      unitPrice: number;
      unitCost: number;
      lineTotal: number;
    }>;
  }>;
  transactions: Array<{
    id: number;
    type: string;
    category: string;
    amount: number;
    paymentMethod: string;
    description: string;
    orderId: number | null;
    orderFolio: string | null;
    transactionDate: string;
    recordedBy: string;
    isSample: boolean;
    createdAt: string;
  }>;
  employees: Array<{
    id: number;
    fullName: string;
    username: string;
    passwordPlain: string;
    role: StaffRole;
    phone: string;
    email: string | null;
    active: boolean;
    isSample: boolean;
    createdAt: string;
  }>;
}

function dateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function randomPassword(len = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function createInitialState(purged: boolean): FallbackState {
  const state: FallbackState = {
    nextIds: { model: 1, variant: 1, movement: 1, customer: 1, order: 1, orderItem: 1, tx: 1, employee: 1 },
    sampleDataPurged: purged,
    supabaseUrl: '',
    supabaseKey: '',
    models: [],
    variants: [],
    movements: [],
    customers: [],
    orders: [],
    transactions: [],
    employees: [],
  };

  if (purged) return state;

  // 1. Seed 42 models + 1,176 variants
  SAMPLE_MODELS_42.forEach((m, mIdx) => {
    const modelId = state.nextIds.model++;
    state.models.push({
      id: modelId,
      code: m.code,
      name: m.name,
      description: m.description,
      embroideryType: m.embroideryType,
      material: m.material,
      basePriceBlusa: m.baseBlusa,
      basePriceHipil: m.baseHipil,
      basePriceHipilTipoTerno: m.baseHipilTipoTerno,
      basePriceTerno: m.baseTerno,
      photos: [STYLE_PHOTOS.hipil, STYLE_PHOTOS.blusa, STYLE_PHOTOS.hipil_tipo_terno, STYLE_PHOTOS.terno],
      featured: m.featured,
      active: true,
      isSample: true,
      createdAt: isoDaysAgo(30),
    });

    const basePrices: Record<GarmentStyle, number> = {
      blusa: m.baseBlusa,
      hipil: m.baseHipil,
      hipil_tipo_terno: m.baseHipilTipoTerno,
      terno: m.baseTerno,
    };

    STYLES.forEach((st, sIdx) => {
      SIZES.forEach((sz, szIdx) => {
        const hashNum = (mIdx * 31 + sIdx * 13 + szIdx * 7) % 19;
        let stockAvailable = 4 + (hashNum % 10);
        if (mIdx < 6 && szIdx === 2 && sIdx <= 1) stockAvailable = 2;
        if (mIdx === 0 && sIdx === 3 && szIdx === 3) stockAvailable = 1;
        if (mIdx === 2 && sIdx === 0 && szIdx === 1) stockAvailable = 0;

        const price = basePrices[st.id] + sz.priceDelta;
        const unitCost = Math.round(price * st.defaultCostRatio);
        state.variants.push({
          id: state.nextIds.variant++,
          modelId,
          style: st.id,
          size: sz.id,
          sku: `${m.code.replace('MOD-', 'M')}-${st.shortCode}-${sz.id}`,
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

  // 2. Sample employees
  const sampleEmps: Array<{ fullName: string; username: string; pw: string; role: StaffRole; phone: string; email: string }> = [
    { fullName: 'María Elena Pech', username: 'admin.merida', pw: 'Artesanal2026!', role: 'admin', phone: '529991234567', email: 'direccion@ropaartesanal.mx' },
    { fullName: 'Carlos Armando Uc', username: 'almacen.taller', pw: 'Almacen2026!', role: 'almacen', phone: '529992345678', email: 'almacen@ropaartesanal.mx' },
    { fullName: 'Sofía Guadalupe Canul', username: 'ventas.boutique', pw: 'Ventas2026!', role: 'ventas', phone: '529993456789', email: 'ventas@ropaartesanal.mx' },
    { fullName: 'Lucía Beatriz Tun', username: 'ventas.whatsapp', pw: 'WhatsApp2026!', role: 'ventas', phone: '529994567890', email: 'pedidos@ropaartesanal.mx' },
  ];
  sampleEmps.forEach((e) => {
    state.employees.push({
      id: state.nextIds.employee++,
      fullName: e.fullName,
      username: e.username,
      passwordPlain: e.pw,
      role: e.role,
      phone: e.phone,
      email: e.email,
      active: true,
      isSample: true,
      createdAt: isoDaysAgo(25),
    });
  });

  // 3. Sample customers
  const custSeed = [
    { fullName: 'Ana Sofía Cámara', phone: '9991452210', email: 'ana.camara@correo.mx', address: 'Calle 60 #412, Centro', city: 'Mérida', state: 'Yucatán', postalCode: '97000', frequentSize: 'M', notes: 'Prefiere lino blanco y entregas en tienda.' },
    { fullName: 'Fernanda Morales Ruiz', phone: '5548921134', email: 'fer.morales@correo.mx', address: 'Av. Álvaro Obregón 185, Roma Norte', city: 'Ciudad de México', state: 'CDMX', postalCode: '06700', frequentSize: 'S', notes: 'Compra ternos para eventos culturales.' },
    { fullName: 'Valeria Castillo Pacheco', phone: '9982134488', email: 'valeria.cp@correo.mx', address: 'Sm 15 Mz 4 Lt 12, Av. Cobá', city: 'Cancún', state: 'Quintana Roo', postalCode: '77500', frequentSize: 'L', notes: 'Clienta frecuente de blusas bordadas.' },
    { fullName: 'Gabriela Zapata Herrera', phone: '9992887612', email: 'gaby.zapata@correo.mx', address: 'Calle 21 #118, Col. México', city: 'Mérida', state: 'Yucatán', postalCode: '97125', frequentSize: 'M', notes: 'Solicita empaque de regalo.' },
    { fullName: 'Patricia Domínguez Vela', phone: '3314569087', email: 'paty.vela@correo.mx', address: 'Av. Chapultepec Sur 220', city: 'Guadalajara', state: 'Jalisco', postalCode: '44160', frequentSize: 'XL', notes: 'Envíos por DHL Express.' },
  ];
  custSeed.forEach((c) => {
    state.customers.push({
      id: state.nextIds.customer++,
      ...c,
      isSample: true,
      createdAt: isoDaysAgo(20),
    });
  });

  // 4. Sample orders + income transactions
  const orderSpecs: Array<{ daysAgo: number; custIdx: number; channel: string; status: OrderStatus; deliveryType: string; carrier?: string; tracking?: string; paidRatio: number; modelIdx: number; style: GarmentStyle; size: GarmentSize; qty: number }> = [
    { daysAgo: 0, custIdx: 0, channel: 'tienda_online', status: 'nuevo', deliveryType: 'tienda', paidRatio: 0, modelIdx: 0, style: 'hipil', size: 'M', qty: 1 },
    { daysAgo: 1, custIdx: 1, channel: 'whatsapp', status: 'anticipo_pagado', deliveryType: 'envio', carrier: 'DHL Express', paidRatio: 0.5, modelIdx: 2, style: 'terno', size: 'S', qty: 1 },
    { daysAgo: 3, custIdx: 2, channel: 'tienda_online', status: 'en_confeccion', deliveryType: 'envio', carrier: 'Estafeta', paidRatio: 1, modelIdx: 7, style: 'hipil_tipo_terno', size: 'L', qty: 1 },
    { daysAgo: 5, custIdx: 3, channel: 'mostrador', status: 'entregado', deliveryType: 'tienda', paidRatio: 1, modelIdx: 1, style: 'blusa', size: 'M', qty: 2 },
    { daysAgo: 8, custIdx: 4, channel: 'tienda_online', status: 'enviado', deliveryType: 'envio', carrier: 'DHL Express', tracking: 'DHL-8841209341', paidRatio: 1, modelIdx: 24, style: 'terno', size: 'XL', qty: 1 },
    { daysAgo: 12, custIdx: 0, channel: 'whatsapp', status: 'entregado', deliveryType: 'tienda', paidRatio: 1, modelIdx: 41, style: 'hipil_tipo_terno', size: 'M', qty: 1 },
    { daysAgo: 16, custIdx: 2, channel: 'mostrador', status: 'entregado', deliveryType: 'tienda', paidRatio: 1, modelIdx: 15, style: 'hipil', size: 'L', qty: 2 },
  ];

  orderSpecs.forEach((sp, idx) => {
    const cust = state.customers[sp.custIdx];
    const mod = state.models[sp.modelIdx];
    const v = state.variants.find((x) => x.modelId === mod.id && x.style === sp.style && x.size === sp.size) || state.variants[0];
    const subtotal = v.price * sp.qty;
    const shippingCost = sp.deliveryType === 'envio' && subtotal < 2500 ? 180 : 0;
    const total = subtotal + shippingCost;
    const amountPaid = Math.round(total * sp.paidRatio);
    const orderId = state.nextIds.order++;
    const folio = `RA-2026-${String(idx + 1).padStart(4, '0')}`;
    const createdAt = isoDaysAgo(sp.daysAgo);

    state.orders.push({
      id: orderId,
      folio,
      customerId: cust.id,
      customerName: cust.fullName,
      customerPhone: cust.phone,
      customerEmail: cust.email,
      channel: sp.channel,
      status: sp.status,
      subtotal,
      shippingCost,
      total,
      amountPaid,
      paymentMethod: sp.channel === 'mostrador' ? 'efectivo' : 'transferencia',
      deliveryType: sp.deliveryType,
      shippingAddress: sp.deliveryType === 'envio' ? `${cust.address}, ${cust.city}` : 'Entrega en boutique Mérida',
      carrier: sp.carrier || null,
      trackingNumber: sp.tracking || null,
      notes: null,
      isSample: true,
      createdAt,
      updatedAt: createdAt,
      items: [
        {
          id: state.nextIds.orderItem++,
          orderId,
          variantId: v.id,
          modelId: mod.id,
          modelName: mod.name,
          sku: v.sku,
          style: v.style,
          size: v.size,
          quantity: sp.qty,
          unitPrice: v.price,
          unitCost: v.unitCost,
          lineTotal: subtotal,
        },
      ],
    });

    if (amountPaid > 0) {
      state.transactions.push({
        id: state.nextIds.tx++,
        type: 'ingreso',
        category: sp.paidRatio < 1 ? 'anticipo' : 'venta_tienda',
        amount: amountPaid,
        paymentMethod: sp.channel === 'mostrador' ? 'efectivo' : 'transferencia',
        description: `${sp.paidRatio < 1 ? 'Anticipo' : 'Pago'} pedido ${folio} - ${cust.fullName}`,
        orderId,
        orderFolio: folio,
        transactionDate: dateDaysAgo(sp.daysAgo),
        recordedBy: 'Sofía Guadalupe Canul',
        isSample: true,
        createdAt,
      });
    }
  });

  // 5. Sample expenses
  [
    { daysAgo: 2, category: 'telas', amount: 5400, desc: 'Compra de lino blanco artesanal' },
    { daysAgo: 6, category: 'bordados', amount: 3800, desc: 'Pago a maestras bordadoras de Maní' },
    { daysAgo: 10, category: 'mano_obra', amount: 4600, desc: 'Taller de corte y confección semanal' },
    { daysAgo: 14, category: 'envios', amount: 1120, desc: 'Guías prepagadas DHL Express y Estafeta' },
  ].forEach((e) => {
    state.transactions.push({
      id: state.nextIds.tx++,
      type: 'egreso',
      category: e.category,
      amount: e.amount,
      paymentMethod: 'transferencia',
      description: e.desc,
      orderId: null,
      orderFolio: null,
      transactionDate: dateDaysAgo(e.daysAgo),
      recordedBy: 'María Elena Pech',
      isSample: true,
      createdAt: isoDaysAgo(e.daysAgo),
    });
  });

  return state;
}

let memoryFallbackState: FallbackState | null = null;

function loadState(): FallbackState {
  const purgedFlag = (() => {
    try {
      return localStorage.getItem(SAMPLE_PURGED_KEY) === 'true';
    } catch {
      return false;
    }
  })();

  if (memoryFallbackState) {
    if (purgedFlag && !memoryFallbackState.sampleDataPurged) {
      memoryFallbackState = createInitialState(true);
      saveState(memoryFallbackState);
    }
    return memoryFallbackState;
  }

  try {
    const raw = localStorage.getItem(FALLBACK_DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FallbackState;
      if (purgedFlag && !parsed.sampleDataPurged) {
        const clean = createInitialState(true);
        saveState(clean);
        return clean;
      }
      memoryFallbackState = parsed;
      return parsed;
    }
  } catch {
    // ignore storage parse failure
  }

  const fresh = createInitialState(purgedFlag);
  saveState(fresh);
  return fresh;
}

function saveState(state: FallbackState) {
  memoryFallbackState = state;
  try {
    localStorage.setItem(FALLBACK_DB_KEY, JSON.stringify(state));
  } catch {
    // quota fallback stays in memory
  }
}

export async function handleFallbackApi<T>(url: string, options: RequestInit = {}): Promise<T> {
  const state = loadState();
  const method = (options.method || 'GET').toUpperCase();
  const parsedUrl = new URL(url, 'http://localhost');
  const path = parsedUrl.pathname;
  const body = options.body && typeof options.body === 'string' ? JSON.parse(options.body) : {};

  // SYSTEM STATUS
  if (path === '/api/system/status' && method === 'GET') {
    return {
      sampleDataPurged: state.sampleDataPurged,
      hasSampleData: state.models.some((m) => m.isSample),
      totalModels: state.models.length,
      totalVariants: state.variants.length,
      supabaseConfigured: Boolean(state.supabaseUrl && state.supabaseKey),
      supabaseUrl: state.supabaseUrl,
    } as T;
  }

  if (path === '/api/system/supabase-config' && method === 'POST') {
    state.supabaseUrl = String(body.supabaseUrl || '').trim();
    state.supabaseKey = String(body.supabaseKey || '').trim();
    saveState(state);
    return { ok: true, supabaseConfigured: Boolean(state.supabaseUrl && state.supabaseKey) } as T;
  }

  if (path === '/api/system/purge-sample-data' && method === 'POST') {
    const purgeAll = Boolean(body.purgeAll);
    if (purgeAll) {
      state.models = [];
      state.variants = [];
      state.movements = [];
      state.customers = [];
      state.orders = [];
      state.transactions = [];
      state.employees = state.employees.filter((e) => !e.isSample);
    } else {
      state.models = state.models.filter((m) => !m.isSample);
      state.variants = state.variants.filter((v) => !v.isSample);
      state.movements = state.movements.filter((m) => !m.isSample);
      state.customers = state.customers.filter((c) => !c.isSample);
      state.orders = state.orders.filter((o) => !o.isSample);
      state.transactions = state.transactions.filter((t) => !t.isSample);
      state.employees = state.employees.filter((e) => !e.isSample);
    }
    state.sampleDataPurged = true;
    saveState(state);
    try {
      localStorage.setItem(SAMPLE_PURGED_KEY, 'true');
    } catch {}

    const effUrl = String(body.supabaseUrl || state.supabaseUrl || '').trim();
    const effKey = String(body.supabaseKey || state.supabaseKey || '').trim();
    const supabaseReport = { attempted: false, clearedTables: [] as string[], errors: [] as string[] };
    if (effUrl && effKey) {
      supabaseReport.attempted = true;
      const base = effUrl.replace(/\/+$/, '');
      for (const table of ['financial_transactions', 'inventory_movements', 'orders', 'customers', 'variants', 'models', 'employees']) {
        try {
          const r = await fetch(`${base}/rest/v1/${table}?is_sample=eq.true`, {
            method: 'DELETE',
            headers: { apikey: effKey, Authorization: `Bearer ${effKey}`, Prefer: 'return=minimal' },
          });
          if (r.ok || r.status === 404) supabaseReport.clearedTables.push(table);
          else supabaseReport.errors.push(`${table}: HTTP ${r.status}`);
        } catch (err) {
          supabaseReport.errors.push(`${table}: ${err instanceof Error ? err.message : 'Error'}`);
        }
      }
    }

    return { purged: true, supabaseReport } as T;
  }

  // AUTH
  if (path === '/api/auth/demo-access' && method === 'POST') {
    const role = (body.role || 'admin') as StaffRole;
    const emp = state.employees.find((e) => e.role === role && e.active);
    return {
      token: `local.${role}.${Date.now()}`,
      staff: {
        type: 'employee',
        id: String(emp?.id || 0),
        name: emp?.fullName || (role === 'admin' ? 'Administrador Principal' : role === 'almacen' ? 'Encargado de Almacén' : 'Asesor de Ventas'),
        username: emp?.username || `operador.${role}`,
        role,
      },
    } as T;
  }

  if (path === '/api/auth/employee-login' && method === 'POST') {
    const u = String(body.username || '').trim().toLowerCase();
    const p = String(body.password || '');
    const emp = state.employees.find((e) => e.username === u && e.passwordPlain === p && e.active);
    if (!emp) throw new Error('Usuario o contraseña incorrectos, o cuenta desactivada.');
    return {
      token: `local.${emp.id}.${Date.now()}`,
      staff: {
        type: 'employee',
        id: String(emp.id),
        name: emp.fullName,
        username: emp.username,
        email: emp.email || undefined,
        role: emp.role,
      },
    } as T;
  }

  // STOREFRONT CATALOG
  if (path === '/api/store/catalog' && method === 'GET') {
    const byModel = new Map<number, typeof state.variants>();
    state.variants.forEach((v) => {
      const list = byModel.get(v.modelId) || [];
      list.push(v);
      byModel.set(v.modelId, list);
    });
    return {
      models: state.models.filter((m) => m.active).map((m) => ({ ...m, variants: byModel.get(m.id) || [] })),
    } as T;
  }

  // TRACK ORDER
  if (path.startsWith('/api/store/orders/track/') && method === 'GET') {
    const folio = decodeURIComponent(path.replace('/api/store/orders/track/', '')).trim().toUpperCase();
    const found = state.orders.find((o) => o.folio.toUpperCase() === folio);
    if (!found) throw new Error('No encontramos un pedido con ese número de folio.');
    return { order: found } as T;
  }

  // CREATE ORDER (STOREFRONT OR MANUAL SALES)
  if ((path === '/api/store/orders' || path === '/api/sales/orders') && method === 'POST') {
    const reqItems = (body.items || []) as Array<{ variantId: number; quantity: number }>;
    if (reqItems.length === 0) throw new Error('Debes incluir al menos una prenda.');
    let subtotal = 0;
    const prepared = reqItems.map((it) => {
      const v = state.variants.find((x) => x.id === Number(it.variantId));
      if (!v) throw new Error('Variante no encontrada.');
      const qty = Math.max(1, Number(it.quantity));
      if (v.stockAvailable < qty) throw new Error(`Stock insuficiente para ${v.sku}.`);
      const mod = state.models.find((m) => m.id === v.modelId);
      const lineTotal = v.price * qty;
      subtotal += lineTotal;
      return { v, mod, qty, lineTotal };
    });

    const deliveryType = body.deliveryType || 'envio';
    const shippingCost = deliveryType === 'envio' && subtotal < 2500 ? 180 : 0;
    const total = subtotal + shippingCost;
    const amountPaid = body.payNow ? total : Math.max(0, Math.min(total, Number(body.amountPaid || 0)));
    const status: OrderStatus = amountPaid >= total && total > 0 ? 'en_confeccion' : amountPaid > 0 ? 'anticipo_pagado' : 'nuevo';

    const orderId = state.nextIds.order++;
    const folio = `RA-2026-${String(orderId).padStart(4, '0')}`;
    const nowIso = new Date().toISOString();

    let cust = state.customers.find((c) => c.phone === String(body.customerPhone).trim());
    if (!cust) {
      cust = {
        id: state.nextIds.customer++,
        fullName: String(body.customerName).trim(),
        phone: String(body.customerPhone).trim(),
        email: body.customerEmail || null,
        address: body.shippingAddress || null,
        city: null,
        state: null,
        postalCode: null,
        frequentSize: prepared[0].v.size,
        notes: null,
        isSample: false,
        createdAt: nowIso,
      };
      state.customers.unshift(cust);
    }

    const orderObj = {
      id: orderId,
      folio,
      customerId: cust.id,
      customerName: String(body.customerName).trim(),
      customerPhone: String(body.customerPhone).trim(),
      customerEmail: body.customerEmail || null,
      channel: path === '/api/store/orders' ? 'tienda_online' : body.channel || 'whatsapp',
      status,
      subtotal,
      shippingCost,
      total,
      amountPaid,
      paymentMethod: body.paymentMethod || 'transferencia',
      deliveryType,
      shippingAddress: deliveryType === 'envio' ? body.shippingAddress || 'Por confirmar' : 'Entrega en boutique Mérida',
      carrier: null,
      trackingNumber: null,
      notes: body.notes || null,
      isSample: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      items: prepared.map((p) => ({
        id: state.nextIds.orderItem++,
        orderId,
        variantId: p.v.id,
        modelId: p.v.modelId,
        modelName: p.mod?.name || p.v.sku,
        sku: p.v.sku,
        style: p.v.style,
        size: p.v.size,
        quantity: p.qty,
        unitPrice: p.v.price,
        unitCost: p.v.unitCost,
        lineTotal: p.lineTotal,
      })),
    };
    state.orders.unshift(orderObj);

    prepared.forEach((p) => {
      p.v.stockAvailable -= p.qty;
      p.v.stockReserved += p.qty;
      state.movements.unshift({
        id: state.nextIds.movement++,
        variantId: p.v.id,
        type: 'apartado_pedido',
        quantity: -p.qty,
        notes: `Apartado automático por pedido ${folio}`,
        referenceFolio: folio,
        performedBy: path === '/api/store/orders' ? 'Tienda en Línea' : 'Ventas',
        isSample: false,
        createdAt: nowIso,
      });
    });

    if (amountPaid > 0) {
      state.transactions.unshift({
        id: state.nextIds.tx++,
        type: 'ingreso',
        category: amountPaid >= total ? 'venta_tienda' : 'anticipo',
        amount: amountPaid,
        paymentMethod: body.paymentMethod === 'whatsapp_pendiente' ? 'transferencia' : body.paymentMethod || 'transferencia',
        description: `Pago pedido ${folio} - ${orderObj.customerName}`,
        orderId,
        orderFolio: folio,
        transactionDate: nowIso.slice(0, 10),
        recordedBy: 'Sistema',
        isSample: false,
        createdAt: nowIso,
      });
    }

    saveState(state);
    return { order: orderObj } as T;
  }

  // INVENTORY OVERVIEW
  if (path === '/api/inventory/overview' && method === 'GET') {
    const mMap = new Map(state.models.map((m) => [m.id, m.name]));
    const vMap = new Map(state.variants.map((v) => [v.id, v]));
    const summary = {
      totalModels: state.models.length,
      totalVariants: state.variants.length,
      totalAvailable: state.variants.reduce((s, v) => s + v.stockAvailable, 0),
      totalReserved: state.variants.reduce((s, v) => s + v.stockReserved, 0),
      lowStockCount: state.variants.filter((v) => v.stockAvailable > 0 && v.stockAvailable <= v.minStockAlert).length,
      outOfStockCount: state.variants.filter((v) => v.stockAvailable === 0).length,
      totalCostValuation: state.variants.reduce((s, v) => s + (v.stockAvailable + v.stockReserved) * v.unitCost, 0),
      totalRetailValuation: state.variants.reduce((s, v) => s + (v.stockAvailable + v.stockReserved) * v.price, 0),
    };
    const movements = state.movements.slice(0, 100).map((mv) => {
      const v = vMap.get(mv.variantId);
      return { ...mv, sku: v?.sku || 'N/A', style: v?.style || '', size: v?.size || '', modelName: v ? mMap.get(v.modelId) || '' : '' };
    });
    return { models: state.models, variants: state.variants, movements, summary } as T;
  }

  if (path === '/api/inventory/models' && method === 'POST') {
    const code = String(body.code || '').trim().toUpperCase();
    const modelId = state.nextIds.model++;
    const mod = {
      id: modelId,
      code,
      name: String(body.name || '').trim(),
      description: String(body.description || 'Prenda artesanal yucateca.').trim(),
      embroideryType: String(body.embroideryType || 'Punto de cruz (Xocbichuy)').trim(),
      material: String(body.material || 'Lino 100% artesanal').trim(),
      basePriceBlusa: Number(body.basePriceBlusa) || 650,
      basePriceHipil: Number(body.basePriceHipil) || 1200,
      basePriceHipilTipoTerno: Number(body.basePriceHipilTipoTerno) || 2100,
      basePriceTerno: Number(body.basePriceTerno) || 4500,
      photos: [STYLE_PHOTOS.hipil, STYLE_PHOTOS.blusa, STYLE_PHOTOS.hipil_tipo_terno, STYLE_PHOTOS.terno],
      featured: Boolean(body.featured),
      active: true,
      isSample: false,
      createdAt: new Date().toISOString(),
    };
    state.models.push(mod);
    const prices: Record<GarmentStyle, number> = {
      blusa: mod.basePriceBlusa,
      hipil: mod.basePriceHipil,
      hipil_tipo_terno: mod.basePriceHipilTipoTerno,
      terno: mod.basePriceTerno,
    };
    const initStock = Math.max(0, Number(body.initialStock ?? 5));
    const createdVars = [];
    for (const st of STYLES) {
      for (const sz of SIZES) {
        const price = prices[st.id] + sz.priceDelta;
        const v = {
          id: state.nextIds.variant++,
          modelId,
          style: st.id,
          size: sz.id,
          sku: `${code.replace('MOD-', 'M')}-${st.shortCode}-${sz.id}`,
          price,
          unitCost: Math.round(price * st.defaultCostRatio),
          stockAvailable: initStock,
          stockReserved: 0,
          minStockAlert: 3,
          isSample: false,
        };
        state.variants.push(v);
        createdVars.push(v);
      }
    }
    saveState(state);
    return { model: mod, variants: createdVars } as T;
  }

  if (path.startsWith('/api/inventory/models/') && method === 'PUT') {
    const id = Number(path.split('/').pop());
    const mod = state.models.find((m) => m.id === id);
    if (!mod) throw new Error('Modelo no encontrado.');
    Object.assign(mod, {
      name: body.name ?? mod.name,
      description: body.description ?? mod.description,
      embroideryType: body.embroideryType ?? mod.embroideryType,
      material: body.material ?? mod.material,
      basePriceBlusa: Number(body.basePriceBlusa ?? mod.basePriceBlusa),
      basePriceHipil: Number(body.basePriceHipil ?? mod.basePriceHipil),
      basePriceHipilTipoTerno: Number(body.basePriceHipilTipoTerno ?? mod.basePriceHipilTipoTerno),
      basePriceTerno: Number(body.basePriceTerno ?? mod.basePriceTerno),
    });
    if (body.syncVariantPrices) {
      const prices: Record<GarmentStyle, number> = {
        blusa: mod.basePriceBlusa,
        hipil: mod.basePriceHipil,
        hipil_tipo_terno: mod.basePriceHipilTipoTerno,
        terno: mod.basePriceTerno,
      };
      state.variants.filter((v) => v.modelId === id).forEach((v) => {
        const sz = SIZES.find((s) => s.id === v.size);
        v.price = prices[v.style] + (sz?.priceDelta || 0);
      });
    }
    saveState(state);
    return { model: mod } as T;
  }

  if (path.startsWith('/api/inventory/models/') && method === 'DELETE') {
    const id = Number(path.split('/').pop());
    state.models = state.models.filter((m) => m.id !== id);
    state.variants = state.variants.filter((v) => v.modelId !== id);
    saveState(state);
    return { ok: true } as T;
  }

  if (path.startsWith('/api/inventory/variants/') && method === 'PUT') {
    const id = Number(path.split('/').pop());
    const v = state.variants.find((x) => x.id === id);
    if (!v) throw new Error('Variante no encontrada.');
    if (body.price !== undefined) v.price = Number(body.price);
    if (body.unitCost !== undefined) v.unitCost = Number(body.unitCost);
    if (body.minStockAlert !== undefined) v.minStockAlert = Number(body.minStockAlert);
    if (body.stockAvailable !== undefined) v.stockAvailable = Number(body.stockAvailable);
    saveState(state);
    return { variant: v } as T;
  }

  if (path === '/api/inventory/movements' && method === 'POST') {
    const v = state.variants.find((x) => x.id === Number(body.variantId));
    if (!v) throw new Error('Variante no encontrada.');
    const rawQty = Math.abs(Number(body.quantity));
    const delta =
      body.type === 'ajuste' || body.type === 'cambio_talla'
        ? Number(body.quantity)
        : body.type === 'entrada_taller' || body.type === 'liberacion_apartado'
          ? rawQty
          : -rawQty;
    v.stockAvailable = Math.max(0, v.stockAvailable + delta);
    const mv = {
      id: state.nextIds.movement++,
      variantId: v.id,
      type: String(body.type),
      quantity: delta,
      notes: String(body.notes || 'Movimiento de inventario'),
      referenceFolio: body.referenceFolio || null,
      performedBy: 'Almacén',
      isSample: false,
      createdAt: new Date().toISOString(),
    };
    state.movements.unshift(mv);
    saveState(state);
    return { variant: v, movement: mv } as T;
  }

  // SALES ORDERS & CRM
  if (path === '/api/sales/orders' && method === 'GET') {
    return { orders: state.orders } as T;
  }

  if (path.match(/^\/api\/sales\/orders\/\d+\/status$/) && method === 'PATCH') {
    const id = Number(path.split('/')[4]);
    const ord = state.orders.find((o) => o.id === id);
    if (!ord) throw new Error('Pedido no encontrado.');
    const next = String(body.status);
    if (next === 'cancelado' && ord.status !== 'cancelado' && ord.status !== 'entregado') {
      ord.items.forEach((it) => {
        const v = state.variants.find((x) => x.id === it.variantId);
        if (v) {
          v.stockAvailable += it.quantity;
          v.stockReserved = Math.max(0, v.stockReserved - it.quantity);
        }
      });
    } else if (next === 'entregado' && ord.status !== 'entregado') {
      ord.items.forEach((it) => {
        const v = state.variants.find((x) => x.id === it.variantId);
        if (v) v.stockReserved = Math.max(0, v.stockReserved - it.quantity);
      });
    }
    ord.status = next;
    ord.updatedAt = new Date().toISOString();
    saveState(state);
    return { order: ord } as T;
  }

  if (path.match(/^\/api\/sales\/orders\/\d+\/payment$/) && method === 'POST') {
    const id = Number(path.split('/')[4]);
    const ord = state.orders.find((o) => o.id === id);
    if (!ord) throw new Error('Pedido no encontrado.');
    const amt = Math.round(Number(body.amount || 0));
    ord.amountPaid = Math.min(ord.total, ord.amountPaid + amt);
    if (ord.status === 'nuevo') ord.status = ord.amountPaid >= ord.total ? 'en_confeccion' : 'anticipo_pagado';
    state.transactions.unshift({
      id: state.nextIds.tx++,
      type: 'ingreso',
      category: ord.amountPaid >= ord.total ? 'liquidacion_pedido' : 'anticipo',
      amount: amt,
      paymentMethod: body.paymentMethod || 'transferencia',
      description: `Pago pedido ${ord.folio} - ${ord.customerName}`,
      orderId: ord.id,
      orderFolio: ord.folio,
      transactionDate: new Date().toISOString().slice(0, 10),
      recordedBy: 'Ventas',
      isSample: false,
      createdAt: new Date().toISOString(),
    });
    saveState(state);
    return { order: ord } as T;
  }

  if (path.match(/^\/api\/sales\/orders\/\d+\/shipping$/) && method === 'PATCH') {
    const id = Number(path.split('/')[4]);
    const ord = state.orders.find((o) => o.id === id);
    if (!ord) throw new Error('Pedido no encontrado.');
    if (body.carrier !== undefined) ord.carrier = body.carrier || null;
    if (body.trackingNumber !== undefined) ord.trackingNumber = body.trackingNumber || null;
    if (body.shippingAddress !== undefined) ord.shippingAddress = body.shippingAddress || null;
    saveState(state);
    return { order: ord } as T;
  }

  if (path === '/api/sales/customers' && method === 'GET') {
    return {
      customers: state.customers.map((c) => {
        const cOrders = state.orders.filter((o) => o.customerId === c.id && o.status !== 'cancelado');
        return {
          ...c,
          orderCount: cOrders.length,
          totalSpent: cOrders.reduce((s, o) => s + o.total, 0),
          lastOrderDate: cOrders[0]?.createdAt || null,
        };
      }),
    } as T;
  }

  if (path === '/api/sales/customers' && method === 'POST') {
    const c = {
      id: state.nextIds.customer++,
      fullName: String(body.fullName).trim(),
      phone: String(body.phone).trim(),
      email: body.email || null,
      address: body.address || null,
      city: body.city || null,
      state: body.state || null,
      postalCode: body.postalCode || null,
      frequentSize: body.frequentSize || null,
      notes: body.notes || null,
      isSample: false,
      createdAt: new Date().toISOString(),
    };
    state.customers.unshift(c);
    saveState(state);
    return { customer: c } as T;
  }

  // ADMIN DASHBOARD
  if (path === '/api/admin/dashboard' && method === 'GET') {
    const period = parsedUrl.searchParams.get('period') || 'month';
    const cutoff = new Date();
    if (period === 'day') cutoff.setDate(cutoff.getDate() - 1);
    else if (period === 'week') cutoff.setDate(cutoff.getDate() - 7);
    else if (period === 'month') cutoff.setDate(cutoff.getDate() - 30);
    else cutoff.setFullYear(2000);
    const cutoffStr = cutoff.toISOString().slice(0, 10);

    const validOrders = state.orders.filter((o) => o.status !== 'cancelado' && new Date(o.createdAt) >= cutoff);
    const periodItems = validOrders.flatMap((o) => o.items);
    const periodTx = state.transactions.filter((t) => t.transactionDate >= cutoffStr);

    const totalSales = validOrders.reduce((s, o) => s + o.total, 0);
    const totalIncome = periodTx.filter((t) => t.type === 'ingreso').reduce((s, t) => s + t.amount, 0);
    const totalExpenses = periodTx.filter((t) => t.type === 'egreso').reduce((s, t) => s + t.amount, 0);
    const estimatedCogs = periodItems.reduce((s, it) => s + it.unitCost * it.quantity, 0);

    const seriesMap = new Map<string, { date: string; ingresos: number; egresos: number; ventas: number }>();
    periodTx.forEach((t) => {
      const e = seriesMap.get(t.transactionDate) || { date: t.transactionDate, ingresos: 0, egresos: 0, ventas: 0 };
      if (t.type === 'ingreso') e.ingresos += t.amount;
      else e.egresos += t.amount;
      seriesMap.set(t.transactionDate, e);
    });

    const styleMatrix = STYLES.map((st) => {
      const stItems = periodItems.filter((it) => it.style === st.id);
      const stVars = state.variants.filter((v) => v.style === st.id);
      return {
        style: st.id,
        label: st.label,
        unitsSold: stItems.reduce((s, it) => s + it.quantity, 0),
        revenue: stItems.reduce((s, it) => s + it.lineTotal, 0),
        stockAvailable: stVars.reduce((s, v) => s + v.stockAvailable, 0),
        lowStockVariants: stVars.filter((v) => v.stockAvailable <= v.minStockAlert).length,
      };
    });

    const sizeMatrix = SIZES.map((sz) => {
      const szItems = periodItems.filter((it) => it.size === sz.id);
      const szVars = state.variants.filter((v) => v.size === sz.id);
      return {
        size: sz.id,
        label: sz.label,
        unitsSold: szItems.reduce((s, it) => s + it.quantity, 0),
        revenue: szItems.reduce((s, it) => s + it.lineTotal, 0),
        stockAvailable: szVars.reduce((s, v) => s + v.stockAvailable, 0),
        lowStockVariants: szVars.filter((v) => v.stockAvailable <= v.minStockAlert).length,
      };
    });

    const modelMatrix = state.models.map((m) => {
      const mItems = periodItems.filter((it) => it.modelId === m.id);
      const mVars = state.variants.filter((v) => v.modelId === m.id);
      const byStyle: Record<string, number> = { blusa: 0, hipil: 0, hipil_tipo_terno: 0, terno: 0 };
      mItems.forEach((it) => {
        byStyle[it.style] = (byStyle[it.style] || 0) + it.quantity;
      });
      return {
        id: m.id,
        code: m.code,
        name: m.name,
        unitsSold: mItems.reduce((s, it) => s + it.quantity, 0),
        revenue: mItems.reduce((s, it) => s + it.lineTotal, 0),
        stockAvailable: mVars.reduce((s, v) => s + v.stockAvailable, 0),
        stockReserved: mVars.reduce((s, v) => s + v.stockReserved, 0),
        lowStockCount: mVars.filter((v) => v.stockAvailable <= v.minStockAlert).length,
        byStyle,
      };
    });

    return {
      period,
      kpis: {
        totalSales,
        totalIncome,
        totalExpenses,
        netProfit: totalIncome - totalExpenses,
        grossMargin: totalSales - estimatedCogs,
        unitsSold: periodItems.reduce((s, it) => s + it.quantity, 0),
        orderCount: validOrders.length,
        pendingOrders: state.orders.filter((o) => !['entregado', 'cancelado'].includes(o.status)).length,
        lowStockCount: state.variants.filter((v) => v.stockAvailable <= v.minStockAlert).length,
        inventoryCostValue: state.variants.reduce((s, v) => s + (v.stockAvailable + v.stockReserved) * v.unitCost, 0),
        inventoryRetailValue: state.variants.reduce((s, v) => s + (v.stockAvailable + v.stockReserved) * v.price, 0),
      },
      timeSeries: [...seriesMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
      styleMatrix,
      sizeMatrix,
      modelMatrix,
      topRotation: [...modelMatrix].sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 6),
      lowestRotation: [...modelMatrix].sort((a, b) => a.unitsSold - b.unitsSold).slice(0, 6),
    } as T;
  }

  // FINANCES
  if (path === '/api/admin/finances' && method === 'GET') {
    const totalIngresos = state.transactions.filter((t) => t.type === 'ingreso').reduce((s, t) => s + t.amount, 0);
    const totalEgresos = state.transactions.filter((t) => t.type === 'egreso').reduce((s, t) => s + t.amount, 0);
    return { transactions: state.transactions, summary: { totalIngresos, totalEgresos, balance: totalIngresos - totalEgresos } } as T;
  }

  if (path === '/api/admin/finances' && method === 'POST') {
    const tx = {
      id: state.nextIds.tx++,
      type: String(body.type),
      category: String(body.category),
      amount: Math.round(Number(body.amount)),
      paymentMethod: String(body.paymentMethod || 'transferencia'),
      description: String(body.description).trim(),
      orderId: null,
      orderFolio: body.orderFolio || null,
      transactionDate: body.transactionDate || new Date().toISOString().slice(0, 10),
      recordedBy: 'Administrador',
      isSample: false,
      createdAt: new Date().toISOString(),
    };
    state.transactions.unshift(tx);
    saveState(state);
    return { transaction: tx } as T;
  }

  if (path.startsWith('/api/admin/finances/') && method === 'DELETE') {
    const id = Number(path.split('/').pop());
    state.transactions = state.transactions.filter((t) => t.id !== id);
    saveState(state);
    return { ok: true } as T;
  }

  // EMPLOYEES
  if (path === '/api/admin/employees' && method === 'GET') {
    return { employees: state.employees.map(({ passwordPlain: _, ...rest }) => rest) } as T;
  }

  if (path === '/api/admin/employees' && method === 'POST') {
    const pw = body.customPassword?.trim().length >= 6 ? body.customPassword.trim() : randomPassword(10);
    const emp = {
      id: state.nextIds.employee++,
      fullName: String(body.fullName).trim(),
      username: String(body.username).trim().toLowerCase(),
      passwordPlain: pw,
      role: body.role as StaffRole,
      phone: String(body.phone).trim(),
      email: body.email || null,
      active: true,
      isSample: false,
      createdAt: new Date().toISOString(),
    };
    state.employees.unshift(emp);
    saveState(state);
    const { passwordPlain: _, ...safe } = emp;
    return { employee: safe, generatedPassword: pw } as T;
  }

  if (path.match(/^\/api\/admin\/employees\/\d+\/reset-password$/) && method === 'POST') {
    const id = Number(path.split('/')[4]);
    const emp = state.employees.find((e) => e.id === id);
    if (!emp) throw new Error('Empleado no encontrado.');
    const pw = randomPassword(10);
    emp.passwordPlain = pw;
    saveState(state);
    const { passwordPlain: _, ...safe } = emp;
    return { employee: safe, generatedPassword: pw } as T;
  }

  if (path.startsWith('/api/admin/employees/') && method === 'PATCH') {
    const id = Number(path.split('/').pop());
    const emp = state.employees.find((e) => e.id === id);
    if (!emp) throw new Error('Empleado no encontrado.');
    if (body.role) emp.role = body.role;
    if (body.active !== undefined) emp.active = Boolean(body.active);
    saveState(state);
    const { passwordPlain: _, ...safe } = emp;
    return { employee: safe } as T;
  }

  if (path.startsWith('/api/admin/employees/') && method === 'DELETE') {
    const id = Number(path.split('/').pop());
    state.employees = state.employees.filter((e) => e.id !== id);
    saveState(state);
    return { ok: true } as T;
  }

  throw new Error(`Ruta no disponible (${path})`);
}
