import React, { useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  FileText,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  ORDER_CHANNELS,
  ORDER_STATUS_META,
  PAYMENT_METHODS,
  SIZES,
  STYLES,
  formatMXN,
  getStyleLabel,
  type GarmentSize,
  type GarmentStyle,
  type OrderChannel,
  type OrderStatus,
  type PaymentMethod,
} from '../shared/catalogConstants';
import {
  buildOrderWhatsAppUrl,
  exportOrderReceiptPDF,
  type ExportOrder,
} from '../lib/exports';

interface OrderRecord extends ExportOrder {
  id: number;
  notes?: string | null;
}

interface CustomerRecord {
  id: number;
  fullName: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  frequentSize?: string | null;
  notes?: string | null;
  orderCount: number;
  totalSpent: number;
  lastOrderDate?: string | null;
}

interface QuickCatalogModel {
  id: number;
  code: string;
  name: string;
  variants: Array<{
    id: number;
    style: GarmentStyle;
    size: GarmentSize;
    sku: string;
    price: number;
    stockAvailable: number;
  }>;
}

interface SalesOrdersModuleProps {
  mode: 'pedidos' | 'clientes';
  allowOrderCreation?: boolean;
}

const ALL_STATUSES: OrderStatus[] = [
  'nuevo',
  'anticipo_pagado',
  'en_confeccion',
  'listo_envio',
  'enviado',
  'entregado',
  'cancelado',
];

