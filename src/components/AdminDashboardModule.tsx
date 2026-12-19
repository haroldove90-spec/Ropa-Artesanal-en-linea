import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatMXN } from '../shared/catalogConstants';
import {
  exportFinancialExcel,
  exportFinancialPDF,
  exportInventoryExcel,
  exportInventoryPDF,
  type ExportTransaction,
  type ExportVariantRow,
} from '../lib/exports';

interface DashboardData {
  period: string;
  kpis: {
    totalSales: number;
    totalIncome: number;
    totalExpenses: number;
    netProfit: number;
    grossMargin: number;
    unitsSold: number;
    orderCount: number;
    pendingOrders: number;
    lowStockCount: number;
    inventoryCostValue: number;
    inventoryRetailValue: number;
  };
  timeSeries: Array<{ date: string; ingresos: number; egresos: number; ventas: number }>;
  styleMatrix: Array<{
    style: string;
    label: string;
    unitsSold: number;
    revenue: number;
    stockAvailable: number;
    lowStockVariants: number;
  }>;
  sizeMatrix: Array<{
    size: string;
    label: string;
    unitsSold: number;
    revenue: number;
    stockAvailable: number;
    lowStockVariants: number;
  }>;
  modelMatrix: Array<{
    id: number;
    code: string;
    name: string;
    unitsSold: number;
    revenue: number;
    stockAvailable: number;
    stockReserved: number;
    lowStockCount: number;
    byStyle: Record<string, number>;
  }>;
  topRotation: Array<{
    id: number;
    code: string;
    name: string;
    unitsSold: number;
    revenue: number;
    stockAvailable: number;
  }>;
  lowestRotation: Array<{
    id: number;
    code: string;
    name: string;
    unitsSold: number;
    revenue: number;
    stockAvailable: number;
  }>;
}

