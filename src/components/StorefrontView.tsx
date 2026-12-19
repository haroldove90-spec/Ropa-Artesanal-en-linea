import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  FileText,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Ruler,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  BRAND_NAME,
  HERO_BANNER_URL,
  ORDER_STATUS_META,
  SIZES,
  STYLES,
  STYLE_PHOTOS,
  formatMXN,
  getStyleLabel,
  getStylePhoto,
  type GarmentSize,
  type GarmentStyle,
  type OrderStatus,
} from '../shared/catalogConstants';
import { apiFetch } from '../lib/api';
import { buildOrderWhatsAppUrl, exportOrderReceiptPDF, type ExportOrder } from '../lib/exports';

export interface StoreVariant {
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
}

export interface StoreModel {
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
  variants: StoreVariant[];
}

interface CartItem {
  variantId: number;
  modelId: number;
  modelName: string;
  modelCode: string;
  style: GarmentStyle;
  size: GarmentSize;
  sku: string;
  price: number;
  maxStock: number;
  quantity: number;
}

interface StorefrontViewProps {
  activeSubView: 'catalogo' | 'carrito' | 'seguimiento';
  onChangeSubView: (view: 'catalogo' | 'carrito' | 'seguimiento') => void;
  onCartCountChange: (count: number) => void;
}

