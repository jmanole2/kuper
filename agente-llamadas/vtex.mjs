// Herramientas de tienda VTEX para el chat de las demos (catálogo público: no necesita clave).
//   demo.vtex = { dominio: 'www.asics.com.mx', canal: 1, pais: 'MEX' }
// buscar_productos (precio, tallas con stock y link), cotizar_envio (por código postal) y link_carrito.
export const hooks = { fetch: (...a) => fetch(...a) }; // pruebas

const pesos = (n) => { const v = Number(n || 0); return `$${v.toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`; };

export const definiciones = [
  { name: 'buscar_productos',
    description: 'Busca productos en la tienda en línea por texto (modelo, uso, deporte, género, color). Devuelve nombre, precio, tallas con stock (con su sku) y link. Úsala SIEMPRE antes de recomendar un producto o decir precio o tallas.',
    input_schema: { type: 'object', required: ['texto'], properties: {
      texto: { type: 'string', description: 'Qué buscar, en pocas palabras. Ej.: "gel kayano", "tenis running mujer", "gel nimbus", "calcetas".' } } } },
  { name: 'cotizar_envio',
    description: 'Costo y tiempo de envío de un sku a un código postal de México.',
    input_schema: { type: 'object', required: ['sku', 'codigo_postal'], properties: {
      sku: { type: 'string', description: 'sku de la talla elegida (de buscar_productos).' },
      codigo_postal: { type: 'string', description: 'Código postal de 5 dígitos.' } } } },
  { name: 'link_carrito',
    description: 'Link que abre la tienda con los productos ya en el carrito, para que el cliente pague. Úsala cuando ya eligió modelo y talla.',
    input_schema: { type: 'object', required: ['productos'], properties: {
      productos: { type: 'array', items: { type: 'object', required: ['sku'], properties: { sku: { type: 'string' }, cantidad: { type: 'number' } } } } } } },
];

function resumenProducto(p) {
  const tallas = [], precios = [];
  for (const it of p.items || []) {
    const s = (it.sellers || []).find((x) => x.commertialOffer?.AvailableQuantity > 0);
    if (!s) continue;
    const o = s.commertialOffer;
    precios.push([o.Price, o.ListPrice]);
    const talla = (it.Talla || it.Size || [])[0] || String(it.name || '').split(' ').pop();
    tallas.push(`${talla} (sku ${it.itemId})`);
  }
  // Color: el nombre del sku es "<producto> <color> <talla>".
  const n0 = String(p.items?.[0]?.name || ''), color = (p.items?.[0]?.Color || [])[0] || n0.replace(p.productName, '').trim().split(' ').slice(0, -1).join(' ');
  const nombre = `${p.productName}${color ? ` (${color})` : ''}`;
  if (!tallas.length) return `- ${nombre}: AGOTADO. ${p.link}`;
  const [precio, antes] = precios.sort((a, b) => a[0] - b[0])[0];
  return `- ${nombre}: ${pesos(precio)}${antes > precio ? ` (antes ${pesos(antes)})` : ''}. Tallas disponibles: ${tallas.slice(0, 14).join(', ')}. Link: ${p.link}`;
}

export function herramientas(conf) {
  const base = `https://${String(conf.dominio).replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  const sc = conf.canal || 1;
  return {
    async buscar_productos({ texto }) {
      const r = await hooks.fetch(`${base}/api/catalog_system/pub/products/search?ft=${encodeURIComponent(String(texto || '').slice(0, 60))}&_from=0&_to=5&sc=${sc}`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok && r.status !== 206) throw new Error(`vtex ${r.status}`);
      const lista = await r.json();
      if (!lista.length) return 'No encontré productos con esa búsqueda. Prueba con otras palabras (modelo o uso) o pregunta qué busca exactamente.';
      return `Resultados (precios en pesos, IVA incluido):\n${lista.map(resumenProducto).join('\n')}`;
    },
    async cotizar_envio({ sku, codigo_postal }) {
      const cp = String(codigo_postal || '').replace(/\D/g, '');
      if (cp.length !== 5) return 'Pide un código postal de 5 dígitos.';
      const r = await hooks.fetch(`${base}/api/checkout/pub/orderForms/simulation?sc=${sc}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [{ id: String(sku), quantity: 1, seller: '1' }], postalCode: cp, country: conf.pais || 'MEX' }), signal: AbortSignal.timeout(8000) });
      const d = await r.json();
      const it = d.items?.[0];
      if (!it || it.availability !== 'available') return 'Esa talla no está disponible para ese código postal. Ofrece otra talla u otro modelo.';
      const slas = (d.logisticsInfo?.[0]?.slas || []).map((s) => `${s.name}: ${s.price ? pesos(s.price / 100) : 'gratis'}, llega en ${String(s.shippingEstimate).replace('bd', ' días hábiles')}`);
      return slas.length ? `Envío al ${cp}: ${slas.join('; ')}.` : 'No hay envío disponible a ese código postal.';
    },
    async link_carrito({ productos }) {
      const ps = (Array.isArray(productos) ? productos : []).filter((p) => /^\d+$/.test(String(p.sku))).slice(0, 10);
      if (!ps.length) return 'Necesito el sku de la talla elegida (de buscar_productos).';
      const qs = ps.map((p) => `sku=${p.sku}&qty=${Math.max(1, Math.min(5, Number(p.cantidad) || 1))}&seller=1`).join('&');
      return `Link al carrito (mándalo tal cual): ${base}/checkout/cart/add?${qs}&sc=${sc}`;
    },
  };
}
