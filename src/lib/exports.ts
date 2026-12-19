import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  BRAND_NAME,
  ORDER_CHANNELS,
  ORDER_STATUS_META,
  PAYMENT_METHODS,
  formatMXN,
  getCategoryLabel,
  getStyleLabel,
  type OrderChannel,
  type OrderStatus,
  type PaymentMethod,
} from '../shared/catalogConstants';

export interface ExportTransaction {
  id: number;
  type: string;
  category: string;
  amount: number;
  paymentMethod: string;
  description: string;
  orderFolio?: string | null;
  transactionDate: string;
  recordedBy: string;
}

export interface ExportVariantRow {
  sku: string;
  modelCode: string;
  modelName: string;
  style: string;
  size: string;
  stockAvailable: number;
  stockReserved: number;
  unitCost: number;
  price: number;
}

export interface ExportOrder {
  folio: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  channel: string;
  status: string;
  subtotal: number;
  shippingCost: number;
  total: number;
  amountPaid: number;
  paymentMethod: string;
  deliveryType: string;
  shippingAddress?: string | null;
  carrier?: string | null;
  trackingNumber?: string | null;
  createdAt: string;
  items: Array<{
    modelName: string;
    sku: string;
    style: string;
    size: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

function todayTag(): string {
  return new Date().toISOString().slice(0, 10);
}

// 1. Corte de Caja / Balance Financiero — Excel
export function exportFinancialExcel(transactions: ExportTransaction[], title = 'Corte_de_Caja') {
  const ingresos = transactions.filter((t) => t.type === 'ingreso');
  const egresos = transactions.filter((t) => t.type === 'egreso');
  const totalIng = ingresos.reduce((s, t) => s + t.amount, 0);
  const totalEgr = egresos.reduce((s, t) => s + t.amount, 0);

  const summaryRows = [
    { Concepto: 'Empresa', Valor: BRAND_NAME },
    { Concepto: 'Fecha de emisión', Valor: todayTag() },
    { Concepto: 'Total Ingresos (MXN)', Valor: totalIng },
    { Concepto: 'Total Egresos (MXN)', Valor: totalEgr },
    { Concepto: 'Balance / Utilidad Neta (MXN)', Valor: totalIng - totalEgr },
    { Concepto: 'Total Movimientos', Valor: transactions.length },
  ];

  const detailRows = transactions.map((t) => ({
    Fecha: t.transactionDate,
    Tipo: t.type === 'ingreso' ? 'Ingreso' : 'Egreso',
    Categoría: getCategoryLabel(t.category),
    Descripción: t.description,
    Folio: t.orderFolio || '-',
    Método: PAYMENT_METHODS[t.paymentMethod as PaymentMethod] || t.paymentMethod,
    Monto_MXN: t.type === 'ingreso' ? t.amount : -t.amount,
    Registrado_Por: t.recordedBy,
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Resumen');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailRows), 'Movimientos');
  XLSX.writeFile(wb, `${BRAND_NAME.replace(/\s+/g, '_')}_${title}_${todayTag()}.xlsx`);
}

// 2. Corte de Caja / Balance Financiero — PDF
export function exportFinancialPDF(transactions: ExportTransaction[], reportTitle = 'Corte de Caja y Balance Financiero') {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const totalIng = transactions.filter((t) => t.type === 'ingreso').reduce((s, t) => s + t.amount, 0);
  const totalEgr = transactions.filter((t) => t.type === 'egreso').reduce((s, t) => s + t.amount, 0);

  doc.setFontSize(18);
  doc.setTextColor(140, 29, 64);
  doc.text(BRAND_NAME, 40, 44);

  doc.setFontSize(11);
  doc.setTextColor(60, 55, 50);
  doc.text(reportTitle, 40, 62);
  doc.setFontSize(9);
  doc.text(`Fecha de emisión: ${todayTag()}`, 40, 76);

  autoTable(doc, {
    startY: 92,
    head: [['Ingresos Totales', 'Egresos Totales', 'Utilidad / Balance Neto', 'Movimientos']],
    body: [[formatMXN(totalIng), formatMXN(totalEgr), formatMXN(totalIng - totalEgr), String(transactions.length)]],
    headStyles: { fillColor: [140, 29, 64], textColor: 255 },
    styles: { fontSize: 10, halign: 'center' },
  });

  autoTable(doc, {
    startY: (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY
      ? ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20)
      : 155,
    head: [['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Método', 'Monto']],
    body: transactions.map((t) => [
      t.transactionDate,
      t.type === 'ingreso' ? 'Ingreso' : 'Egreso',
      getCategoryLabel(t.category),
      t.description,
      PAYMENT_METHODS[t.paymentMethod as PaymentMethod] || t.paymentMethod,
      `${t.type === 'ingreso' ? '+' : '-'}${formatMXN(t.amount)}`,
    ]),
    headStyles: { fillColor: [26, 24, 23], textColor: 255 },
    styles: { fontSize: 8 },
    columnStyles: { 5: { halign: 'right' } },
  });

  doc.save(`${BRAND_NAME.replace(/\s+/g, '_')}_Balance_${todayTag()}.pdf`);
}

// 3. Inventario Valorizado — Excel
export function exportInventoryExcel(rows: ExportVariantRow[]) {
  const totalUnits = rows.reduce((s, r) => s + r.stockAvailable + r.stockReserved, 0);
  const totalCost = rows.reduce((s, r) => s + (r.stockAvailable + r.stockReserved) * r.unitCost, 0);
  const totalRetail = rows.reduce((s, r) => s + (r.stockAvailable + r.stockReserved) * r.price, 0);

  const summary = [
    { Indicador: 'Empresa', Valor: BRAND_NAME },
    { Indicador: 'Fecha', Valor: todayTag() },
    { Indicador: 'Total Variantes (SKU)', Valor: rows.length },
    { Indicador: 'Existencias Totales (Disponibles + Apartadas)', Valor: totalUnits },
    { Indicador: 'Valor Inventario a Costo (MXN)', Valor: totalCost },
    { Indicador: 'Valor Inventario a Precio Venta (MXN)', Valor: totalRetail },
  ];

  const data = rows.map((r) => ({
    SKU: r.sku,
    Código_Modelo: r.modelCode,
    Modelo: r.modelName,
    Estilo: getStyleLabel(r.style),
    Talla: r.size,
    Disponible: r.stockAvailable,
    Apartado: r.stockReserved,
    Costo_Unitario: r.unitCost,
    Precio_Venta: r.price,
    Valor_Costo: (r.stockAvailable + r.stockReserved) * r.unitCost,
    Valor_Venta: (r.stockAvailable + r.stockReserved) * r.price,
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), 'Resumen');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Inventario_Variantes');
  XLSX.writeFile(wb, `${BRAND_NAME.replace(/\s+/g, '_')}_Inventario_Valorizado_${todayTag()}.xlsx`);
}

// 4. Inventario Valorizado — PDF
export function exportInventoryPDF(rows: ExportVariantRow[]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const totalCost = rows.reduce((s, r) => s + (r.stockAvailable + r.stockReserved) * r.unitCost, 0);
  const totalRetail = rows.reduce((s, r) => s + (r.stockAvailable + r.stockReserved) * r.price, 0);

  doc.setFontSize(16);
  doc.setTextColor(140, 29, 64);
  doc.text(`${BRAND_NAME} — Inventario Valorizado`, 40, 38);
  doc.setFontSize(9);
  doc.setTextColor(70, 65, 60);
  doc.text(
    `Fecha: ${todayTag()} · Variantes: ${rows.length} · Valor Costo: ${formatMXN(totalCost)} · Valor Venta: ${formatMXN(totalRetail)}`,
    40,
    54,
  );

  autoTable(doc, {
    startY: 68,
    head: [['SKU', 'Modelo', 'Estilo', 'Talla', 'Disp.', 'Apart.', 'Costo U.', 'Precio', 'Valor Costo']],
    body: rows.slice(0, 250).map((r) => [
      r.sku,
      `${r.modelCode} ${r.modelName}`,
      getStyleLabel(r.style),
      r.size,
      String(r.stockAvailable),
      String(r.stockReserved),
      formatMXN(r.unitCost),
      formatMXN(r.price),
      formatMXN((r.stockAvailable + r.stockReserved) * r.unitCost),
    ]),
    headStyles: { fillColor: [140, 29, 64], textColor: 255 },
    styles: { fontSize: 7.5 },
  });

  doc.save(`${BRAND_NAME.replace(/\s+/g, '_')}_Inventario_${todayTag()}.pdf`);
}

// 5. Nota / Recibo de Venta en PDF
export function exportOrderReceiptPDF(order: ExportOrder) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const balance = Math.max(0, order.total - order.amountPaid);

  doc.setFontSize(20);
  doc.setTextColor(140, 29, 64);
  doc.text(BRAND_NAME, 40, 48);

  doc.setFontSize(10);
  doc.setTextColor(80, 75, 70);
  doc.text('Nota de Venta y Comprobante de Pedido — Ropa Tradicional Yucateca', 40, 66);

  doc.setFontSize(12);
  doc.setTextColor(26, 24, 23);
  doc.text(`Folio: ${order.folio}`, 40, 96);
  doc.setFontSize(9.5);
  doc.text(`Fecha: ${new Date(order.createdAt).toLocaleDateString('es-MX')}`, 380, 96);
  doc.text(`Cliente: ${order.customerName}`, 40, 114);
  doc.text(`Teléfono: ${order.customerPhone}`, 380, 114);
  doc.text(`Estatus: ${ORDER_STATUS_META[order.status as OrderStatus]?.label || order.status}`, 40, 130);
  doc.text(`Canal: ${ORDER_CHANNELS[order.channel as OrderChannel] || order.channel}`, 380, 130);
  doc.text(
    `Entrega: ${order.deliveryType === 'envio' ? `Envío (${order.shippingAddress || 'Por confirmar'})` : 'Entrega en boutique Mérida'}`,
    40,
    146,
  );
  if (order.carrier || order.trackingNumber) {
    doc.text(`Paquetería: ${order.carrier || '-'} · Guía: ${order.trackingNumber || '-'}`, 40, 162);
  }

  autoTable(doc, {
    startY: 180,
    head: [['SKU', 'Modelo', 'Estilo', 'Talla', 'Cant.', 'Precio U.', 'Importe']],
    body: order.items.map((it) => [
      it.sku,
      it.modelName,
      getStyleLabel(it.style),
      it.size,
      String(it.quantity),
      formatMXN(it.unitPrice),
      formatMXN(it.lineTotal),
    ]),
    headStyles: { fillColor: [140, 29, 64], textColor: 255 },
    styles: { fontSize: 9 },
    columnStyles: { 4: { halign: 'center' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
  });

  const endY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 300) + 22;
  doc.setFontSize(10);
  doc.text(`Subtotal: ${formatMXN(order.subtotal)}`, 380, endY);
  doc.text(`Envío: ${formatMXN(order.shippingCost)}`, 380, endY + 16);
  doc.setFontSize(12);
  doc.setTextColor(140, 29, 64);
  doc.text(`Total: ${formatMXN(order.total)}`, 380, endY + 36);
  doc.setFontSize(10);
  doc.setTextColor(27, 94, 74);
  doc.text(`Pagado / Anticipo: ${formatMXN(order.amountPaid)}`, 380, endY + 54);
  doc.setTextColor(26, 24, 23);
  doc.text(`Saldo pendiente: ${formatMXN(balance)}`, 380, endY + 70);

  doc.save(`Nota_${order.folio}.pdf`);
}

// 6. WhatsApp Receipt Link Builder
export function buildOrderWhatsAppUrl(order: ExportOrder, targetPhone?: string): string {
  const balance = Math.max(0, order.total - order.amountPaid);
  const lines = [
    `*${BRAND_NAME}* — Nota de Pedido`,
    `Folio: *${order.folio}*`,
    `Cliente: ${order.customerName}`,
    `Estatus: ${ORDER_STATUS_META[order.status as OrderStatus]?.label || order.status}`,
    '',
    '*Prendas:*',
    ...order.items.map(
      (it) =>
        `- ${it.quantity}x ${it.modelName} (${getStyleLabel(it.style)}, Talla ${it.size}, SKU ${it.sku}) — ${formatMXN(it.lineTotal)}`,
    ),
    '',
    `Subtotal: ${formatMXN(order.subtotal)}`,
    `Envío: ${formatMXN(order.shippingCost)}`,
    `*Total: ${formatMXN(order.total)}*`,
    `Pagado: ${formatMXN(order.amountPaid)}`,
    `Saldo pendiente: ${formatMXN(balance)}`,
    order.trackingNumber ? `Guía (${order.carrier || 'Paquetería'}): ${order.trackingNumber}` : '',
    '',
    'Gracias por elegir artesanía yucateca.',
  ].filter(Boolean);

  const phoneDigits = (targetPhone || order.customerPhone || '').replace(/\D/g, '');
  const fullPhone = phoneDigits.length === 10 ? `52${phoneDigits}` : phoneDigits;
  return `https://wa.me/${fullPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}
