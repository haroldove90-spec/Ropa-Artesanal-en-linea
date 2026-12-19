import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  FileSpreadsheet,
  FileText,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  formatMXN,
  getCategoryLabel,
  type PaymentMethod,
} from '../shared/catalogConstants';
import {
  exportFinancialExcel,
  exportFinancialPDF,
  type ExportTransaction,
} from '../lib/exports';

export const FinancesModule: React.FC = () => {
  const [transactions, setTransactions] = useState<ExportTransaction[]>([]);
  const [summary, setSummary] = useState({ totalIngresos: 0, totalEgresos: 0, balance: 0 });
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'all' | 'ingreso' | 'egreso'>('all');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);

  // New Transaction Form
  const [txType, setTxType] = useState<'ingreso' | 'egreso'>('egreso');
  const [category, setCategory] = useState('telas');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'efectivo' | 'transferencia' | 'tarjeta'>('transferencia');
  const [description, setDescription] = useState('');
  const [orderFolio, setOrderFolio] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFinances = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        transactions: ExportTransaction[];
        summary: { totalIngresos: number; totalEgresos: number; balance: number };
      }>('/api/admin/finances');
      setTransactions(res.transactions);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar finanzas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFinances();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (q) {
        return (
          t.description.toLowerCase().includes(q) ||
          getCategoryLabel(t.category).toLowerCase().includes(q) ||
          (t.orderFolio || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, typeFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/admin/finances', {
        method: 'POST',
        body: JSON.stringify({
          type: txType,
          category,
          amount: Number(amount),
          paymentMethod,
          description,
          orderFolio: orderFolio || undefined,
          transactionDate: txDate,
        }),
      });
      setShowModal(false);
      setAmount('');
      setDescription('');
      setOrderFolio('');
      await loadFinances();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    await apiFetch(`/api/admin/finances/${id}`, { method: 'DELETE' });
    await loadFinances();
  };

  const activeCategories = txType === 'ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-semibold text-[#1A1817]">Control de Ingresos y Egresos</h2>
          <p className="text-sm text-[#5C5550] mt-0.5">
            Entradas por ventas y anticipos, y salidas de telas, bordados, insumos, mano de obra y envíos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportFinancialExcel(filtered, 'Ingresos_Egresos')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#1B5E4A]" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => exportFinancialPDF(filtered, 'Reporte de Ingresos y Egresos')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-xs font-semibold text-[#1A1817] hover:bg-[#F3F0EA] cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#8C1D40]" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setTxType('egreso');
              setCategory('telas');
              setShowModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8C1D40] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1532] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Registrar movimiento
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl bg-white border border-[#E6E1D8] p-5">
          <div className="text-xs text-[#5C5550]">Ingresos acumulados</div>
          <div className="mt-1.5 text-2xl font-semibold text-[#1B5E4A] tabular-nums inline-flex items-center">
            <ArrowUpRight className="w-5 h-5 mr-1" />
            {formatMXN(summary.totalIngresos)}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E6E1D8] p-5">
          <div className="text-xs text-[#5C5550]">Egresos operativos y taller</div>
          <div className="mt-1.5 text-2xl font-semibold text-rose-700 tabular-nums inline-flex items-center">
            <ArrowDownRight className="w-5 h-5 mr-1" />
            {formatMXN(summary.totalEgresos)}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E6E1D8] p-5">
          <div className="text-xs text-[#5C5550]">Balance neto disponible</div>
          <div
            className={`mt-1.5 text-2xl font-semibold tabular-nums ${
              summary.balance >= 0 ? 'text-[#1A1817]' : 'text-rose-700'
            }`}
          >
            {formatMXN(summary.balance)}
          </div>
        </div>
      </div>

      {/* Filters + Ledger Table */}
      <div className="rounded-xl bg-white border border-[#E6E1D8] overflow-hidden">
        <div className="p-4 border-b border-[#E6E1D8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EFECE5] rounded-lg self-start">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'ingreso', label: 'Ingresos' },
              { id: 'egreso', label: 'Egresos' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id as 'all' | 'ingreso' | 'egreso')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  typeFilter === tab.id ? 'bg-white text-[#1A1817] shadow-xs' : 'text-[#5C5550]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar concepto, categoría o folio..."
            className="sm:w-72 rounded-lg border border-[#D8D2C8] px-3 py-2 text-xs focus:border-[#8C1D40] focus:outline-none"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] text-[#5C5550] border-b border-[#E6E1D8]">
              <tr>
                <th className="py-3 px-4 font-semibold">Fecha</th>
                <th className="py-3 px-3 font-semibold">Tipo</th>
                <th className="py-3 px-3 font-semibold">Categoría</th>
                <th className="py-3 px-3 font-semibold">Concepto</th>
                <th className="py-3 px-3 font-semibold">Método</th>
                <th className="py-3 px-3 font-semibold text-right">Monto</th>
                <th className="py-3 px-4 font-semibold text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE4] tabular-nums">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#7D756D]">
                    Cargando movimientos...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#7D756D]">
                    No hay movimientos financieros registrados.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-2.5 px-4 font-mono text-[#5C5550]">{tx.transactionDate}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`font-semibold ${
                          tx.type === 'ingreso' ? 'text-[#1B5E4A]' : 'text-rose-700'
                        }`}
                      >
                        {tx.type === 'ingreso' ? 'Ingreso' : 'Egreso'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[#3F3A36]">{getCategoryLabel(tx.category)}</td>
                    <td className="py-2.5 px-3 text-[#1A1817]">
                      {tx.description}
                      {tx.orderFolio && (
                        <span className="ml-2 font-mono text-[11px] text-[#8C1D40]">
                          {tx.orderFolio}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-[#5C5550]">
                      {PAYMENT_METHODS[tx.paymentMethod as PaymentMethod] || tx.paymentMethod}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-semibold ${
                        tx.type === 'ingreso' ? 'text-[#1B5E4A]' : 'text-rose-700'
                      }`}
                    >
                      {tx.type === 'ingreso' ? '+' : '-'}
                      {formatMXN(tx.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(tx.id)}
                        className="p-1 text-[#7D756D] hover:text-rose-700 cursor-pointer"
                        title="Eliminar movimiento"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Transaction Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowModal(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-[#E6E1D8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-[#1A1817]">Nuevo Movimiento Financiero</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800">
                {error}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTxType('ingreso');
                    setCategory(INCOME_CATEGORIES[0].id);
                  }}
                  className={`py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                    txType === 'ingreso'
                      ? 'border-[#1B5E4A] bg-[#1B5E4A]/10 text-[#1B5E4A]'
                      : 'border-[#D8D2C8] text-[#5C5550]'
                  }`}
                >
                  Ingreso (+)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTxType('egreso');
                    setCategory(EXPENSE_CATEGORIES[0].id);
                  }}
                  className={`py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                    txType === 'egreso'
                      ? 'border-rose-600 bg-rose-50 text-rose-700'
                      : 'border-[#D8D2C8] text-[#5C5550]'
                  }`}
                >
                  Egreso (-)
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3F3A36] mb-1">Categoría</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-sm focus:border-[#8C1D40] focus:outline-none"
                >
                  {activeCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3F3A36] mb-1">Monto (MXN) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="1500"
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm tabular-nums focus:border-[#8C1D40] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3A36] mb-1">Fecha</label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm focus:border-[#8C1D40] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3F3A36] mb-1">Método de pago</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as 'efectivo' | 'transferencia' | 'tarjeta')
                    }
                    className="w-full rounded-lg border border-[#D8D2C8] bg-white px-3 py-2 text-sm focus:border-[#8C1D40] focus:outline-none"
                  >
                    <option value="transferencia">Transferencia SPEI</option>
                    <option value="efectivo">Efectivo</option>
                    <option value="tarjeta">Tarjeta</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3A36] mb-1">Folio ref. (opc.)</label>
                  <input
                    type="text"
                    value={orderFolio}
                    onChange={(e) => setOrderFolio(e.target.value)}
                    placeholder="RA-2026-0001"
                    className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm font-mono focus:border-[#8C1D40] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3F3A36] mb-1">Descripción *</label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ej. Compra de lino blanco / pago bordadoras"
                  className="w-full rounded-lg border border-[#D8D2C8] px-3 py-2 text-sm focus:border-[#8C1D40] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#8C1D40] py-2.5 text-sm font-semibold text-white hover:bg-[#6E1532] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Guardando...' : 'Guardar movimiento'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
