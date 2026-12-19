export type GarmentStyle = 'blusa' | 'hipil' | 'hipil_tipo_terno' | 'terno';
export type GarmentSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL' | '3XL';
export type StaffRole = 'admin' | 'almacen' | 'ventas';
export type AppRole = StaffRole | 'cliente';
export type OrderStatus =
  | 'nuevo'
  | 'anticipo_pagado'
  | 'en_confeccion'
  | 'listo_envio'
  | 'enviado'
  | 'entregado'
  | 'cancelado';
export type OrderChannel = 'tienda_online' | 'whatsapp' | 'mostrador' | 'telefono';
export type PaymentMethod = 'efectivo' | 'transferencia' | 'tarjeta' | 'whatsapp_pendiente';
export type MovementType =
  | 'entrada_taller'
  | 'salida_venta'
  | 'apartado_pedido'
  | 'liberacion_apartado'
  | 'cambio_talla'
  | 'merma'
  | 'ajuste';

export const BRAND_NAME = 'Ropa Artesanal';
export const BRAND_LOGO_URL = '/src/assets/images/logo_ropa_artesanal_1797710296438.jpg';
export const HERO_BANNER_URL = '/src/assets/images/hero_ropa_yucateca_1797710298668.jpg';

export const STYLE_PHOTOS: Record<GarmentStyle, string> = {
  blusa: '/src/assets/images/estilo_blusa_yucateca_1797710300338.jpg',
  hipil: '/src/assets/images/estilo_hipil_yucateco_1797710300627.jpg',
  hipil_tipo_terno: '/src/assets/images/estilo_hipil_tipo_terno_1797710302575.jpg',
  terno: '/src/assets/images/estilo_terno_yucateco_1797710300959.jpg',
};

export const STYLES: Array<{
  id: GarmentStyle;
  label: string;
  shortCode: string;
  description: string;
  defaultCostRatio: number;
}> = [
  {
    id: 'blusa',
    label: 'Blusa',
    shortCode: 'BLU',
    description: 'Blusa artesanal de corte cuadrado con bordado floral en escote y mangas.',
    defaultCostRatio: 0.46,
  },
  {
    id: 'hipil',
    label: 'Hipil',
    shortCode: 'HIP',
    description: 'Vestido tradicional yucateco con tiras bordadas en cuello cuadrado y ruedo.',
    defaultCostRatio: 0.48,
  },
  {
    id: 'hipil_tipo_terno',
    label: 'Hipil tipo Terno',
    shortCode: 'HTT',
    description: 'Hipil de gala con solapa ancha bordada y encaje fino inspirado en el terno.',
    defaultCostRatio: 0.50,
  },
  {
    id: 'terno',
    label: 'Terno',
    shortCode: 'TER',
    description: 'Traje ceremonial yucateco de tres piezas (jubón, hipil y fustán) con bordado de alta densidad.',
    defaultCostRatio: 0.52,
  },
];

