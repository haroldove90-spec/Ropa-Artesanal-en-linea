import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Edit3,
  FileSpreadsheet,
  FileText,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  MOVEMENT_LABELS,
  SIZES,
  STYLES,
  formatMXN,
  getStyleLabel,
  getStylePhoto,
  type GarmentSize,
  type GarmentStyle,
  type MovementType,
} from '../shared/catalogConstants';
import {
  exportInventoryExcel,
  exportInventoryPDF,
  type ExportVariantRow,
} from '../lib/exports';

interface ModelRecord {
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
}

interface VariantRecord {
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

interface MovementRecord {
  id: number;
  variantId: number;
  type: MovementType;
  quantity: number;
  notes: string;
  referenceFolio?: string | null;
  performedBy: string;
  createdAt: string;
  sku: string;
  style: string;
  size: string;
  modelName: string;
}

interface InventoryOverviewResponse {
  models: ModelRecord[];
  variants: VariantRecord[];
  movements: MovementRecord[];
  summary: {
    totalModels: number;
    totalVariants: number;
    totalAvailable: number;
    totalReserved: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalCostValuation: number;
    totalRetailValuation: number;
  };
}

interface InventoryModuleProps {
  readOnly?: boolean;
}

export const InventoryModule: React.FC<InventoryModuleProps> = ({ readOnly = false }) => {
  const [data, setData] = useState<InventoryOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'variantes' | 'modelos' | 'alertas' | 'kardex'>('variantes');

  // Filters
  const [search, setSearch] = useState('');
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [styleFilter, setStyleFilter] = useState<'all' | GarmentStyle>('all');
  const [sizeFilter, setSizeFilter] = useState<'all' | GarmentSize>('all');
  const [stockState, setStockState] = useState<'all' | 'low' | 'out' | 'reserved'>('all');
  const [page, setPage] = useState(1);
  const pageSize = 40;

  // Modals
  const [showModelModal, setShowModelModal] = useState(false);
  const [editingModel, setEditingModel] = useState<ModelRecord | null>(null);
  const [modelForm, setModelForm] = useState({
    code: '',
    name: '',
    embroideryType: 'Punto de cruz (Xocbichuy)',
    material: 'Lino 100% artesanal',
    description: '',
    basePriceBlusa: 680,
    basePriceHipil: 1250,
    basePriceHipilTipoTerno: 2150,
    basePriceTerno: 4600,
    initialStock: 5,
    featured: false,
    syncVariantPrices: true,
  });

  const [movementModalVariant, setMovementModalVariant] = useState<VariantRecord | null>(null);
  const [mvType, setMvType] = useState<MovementType>('entrada_taller');
  const [mvQty, setMvQty] = useState(5);
  const [mvNotes, setMvNotes] = useState('');
  const [mvRef, setMvRef] = useState('');

  const [editVariant, setEditVariant] = useState<VariantRecord | null>(null);
  const [varForm, setVarForm] = useState({ price: 0, unitCost: 0, minStockAlert: 3, stockAvailable: 0 });

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<InventoryOverviewResponse>('/api/inventory/overview');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  const modelMap = useMemo(() => {
    const map = new Map<number, ModelRecord>();
    data?.models.forEach((m) => map.set(m.id, m));
    return map;
  }, [data]);

  const filteredVariants = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.variants.filter((v) => {
      const m = modelMap.get(v.modelId);
      if (viewMode === 'alertas' && v.stockAvailable > v.minStockAlert) return false;
      if (modelFilter !== 'all' && String(v.modelId) !== modelFilter) return false;
      if (styleFilter !== 'all' && v.style !== styleFilter) return false;
      if (sizeFilter !== 'all' && v.size !== sizeFilter) return false;
      if (stockState === 'low' && (v.stockAvailable === 0 || v.stockAvailable > v.minStockAlert)) return false;
      if (stockState === 'out' && v.stockAvailable !== 0) return false;
      if (stockState === 'reserved' && v.stockReserved <= 0) return false;
      if (q) {
        return (
          v.sku.toLowerCase().includes(q) ||
          (m?.name.toLowerCase().includes(q) ?? false) ||
          (m?.code.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [data, modelMap, viewMode, modelFilter, styleFilter, sizeFilter, stockState, search]);

  const paginatedVariants = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredVariants.slice(start, start + pageSize);
  }, [filteredVariants, page]);

  const totalPages = Math.max(1, Math.ceil(filteredVariants.length / pageSize));

  const openNewModel = () => {
    const nextNum = (data?.models.length ?? 0) + 1;
    setEditingModel(null);
    setModelForm({
      code: `MOD-${String(nextNum).padStart(2, '0')}`,
      name: '',
      embroideryType: 'Punto de cruz (Xocbichuy)',
      material: 'Lino 100% artesanal',
      description: '',
      basePriceBlusa: 680,
      basePriceHipil: 1250,
      basePriceHipilTipoTerno: 2150,
      basePriceTerno: 4600,
      initialStock: 5,
      featured: false,
      syncVariantPrices: true,
    });
    setShowModelModal(true);
  };

  const openEditModel = (m: ModelRecord) => {
    setEditingModel(m);
    setModelForm({
      code: m.code,
      name: m.name,
      embroideryType: m.embroideryType,
      material: m.material,
      description: m.description,
      basePriceBlusa: m.basePriceBlusa,
      basePriceHipil: m.basePriceHipil,
      basePriceHipilTipoTerno: m.basePriceHipilTipoTerno,
      basePriceTerno: m.basePriceTerno,
      initialStock: 0,
      featured: m.featured,
      syncVariantPrices: true,
    });
    setShowModelModal(true);
  };

  const handleSaveModel = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingModel) {
        await apiFetch(`/api/inventory/models/${editingModel.id}`, {
          method: 'PUT',
          body: JSON.stringify(modelForm),
        });
        notify(`Modelo ${modelForm.name} actualizado`);
      } else {
        await apiFetch('/api/inventory/models', {
          method: 'POST',
          body: JSON.stringify(modelForm),
        });
        notify(`Modelo ${modelForm.name} creado con sus 28 variantes (4 estilos × 7 tallas)`);
      }
      setShowModelModal(false);
      await loadOverview();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteModel = async (id: number) => {
    await apiFetch(`/api/inventory/models/${id}`, { method: 'DELETE' });
    notify('Modelo y sus variantes eliminados');
    await loadOverview();
  };

  const handleSaveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementModalVariant) return;
    setSaving(true);
    try {
      await apiFetch('/api/inventory/movements', {
        method: 'POST',
        body: JSON.stringify({
          variantId: movementModalVariant.id,
          type: mvType,
          quantity: mvQty,
          notes: mvNotes || MOVEMENT_LABELS[mvType],
          referenceFolio: mvRef || undefined,
        }),
      });
      setMovementModalVariant(null);
      setMvNotes('');
      setMvRef('');
      notify(`Movimiento registrado para ${movementModalVariant.sku}`);
      await loadOverview();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVariantEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editVariant) return;
    setSaving(true);
    try {
      await apiFetch(`/api/inventory/variants/${editVariant.id}`, {
        method: 'PUT',
        body: JSON.stringify(varForm),
      });
      setEditVariant(null);
      notify(`Variante ${editVariant.sku} actualizada`);
      await loadOverview();
    } finally {
      setSaving(false);
    }
  };