export const AdminDashboardModule: React.FC = () => {
  const [period, setPeriod] = useState<'day' | 'week' | 'month' | 'all'>('month');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [matrixSearch, setMatrixSearch] = useState('');
  const [exporting, setExporting] = useState<string | null>(null);

  const loadDashboard = async (p: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DashboardData>(`/api/admin/dashboard?period=${p}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las estadísticas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard(period);
  }, [period]);

  const filteredModelMatrix = useMemo(() => {
    if (!data) return [];
    const q = matrixSearch.trim().toLowerCase();
    return data.modelMatrix
      .filter(
        (m) =>
          !q ||
          m.name.toLowerCase().includes(q) ||
          m.code.toLowerCase().includes(q),
      )
      .sort((a, b) => b.unitsSold - a.unitsSold || a.code.localeCompare(b.code));
  }, [data, matrixSearch]);

  const handleExportFinance = async (format: 'xlsx' | 'pdf') => {
    setExporting(`fin-${format}`);
    try {
      const res = await apiFetch<{ transactions: ExportTransaction[] }>('/api/admin/finances');
      if (format === 'xlsx') exportFinancialExcel(res.transactions, 'Balance_y_Corte_Caja');
      else exportFinancialPDF(res.transactions, 'Corte de Caja y Balance Financiero');
    } finally {
      setExporting(null);
    }
  };

  const handleExportInventory = async (format: 'xlsx' | 'pdf') => {
    setExporting(`inv-${format}`);
    try {
      const res = await apiFetch<{
        models: Array<{ id: number; code: string; name: string }>;
        variants: Array<{
          sku: string;
          modelId: number;
          style: string;
          size: string;
          stockAvailable: number;
          stockReserved: number;
          unitCost: number;
          price: number;
        }>;
      }>('/api/inventory/overview');
      const mMap = new Map(res.models.map((m) => [m.id, m]));
      const rows: ExportVariantRow[] = res.variants.map((v) => ({
        sku: v.sku,
        modelCode: mMap.get(v.modelId)?.code || '',
        modelName: mMap.get(v.modelId)?.name || '',
        style: v.style,
        size: v.size,
        stockAvailable: v.stockAvailable,
        stockReserved: v.stockReserved,
        unitCost: v.unitCost,
        price: v.price,
      }));
      if (format === 'xlsx') exportInventoryExcel(rows);
      else exportInventoryPDF(rows);
    } finally {
      setExporting(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-white border border-[#E6E1D8]" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white border border-[#E6E1D8]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        {error || 'No hay datos disponibles.'}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Header & Period Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-semibold text-[#1A1817]">Panel de Control y Matriz</h2>
          <p className="text-sm text-[#5C5550] mt-0.5">
            Rendimiento comercial, balance financiero y rotación exacta por modelo, estilo y talla.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EFECE5] self-start">
          {[
            { id: 'day', label: 'Hoy' },
            { id: 'week', label: '7 días' },
            { id: 'month', label: '30 días' },
            { id: 'all', label: 'Todo' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id as 'day' | 'week' | 'month' | 'all')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                period === opt.id
                  ? 'bg-white text-[#1A1817] shadow-xs'
                  : 'text-[#5C5550] hover:text-[#1A1817]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white border border-[#E6E1D8] p-5">
          <div className="text-xs font-medium text-[#5C5550]">Ventas del periodo</div>
          <div className="mt-2 text-2xl font-semibold text-[#1A1817] tabular-nums">
            {formatMXN(data.kpis.totalSales)}
          </div>
          <div className="mt-1.5 text-xs text-[#6E665F] tabular-nums">
            {data.kpis.orderCount} pedidos · {data.kpis.unitsSold} prendas vendidas
          </div>
        </div>

        <div className="rounded-xl bg-white border border-[#E6E1D8] p-5">
          <div className="text-xs font-medium text-[#5C5550]">Ingresos vs. Egresos</div>
          <div className="mt-2 flex items-baseline gap-3 tabular-nums">
            <span className="text-lg font-semibold text-[#1B5E4A] inline-flex items-center">
              <ArrowUpRight className="w-4 h-4 mr-0.5" />
              {formatMXN(data.kpis.totalIncome)}
            </span>
            <span className="text-sm font-medium text-rose-700 inline-flex items-center">
              <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" />
              {formatMXN(data.kpis.totalExpenses)}
            </span>
          </div>
          <div className="mt-1.5 text-xs text-[#6E665F]">Flujo real cobrado y pagado</div>
        </div>

        <div className="rounded-xl bg-white border border-[#E6E1D8] p-5">
          <div className="text-xs font-medium text-[#5C5550]">Utilidad estimada</div>
          <div
            className={`mt-2 text-2xl font-semibold tabular-nums ${
              data.kpis.netProfit >= 0 ? 'text-[#1B5E4A]' : 'text-rose-700'
            }`}
          >
            {formatMXN(data.kpis.netProfit)}
          </div>
          <div className="mt-1.5 text-xs text-[#6E665F] tabular-nums">
            Margen bruto prendas: {formatMXN(data.kpis.grossMargin)}
          </div>
        </div>

        <div className="rounded-xl bg-white border border-[#E6E1D8] p-5">
          <div className="text-xs font-medium text-[#5C5550]">Inventario y Alertas</div>
          <div className="mt-2 text-2xl font-semibold text-[#8C1D40] tabular-nums">
            {formatMXN(data.kpis.inventoryCostValue)}
          </div>
          <div className="mt-1.5 text-xs text-[#6E665F] flex items-center gap-1.5 tabular-nums">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>{data.kpis.lowStockCount} variantes en stock bajo · {data.kpis.pendingOrders} pedidos activos</span>
          </div>
        </div>
      </div>

      {/* Exportable Reports Strip */}
      <div className="rounded-xl bg-white border border-[#E6E1D8] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[#1A1817]">Reportes Exportables</h3>
          <p className="text-xs text-[#5C5550]">
            Descarga corte de caja, balances financieros e inventario valorizado en Excel o PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExportFinance('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#1B5E4A]" />
            Corte / Balance (Excel)
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExportFinance('pdf')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-[#8C1D40]" />
            Corte / Balance (PDF)
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExportInventory('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#1B5E4A]" />
            Inventario Valorizado (Excel)
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExportInventory('pdf')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-[#8C1D40]" />
            Inventario (PDF)
          </button>
        </div>
      </div>

      {/* Charts Row: Ingresos vs Egresos + Ventas por Estilo + Ventas por Talla */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-xl bg-white border border-[#E6E1D8] p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-[#1A1817]">Ingresos vs. Egresos</h3>
            <span className="text-xs text-[#6E665F]">Comparativa cronológica en MXN</span>
          </div>
          {data.timeSeries.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-[#7D756D]">
              Sin movimientos registrados en este periodo.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.timeSeries} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#6E665F' }} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis tick={{ fontSize: 11, fill: '#6E665F' }} tickFormatter={(v) => `$${v}`} />
                  <Tooltip
                    formatter={(value: unknown) => formatMXN(Number(value || 0))}
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #E6E1D8',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="ingresos" name="Ingresos" fill="#1B5E4A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="egresos" name="Egresos" fill="#8C1D40" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="xl:col-span-5 rounded-xl bg-white border border-[#E6E1D8] p-5 space-y-5">
          <div>
            <h3 className="text-lg font-semibold text-[#1A1817]">Desglose por Estilo (4)</h3>
            <div className="mt-3 space-y-2.5">
              {data.styleMatrix.map((st) => {
                const maxRev = Math.max(1, ...data.styleMatrix.map((x) => x.revenue));
                const pct = Math.round((st.revenue / maxRev) * 100);
                return (
                  <div key={st.style} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#1A1817]">{st.label}</span>
                      <span className="tabular-nums text-[#5C5550]">
                        {st.unitsSold} pzas · <strong className="text-[#1A1817]">{formatMXN(st.revenue)}</strong> · Stock {st.stockAvailable}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F3F0EA] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#8C1D40]"
                        style={{ width: `${Math.max(st.unitsSold > 0 ? 6 : 0, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#F0ECE4]">
            <h3 className="text-lg font-semibold text-[#1A1817]">Desglose por Talla (7)</h3>
            <div className="mt-3 grid grid-cols-7 gap-1.5 text-center">
              {data.sizeMatrix.map((sz) => (
                <div
                  key={sz.size}
                  className="rounded-lg border border-[#E6E1D8] bg-[#FAF9F6] py-2 px-1"
                >
                  <div className="text-xs font-bold text-[#1A1817]">{sz.size}</div>
                  <div className="mt-1 text-sm font-semibold text-[#8C1D40] tabular-nums">
                    {sz.unitsSold}
                  </div>
                  <div className="text-[10px] text-[#6E665F] tabular-nums">
                    Stk {sz.stockAvailable}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Top & Lowest Rotation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white border border-[#E6E1D8] p-5">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-[#1B5E4A]" />
            <h3 className="text-lg font-semibold text-[#1A1817]">Mayor Rotación (Resurtir primero)</h3>
          </div>
          <div className="divide-y divide-[#F0ECE4] text-sm">
            {data.topRotation.map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-[#6E665F] mr-2">{m.code}</span>
                  <span className="font-medium text-[#1A1817]">{m.name}</span>
                </div>
                <div className="text-right tabular-nums text-xs">
                  <strong className="text-[#1B5E4A]">{m.unitsSold} vendidas</strong>
                  <span className="text-[#6E665F] ml-2">{formatMXN(m.revenue)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-white border border-[#E6E1D8] p-5">
          <h3 className="text-lg font-semibold text-[#1A1817] mb-3">Menor Rotación (Promover o ajustar lote)</h3>
          <div className="divide-y divide-[#F0ECE4] text-sm">
            {data.lowestRotation.map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-[#6E665F] mr-2">{m.code}</span>
                  <span className="font-medium text-[#1A1817]">{m.name}</span>
                </div>
                <div className="text-right tabular-nums text-xs">
                  <span className="text-amber-700 font-semibold">{m.unitsSold} vendidas</span>
                  <span className="text-[#6E665F] ml-2">Stock {m.stockAvailable}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Full 42-Model Matrix Table */}
      <div className="rounded-xl bg-white border border-[#E6E1D8] overflow-hidden">
        <div className="p-5 border-b border-[#E6E1D8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xl font-semibold text-[#1A1817]">
              Matriz de Producción y Ventas por Modelo ({data.modelMatrix.length})
            </h3>
            <p className="text-xs text-[#5C5550]">
              Desglose por estilo vendido y existencias actuales para planear el siguiente lote en taller.
            </p>
          </div>
          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-[#7D756D] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={matrixSearch}
              onChange={(e) => setMatrixSearch(e.target.value)}
              placeholder="Filtrar modelo o código..."
              className="w-full rounded-lg border border-[#D8D2C8] pl-9 pr-3 py-2 text-xs focus:border-[#8C1D40] focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] text-[#5C5550] border-b border-[#E6E1D8]">
              <tr>
                <th className="py-3 px-4 font-semibold">Modelo</th>
                <th className="py-3 px-3 font-semibold text-right">Blusa</th>
                <th className="py-3 px-3 font-semibold text-right">Hipil</th>
                <th className="py-3 px-3 font-semibold text-right">Hipil T. Terno</th>
                <th className="py-3 px-3 font-semibold text-right">Terno</th>
                <th className="py-3 px-3 font-semibold text-right">Total Pzas</th>
                <th className="py-3 px-3 font-semibold text-right">Ingresos</th>
                <th className="py-3 px-3 font-semibold text-right">Stock Disp.</th>
                <th className="py-3 px-4 font-semibold">Sugerencia Taller</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE4] tabular-nums">
              {filteredModelMatrix.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[#7D756D]">
                    Sin modelos registrados para analizar.
                  </td>
                </tr>
              ) : (
                filteredModelMatrix.map((m) => {
                  const needsRestock = m.lowStockCount > 0 || (m.unitsSold >= 2 && m.stockAvailable < 20);
                  return (
                    <tr key={m.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-2.5 px-4">
                        <span className="font-mono text-[#6E665F] mr-2">{m.code}</span>
                        <span className="font-semibold text-[#1A1817]">{m.name}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right">{m.byStyle.blusa || 0}</td>
                      <td className="py-2.5 px-3 text-right">{m.byStyle.hipil || 0}</td>
                      <td className="py-2.5 px-3 text-right">{m.byStyle.hipil_tipo_terno || 0}</td>
                      <td className="py-2.5 px-3 text-right">{m.byStyle.terno || 0}</td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#1A1817]">
                        {m.unitsSold}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#1B5E4A]">
                        {formatMXN(m.revenue)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {m.stockAvailable}
                        {m.stockReserved > 0 && (
                          <span className="text-[#7D756D] ml-1">({m.stockReserved} ap.)</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        {needsRestock ? (
                          <span className="font-semibold text-amber-700">
                            Resurtir ({m.lowStockCount} tallas bajas)
                          </span>
                        ) : m.unitsSold === 0 ? (
                          <span className="text-[#7D756D]">Mantener stock</span>
                        ) : (
                          <span className="text-[#1B5E4A] font-medium">Óptimo</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