export const SIZES: Array<{
  id: GarmentSize;
  label: string;
  bustCm: string;
  waistCm: string;
  hipCm: string;
  lengthCm: string;
  priceDelta: number;
}> = [
  { id: 'XS', label: 'XS (28)', bustCm: '82–86', waistCm: '66–70', hipCm: '90–94', lengthCm: '96', priceDelta: 0 },
  { id: 'S', label: 'S (30)', bustCm: '87–91', waistCm: '71–75', hipCm: '95–99', lengthCm: '98', priceDelta: 0 },
  { id: 'M', label: 'M (32-34)', bustCm: '92–97', waistCm: '76–82', hipCm: '100–106', lengthCm: '100', priceDelta: 0 },
  { id: 'L', label: 'L (36)', bustCm: '98–104', waistCm: '83–89', hipCm: '107–113', lengthCm: '102', priceDelta: 0 },
  { id: 'XL', label: 'XL (38)', bustCm: '105–112', waistCm: '90–97', hipCm: '114–120', lengthCm: '104', priceDelta: 50 },
  { id: 'XXL', label: 'XXL (40)', bustCm: '113–120', waistCm: '98–106', hipCm: '121–128', lengthCm: '106', priceDelta: 100 },
  { id: '3XL', label: '3XL (42)', bustCm: '121–130', waistCm: '107–116', hipCm: '129–138', lengthCm: '108', priceDelta: 150 },
];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; stepIndex: number; textClass: string; dotClass: string }
> = {
  nuevo: { label: 'Nuevo', stepIndex: 0, textClass: 'text-sky-700', dotClass: 'bg-sky-600' },
  anticipo_pagado: { label: 'Anticipo pagado', stepIndex: 1, textClass: 'text-amber-700', dotClass: 'bg-amber-600' },
  en_confeccion: { label: 'En confección / preparación', stepIndex: 2, textClass: 'text-indigo-700', dotClass: 'bg-indigo-600' },
  listo_envio: { label: 'Listo para envío / entrega', stepIndex: 3, textClass: 'text-teal-700', dotClass: 'bg-teal-600' },
  enviado: { label: 'Enviado', stepIndex: 4, textClass: 'text-[#8C1D40]', dotClass: 'bg-[#8C1D40]' },
  entregado: { label: 'Entregado', stepIndex: 5, textClass: 'text-emerald-700', dotClass: 'bg-emerald-600' },
  cancelado: { label: 'Cancelado', stepIndex: -1, textClass: 'text-rose-700', dotClass: 'bg-rose-600' },
};

export const ORDER_CHANNELS: Record<OrderChannel, string> = {
  tienda_online: 'Tienda en línea',
  whatsapp: 'WhatsApp',
  mostrador: 'Mostrador',
  telefono: 'Teléfono',
};

export const PAYMENT_METHODS: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia SPEI',
  tarjeta: 'Tarjeta',
  whatsapp_pendiente: 'Confirmar por WhatsApp',
};

export const INCOME_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'venta_tienda', label: 'Venta en tienda / en línea' },
  { id: 'pedido_especial', label: 'Pedido especial' },
  { id: 'anticipo', label: 'Anticipo de pedido' },
  { id: 'liquidacion_pedido', label: 'Liquidación de saldo' },
];

export const EXPENSE_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'telas', label: 'Telas (lino, algodón, manta)' },
  { id: 'bordados', label: 'Bordados e hilos (seda / perlé)' },
  { id: 'insumos', label: 'Insumos y encajes' },
  { id: 'mano_obra', label: 'Mano de obra / taller' },
  { id: 'envios', label: 'Envíos y paquetería' },
  { id: 'gastos_operativos', label: 'Gastos operativos' },
];

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  entrada_taller: 'Entrada de taller / producción',
  salida_venta: 'Salida por venta',
  apartado_pedido: 'Apartado por pedido',
  liberacion_apartado: 'Liberación por cancelación',
  cambio_talla: 'Ajuste por cambio de talla',
  merma: 'Merma / prenda dañada',
  ajuste: 'Ajuste de inventario',
};

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Administrador',
  almacen: 'Almacén',
  ventas: 'Ventas',
  cliente: 'Tienda en Línea',
};

export function getStyleLabel(style: string): string {
  return STYLES.find((s) => s.id === style)?.label ?? style;
}

export function getStylePhoto(style: string): string {
  return STYLE_PHOTOS[style as GarmentStyle] ?? STYLE_PHOTOS.hipil;
}

export function getCategoryLabel(category: string): string {
  const found = [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES].find((c) => c.id === category);
  return found ? found.label : category;
}

export function formatMXN(amount: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 0,
  }).format(amount);
}