  const triggerExport = (format: 'xlsx' | 'pdf') => {
    if (!data) return;
    const rows: ExportVariantRow[] = filteredVariants.map((v) => ({
      sku: v.sku,
      modelCode: modelMap.get(v.modelId)?.code || '',
      modelName: modelMap.get(v.modelId)?.name || '',
      style: v.style,
      size: v.size,
      stockAvailable: v.stockAvailable,
      stockReserved: v.stockReserved,
      unitCost: v.unitCost,
      price: v.price,
    }));
    if (format === 'xlsx') exportInventoryExcel(rows);
    else exportInventoryPDF(rows);
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {feedback && (
        <div className="fixed top-20 right-4 z-50 rounded-lg bg-[#1A1817] px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {feedback}
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-semibold text-[#1A1817]">
            {readOnly ? 'Consulta de Existencias por Variante' : 'Gestión de Catálogo y Almacén'}
          </h2>
          <p className="text-sm text-[#5C5550] mt-0.5">
            Control exacto por combinación: Modelo × 4 Estilos × 7 Tallas (SKU único, disponible y apartado).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => triggerExport('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#1B5E4A]" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => triggerExport('pdf')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#8C1D40]" />
            PDF
          </button>
          {!readOnly && (
            <button
              type="button"
              onClick={openNewModel}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8C1D40] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1532] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nuevo modelo (28 SKUs)
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-xl bg-white border border-[#E6E1D8] p-4">
            <div className="text-xs text-[#5C5550]">Modelos / Variantes</div>
            <div className="mt-1 text-xl font-semibold text-[#1A1817] tabular-nums">
              {data.summary.totalModels} · {data.summary.totalVariants}
            </div>
          </div>
          <div className="rounded-xl bg-white border border-[#E6E1D8] p-4">
            <div className="text-xs text-[#5C5550]">Disponible</div>
            <div className="mt-1 text-xl font-semibold text-[#1B5E4A] tabular-nums">
              {data.summary.totalAvailable.toLocaleString('es-MX')} pzas
            </div>
          </div>
          <div className="rounded-xl bg-white border border-[#E6E1D8] p-4">
            <div className="text-xs text-[#5C5550]">Apartado por pedidos</div>
            <div className="mt-1 text-xl font-semibold text-[#8C1D40] tabular-nums">
              {data.summary.totalReserved} pzas
            </div>
          </div>
          <div className="rounded-xl bg-white border border-[#E6E1D8] p-4">
            <div className="text-xs text-[#5C5550]">Stock bajo / Agotado</div>
            <div className="mt-1 text-xl font-semibold text-amber-700 tabular-nums">
              {data.summary.lowStockCount} / {data.summary.outOfStockCount}
            </div>
          </div>
          <div className="col-span-2 lg:col-span-1 rounded-xl bg-white border border-[#E6E1D8] p-4">
            <div className="text-xs text-[#5C5550]">Valor inventario (venta)</div>
            <div className="mt-1 text-xl font-semibold text-[#1A1817] tabular-nums">
              {formatMXN(data.summary.totalRetailValuation)}
            </div>
          </div>
        </div>
      )}

      {/* Clean Mode Switcher (Segmented control inside workspace, not duplicated header nav) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EFECE5]">
          {[
            { id: 'variantes', label: 'Stock por Variantes' },
            { id: 'alertas', label: `Alertas (${(data?.summary.lowStockCount || 0) + (data?.summary.outOfStockCount || 0)})` },
            ...(!readOnly
              ? [
                  { id: 'modelos', label: `Catálogo Maestro (${data?.summary.totalModels || 0})` },
                  { id: 'kardex', label: 'Entradas y Salidas' },
                ]
              : []),
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setViewMode(m.id as typeof viewMode);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === m.id ? 'bg-white text-[#1A1817] shadow-xs' : 'text-[#5C5550]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* VARIANTES & ALERTAS TABLE */}
      {(viewMode === 'variantes' || viewMode === 'alertas') && (
        <div className="rounded-xl bg-white border border-[#E6E1D8] overflow-hidden">
          <div className="p-4 border-b border-[#E6E1D8] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#7D756D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar SKU o modelo..."
                className="w-full rounded-lg border border-[#D8D2C8] pl-9 pr-3 py-2 text-xs focus:border-[#8C1D40] focus:outline-none"
              />
            </div>

            <select
              value={modelFilter}
              onChange={(e) => {
                setModelFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-[#D8D2C8] bg-white px-2.5 py-2 text-xs focus:border-[#8C1D40] focus:outline-none"
            >
              <option value="all">Todos los modelos ({data?.models.length || 0})</option>
              {data?.models.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.code} — {m.name}
                </option>
              ))}
            </select>

            <select
              value={styleFilter}
              onChange={(e) => {
                setStyleFilter(e.target.value as 'all' | GarmentStyle);
                setPage(1);
              }}
              className="rounded-lg border border-[#D8D2C8] bg-white px-2.5 py-2 text-xs focus:border-[#8C1D40] focus:outline-none"
            >
              <option value="all">Todos los estilos (4)</option>
              {STYLES.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>

            <select
              value={sizeFilter}
              onChange={(e) => {
                setSizeFilter(e.target.value as 'all' | GarmentSize);
                setPage(1);
              }}
              className="rounded-lg border border-[#D8D2C8] bg-white px-2.5 py-2 text-xs focus:border-[#8C1D40] focus:outline-none"
            >
              <option value="all">Todas las tallas (7)</option>
              {SIZES.map((sz) => (
                <option key={sz.id} value={sz.id}>
                  Talla {sz.label}
                </option>
              ))}
            </select>

            {viewMode === 'variantes' && (
              <select
                value={stockState}
                onChange={(e) => {
                  setStockState(e.target.value as typeof stockState);
                  setPage(1);
                }}
                className="rounded-lg border border-[#D8D2C8] bg-white px-2.5 py-2 text-xs focus:border-[#8C1D40] focus:outline-none"
              >
                <option value="all">Cualquier estado</option>
                <option value="low">Solo stock bajo</option>
                <option value="out">Solo agotados (0)</option>
                <option value="reserved">Con apartado activo</option>
              </select>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] text-[#5C5550] border-b border-[#E6E1D8]">
                <tr>
                  <th className="py-3 px-4 font-semibold">SKU</th>
                  <th className="py-3 px-3 font-semibold">Modelo</th>
                  <th className="py-3 px-3 font-semibold">Estilo</th>
                  <th className="py-3 px-3 font-semibold">Talla</th>
                  <th className="py-3 px-3 font-semibold text-right">Precio</th>
                  <th className="py-3 px-3 font-semibold text-right">Disp.</th>
                  <th className="py-3 px-3 font-semibold text-right">Apartado</th>
                  <th className="py-3 px-3 font-semibold">Estado</th>
                  {!readOnly && <th className="py-3 px-4 font-semibold text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4] tabular-nums">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-[#7D756D]">
                      Cargando variantes de inventario...
                    </td>
                  </tr>
                ) : paginatedVariants.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-[#7D756D]">
                      {data?.variants.length === 0
                        ? 'No hay prendas en inventario. Crea tu primer modelo para generar automáticamente las 28 combinaciones.'
                        : 'No hay variantes que coincidan con los filtros.'}
                    </td>
                  </tr>
                ) : (
                  paginatedVariants.map((v) => {
                    const mod = modelMap.get(v.modelId);
                    const isOut = v.stockAvailable === 0;
                    const isLow = !isOut && v.stockAvailable <= v.minStockAlert;
                    return (
                      <tr key={v.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-2.5 px-4 font-mono font-semibold text-[#1A1817]">
                          {v.sku}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#1A1817]">
                          {mod ? `${mod.code} · ${mod.name}` : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-[#5C5550]">{getStyleLabel(v.style)}</td>
                        <td className="py-2.5 px-3 font-semibold text-[#1A1817]">{v.size}</td>
                        <td className="py-2.5 px-3 text-right font-medium">
                          {formatMXN(v.price)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-[#1A1817]">
                          {v.stockAvailable}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[#8C1D40] font-medium">
                          {v.stockReserved}
                        </td>
                        <td className="py-2.5 px-3">
                          {isOut ? (
                            <span className="font-semibold text-rose-700">Agotado</span>
                          ) : isLow ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <AlertTriangle className="w-3 h-3" /> Stock bajo
                            </span>
                          ) : (
                            <span className="font-medium text-[#1B5E4A]">Disponible</span>
                          )}
                        </td>
                        {!readOnly && (
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setMovementModalVariant(v);
                                setMvType('entrada_taller');
                                setMvQty(5);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-[#1B5E4A]/30 bg-[#1B5E4A]/5 px-2 py-1 text-[11px] font-semibold text-[#1B5E4A] hover:bg-[#1B5E4A] hover:text-white mr-1.5 cursor-pointer"
                            >
                              <ArrowDownUp className="w-3 h-3" />
                              Mov.
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditVariant(v);
                                setVarForm({
                                  price: v.price,
                                  unitCost: v.unitCost,
                                  minStockAlert: v.minStockAlert,
                                  stockAvailable: v.stockAvailable,
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-[#D8D2C8] px-2 py-1 text-[11px] font-medium text-[#3F3A36] hover:bg-[#F3F0EA] cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              Editar
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {filteredVariants.length > pageSize && (
            <div className="px-4 py-3 border-t border-[#E6E1D8] flex items-center justify-between text-xs text-[#5C5550]">
              <span className="tabular-nums">
                Mostrando {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filteredVariants.length)} de{' '}
                {filteredVariants.length} variantes
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border border-[#D8D2C8] px-3 py-1 font-medium disabled:opacity-40 cursor-pointer"
                >
                  Anterior
                </button>
                <span className="tabular-nums font-semibold text-[#1A1817]">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-[#D8D2C8] px-3 py-1 font-medium disabled:opacity-40 cursor-pointer"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* CATÁLOGO MAESTRO DE MODELOS */}
      {viewMode === 'modelos' && data && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.models.length === 0 ? (
            <div className="col-span-full rounded-xl bg-white border border-[#E6E1D8] p-12 text-center">
              <PackagePlus className="w-10 h-10 text-[#9B9288] mx-auto" />
              <h3 className="mt-3 text-lg font-semibold text-[#1A1817]">Catálogo vacío</h3>
              <p className="text-sm text-[#5C5550] mt-1">
                Da de alta tu primer modelo yucateco y el sistema generará sus 4 estilos y 7 tallas automáticamente.
              </p>
              <button
                type="button"
                onClick={openNewModel}
                className="mt-4 rounded-lg bg-[#8C1D40] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Registrar primer modelo
              </button>
            </div>
          ) : (
            data.models.map((m, idx) => {
              const mVars = data.variants.filter((v) => v.modelId === m.id);
              const totalStk = mVars.reduce((s, v) => s + v.stockAvailable, 0);
              return (
                <div
                  key={m.id}
                  className="rounded-xl bg-white border border-[#E6E1D8] overflow-hidden flex flex-col"
                >
                  <div className="flex items-center gap-3.5 p-4">
                    <img
                      src={getStylePhoto(STYLES[idx % 4].id)}
                      alt={m.name}
                      className="w-16 h-16 rounded-lg object-cover bg-[#F3F0EA] shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-mono text-[#6E665F]">{m.code}</div>
                      <h4 className="text-base font-semibold text-[#1A1817] truncate">{m.name}</h4>
                      <div className="text-xs text-[#5C5550] truncate">
                        {m.embroideryType} · {m.material}
                      </div>
                    </div>
                  </div>
                  <div className="px-4 pb-3 grid grid-cols-4 gap-1 text-center text-[11px] tabular-nums">
                    <div className="rounded bg-[#FAF9F6] py-1.5">
                      <div className="text-[#6E665F]">Blusa</div>
                      <div className="font-semibold">{formatMXN(m.basePriceBlusa)}</div>
                    </div>
                    <div className="rounded bg-[#FAF9F6] py-1.5">
                      <div className="text-[#6E665F]">Hipil</div>
                      <div className="font-semibold">{formatMXN(m.basePriceHipil)}</div>
                    </div>
                    <div className="rounded bg-[#FAF9F6] py-1.5">
                      <div className="text-[#6E665F]">H. Terno</div>
                      <div className="font-semibold">{formatMXN(m.basePriceHipilTipoTerno)}</div>
                    </div>
                    <div className="rounded bg-[#FAF9F6] py-1.5">
                      <div className="text-[#6E665F]">Terno</div>
                      <div className="font-semibold">{formatMXN(m.basePriceTerno)}</div>
                    </div>
                  </div>
                  <div className="mt-auto px-4 py-2.5 border-t border-[#F0ECE4] flex items-center justify-between text-xs">
                    <span className="text-[#5C5550] tabular-nums">
                      {mVars.length} SKUs · <strong>{totalStk} pzas</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModel(m)}
                        className="font-semibold text-[#8C1D40] hover:underline cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteModel(m.id)}
                        className="text-[#7D756D] hover:text-rose-700 cursor-pointer"
                        title="Eliminar modelo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* KARDEX / ENTRADAS Y SALIDAS */}
      {viewMode === 'kardex' && data && (
        <div className="rounded-xl bg-white border border-[#E6E1D8] overflow-hidden">
          <div className="p-4 border-b border-[#E6E1D8]">
            <h3 className="text-lg font-semibold text-[#1A1817]">Historial de Entradas y Salidas</h3>
            <p className="text-xs text-[#5C5550]">
              Ingresos desde taller, salidas por venta, apartados automáticos, cambios de talla y mermas.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F6] text-[#5C5550] border-b border-[#E6E1D8]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Fecha</th>
                  <th className="py-3 px-3 font-semibold">SKU / Prenda</th>
                  <th className="py-3 px-3 font-semibold">Tipo Movimiento</th>
                  <th className="py-3 px-3 font-semibold text-right">Cantidad</th>
                  <th className="py-3 px-3 font-semibold">Notas / Folio</th>
                  <th className="py-3 px-4 font-semibold">Responsable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4] tabular-nums">
                {data.movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#7D756D]">
                      Sin movimientos de almacén registrados.
                    </td>
                  </tr>
                ) : (
                  data.movements.map((mv) => (
                    <tr key={mv.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-2.5 px-4 font-mono text-[#5C5550]">
                        {new Date(mv.createdAt).toLocaleDateString('es-MX')}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-mono font-semibold text-[#1A1817]">{mv.sku}</span>
                        <span className="text-[#5C5550] ml-2">
                          {mv.modelName} ({getStyleLabel(mv.style)}, {mv.size})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#3F3A36]">
                        {MOVEMENT_LABELS[mv.type] || mv.type}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-semibold ${
                          mv.quantity >= 0 ? 'text-[#1B5E4A]' : 'text-rose-700'
                        }`}
                      >
                        {mv.quantity > 0 ? `+${mv.quantity}` : mv.quantity}
                      </td>
                      <td className="py-2.5 px-3 text-[#5C5550]">
                        {mv.notes}
                        {mv.referenceFolio && (
                          <span className="ml-1.5 font-mono text-[#8C1D40]">{mv.referenceFolio}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-[#5C5550]">{mv.performedBy}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: NUEVO / EDITAR MODELO */}
      {showModelModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px] overflow-y-auto"
          onClick={() => setShowModelModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl border border-[#E6E1D8] my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-[#1A1817]">
                {editingModel ? `Editar ${editingModel.code}` : 'Nuevo Modelo en Catálogo Maestro'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModelModal(false)}
                className="p-1 rounded-lg hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModel} className="space-y-3.5 text-sm">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3F3A36] mb-1">Código *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingModel)}
                    value={modelForm.code}
                    onChange={(e) => setModelForm({ ...modelForm, code: e.target.value })}
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 font-mono text-xs uppercase disabled:bg-[#F3F0EA]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[#3F3A36] mb-1">Nombre del modelo *</label>
                  <input
                    type="text"
                    required
                    value={modelForm.name}
                    onChange={(e) => setModelForm({ ...modelForm, name: e.target.value })}
                    placeholder="Ej. Xocbichuy Mérida"
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3F3A36] mb-1">Tipo de bordado</label>
                  <input
                    type="text"
                    required
                    value={modelForm.embroideryType}
                    onChange={(e) => setModelForm({ ...modelForm, embroideryType: e.target.value })}
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3A36] mb-1">Material</label>
                  <input
                    type="text"
                    required
                    value={modelForm.material}
                    onChange={(e) => setModelForm({ ...modelForm, material: e.target.value })}
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3F3A36] mb-1">Descripción</label>
                <textarea
                  rows={2}
                  value={modelForm.description}
                  onChange={(e) => setModelForm({ ...modelForm, description: e.target.value })}
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-[#3F3A36] mb-1">Precio Blusa</label>
                  <input
                    type="number"
                    required
                    value={modelForm.basePriceBlusa}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, basePriceBlusa: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#3F3A36] mb-1">Precio Hipil</label>
                  <input
                    type="number"
                    required
                    value={modelForm.basePriceHipil}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, basePriceHipil: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#3F3A36] mb-1">Hipil T. Terno</label>
                  <input
                    type="number"
                    required
                    value={modelForm.basePriceHipilTipoTerno}
                    onChange={(e) =>
                      setModelForm({
                        ...modelForm,
                        basePriceHipilTipoTerno: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#3F3A36] mb-1">Precio Terno</label>
                  <input
                    type="number"
                    required
                    value={modelForm.basePriceTerno}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, basePriceTerno: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>
              </div>

              {!editingModel ? (
                <div>
                  <label className="block text-xs font-medium text-[#3F3A36] mb-1">
                    Stock inicial por cada una de las 28 combinaciones (4 estilos × 7 tallas)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={modelForm.initialStock}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, initialStock: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-xs tabular-nums"
                  />
                </div>
              ) : (
                <label className="flex items-center gap-2 text-xs text-[#3F3A36] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={modelForm.syncVariantPrices}
                    onChange={(e) =>
                      setModelForm({ ...modelForm, syncVariantPrices: e.target.checked })
                    }
                  />
                  Actualizar precios de todas sus 28 variantes automáticamente
                </label>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#8C1D40] py-2.5 text-sm font-semibold text-white hover:bg-[#6E1532] disabled:opacity-60 cursor-pointer"
              >
                {saving
                  ? 'Guardando...'
                  : editingModel
                    ? 'Guardar cambios'
                    : 'Crear modelo y generar 28 SKUs'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MOVIMIENTO DE MERCANCÍA */}
      {movementModalVariant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setMovementModalVariant(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-[#E6E1D8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-xl font-semibold text-[#1A1817]">Movimiento de Inventario</h3>
                <p className="text-xs font-mono text-[#6E665F]">
                  {movementModalVariant.sku} · Stock actual: {movementModalVariant.stockAvailable}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMovementModalVariant(null)}
                className="p-1 rounded-lg hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMovement} className="space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-medium text-[#3F3A36] mb-1">Tipo de movimiento</label>
                <select
                  value={mvType}
                  onChange={(e) => setMvType(e.target.value as MovementType)}
                  className="w-full rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-xs"
                >
                  <option value="entrada_taller">Entrada desde taller / producción (+)</option>
                  <option value="salida_venta">Salida por venta directa (-)</option>
                  <option value="cambio_talla">Ajuste por cambio de talla (+/-)</option>
                  <option value="merma">Merma / prenda dañada (-)</option>
                  <option value="ajuste">Ajuste manual (+/-)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3F3A36] mb-1">Cantidad de piezas</label>
                <input
                  type="number"
                  required
                  value={mvQty}
                  onChange={(e) => setMvQty(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3F3A36] mb-1">Lote o folio ref.</label>
                <input
                  type="text"
                  value={mvRef}
                  onChange={(e) => setMvRef(e.target.value)}
                  placeholder="Ej. LOTE-TALLER-12"
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3F3A36] mb-1">Notas</label>
                <input
                  type="text"
                  value={mvNotes}
                  onChange={(e) => setMvNotes(e.target.value)}
                  placeholder="Ej. Entrega de maestras bordadoras de Maní"
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#1B5E4A] py-2.5 text-sm font-semibold text-white hover:bg-[#144738] cursor-pointer"
              >
                {saving ? 'Aplicando...' : 'Registrar movimiento'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDITAR VARIANTE INDIVIDUAL */}
      {editVariant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setEditVariant(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl border border-[#E6E1D8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-semibold text-[#1A1817]">Editar Variante</h3>
                <p className="text-xs font-mono text-[#6E665F]">{editVariant.sku}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditVariant(null)}
                className="p-1 rounded-lg hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveVariantEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#3F3A36] mb-1">Precio venta (MXN)</label>
                <input
                  type="number"
                  required
                  value={varForm.price}
                  onChange={(e) => setVarForm({ ...varForm, price: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-[#3F3A36] mb-1">Costo unitario (MXN)</label>
                <input
                  type="number"
                  required
                  value={varForm.unitCost}
                  onChange={(e) => setVarForm({ ...varForm, unitCost: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 tabular-nums"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Stock disponible</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={varForm.stockAvailable}
                    onChange={(e) =>
                      setVarForm({ ...varForm, stockAvailable: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#3F3A36] mb-1">Alerta mínimo</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={varForm.minStockAlert}
                    onChange={(e) =>
                      setVarForm({ ...varForm, minStockAlert: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 tabular-nums"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="mt-2 w-full rounded-lg bg-[#8C1D40] py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                {saving ? 'Guardando...' : 'Actualizar variante'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