const TIMELINE_STEPS: OrderStatus[] = [
  'nuevo',
  'anticipo_pagado',
  'en_confeccion',
  'listo_envio',
  'enviado',
  'entregado',
];

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  activeSubView,
  onChangeSubView,
  onCartCountChange,
}) => {
  const [models, setModels] = useState<StoreModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [styleFilter, setStyleFilter] = useState<'all' | GarmentStyle>('all');
  const [sizeFilter, setSizeFilter] = useState<'all' | GarmentSize>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Product detail modal
  const [selectedModel, setSelectedModel] = useState<StoreModel | null>(null);
  const [pdpStyle, setPdpStyle] = useState<GarmentStyle>('hipil');
  const [pdpSize, setPdpSize] = useState<GarmentSize>('M');
  const [pdpQty, setPdpQty] = useState(1);
  const [showSizeGuide, setShowSizeGuide] = useState(false);

  // Cart & Checkout
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [deliveryType, setDeliveryType] = useState<'envio' | 'tienda'>('envio');
  const [shippingAddress, setShippingAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'tarjeta' | 'transferencia' | 'whatsapp_pendiente'>('transferencia');
  const [notes, setNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<ExportOrder | null>(null);

  // Order tracking
  const [folioInput, setFolioInput] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<ExportOrder | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);

  // Toast
  const [toast, setToast] = useState<string | null>(null);

  const loadCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ models: StoreModel[] }>('/api/store/catalog');
      setModels(data.models);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el catálogo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalog();
  }, []);

  useEffect(() => {
    onCartCountChange(cart.reduce((s, item) => s + item.quantity, 0));
  }, [cart, onCartCountChange]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return models.filter((m) => {
      if (q) {
        const matchText =
          m.name.toLowerCase().includes(q) ||
          m.code.toLowerCase().includes(q) ||
          m.embroideryType.toLowerCase().includes(q) ||
          m.material.toLowerCase().includes(q);
        if (!matchText) return false;
      }
      if (styleFilter !== 'all' || sizeFilter !== 'all') {
        const hasMatchingAvailable = m.variants.some(
          (v) =>
            (styleFilter === 'all' || v.style === styleFilter) &&
            (sizeFilter === 'all' || v.size === sizeFilter) &&
            v.stockAvailable > 0,
        );
        if (!hasMatchingAvailable) return false;
      }
      return true;
    });
  }, [models, searchQuery, styleFilter, sizeFilter]);

  const openProduct = (model: StoreModel) => {
    setSelectedModel(model);
    const defaultStyle = styleFilter !== 'all' ? styleFilter : 'hipil';
    const defaultSize = sizeFilter !== 'all' ? sizeFilter : 'M';
    setPdpStyle(defaultStyle);
    setPdpSize(defaultSize);
    setPdpQty(1);
    setShowSizeGuide(false);
  };

  const activeVariant = useMemo(() => {
    if (!selectedModel) return null;
    return (
      selectedModel.variants.find((v) => v.style === pdpStyle && v.size === pdpSize) || null
    );
  }, [selectedModel, pdpStyle, pdpSize]);

  const handleAddToCart = () => {
    if (!selectedModel || !activeVariant || activeVariant.stockAvailable <= 0) return;

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.variantId === activeVariant.id);
      if (idx >= 0) {
        const next = [...prev];
        const nextQty = Math.min(activeVariant.stockAvailable, next[idx].quantity + pdpQty);
        next[idx] = { ...next[idx], quantity: nextQty };
        return next;
      }
      return [
        ...prev,
        {
          variantId: activeVariant.id,
          modelId: selectedModel.id,
          modelName: selectedModel.name,
          modelCode: selectedModel.code,
          style: activeVariant.style,
          size: activeVariant.size,
          sku: activeVariant.sku,
          price: activeVariant.price,
          maxStock: activeVariant.stockAvailable,
          quantity: Math.min(activeVariant.stockAvailable, pdpQty),
        },
      ];
    });
    showToast(`${selectedModel.name} (${getStyleLabel(activeVariant.style)}, ${activeVariant.size}) agregado al carrito`);
    setSelectedModel(null);
  };

  const updateCartQty = (variantId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((it) =>
          it.variantId === variantId
            ? { ...it, quantity: Math.max(0, Math.min(it.maxStock, it.quantity + delta)) }
            : it,
        )
        .filter((it) => it.quantity > 0),
    );
  };

  const cartSubtotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);
  const cartShipping = deliveryType === 'envio' ? (cartSubtotal >= 2500 || cartSubtotal === 0 ? 0 : 180) : 0;
  const cartTotal = cartSubtotal + cartShipping;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setSubmittingOrder(true);
    setOrderError(null);
    try {
      const res = await apiFetch<{ order: ExportOrder }>('/api/store/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail,
          deliveryType,
          shippingAddress: deliveryType === 'envio' ? shippingAddress : 'Entrega en boutique Mérida',
          paymentMethod,
          notes,
          payNow: paymentMethod === 'tarjeta',
          items: cart.map((c) => ({ variantId: c.variantId, quantity: c.quantity })),
        }),
      });
      setConfirmedOrder(res.order);
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerEmail('');
      setShippingAddress('');
      setNotes('');
      // Refresh catalog so deducted stock reflects immediately
      await loadCatalog();
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'No se pudo procesar tu pedido.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folioInput.trim()) return;
    setTrackingLoading(true);
    setTrackingError(null);
    setTrackedOrder(null);
    try {
      const res = await apiFetch<{ order: ExportOrder }>(
        `/api/store/orders/track/${encodeURIComponent(folioInput.trim())}`,
      );
      setTrackedOrder(res.order);
    } catch (err) {
      setTrackingError(err instanceof Error ? err.message : 'Pedido no encontrado.');
    } finally {
      setTrackingLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-20 lg:pb-10">
      {/* Toast notification */}
      {toast && (
        <div className="fixed top-20 right-4 z-50 rounded-lg bg-[#1A1817] px-4 py-3 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* VIEW 1: CATÁLOGO DE TIENDA */}
      {activeSubView === 'catalogo' && (
        <>
          {/* Editorial Storefront Hero */}
          <section className="relative overflow-hidden rounded-xl border border-[#E6E1D8] bg-[#1A1817]">
            <div className="relative h-64 sm:h-80 lg:h-[360px] w-full">
              <img
                src={HERO_BANNER_URL}
                alt="Colección de ropa tradicional yucateca"
                className="h-full w-full object-cover object-center"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/15" />
              <div className="absolute inset-0 flex flex-col justify-end p-6 sm:p-10 max-w-2xl">
                <p className="text-xs font-medium tracking-wide text-[#F0D59C]">
                  Mérida, Yucatán · Bordado artesanal en 4 estilos y 7 tallas
                </p>
                <h2 className="mt-2 text-3xl sm:text-5xl font-semibold text-white leading-[1.08]">
                  Alta costura tradicional del Mayab
                </h2>
                <p className="mt-2.5 text-sm text-white/85 max-w-xl leading-relaxed">
                  Explora nuestros modelos en blusa, hipil, hipil tipo terno y terno de gala con existencia real actualizada por talla.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <a
                    href="#catalogo-grid"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#8C1D40] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6E1532] transition-colors whitespace-nowrap"
                  >
                    Explorar colección
                    <ChevronRight className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onChangeSubView('seguimiento')}
                    className="inline-flex items-center gap-2 rounded-lg bg-white/15 backdrop-blur-sm border border-white/25 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/25 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Truck className="w-4 h-4" />
                    Seguir mi pedido
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Clean Interactive Filter Bar */}
          <section id="catalogo-grid" className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E6E1D8] pb-4">
              {/* Style Filter Segmented Buttons */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                <button
                  type="button"
                  onClick={() => setStyleFilter('all')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    styleFilter === 'all'
                      ? 'bg-[#8C1D40] text-white'
                      : 'bg-white border border-[#E6E1D8] text-[#3F3A36] hover:border-[#8C1D40]/40'
                  }`}
                >
                  Todos los estilos
                </button>
                {STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStyleFilter(st.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      styleFilter === st.id
                        ? 'bg-[#8C1D40] text-white'
                        : 'bg-white border border-[#E6E1D8] text-[#3F3A36] hover:border-[#8C1D40]/40'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {/* Search & Size selector */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                <div className="relative flex-1 sm:w-60">
                  <Search className="w-4 h-4 text-[#7D756D] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar modelo o bordado..."
                    className="w-full rounded-lg border border-[#E6E1D8] bg-white pl-9 pr-3 py-2 text-sm text-[#1A1817] focus:border-[#8C1D40] focus:outline-none"
                  />
                </div>
                <select
                  value={sizeFilter}
                  onChange={(e) => setSizeFilter(e.target.value as 'all' | GarmentSize)}
                  aria-label="Filtrar por talla"
                  className="rounded-lg border border-[#E6E1D8] bg-white px-3 py-2 text-sm text-[#1A1817] focus:border-[#8C1D40] focus:outline-none cursor-pointer"
                >
                  <option value="all">Todas las tallas</option>
                  {SIZES.map((sz) => (
                    <option key={sz.id} value={sz.id}>
                      Talla {sz.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-[#5C5550]">
              <span>
                Mostrando <strong className="text-[#1A1817] tabular-nums">{filteredModels.length}</strong> de{' '}
                <span className="tabular-nums">{models.length}</span> modelos artesanales
              </span>
              <span>Envío gratis a todo México desde $2,500 MXN</span>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="rounded-xl bg-white border border-[#E6E1D8] overflow-hidden animate-pulse">
                    <div className="aspect-[4/3] bg-[#EFECE5]" />
                    <div className="p-4 space-y-2.5">
                      <div className="h-3 w-28 bg-[#EFECE5] rounded" />
                      <div className="h-5 w-44 bg-[#EFECE5] rounded" />
                      <div className="h-4 w-24 bg-[#EFECE5] rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-800">
                {error}
              </div>
            ) : filteredModels.length === 0 ? (
              <div className="rounded-xl border border-[#E6E1D8] bg-white p-12 text-center">
                <Package className="w-10 h-10 text-[#9B9288] mx-auto" />
                <h3 className="mt-3 text-lg font-semibold text-[#1A1817]">
                  {models.length === 0
                    ? 'Aún no hay prendas publicadas en el catálogo'
                    : 'No encontramos modelos con esos filtros'}
                </h3>
                <p className="mt-1 text-sm text-[#5C5550]">
                  {models.length === 0
                    ? 'El administrador o almacén puede dar de alta los primeros modelos desde su panel.'
                    : 'Prueba cambiando el estilo, la talla o el término de búsqueda.'}
                </p>
                {models.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setStyleFilter('all');
                      setSizeFilter('all');
                      setSearchQuery('');
                    }}
                    className="mt-4 rounded-lg bg-[#8C1D40] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1532] cursor-pointer"
                  >
                    Ver todos los modelos
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredModels.map((model, index) => {
                  const previewStyle: GarmentStyle =
                    styleFilter !== 'all'
                      ? styleFilter
                      : (['hipil', 'blusa', 'hipil_tipo_terno', 'terno'][index % 4] as GarmentStyle);
                  const photoUrl = getStylePhoto(previewStyle);
                  const matchingVars = model.variants.filter(
                    (v) =>
                      (styleFilter === 'all' || v.style === styleFilter) &&
                      (sizeFilter === 'all' || v.size === sizeFilter),
                  );
                  const totalStock = matchingVars.reduce((s, v) => s + v.stockAvailable, 0);
                  const minPrice =
                    matchingVars.length > 0
                      ? Math.min(...matchingVars.map((v) => v.price))
                      : model.basePriceBlusa;
                  const maxPrice =
                    matchingVars.length > 0
                      ? Math.max(...matchingVars.map((v) => v.price))
                      : model.basePriceTerno;

                  return (
                    <article
                      key={model.id}
                      onClick={() => openProduct(model)}
                      className="group rounded-xl bg-white border border-[#E6E1D8] overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-[#C5BCAE] cursor-pointer flex flex-col"
                    >
                      <div className="relative aspect-[4/3] w-full bg-[#F3F0EA] overflow-hidden">
                        <img
                          src={photoUrl}
                          alt={`${model.name} - ${getStyleLabel(previewStyle)}`}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="p-4 flex flex-col flex-1 justify-between">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs text-[#6E665F]">
                            <span className="font-mono">{model.code}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{model.embroideryType}</span>
                          </div>
                          <h3 className="mt-1 text-lg font-semibold text-[#1A1817] group-hover:text-[#8C1D40] transition-colors">
                            {model.name}
                          </h3>
                          <p className="mt-1 text-xs text-[#5C5550] line-clamp-2 leading-relaxed">
                            {model.material}
                          </p>
                        </div>

                        <div className="mt-4 pt-3 border-t border-[#F0ECE4] flex items-center justify-between gap-2">
                          <div className="tabular-nums text-sm font-semibold text-[#1A1817]">
                            {minPrice === maxPrice
                              ? formatMXN(minPrice)
                              : `${formatMXN(minPrice)} – ${formatMXN(maxPrice)}`}
                          </div>
                          <span
                            className={`text-xs font-medium tabular-nums ${
                              totalStock > 0 ? 'text-[#1B5E4A]' : 'text-rose-700'
                            }`}
                          >
                            {totalStock > 0 ? `${totalStock} disponibles` : 'Agotado'}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* VIEW 2: CARRITO Y CONFIRMACIÓN DE PEDIDO */}
      {activeSubView === 'carrito' && (
        <section className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between border-b border-[#E6E1D8] pb-4 mb-6">
            <div>
              <h2 className="text-3xl font-semibold text-[#1A1817]">Tu Carrito de Compras</h2>
              <p className="text-sm text-[#5C5550] mt-0.5">
                Al confirmar tu pedido apartamos exactamente tu talla y estilo en inventario.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChangeSubView('catalogo')}
              className="text-xs font-semibold text-[#8C1D40] hover:underline whitespace-nowrap cursor-pointer"
            >
              Seguir comprando
            </button>
          </div>

          {confirmedOrder ? (
            <div className="rounded-xl bg-white border border-[#E6E1D8] p-6 sm:p-8 max-w-2xl mx-auto space-y-5">
              <div className="flex items-center gap-3 text-[#1B5E4A]">
                <CheckCircle2 className="w-8 h-8 shrink-0" />
                <div>
                  <h3 className="text-2xl font-semibold text-[#1A1817]">
                    Pedido registrado correctamente
                  </h3>
                  <p className="text-sm text-[#5C5550]">
                    Guarda tu folio para consultar el avance en cualquier momento.
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E1D8] p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-xs text-[#5C5550]">Número de folio</span>
                  <div className="text-xl font-mono font-semibold text-[#8C1D40] tabular-nums">
                    {confirmedOrder.folio}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-[#5C5550]">Total del pedido</span>
                  <div className="text-xl font-semibold text-[#1A1817] tabular-nums">
                    {formatMXN(confirmedOrder.total)}
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[#F0ECE4] text-sm">
                {confirmedOrder.items.map((it, i) => (
                  <div key={i} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-[#1A1817]">{it.modelName}</div>
                      <div className="text-xs text-[#5C5550]">
                        {getStyleLabel(it.style)} · Talla {it.size} · Cant. {it.quantity} · {it.sku}
                      </div>
                    </div>
                    <div className="font-semibold tabular-nums">{formatMXN(it.lineTotal)}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={buildOrderWhatsAppUrl(confirmedOrder, '529991234567')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1B5E4A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#144738] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Enviar resumen por WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => exportOrderReceiptPDF(confirmedOrder)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#D8D2C8] bg-white px-4 py-2.5 text-sm font-medium text-[#1A1817] hover:bg-[#F3F0EA] transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  Descargar recibo PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFolioInput(confirmedOrder.folio);
                    setTrackedOrder(confirmedOrder);
                    setConfirmedOrder(null);
                    onChangeSubView('seguimiento');
                  }}
                  className="inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-[#8C1D40] px-3 py-2 hover:underline cursor-pointer"
                >
                  Ver seguimiento
                </button>
              </div>
            </div>
          ) : cart.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#E6E1D8] p-12 text-center">
              <ShoppingBag className="w-10 h-10 text-[#9B9288] mx-auto" />
              <h3 className="mt-3 text-xl font-semibold text-[#1A1817]">Tu carrito está vacío</h3>
              <p className="mt-1 text-sm text-[#5C5550]">
                Elige tu modelo, estilo y talla en nuestro catálogo artesanal.
              </p>
              <button
                type="button"
                onClick={() => onChangeSubView('catalogo')}
                className="mt-5 rounded-lg bg-[#8C1D40] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6E1532] cursor-pointer"
              >
                Ir al catálogo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Cart Items */}
              <div className="lg:col-span-7 space-y-3">
                {cart.map((item) => (
                  <div
                    key={item.variantId}
                    className="rounded-xl bg-white border border-[#E6E1D8] p-4 flex items-center gap-4"
                  >
                    <img
                      src={getStylePhoto(item.style)}
                      alt={item.modelName}
                      className="w-20 h-20 rounded-lg object-cover shrink-0 bg-[#F3F0EA]"
                      referrerPolicy="no-referrer"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-mono text-[#6E665F]">{item.sku}</div>
                      <h4 className="text-base font-semibold text-[#1A1817] truncate">
                        {item.modelName}
                      </h4>
                      <div className="text-xs text-[#5C5550] mt-0.5">
                        {getStyleLabel(item.style)} · Talla {item.size} · {formatMXN(item.price)} c/u
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-lg border border-[#D8D2C8]">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.variantId, -1)}
                            className="p-1.5 text-[#3F3A36] hover:bg-[#F3F0EA] cursor-pointer"
                            aria-label="Disminuir cantidad"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.variantId, 1)}
                            className="p-1.5 text-[#3F3A36] hover:bg-[#F3F0EA] cursor-pointer"
                            aria-label="Aumentar cantidad"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-semibold text-[#1A1817] tabular-nums">
                            {formatMXN(item.price * item.quantity)}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.variantId, -item.quantity)}
                            className="p-1.5 text-[#7D756D] hover:text-rose-700 cursor-pointer"
                            aria-label="Quitar prenda"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Checkout Form */}
              <form
                onSubmit={handlePlaceOrder}
                className="lg:col-span-5 rounded-xl bg-white border border-[#E6E1D8] p-5 sm:p-6 space-y-4"
              >
                <h3 className="text-xl font-semibold text-[#1A1817]">Datos de entrega y pago</h3>

                {orderError && (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                    {orderError}
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#3F3A36] mb-1">
                      Nombre completo *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Nombre y apellidos"
                      className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm focus:border-[#8C1D40] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#3F3A36] mb-1">
                        Teléfono / WhatsApp *
                      </label>
                      <input
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="9991234567"
                        className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm focus:border-[#8C1D40] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3F3A36] mb-1">
                        Correo electrónico
                      </label>
                      <input
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="opcional@correo.mx"
                        className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm focus:border-[#8C1D40] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#3F3A36] mb-1.5">
                      Tipo de entrega
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDeliveryType('envio')}
                        className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                          deliveryType === 'envio'
                            ? 'border-[#8C1D40] bg-[#8C1D40]/5 text-[#8C1D40]'
                            : 'border-[#D8D2C8] text-[#5C5550]'
                        }`}
                      >
                        Envío a domicilio
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryType('tienda')}
                        className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                          deliveryType === 'tienda'
                            ? 'border-[#8C1D40] bg-[#8C1D40]/5 text-[#8C1D40]'
                            : 'border-[#D8D2C8] text-[#5C5550]'
                        }`}
                      >
                        Recoger en boutique
                      </button>
                    </div>
                  </div>

                  {deliveryType === 'envio' && (
                    <div>
                      <label className="block text-xs font-medium text-[#3F3A36] mb-1">
                        Dirección completa (calle, colonia, ciudad, estado y CP) *
                      </label>
                      <textarea
                        required
                        rows={2}
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder="Calle 60 #412, Col. Centro, Mérida, Yucatán CP 97000"
                        className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm focus:border-[#8C1D40] focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#3F3A36] mb-1.5">
                      Forma de confirmación / pago
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) =>
                        setPaymentMethod(
                          e.target.value as 'tarjeta' | 'transferencia' | 'whatsapp_pendiente',
                        )
                      }
                      className="w-full rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-sm focus:border-[#8C1D40] focus:outline-none"
                    >
                      <option value="transferencia">Transferencia SPEI / Anticipo</option>
                      <option value="tarjeta">Pago completo con tarjeta en línea</option>
                      <option value="whatsapp_pendiente">Enviar resumen y acordar por WhatsApp</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#3F3A36] mb-1">
                      Notas del pedido (opcional)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ej. Empaque para regalo o fecha de evento"
                      className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm focus:border-[#8C1D40] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="border-t border-[#E6E1D8] pt-4 space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#5C5550]">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatMXN(cartSubtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#5C5550]">
                    <span>Envío</span>
                    <span className="tabular-nums">
                      {cartShipping === 0 ? 'Gratis' : formatMXN(cartShipping)}
                    </span>
                  </div>
                  <div className="flex justify-between text-base font-semibold text-[#1A1817] pt-2 border-t border-[#F0ECE4]">
                    <span>Total</span>
                    <span className="tabular-nums text-[#8C1D40]">{formatMXN(cartTotal)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submittingOrder}
                  className="w-full rounded-lg bg-[#8C1D40] py-3 text-sm font-semibold text-white hover:bg-[#6E1532] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {submittingOrder ? 'Confirmando pedido...' : 'Confirmar pedido y apartar stock'}
                </button>
              </form>
            </div>
          )}
        </section>
      )}

      {/* VIEW 3: SEGUIMIENTO DE PEDIDO POR FOLIO */}
      {activeSubView === 'seguimiento' && (
        <section className="max-w-3xl mx-auto space-y-6">
          <div className="rounded-xl bg-white border border-[#E6E1D8] p-6 sm:p-8">
            <h2 className="text-3xl font-semibold text-[#1A1817]">Seguimiento de Pedido</h2>
            <p className="mt-1 text-sm text-[#5C5550]">
              Ingresa tu número de folio (por ejemplo <span className="font-mono text-[#1A1817]">RA-2026-0001</span>) para consultar el estatus de confección y envío.
            </p>

            <form onSubmit={handleTrackOrder} className="mt-5 flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                required
                value={folioInput}
                onChange={(e) => setFolioInput(e.target.value)}
                placeholder="Ej. RA-2026-0005"
                className="flex-1 rounded-lg border border-[#D8D2C8] px-4 py-2.5 text-sm font-mono uppercase focus:border-[#8C1D40] focus:outline-none"
              />
              <button
                type="submit"
                disabled={trackingLoading}
                className="rounded-lg bg-[#8C1D40] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#6E1532] transition-colors whitespace-nowrap cursor-pointer"
              >
                {trackingLoading ? 'Buscando...' : 'Consultar folio'}
              </button>
            </form>

            {trackingError && (
              <div className="mt-4 rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800">
                {trackingError}
              </div>
            )}
          </div>

          {trackedOrder && (
            <div className="rounded-xl bg-white border border-[#E6E1D8] p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6E1D8] pb-4">
                <div>
                  <div className="text-xs text-[#5C5550]">Folio de compra</div>
                  <div className="text-2xl font-mono font-semibold text-[#8C1D40]">
                    {trackedOrder.folio}
                  </div>
                  <div className="text-xs text-[#5C5550] mt-1">
                    Cliente: <strong className="text-[#1A1817]">{trackedOrder.customerName}</strong> ·{' '}
                    {new Date(trackedOrder.createdAt).toLocaleDateString('es-MX')}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[#5C5550]">Estatus actual</div>
                  <div
                    className={`text-sm font-semibold mt-0.5 ${
                      ORDER_STATUS_META[trackedOrder.status as OrderStatus]?.textClass || 'text-[#1A1817]'
                    }`}
                  >
                    {ORDER_STATUS_META[trackedOrder.status as OrderStatus]?.label || trackedOrder.status}
                  </div>
                </div>
              </div>

              {/* Status Timeline */}
              {trackedOrder.status !== 'cancelado' && (
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  {TIMELINE_STEPS.map((st, idx) => {
                    const currentIdx =
                      ORDER_STATUS_META[trackedOrder.status as OrderStatus]?.stepIndex ?? 0;
                    const done = idx <= currentIdx;
                    return (
                      <div key={st} className="space-y-1.5">
                        <div
                          className={`h-1.5 rounded-full ${
                            done ? 'bg-[#8C1D40]' : 'bg-[#E6E1D8]'
                          }`}
                        />
                        <div
                          className={`text-[11px] leading-tight ${
                            done ? 'font-semibold text-[#1A1817]' : 'text-[#8C837A]'
                          }`}
                        >
                          {ORDER_STATUS_META[st].label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {(trackedOrder.carrier || trackedOrder.trackingNumber) && (
                <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E1D8] p-4 flex flex-wrap items-center justify-between gap-4 text-sm">
                  <div>
                    <span className="text-xs text-[#5C5550] block">Paquetería</span>
                    <strong className="text-[#1A1817]">{trackedOrder.carrier || 'Por asignar'}</strong>
                  </div>
                  <div>
                    <span className="text-xs text-[#5C5550] block">Número de guía</span>
                    <strong className="font-mono text-[#1A1817]">
                      {trackedOrder.trackingNumber || 'Pendiente'}
                    </strong>
                  </div>
                </div>
              )}

              <div className="divide-y divide-[#F0ECE4] text-sm">
                {trackedOrder.items.map((it, idx) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-[#1A1817]">{it.modelName}</div>
                      <div className="text-xs text-[#5C5550]">
                        {getStyleLabel(it.style)} · Talla {it.size} · Cant. {it.quantity}
                      </div>
                    </div>
                    <div className="font-semibold tabular-nums">{formatMXN(it.lineTotal)}</div>
                  </div>
                ))}
              </div>

              <div className="border-t border-[#E6E1D8] pt-4 flex flex-wrap items-center justify-between gap-4 text-sm">
                <div className="space-y-0.5 tabular-nums">
                  <div>
                    Total: <strong>{formatMXN(trackedOrder.total)}</strong>
                  </div>
                  <div className="text-xs text-[#1B5E4A]">
                    Pagado: {formatMXN(trackedOrder.amountPaid)} · Saldo pendiente:{' '}
                    {formatMXN(Math.max(0, trackedOrder.total - trackedOrder.amountPaid))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => exportOrderReceiptPDF(trackedOrder)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#D8D2C8] px-4 py-2 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  Descargar comprobante PDF
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* PRODUCT DETAIL MODAL (PDP) */}
      {selectedModel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5 backdrop-blur-[2px] overflow-y-auto"
          onClick={() => setSelectedModel(null)}
        >
          <div
            className="w-full max-w-4xl rounded-xl bg-white border border-[#E6E1D8] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E6E1D8] shrink-0">
              <div className="text-xs text-[#5C5550] flex items-center gap-2">
                <span className="font-mono font-semibold text-[#1A1817]">{selectedModel.code}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedModel.embroideryType}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedModel(null)}
                className="p-1.5 rounded-lg text-[#5C5550] hover:bg-[#F3F0EA] cursor-pointer"
                aria-label="Cerrar ficha"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto">
              {/* Left Gallery */}
              <div className="lg:col-span-6 p-5 bg-[#FAF9F6] border-b lg:border-b-0 lg:border-r border-[#E6E1D8] space-y-3">
                <div className="aspect-[4/3] w-full rounded-lg overflow-hidden bg-white border border-[#E6E1D8]">
                  <img
                    src={STYLE_PHOTOS[pdpStyle]}
                    alt={`${selectedModel.name} - ${getStyleLabel(pdpStyle)}`}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setPdpStyle(st.id)}
                      className={`rounded-lg overflow-hidden border-2 transition-colors cursor-pointer ${
                        pdpStyle === st.id ? 'border-[#8C1D40]' : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={STYLE_PHOTOS[st.id]}
                        alt={st.label}
                        className="w-full aspect-[4/3] object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </button>
                  ))}
                </div>
                <div className="pt-2 text-xs text-[#5C5550] space-y-1">
                  <div>
                    <strong className="text-[#1A1817]">Material:</strong> {selectedModel.material}
                  </div>
                  <div>
                    <strong className="text-[#1A1817]">Técnica:</strong> {selectedModel.embroideryType}
                  </div>
                  <p className="pt-1 leading-relaxed">{selectedModel.description}</p>
                </div>
              </div>

              {/* Right Contiguous Purchase Module */}
              <div className="lg:col-span-6 p-5 sm:p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-5">
                  <div>
                    <h3 className="text-3xl font-semibold text-[#1A1817] leading-tight">
                      {selectedModel.name}
                    </h3>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <span className="text-2xl font-semibold text-[#8C1D40] tabular-nums">
                        {activeVariant ? formatMXN(activeVariant.price) : '—'}
                      </span>
                      {activeVariant && (
                        <span className="text-xs font-mono text-[#6E665F]">
                          SKU: {activeVariant.sku}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Style Selector */}
                  <div>
                    <label className="block text-xs font-semibold text-[#3F3A36] mb-2">
                      1. Selecciona el estilo
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {STYLES.map((st) => {
                        const styleStock = selectedModel.variants
                          .filter((v) => v.style === st.id)
                          .reduce((s, v) => s + v.stockAvailable, 0);
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              setPdpStyle(st.id);
                              setPdpQty(1);
                            }}
                            className={`rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                              pdpStyle === st.id
                                ? 'border-[#8C1D40] bg-[#8C1D40]/5 text-[#8C1D40]'
                                : 'border-[#E6E1D8] text-[#1A1817] hover:border-[#C5BCAE]'
                            }`}
                          >
                            <div className="text-xs font-semibold">{st.label}</div>
                            <div className="text-[11px] text-[#6E665F] tabular-nums mt-0.5">
                              {styleStock} pzas disp.
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Size Selector with real-time stock per size */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold text-[#3F3A36]">
                        2. Selecciona tu talla (stock en tiempo real)
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowSizeGuide((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#8C1D40] hover:underline cursor-pointer"
                      >
                        <Ruler className="w-3.5 h-3.5" />
                        Guía de tallas
                      </button>
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                      {SIZES.map((sz) => {
                        const v = selectedModel.variants.find(
                          (item) => item.style === pdpStyle && item.size === sz.id,
                        );
                        const stock = v?.stockAvailable ?? 0;
                        const isSelected = pdpSize === sz.id;
                        return (
                          <button
                            key={sz.id}
                            type="button"
                            onClick={() => {
                              setPdpSize(sz.id);
                              setPdpQty(1);
                            }}
                            className={`rounded-lg border py-2 px-1 text-center transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-[#8C1D40] bg-[#8C1D40] text-white'
                                : stock === 0
                                  ? 'border-[#ECE7DF] bg-[#F8F6F2] text-[#A9A096]'
                                  : 'border-[#D8D2C8] bg-white text-[#1A1817] hover:border-[#8C1D40]'
                            }`}
                          >
                            <div className="text-xs font-semibold">{sz.id}</div>
                            <div
                              className={`text-[10px] tabular-nums ${
                                isSelected ? 'text-white/85' : stock === 0 ? 'text-rose-500' : 'text-[#6E665F]'
                              }`}
                            >
                              {stock === 0 ? 'Agot.' : `${stock} u.`}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {showSizeGuide && (
                      <div className="mt-3 rounded-lg border border-[#E6E1D8] bg-[#FAF9F6] p-3 overflow-x-auto">
                        <table className="w-full text-[11px] text-left tabular-nums">
                          <thead>
                            <tr className="text-[#5C5550] border-b border-[#E6E1D8]">
                              <th className="py-1 pr-2">Talla</th>
                              <th className="py-1 px-2">Busto (cm)</th>
                              <th className="py-1 px-2">Cintura (cm)</th>
                              <th className="py-1 px-2">Cadera (cm)</th>
                              <th className="py-1 pl-2">Largo (cm)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#ECE7DF]">
                            {SIZES.map((sz) => (
                              <tr key={sz.id}>
                                <td className="py-1 pr-2 font-semibold">{sz.label}</td>
                                <td className="py-1 px-2">{sz.bustCm}</td>
                                <td className="py-1 px-2">{sz.waistCm}</td>
                                <td className="py-1 px-2">{sz.hipCm}</td>
                                <td className="py-1 pl-2">{sz.lengthCm}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Real availability & quantity */}
                  <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#F0ECE4]">
                    <div className="text-xs">
                      {activeVariant && activeVariant.stockAvailable > 0 ? (
                        <span className="font-semibold text-[#1B5E4A] tabular-nums">
                          Disponible: {activeVariant.stockAvailable} piezas listas para entrega
                        </span>
                      ) : (
                        <span className="font-semibold text-rose-700">
                          Sin existencias en esta combinación
                        </span>
                      )}
                    </div>

                    {activeVariant && activeVariant.stockAvailable > 0 && (
                      <div className="inline-flex items-center rounded-lg border border-[#D8D2C8]">
                        <button
                          type="button"
                          onClick={() => setPdpQty((q) => Math.max(1, q - 1))}
                          className="p-2 hover:bg-[#F3F0EA] cursor-pointer"
                          aria-label="Menos"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-3 text-sm font-semibold tabular-nums">{pdpQty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setPdpQty((q) => Math.min(activeVariant.stockAvailable, q + 1))
                          }
                          className="p-2 hover:bg-[#F3F0EA] cursor-pointer"
                          aria-label="Más"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={!activeVariant || activeVariant.stockAvailable <= 0}
                    onClick={handleAddToCart}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#8C1D40] px-5 py-3 text-sm font-semibold text-white hover:bg-[#6E1532] transition-colors disabled:opacity-45 cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Agregar al carrito
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