export const SAMPLE_MODELS_42: Array<{
  code: string;
  name: string;
  embroideryType: string;
  material: string;
  description: string;
  baseBlusa: number;
  baseHipil: number;
  baseHipilTipoTerno: number;
  baseTerno: number;
  featured: boolean;
}> = [
  { code: 'MOD-01', name: 'Xocbichuy Mérida', embroideryType: 'Punto de cruz (Xocbichuy)', material: 'Lino 100% artesanal', description: 'Bordado tradicional en hilo contado de flores rojas y amarillas con terminación en encaje fino.', baseBlusa: 680, baseHipil: 1250, baseHipilTipoTerno: 2150, baseTerno: 4600, featured: true },
  { code: 'MOD-02', name: 'Flor de Mayo', embroideryType: 'Hilo contado fino', material: 'Lino flameado blanco', description: 'Inspirado en la flor de mayo yucateca con pétalos en magenta, coral y follaje esmeralda.', baseBlusa: 720, baseHipil: 1320, baseHipilTipoTerno: 2280, baseTerno: 4950, featured: true },
  { code: 'MOD-03', name: 'Izamal Real', embroideryType: 'Punto de cruz ceremonial', material: 'Lino con encaje de bolillo', description: 'Tonos ocre dorado y carmesí en honor a la Ciudad de las Tres Culturas.', baseBlusa: 750, baseHipil: 1390, baseHipilTipoTerno: 2450, baseTerno: 5200, featured: true },
  { code: 'MOD-04', name: 'Valladolid Clásico', embroideryType: 'Bordado a máquina de pedal', material: 'Algodón peinado fino', description: 'Diseño simétrico de rosas antiguas y enredaderas verdes sobre tela fresca transpirable.', baseBlusa: 590, baseHipil: 1080, baseHipilTipoTerno: 1890, baseTerno: 4100, featured: true },
  { code: 'MOD-05', name: 'Jardín de Chichén', embroideryType: 'Xocbichuy multicolor', material: 'Lino 100% artesanal', description: 'Guirnalda botánica continua con flores silvestres de la península y ribete calado.', baseBlusa: 740, baseHipil: 1350, baseHipilTipoTerno: 2350, baseTerno: 5100, featured: true },
  { code: 'MOD-06', name: 'Uxmal Bordado', embroideryType: 'Rejilla y punto de cruz', material: 'Manta fina yucateca', description: 'Combina calado artesanal de rejilla con motivos florales en granate y mostaza.', baseBlusa: 690, baseHipil: 1290, baseHipilTipoTerno: 2200, baseTerno: 4750, featured: true },
  { code: 'MOD-07', name: 'Sisal Costero', embroideryType: 'Sombreado yucateco', material: 'Lino ligero de verano', description: 'Paleta fresca en turquesa, coral y blanco perla ideal para clima cálido.', baseBlusa: 620, baseHipil: 1150, baseHipilTipoTerno: 1980, baseTerno: 4300, featured: false },
  { code: 'MOD-08', name: 'Paseo Montejo', embroideryType: 'Hilo de seda contado', material: 'Lino europeo con encaje', description: 'Acabado de gala con flores en relieve sutil, encaje de algodón y caída impecable.', baseBlusa: 820, baseHipil: 1520, baseHipilTipoTerno: 2680, baseTerno: 5800, featured: true },
  { code: 'MOD-09', name: 'Bugambilia Yucateca', embroideryType: 'Bordado relleno matizado', material: 'Algodón peinado fino', description: 'Ramos vibrantes de bugambilia en tonos fucsia y buganvilla con hojas degradadas.', baseBlusa: 640, baseHipil: 1190, baseHipilTipoTerno: 2050, baseTerno: 4450, featured: false },
  { code: 'MOD-10', name: 'Ceiba Sagrada', embroideryType: 'Punto de cruz (Xocbichuy)', material: 'Lino 100% artesanal', description: 'Motivos botánicos en verde jade, oro viejo y rojo cochinilla.', baseBlusa: 710, baseHipil: 1300, baseHipilTipoTerno: 2250, baseTerno: 4850, featured: false },
  { code: 'MOD-11', name: 'Celestún Rosa', embroideryType: 'Sombreado delicado', material: 'Popelina de algodón', description: 'Flores en rosa flamenco, salmón y dorado con bordes festoneados a mano.', baseBlusa: 580, baseHipil: 1050, baseHipilTipoTerno: 1850, baseTerno: 3980, featured: false },
  { code: 'MOD-12', name: 'Progreso Brisa', embroideryType: 'Calado y bordado floral', material: 'Lino fresco de playa', description: 'Escote ligero con bordado azul índigo y flores blancas de estilo contemporáneo.', baseBlusa: 630, baseHipil: 1180, baseHipilTipoTerno: 2020, baseTerno: 4350, featured: false },
  { code: 'MOD-13', name: 'Tekax Colonial', embroideryType: 'Punto de cruz tradicional', material: 'Manta fina yucateca', description: 'Franja floral tupida en rojo intenso, amarillo cempasúchil y verde oliva.', baseBlusa: 660, baseHipil: 1220, baseHipilTipoTerno: 2100, baseTerno: 4550, featured: false },
  { code: 'MOD-14', name: 'Ticul Alfarero', embroideryType: 'Hilo contado artesanal', material: 'Lino flameado natural', description: 'Tonos terracota, burdeos y miel inspirados en la cerámica yucateca.', baseBlusa: 690, baseHipil: 1280, baseHipilTipoTerno: 2180, baseTerno: 4680, featured: false },
  { code: 'MOD-15', name: 'Motul Tradición', embroideryType: 'Bordado a máquina de pedal', material: 'Algodón peinado fino', description: 'Clásico escote cuadrado con rosas rojas dobles y grecas delicadas.', baseBlusa: 570, baseHipil: 1040, baseHipilTipoTerno: 1820, baseTerno: 3900, featured: false },
  { code: 'MOD-16', name: 'Maní Hilo Contado', embroideryType: 'Xocbichuy de alta densidad', material: 'Lino 100% artesanal', description: 'Pieza elaborada por maestras bordadoras de Maní con puntada fina de larga duración.', baseBlusa: 850, baseHipil: 1580, baseHipilTipoTerno: 2790, baseTerno: 6100, featured: true },
  { code: 'MOD-17', name: 'Kimbilá Artesanal', embroideryType: 'Bordado festivo matizado', material: 'Algodón y lino', description: 'Estilo emblemático de Kimbilá con ramilletes coloridos de gran contraste.', baseBlusa: 650, baseHipil: 1200, baseHipilTipoTerno: 2080, baseTerno: 4500, featured: false },
  { code: 'MOD-18', name: 'Espita Festivo', embroideryType: 'Punto de cruz y calado', material: 'Lino con encaje de bolillo', description: 'Flores ciruela, magenta y oro con calado geométrico en la unión del ruedo.', baseBlusa: 760, baseHipil: 1410, baseHipilTipoTerno: 2480, baseTerno: 5300, featured: false },
  { code: 'MOD-19', name: 'Dzitnup Turquesa', embroideryType: 'Sombreado yucateco', material: 'Lino ligero blanco', description: 'Acentos turquesa cenote y azul marino combinados con hojas en hilo perlé.', baseBlusa: 640, baseHipil: 1180, baseHipilTipoTerno: 2040, baseTerno: 4400, featured: false },
  { code: 'MOD-20', name: 'Hacienda Yaxcopoil', embroideryType: 'Hilo de seda contado', material: 'Lino fino de etiqueta', description: 'Diseño señorial de gran formato en vino tinto, oro antiguo y verde bosque.', baseBlusa: 810, baseHipil: 1490, baseHipilTipoTerno: 2620, baseTerno: 5650, featured: false },
  { code: 'MOD-21', name: 'Sol de Mayapán', embroideryType: 'Punto de cruz (Xocbichuy)', material: 'Lino 100% artesanal', description: 'Girasoles y amapolas en tonos cálidos con terminación de encaje tejido.', baseBlusa: 700, baseHipil: 1290, baseHipilTipoTerno: 2220, baseTerno: 4800, featured: false },
  { code: 'MOD-22', name: 'Orquídea del Mayab', embroideryType: 'Bordado relleno fino', material: 'Algodón peinado fino', description: 'Orquídeas moradas y lilas con degradados suaves hechos a mano.', baseBlusa: 670, baseHipil: 1240, baseHipilTipoTerno: 2140, baseTerno: 4620, featured: false },
  { code: 'MOD-23', name: 'Tulipán Rojo', embroideryType: 'Bordado a máquina de pedal', material: 'Manta fina yucateca', description: 'Tulipanes en rojo carmín intenso con tallos estilizados y costura reforzada.', baseBlusa: 560, baseHipil: 1020, baseHipilTipoTerno: 1790, baseTerno: 3850, featured: false },
  { code: 'MOD-24', name: 'Clavel de Vaquería', embroideryType: 'Xocbichuy ceremonial', material: 'Lino con encaje de bolillo', description: 'Pensado para noches de vaquería con bordado ancho de claveles y rosas.', baseBlusa: 790, baseHipil: 1460, baseHipilTipoTerno: 2560, baseTerno: 5500, featured: false },
  { code: 'MOD-25', name: 'Jaranera de Gala', embroideryType: 'Punto de cruz multicolor', material: 'Lino 100% artesanal', description: 'Bordado tupido en los cuatro frentes con doble encaje en fustán y solapa.', baseBlusa: 840, baseHipil: 1550, baseHipilTipoTerno: 2740, baseTerno: 5950, featured: true },
  { code: 'MOD-26', name: 'Encaje de Bolillo', embroideryType: 'Rejilla y calado blanco', material: 'Lino blanco óptico', description: 'Elegancia monocromática tono sobre tono con puntilla artesanal de bolillo.', baseBlusa: 730, baseHipil: 1360, baseHipilTipoTerno: 2390, baseTerno: 5150, featured: false },
  { code: 'MOD-27', name: 'Filigrana Dorada', embroideryType: 'Hilo metálico y seda', material: 'Lino fino ceremonial', description: 'Motivos florales dorados y marfil inspirados en la filigrana yucateca.', baseBlusa: 860, baseHipil: 1600, baseHipilTipoTerno: 2820, baseTerno: 6200, featured: false },
  { code: 'MOD-28', name: 'Cenote Cristalino', embroideryType: 'Sombreado yucateco', material: 'Algodón peinado fino', description: 'Flores en azul cobalto, agua marina y toques de verde menta.', baseBlusa: 610, baseHipil: 1120, baseHipilTipoTerno: 1940, baseTerno: 4200, featured: false },
  { code: 'MOD-29', name: 'Naranjo en Flor', embroideryType: 'Punto de cruz (Xocbichuy)', material: 'Manta tradicional yucateca', description: 'Azahares, naranjas en flor y hojas verdes en composición armónica.', baseBlusa: 650, baseHipil: 1210, baseHipilTipoTerno: 2090, baseTerno: 4480, featured: false },
  { code: 'MOD-30', name: 'Dalia Meridana', embroideryType: 'Bordado relleno matizado', material: 'Lino 100% artesanal', description: 'Grandes dalias carmesí y durazno enmarcadas en greca de punto fino.', baseBlusa: 720, baseHipil: 1340, baseHipilTipoTerno: 2320, baseTerno: 4980, featured: false },
  { code: 'MOD-31', name: 'Alborada de Santa Ana', embroideryType: 'Hilo contado artesanal', material: 'Lino flameado blanco', description: 'Colores suaves del amanecer: coral, lavanda, ocre y verde salvia.', baseBlusa: 700, baseHipil: 1310, baseHipilTipoTerno: 2260, baseTerno: 4860, featured: false },
  { code: 'MOD-32', name: 'Calado de San Sebastián', embroideryType: 'Rejilla y punto de cruz', material: 'Algodón y lino', description: 'Ventanas de rejilla artesanal rodeadas de flores pequeñas en rojo vino.', baseBlusa: 740, baseHipil: 1380, baseHipilTipoTerno: 2400, baseTerno: 5180, featured: false },
  { code: 'MOD-33', name: 'Rosas de Mejorada', embroideryType: 'Bordado a máquina de pedal', material: 'Algodón peinado fino', description: 'Ramillete clásico de rosas escarlata y botones en escote y ruedo.', baseBlusa: 590, baseHipil: 1090, baseHipilTipoTerno: 1900, baseTerno: 4120, featured: false },
  { code: 'MOD-34', name: 'Girasol del Trópico', embroideryType: 'Xocbichuy vibrante', material: 'Manta fina yucateca', description: 'Girasoles amarillo oro con centro café y hojas en dos tonos de verde.', baseBlusa: 640, baseHipil: 1180, baseHipilTipoTerno: 2040, baseTerno: 4380, featured: false },
  { code: 'MOD-35', name: 'Palma de Henequén', embroideryType: 'Bordado geométrico floral', material: 'Lino natural sin blanquear', description: 'Hojas estilizadas de henequén y flores color bugambilia sobre lino crudo.', baseBlusa: 710, baseHipil: 1320, baseHipilTipoTerno: 2290, baseTerno: 4920, featured: false },
  { code: 'MOD-36', name: 'Mariposa del Monte', embroideryType: 'Sombreado yucateco', material: 'Popelina fina de algodón', description: 'Pequeñas mariposas bordadas entre flores silvestres multicolor.', baseBlusa: 600, baseHipil: 1110, baseHipilTipoTerno: 1920, baseTerno: 4150, featured: false },
  { code: 'MOD-37', name: 'Azahar de Primavera', embroideryType: 'Punto de cruz delicado', material: 'Lino 100% artesanal', description: 'Diseño romántico en marfil, champán y rosa palo para bodas y bautizos.', baseBlusa: 780, baseHipil: 1450, baseHipilTipoTerno: 2540, baseTerno: 5480, featured: false },
  { code: 'MOD-38', name: 'Fiesta de San Juan', embroideryType: 'Xocbichuy multicolor', material: 'Lino con encaje de bolillo', description: 'Paleta festiva completa con doble tira bordada en el faldón.', baseBlusa: 760, baseHipil: 1420, baseHipilTipoTerno: 2490, baseTerno: 5350, featured: false },
  { code: 'MOD-39', name: 'Bordado de Calkiní', embroideryType: 'Hilo contado tradicional', material: 'Algodón peinado fino', description: 'Trazos peninsulares de flores dobles en granate, azul rey y amarillo.', baseBlusa: 670, baseHipil: 1250, baseHipilTipoTerno: 2150, baseTerno: 4650, featured: false },
  { code: 'MOD-40', name: 'Amanecer en Río Lagartos', embroideryType: 'Sombreado artesanal', material: 'Lino ligero blanco', description: 'Degradado coral, rosa mexicano y aguamarina con orilla tejida.', baseBlusa: 680, baseHipil: 1260, baseHipilTipoTerno: 2180, baseTerno: 4700, featured: false },
  { code: 'MOD-41', name: 'Lirio de la Hacienda', embroideryType: 'Bordado relleno de seda', material: 'Lino fino ceremonial', description: 'Lirios estilizados en ciruela profundo, oro y verde esmeralda.', baseBlusa: 800, baseHipil: 1480, baseHipilTipoTerno: 2600, baseTerno: 5600, featured: false },
  { code: 'MOD-42', name: 'Corona del Mayab', embroideryType: 'Xocbichuy de colección', material: 'Lino 100% con encaje fino', description: 'Edición insignia de Ropa Artesanal con guirnalda floral completa en punto de cruz.', baseBlusa: 890, baseHipil: 1650, baseHipilTipoTerno: 2920, baseTerno: 6450, featured: true },
];