export const SalesOrdersModule: React.FC<SalesOrdersModuleProps> = ({
  mode,
  allowOrderCreation = true,
}) => {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [catalog, setCatalog] = useState<QuickCatalogModel[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | OrderChannel>('all');
  const [search, setSearch] = useState('');

  // Selected order drawer/modal
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'efectivo' | 'transferencia' | 'tarjeta'>('transferencia');
  const [shipCarrier, setShipCarrier] = useState('');
  const [shipTracking, setShipTracking] = useState('');
  const [shipAddress, setShipAddress] = useState('');

  // Manual Order Modal
  const [showNewOrder, setShowNewOrder] = useState(false);
  const [newOrderCustomer, setNewOrderCustomer] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    channel: 'whatsapp' as OrderChannel,
    deliveryType: 'envio' as 'envio' | 'tienda',
    shippingAddress: '',
    paymentMethod: 'transferencia' as PaymentMethod,
    amountPaid: '',
    notes: '',
  });
  const [pickModelId, setPickModelId] = useState<number>(0);
  const [pickStyle, setPickStyle] = useState<GarmentStyle>('hipil');
  const [pickSize, setPickSize] = useState<GarmentSize>('M');
  const [pickQty, setPickQty] = useState(1);
  const [draftItems, setDraftItems] = useState<
    Array<{ variantId: number; label: string; sku: string; price: number; quantity: number }>
  >([]);

  // New Customer Modal
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [custForm, setCustForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    address: '',
    city: 'Mérida',
    state: 'Yucatán',
    postalCode: '',
    frequentSize: 'M',
    notes: '',
  });

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [ordRes, catRes] = await Promise.all([
        apiFetch<{ orders: OrderRecord[] }>('/api/sales/orders'),
        apiFetch<{ models: QuickCatalogModel[] }>('/api/store/catalog'),
      ]);
      setOrders(ordRes.orders);
      setCatalog(catRes.models);
      if (catRes.models[0] && pickModelId === 0) {
        setPickModelId(catRes.models[0].id);
      }
      if (mode === 'clientes' || allowOrderCreation) {
        try {
          const custRes = await apiFetch<{ customers: CustomerRecord[] }>('/api/sales/customers');
          setCustomers(custRes.customers);
        } catch {
          // Almacén role may not access CRM customers list
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [mode]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (channelFilter !== 'all' && o.channel !== channelFilter) return false;
      if (q) {
        return (
          o.folio.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.includes(q)
        );
      }
      return true;
    });
  }, [orders, statusFilter, channelFilter, search]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.fullName.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.city || '').toLowerCase().includes(q),
    );
  }, [customers, search]);

  const openOrderDetail = (order: OrderRecord) => {
    setSelectedOrder(order);
    setPaymentAmount(String(Math.max(0, order.total - order.amountPaid)));
    setShipCarrier(order.carrier || '');
    setShipTracking(order.trackingNumber || '');
    setShipAddress(order.shippingAddress || '');
  };

  const handleStatusUpdate = async (orderId: number, status: OrderStatus) => {
    setSaving(true);
    try {
      const res = await apiFetch<{ order: OrderRecord }>(`/api/sales/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setSelectedOrder(res.order);
      notify(`Estatus actualizado a ${ORDER_STATUS_META[status].label}`);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ order: OrderRecord }>(
        `/api/sales/orders/${selectedOrder.id}/payment`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: Number(paymentAmount),
            paymentMethod,
          }),
        },
      );
      setSelectedOrder(res.order);
      setPaymentAmount(String(Math.max(0, res.order.total - res.order.amountPaid)));
      notify('Pago registrado y reflejado en Ingresos');
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveShipping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ order: OrderRecord }>(
        `/api/sales/orders/${selectedOrder.id}/shipping`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            carrier: shipCarrier,
            trackingNumber: shipTracking,
            shippingAddress: shipAddress,
          }),
        },
      );
      setSelectedOrder(res.order);
      notify('Datos de envío y guía guardados');
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const selectedPickVariant = useMemo(() => {
    const mod = catalog.find((m) => m.id === pickModelId);
    return mod?.variants.find((v) => v.style === pickStyle && v.size === pickSize) || null;
  }, [catalog, pickModelId, pickStyle, pickSize]);

  const addDraftItem = () => {
    const mod = catalog.find((m) => m.id === pickModelId);
    if (!mod || !selectedPickVariant || selectedPickVariant.stockAvailable <= 0) return;
    setDraftItems((prev) => [
      ...prev,
      {
        variantId: selectedPickVariant.id,
        label: `${mod.name} (${getStyleLabel(pickStyle)}, ${pickSize})`,
        sku: selectedPickVariant.sku,
        price: selectedPickVariant.price,
        quantity: Math.min(selectedPickVariant.stockAvailable, Math.max(1, pickQty)),
      },
    ]);
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftItems.length === 0) {
      setFormError('Agrega al menos una prenda al pedido.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const res = await apiFetch<{ order: OrderRecord }>('/api/sales/orders', {
        method: 'POST',
        body: JSON.stringify({
          ...newOrderCustomer,
          amountPaid: Number(newOrderCustomer.amountPaid || 0),
          items: draftItems.map((d) => ({ variantId: d.variantId, quantity: d.quantity })),
        }),
      });
      setShowNewOrder(false);
      setDraftItems([]);
      setNewOrderCustomer({
        customerName: '',
        customerPhone: '',
        customerEmail: '',
        channel: 'whatsapp',
        deliveryType: 'envio',
        shippingAddress: '',
        paymentMethod: 'transferencia',
        amountPaid: '',
        notes: '',
      });
      notify(`Pedido ${res.order.folio} creado y stock apartado`);
      await loadData();
      openOrderDetail(res.order);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo crear el pedido.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/sales/customers', {
        method: 'POST',
        body: JSON.stringify(custForm),
      });
      setShowNewCustomer(false);
      setCustForm({
        fullName: '',
        phone: '',
        email: '',
        address: '',
        city: 'Mérida',
        state: 'Yucatán',
        postalCode: '',
        frequentSize: 'M',
        notes: '',
      });
      notify('Cliente registrado en CRM');
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {toast && (
        <div className="fixed top-20 right-4 z-50 rounded-lg bg-[#1A1817] px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      {mode === 'pedidos' ? (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold text-[#1A1817]">Pedidos y Atención a Ventas</h2>
              <p className="text-sm text-[#5C5550] mt-0.5">
                Pedidos de tienda en línea, mostrador, WhatsApp y teléfono con pagos, guías y recibos.
              </p>
            </div>
            {allowOrderCreation && (
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setShowNewOrder(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8C1D40] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6E1532] cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                Registrar pedido manual
              </button>
            )}
          </div>

          {/* Orders Filter Bar */}
          <div className="rounded-xl bg-white border border-[#E6E1D8] overflow-hidden">
            <div className="p-4 border-b border-[#E6E1D8] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#7D756D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por folio, cliente o teléfono..."
                  className="w-full rounded-lg border border-[#D8D2C8] pl-9 pr-3 py-2 text-xs focus:border-[#8C1D40] focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
                className="rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-xs"
              >
                <option value="all">Todos los estatus</option>
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {ORDER_STATUS_META[st].label}
                  </option>
                ))}
              </select>
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value as 'all' | OrderChannel)}
                className="rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-xs"
              >
                <option value="all">Todos los canales</option>
                {Object.entries(ORDER_CHANNELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9F6] text-[#5C5550] border-b border-[#E6E1D8]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Folio</th>
                    <th className="py-3 px-3 font-semibold">Cliente</th>
                    <th className="py-3 px-3 font-semibold">Canal</th>
                    <th className="py-3 px-3 font-semibold">Prendas</th>
                    <th className="py-3 px-3 font-semibold">Estatus</th>
                    <th className="py-3 px-3 font-semibold text-right">Total</th>
                    <th className="py-3 px-3 font-semibold text-right">Pagado</th>
                    <th className="py-3 px-4 font-semibold text-right">Gestión</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4] tabular-nums">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-[#7D756D]">
                        Cargando pedidos...
                      </td>
                    </tr>
                  ) : filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-[#7D756D]">
                        No hay pedidos registrados con estos filtros.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((ord) => {
                      const stMeta = ORDER_STATUS_META[ord.status as OrderStatus];
                      const balance = Math.max(0, ord.total - ord.amountPaid);
                      return (
                        <tr
                          key={ord.id}
                          onClick={() => openOrderDetail(ord)}
                          className="hover:bg-[#FAF9F6] cursor-pointer"
                        >
                          <td className="py-3 px-4">
                            <div className="font-mono font-semibold text-[#8C1D40]">{ord.folio}</div>
                            <div className="text-[11px] text-[#7D756D]">
                              {new Date(ord.createdAt).toLocaleDateString('es-MX')}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-[#1A1817]">{ord.customerName}</div>
                            <div className="text-[11px] text-[#6E665F]">{ord.customerPhone}</div>
                          </td>
                          <td className="py-3 px-3 text-[#5C5550]">
                            {ORDER_CHANNELS[ord.channel as OrderChannel] || ord.channel}
                          </td>
                          <td className="py-3 px-3 text-[#3F3A36]">
                            {ord.items.reduce((s, i) => s + i.quantity, 0)} pzas
                          </td>
                          <td className="py-3 px-3">
                            <span className={`font-semibold ${stMeta?.textClass || ''}`}>
                              {stMeta?.label || ord.status}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-semibold text-[#1A1817]">
                            {formatMXN(ord.total)}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="font-semibold text-[#1B5E4A]">
                              {formatMXN(ord.amountPaid)}
                            </div>
                            {balance > 0 && ord.status !== 'cancelado' && (
                              <div className="text-[10px] text-amber-700">
                                Restan {formatMXN(balance)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openOrderDetail(ord);
                              }}
                              className="rounded-md border border-[#D8D2C8] px-2.5 py-1 text-[11px] font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer"
                            >
                              Abrir
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* CRM DIRECTORIO DE CLIENTES */
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold text-[#1A1817]">Directorio de Clientes (CRM)</h2>
              <p className="text-sm text-[#5C5550] mt-0.5">
                Historial de compras, tallas frecuentes, datos de envío y contacto directo por WhatsApp.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewCustomer(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8C1D40] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6E1532] cursor-pointer self-start sm:self-auto"
            >
              <UserPlus className="w-4 h-4" />
              Nuevo cliente
            </button>
          </div>

          <div className="rounded-xl bg-white border border-[#E6E1D8] overflow-hidden">
            <div className="p-4 border-b border-[#E6E1D8]">
              <div className="relative max-w-sm">
                <Search className="w-4 h-4 text-[#7D756D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar cliente, teléfono o ciudad..."
                  className="w-full rounded-lg border border-[#D8D2C8] pl-9 pr-3 py-2 text-xs focus:border-[#8C1D40] focus:outline-none"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF9F6] text-[#5C5550] border-b border-[#E6E1D8]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Cliente</th>
                    <th className="py-3 px-3 font-semibold">Contacto</th>
                    <th className="py-3 px-3 font-semibold">Ciudad / Dirección</th>
                    <th className="py-3 px-3 font-semibold">Talla Frec.</th>
                    <th className="py-3 px-3 font-semibold text-right">Compras</th>
                    <th className="py-3 px-3 font-semibold text-right">Total Histórico</th>
                    <th className="py-3 px-4 font-semibold text-right">WhatsApp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4] tabular-nums">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#7D756D]">
                        No hay clientes registrados.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((c) => {
                      const cleanDigits = c.phone.replace(/\D/g, '');
                      const waPhone = cleanDigits.length === 10 ? `52${cleanDigits}` : cleanDigits;
                      return (
                        <tr key={c.id} className="hover:bg-[#FAF9F6]">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#1A1817]">{c.fullName}</div>
                            {c.notes && <div className="text-[11px] text-[#6E665F]">{c.notes}</div>}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono text-[#1A1817]">{c.phone}</div>
                            {c.email && <div className="text-[11px] text-[#6E665F]">{c.email}</div>}
                          </td>
                          <td className="py-3 px-3 text-[#5C5550]">
                            {c.city ? `${c.city}, ${c.state || ''}` : c.address || 'Sin dirección'}
                          </td>
                          <td className="py-3 px-3 font-semibold text-[#8C1D40]">
                            {c.frequentSize || '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold">{c.orderCount}</td>
                          <td className="py-3 px-3 text-right font-semibold text-[#1B5E4A]">
                            {formatMXN(c.totalSpent)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <a
                              href={`https://wa.me/${waPhone}?text=${encodeURIComponent(`Hola ${c.fullName}, te saludamos de Ropa Artesanal.`)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-[#1B5E4A]/30 bg-[#1B5E4A]/5 px-2.5 py-1 text-[11px] font-semibold text-[#1B5E4A] hover:bg-[#1B5E4A] hover:text-white"
                            >
                              <MessageCircle className="w-3 h-3" />
                              Mensaje
                            </a>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* MODAL: DETALLE Y GESTIÓN DE PEDIDO */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5 backdrop-blur-[2px] overflow-y-auto"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="w-full max-w-3xl rounded-xl bg-white border border-[#E6E1D8] shadow-2xl my-auto max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E6E1D8] flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#6E665F]">
                  {ORDER_CHANNELS[selectedOrder.channel as OrderChannel] || selectedOrder.channel} ·{' '}
                  {new Date(selectedOrder.createdAt).toLocaleDateString('es-MX')}
                </div>
                <h3 className="text-2xl font-semibold text-[#1A1817] flex items-center gap-2">
                  <span className="font-mono text-[#8C1D40]">{selectedOrder.folio}</span>
                  <span>— {selectedOrder.customerName}</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded-lg hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-6 text-sm">
              {/* Estatus Workflow */}
              <div>
                <label className="block text-xs font-semibold text-[#3F3A36] mb-2">
                  Etapa del pedido
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={saving}
                      onClick={() => handleStatusUpdate(selectedOrder.id, st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        selectedOrder.status === st
                          ? 'border-[#8C1D40] bg-[#8C1D40] text-white'
                          : 'border-[#E6E1D8] bg-white text-[#3F3A36] hover:border-[#8C1D40]'
                      }`}
                    >
                      {ORDER_STATUS_META[st].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Prendas */}
              <div className="rounded-lg border border-[#E6E1D8] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] text-[#5C5550] border-b border-[#E6E1D8]">
                    <tr>
                      <th className="py-2 px-3">SKU</th>
                      <th className="py-2 px-3">Prenda</th>
                      <th className="py-2 px-3 text-center">Cant.</th>
                      <th className="py-2 px-3 text-right">Importe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE4] tabular-nums">
                    {selectedOrder.items.map((it, i) => (
                      <tr key={i}>
                        <td className="py-2 px-3 font-mono">{it.sku}</td>
                        <td className="py-2 px-3">
                          <strong>{it.modelName}</strong> · {getStyleLabel(it.style)} · Talla {it.size}
                        </td>
                        <td className="py-2 px-3 text-center">{it.quantity}</td>
                        <td className="py-2 px-3 text-right font-semibold">
                          {formatMXN(it.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="bg-[#FAF9F6] px-3 py-2.5 flex flex-wrap justify-between gap-2 text-xs tabular-nums border-t border-[#E6E1D8]">
                  <span>
                    Subtotal: {formatMXN(selectedOrder.subtotal)} · Envío:{' '}
                    {formatMXN(selectedOrder.shippingCost)}
                  </span>
                  <span className="font-semibold text-[#1A1817]">
                    Total: {formatMXN(selectedOrder.total)} · Pagado:{' '}
                    <span className="text-[#1B5E4A]">{formatMXN(selectedOrder.amountPaid)}</span> ·
                    Saldo:{' '}
                    <span className="text-[#8C1D40]">
                      {formatMXN(Math.max(0, selectedOrder.total - selectedOrder.amountPaid))}
                    </span>
                  </span>
                </div>
              </div>

              {/* Pagos + Envíos grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {allowOrderCreation && (
                  <form
                    onSubmit={handleRecordPayment}
                    className="rounded-lg border border-[#E6E1D8] p-4 space-y-3"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1A1817]">
                      <CreditCard className="w-4 h-4 text-[#1B5E4A]" />
                      Registrar pago o anticipo
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min={1}
                        required
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(e.target.value)}
                        placeholder="Monto MXN"
                        className="rounded-lg border border-[#D8D2C8] px-2.5 py-2 text-xs tabular-nums"
                      />
                      <select
                        value={paymentMethod}
                        onChange={(e) =>
                          setPaymentMethod(
                            e.target.value as 'efectivo' | 'transferencia' | 'tarjeta',
                          )
                        }
                        className="rounded-lg border border-[#D8D2C8] bg-white px-2.5 py-2 text-xs"
                      >
                        <option value="transferencia">Transferencia</option>
                        <option value="efectivo">Efectivo</option>
                        <option value="tarjeta">Tarjeta</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={saving || selectedOrder.amountPaid >= selectedOrder.total}
                      className="w-full rounded-lg bg-[#1B5E4A] py-2 text-xs font-semibold text-white hover:bg-[#144738] disabled:opacity-45 cursor-pointer"
                    >
                      {selectedOrder.amountPaid >= selectedOrder.total
                        ? 'Pedido liquidado'
                        : 'Aplicar pago e ingresar a caja'}
                    </button>
                  </form>
                )}

                <form
                  onSubmit={handleSaveShipping}
                  className="rounded-lg border border-[#E6E1D8] p-4 space-y-2.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1A1817]">
                    <Truck className="w-4 h-4 text-[#8C1D40]" />
                    Envío, paquetería y guía
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={shipCarrier}
                      onChange={(e) => setShipCarrier(e.target.value)}
                      placeholder="Paquetería (DHL, Estafeta...)"
                      className="rounded-lg border border-[#D8D2C8] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={shipTracking}
                      onChange={(e) => setShipTracking(e.target.value)}
                      placeholder="Número de guía"
                      className="rounded-lg border border-[#D8D2C8] px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <input
                    type="text"
                    value={shipAddress}
                    onChange={(e) => setShipAddress(e.target.value)}
                    placeholder="Dirección o entrega en tienda"
                    className="w-full rounded-lg border border-[#D8D2C8] px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full rounded-lg border border-[#8C1D40] text-[#8C1D40] py-1.5 text-xs font-semibold hover:bg-[#8C1D40] hover:text-white transition-colors cursor-pointer"
                  >
                    Guardar datos de envío
                  </button>
                </form>
              </div>

              {/* Receipt actions */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#E6E1D8]">
                <button
                  type="button"
                  onClick={() => exportOrderReceiptPDF(selectedOrder)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C8] px-4 py-2 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#8C1D40]" />
                  Emitir nota / recibo PDF
                </button>
                <a
                  href={buildOrderWhatsAppUrl(selectedOrder)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#144738]"
                >
                  <MessageCircle className="w-4 h-4" />
                  Enviar recibo por WhatsApp
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ALTA MANUAL DE PEDIDO */}
      {showNewOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5 backdrop-blur-[2px] overflow-y-auto"
          onClick={() => setShowNewOrder(false)}
        >
          <div
            className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl border border-[#E6E1D8] my-auto max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-2xl font-semibold text-[#1A1817]">Registrar Pedido Manual</h3>
              <button
                type="button"
                onClick={() => setShowNewOrder(false)}
                className="p-1.5 rounded-lg hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateManualOrder} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Canal de venta</label>
                  <select
                    value={newOrderCustomer.channel}
                    onChange={(e) =>
                      setNewOrderCustomer({
                        ...newOrderCustomer,
                        channel: e.target.value as OrderChannel,
                      })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] bg-white px-3 py-2"
                  >
                    <option value="whatsapp">WhatsApp</option>
                    <option value="mostrador">Mostrador / Boutique</option>
                    <option value="telefono">Teléfono</option>
                    <option value="tienda_online">Tienda en línea</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Nombre cliente *</label>
                  <input
                    type="text"
                    required
                    value={newOrderCustomer.customerName}
                    onChange={(e) =>
                      setNewOrderCustomer({ ...newOrderCustomer, customerName: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Teléfono *</label>
                  <input
                    type="tel"
                    required
                    value={newOrderCustomer.customerPhone}
                    onChange={(e) =>
                      setNewOrderCustomer({ ...newOrderCustomer, customerPhone: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2"
                  />
                </div>
              </div>

              {/* Variant picker */}
              <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E1D8] p-3.5 space-y-2.5">
                <div className="font-semibold text-[#1A1817]">Agregar prendas del catálogo</div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    value={pickModelId}
                    onChange={(e) => setPickModelId(Number(e.target.value))}
                    className="sm:col-span-5 rounded-lg border border-[#D8D2C8] bg-white px-2.5 py-2"
                  >
                    {catalog.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} — {m.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={pickStyle}
                    onChange={(e) => setPickStyle(e.target.value as GarmentStyle)}
                    className="sm:col-span-3 rounded-lg border border-[#D8D2C8] bg-white px-2.5 py-2"
                  >
                    {STYLES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={pickSize}
                    onChange={(e) => setPickSize(e.target.value as GarmentSize)}
                    className="sm:col-span-2 rounded-lg border border-[#D8D2C8] bg-white px-2 py-2"
                  >
                    {SIZES.map((sz) => (
                      <option key={sz.id} value={sz.id}>
                        {sz.id}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={pickQty}
                    onChange={(e) => setPickQty(Number(e.target.value))}
                    className="sm:col-span-2 rounded-lg border border-[#D8D2C8] bg-white px-2 py-2 tabular-nums"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[#5C5550] tabular-nums">
                    {selectedPickVariant
                      ? `SKU ${selectedPickVariant.sku} · ${formatMXN(selectedPickVariant.price)} · Disponible: ${selectedPickVariant.stockAvailable}`
                      : 'Selecciona una combinación'}
                  </span>
                  <button
                    type="button"
                    disabled={!selectedPickVariant || selectedPickVariant.stockAvailable <= 0}
                    onClick={addDraftItem}
                    className="rounded-lg bg-[#1A1817] px-3 py-1.5 text-white font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    + Agregar prenda
                  </button>
                </div>

                {draftItems.length > 0 && (
                  <div className="mt-2 divide-y divide-[#E6E1D8] border-t border-[#E6E1D8] pt-2">
                    {draftItems.map((it, idx) => (
                      <div key={idx} className="py-1.5 flex items-center justify-between gap-2">
                        <span>
                          <strong>{it.quantity}x</strong> {it.label}{' '}
                          <span className="font-mono text-[#6E665F]">({it.sku})</span>
                        </span>
                        <div className="flex items-center gap-2 tabular-nums">
                          <span className="font-semibold">
                            {formatMXN(it.price * it.quantity)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Entrega</label>
                  <select
                    value={newOrderCustomer.deliveryType}
                    onChange={(e) =>
                      setNewOrderCustomer({
                        ...newOrderCustomer,
                        deliveryType: e.target.value as 'envio' | 'tienda',
                      })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] bg-white px-3 py-2"
                  >
                    <option value="tienda">Entrega en tienda</option>
                    <option value="envio">Envío a domicilio</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Método de pago</label>
                  <select
                    value={newOrderCustomer.paymentMethod}
                    onChange={(e) =>
                      setNewOrderCustomer({
                        ...newOrderCustomer,
                        paymentMethod: e.target.value as PaymentMethod,
                      })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] bg-white px-3 py-2"
                  >
                    {Object.entries(PAYMENT_METHODS).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Anticipo / Pago inicial (MXN)</label>
                  <input
                    type="number"
                    min={0}
                    value={newOrderCustomer.amountPaid}
                    onChange={(e) =>
                      setNewOrderCustomer({ ...newOrderCustomer, amountPaid: e.target.value })
                    }
                    placeholder="0"
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 tabular-nums"
                  />
                </div>
              </div>

              {newOrderCustomer.deliveryType === 'envio' && (
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Dirección de envío</label>
                  <input
                    type="text"
                    value={newOrderCustomer.shippingAddress}
                    onChange={(e) =>
                      setNewOrderCustomer({
                        ...newOrderCustomer,
                        shippingAddress: e.target.value,
                      })
                    }
                    placeholder="Calle, colonia, ciudad, estado y CP"
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={saving || draftItems.length === 0}
                className="w-full rounded-lg bg-[#8C1D40] py-2.5 text-sm font-semibold text-white hover:bg-[#6E1532] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Registrando pedido...' : 'Confirmar pedido y apartar inventario'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NUEVO CLIENTE CRM */}
      {showNewCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowNewCustomer(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-[#E6E1D8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-[#1A1817]">Registrar Cliente</h3>
              <button
                type="button"
                onClick={() => setShowNewCustomer(false)}
                className="p-1 rounded-lg hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#3F3A36] mb-1">Nombre completo *</label>
                <input
                  type="text"
                  required
                  value={custForm.fullName}
                  onChange={(e) => setCustForm({ ...custForm, fullName: e.target.value })}
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Teléfono *</label>
                  <input
                    type="tel"
                    required
                    value={custForm.phone}
                    onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Talla frecuente</label>
                  <select
                    value={custForm.frequentSize}
                    onChange={(e) => setCustForm({ ...custForm, frequentSize: e.target.value })}
                    className="w-full rounded-lg border border-[#D8D2C8] bg-white px-3 py-2"
                  >
                    {SIZES.map((sz) => (
                      <option key={sz.id} value={sz.id}>
                        {sz.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Ciudad</label>
                  <input
                    type="text"
                    value={custForm.city}
                    onChange={(e) => setCustForm({ ...custForm, city: e.target.value })}
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Estado</label>
                  <input
                    type="text"
                    value={custForm.state}
                    onChange={(e) => setCustForm({ ...custForm, state: e.target.value })}
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-[#3F3A36] mb-1">Dirección</label>
                <input
                  type="text"
                  value={custForm.address}
                  onChange={(e) => setCustForm({ ...custForm, address: e.target.value })}
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-[#3F3A36] mb-1">Notas</label>
                <input
                  type="text"
                  value={custForm.notes}
                  onChange={(e) => setCustForm({ ...custForm, notes: e.target.value })}
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#8C1D40] py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                {saving ? 'Guardando...' : 'Guardar cliente'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
