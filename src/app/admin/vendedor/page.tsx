'use client';

import { useSesionAdmin } from '@/lib/fase9/useSesionAdmin';

import CantidadGranel from '@/components/CantidadGranel';
import { esGranel, subtotalVenta, referenciaPrecio, formatoCantidad, cantidadStock } from '@/lib/granel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ComandaVenta,
  type VentaConComanda,
} from '@/components/admin/ComandaVenta';
import { formatearFechaApertura, normalizarAperturaAdminRespuesta, type AperturaAdmin } from '@/lib/fase3b/adminAperturas';
import { admiteVentaPresencial, vigenciaApertura } from '@/lib/fase3b/aperturas';
import { fechaHoraSantiago } from '@/lib/fase3b/pedidosAnticipados';
import { useHoraSantiago } from '@/lib/fase3b/useHoraSantiago';
import { FORMAS_PAGO_VENTA_PRESENCIAL } from '@/lib/fase5/ventaPresencial';
import {
  enviarIntentoVentaPresencial, prepararIntentoVentaPresencial, RespuestaVentaRechazada,
  type IntentoVentaPresencial,
} from '@/lib/fase5/intentoVentaPresencial';

interface Producto {
  id_producto: string;
  nombre: string;
  unidad_medida: string;
  permite_decimal: string;
  modo_venta?: 'UNIDAD' | 'GRANEL';
  gramos_referencia?: number;
  gramos_unidad_stock?: number;
  paso_venta: number;
  precio_venta: number;
  stock_actual: number;
}

type VentaCreada = VentaConComanda;

function formatoPrecio(valor: number) {
  return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' }).format(valor);
}

async function datosRespuesta(res: Response) {
  const json = await res.json().catch(() => null);
  if (res.status === 401) throw new Error('La sesión expiró. Vuelve a iniciar sesión.');
  if (!res.ok || !json?.ok) throw new Error(json?.error || 'La operación no pudo completarse.');
  return json.data;
}

export default function PanelVendedorPage() {
  const { sesion } = useSesionAdmin();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [aperturas, setAperturas] = useState<AperturaAdmin[]>([]);
  const [aperturaId, setAperturaId] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const vendedor = sesion?.actor_id ?? '';
  const [formaPago, setFormaPago] = useState<(typeof FORMAS_PAGO_VENTA_PRESENCIAL)[number]>('efectivo');
  const [observaciones, setObservaciones] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const ahora = useHoraSantiago();
  const [contextoCargado, setContextoCargado] = useState<string | null>(null);
  const [errorLectura, setErrorLectura] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [venta, setVenta] = useState<VentaCreada | null>(null);
  const enviandoRef = useRef(false);
  const cargaRef = useRef(0);
  const [intento, setIntento] = useState<IntentoVentaPresencial | null>(null);

  const cargar = useCallback(async () => {
    const carga = ++cargaRef.current;
    setCargando(true);
    setErrorLectura(null);
    try {
      const res = await fetch(`/api/admin/ventas${aperturaId ? `?apertura_id=${encodeURIComponent(aperturaId)}` : ''}`, { cache: 'no-store' });
      const data = await datosRespuesta(res);
      if (carga !== cargaRef.current) return;
      if (!Array.isArray(data?.aperturas) || !Array.isArray(data.productos)) {
        throw new Error('La respuesta del panel vendedor está incompleta.');
      }
      setProductos(data.productos as Producto[]);
      setAperturas(data.aperturas.map(normalizarAperturaAdminRespuesta));
      setContextoCargado(aperturaId);
    } catch (err) {
      if (carga === cargaRef.current) setErrorLectura(err instanceof Error ? err.message : 'No se pudo preparar el panel vendedor.');
    } finally {
      if (carga === cargaRef.current) setCargando(false);
    }
  }, [aperturaId]);

  useEffect(() => { void cargar(); return () => { cargaRef.current += 1; }; }, [cargar]);
  useEffect(() => { setCantidades({}); }, [aperturaId]);

  const disponibles = ahora ? aperturas.filter((a) => admiteVentaPresencial(a, ahora)) : [];
  const vencidas = ahora ? aperturas.filter((a) => a.estado_apertura === 'activa' &&
    vigenciaApertura(a, ahora) === 'vencida') : [];
  const aperturaSeleccionada = aperturas.find((a) => a.apertura_id === aperturaId);
  const listaParaVenta = !cargando && !errorLectura && contextoCargado === aperturaId &&
    disponibles.some((a) => a.apertura_id === aperturaId);

  const lineas = useMemo(() => productos
    .filter((producto) => (cantidades[producto.id_producto] ?? 0) > 0)
    .map((producto) => ({ producto, cantidad: cantidades[producto.id_producto] })),
  [cantidades, productos]);

  const totalVisual = lineas.reduce(
    (total, linea) => total + subtotalVenta(linea.producto, linea.producto.precio_venta, linea.cantidad),
    0
  );
  const filtrados = productos.filter((producto) =>
    producto.nombre.toLocaleLowerCase('es-CL').includes(busqueda.toLocaleLowerCase('es-CL'))
  );

  const cambiarCantidad = (producto: Producto, cantidad: number) => {
    if (intento || enviandoRef.current) return;
    setCantidades((actual) => ({ ...actual, [producto.id_producto]: cantidad }));
  };

  async function enviar(ventaPendiente: IntentoVentaPresencial, reconciliando: boolean) {
    if (enviandoRef.current) return;
    enviandoRef.current = true;
    setGuardando(true);
    setError(null);
    setVenta(null);
    setIntento(ventaPendiente);
    try {
      setVenta(await enviarIntentoVentaPresencial<VentaCreada>(ventaPendiente, vendedor));
      setIntento(null);
      setCantidades({});
      setObservaciones('');
      await cargar();
    } catch (err) {
      if (!reconciliando && err instanceof RespuestaVentaRechazada) setIntento(null);
      setError(err instanceof Error ? err.message : 'No se pudo registrar la venta.');
    } finally {
      enviandoRef.current = false;
      setGuardando(false);
    }
  }

  const registrar = (event: React.FormEvent) => {
    event.preventDefault();
    if (intento || enviandoRef.current) return;
    const fechaHora = fechaHoraSantiago();
    if (!listaParaVenta || !aperturaSeleccionada || !admiteVentaPresencial(aperturaSeleccionada, fechaHora)) {
      return setError('No hay una apertura habilitada para venta presencial.');
    }
    if (!vendedor.trim()) return setError('Identifica a la persona vendedora.');
    if (lineas.some(l => cantidadStock(l.producto,l.cantidad) > l.producto.stock_actual)) return setError('Stock insuficiente.');
    if (!lineas.length) return setError('Agrega al menos un producto.');

    void enviar(prepararIntentoVentaPresencial(vendedor, {
      apertura_id: aperturaId,
      fecha_hora: fechaHora,
      forma_pago: formaPago,
      observaciones: observaciones.trim(),
      lineas: lineas.map(({ producto, cantidad }) => ({ producto_id: producto.id_producto, cantidad })),
    }), false);
  };

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-gray-700 print:bg-white print:p-0">
      <div className="mx-auto max-w-6xl print:max-w-none">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif text-2xl font-bold text-primary-dark">Panel vendedor</h1>
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">TEST</span>
            </div>
            <p className="text-sm text-gray-500">Venta presencial asistida. El servidor recalcula precios, total y stock.</p>
          </div>
          <button type="button" onClick={() => void cargar()} disabled={cargando || guardando}
            className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm disabled:opacity-50">Actualizar datos</button>
        </header>

        {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 print:hidden">{error}</div>}
        {intento && <section className="mb-4 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 print:hidden">
          <p className="font-semibold">{guardando ? 'Verificando la venta…' : 'Venta pendiente de confirmar'}</p>
          <p>Conserva esta pestaña y consulta la misma venta, incluso si la apertura venció. Si el resultado sigue sin confirmarse, revisa el historial antes de registrar otra.</p>
          <button type="button" disabled={guardando || vendedor !== intento.actor}
            onClick={() => void enviar(intento, true)}
            className="rounded-md border border-amber-700 bg-white px-3 py-2 font-semibold disabled:opacity-50">
            {guardando ? 'Consultando…' : 'Reconciliar la misma venta'}
          </button>
        </section>}
        {cargando ? <p role="status" className="py-10 text-center text-sm text-gray-600 print:hidden">Cargando datos TEST…</p> :
        errorLectura ? <p role="alert" className="mb-4 rounded-lg bg-red-50 p-4 text-sm text-red-700 print:hidden">No se pudieron leer los datos de venta. {errorLectura}</p> : (
          <>
          {disponibles.length === 0 && <p role="status" className="mb-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900 print:hidden">
            {vencidas.length > 0
              ? `Apertura vencida: ${vencidas.map((a) => a.apertura_id).join(', ')}. No hay venta presencial habilitada ahora.`
              : 'No hay venta presencial habilitada ahora.'}
          </p>}
          <form onSubmit={registrar} className="grid gap-6 lg:grid-cols-[1.35fr_.65fr] print:hidden">
            <section className="rounded-xl bg-white p-5 shadow-sm">
              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <label className="text-sm">Apertura habilitada
                  <select value={disponibles.some((a) => a.apertura_id === aperturaId) ? aperturaId : ''} disabled={Boolean(intento) || guardando || disponibles.length === 0} onChange={(e) => setAperturaId(e.target.value)} className="mt-1 w-full rounded-md border border-gray-200 px-3 py-2">
                    <option value="">{disponibles.length ? 'Selecciona una apertura' : 'Sin apertura habilitada'}</option>
                    {disponibles.map((a) => <option key={a.apertura_id} value={a.apertura_id}>{formatearFechaApertura(a.fecha_apertura)} · {a.lugar}</option>)}
                  </select>
                </label>
                <label className="text-sm">Buscar producto
                  <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="mt-1 w-full rounded-md border border-gray-200 px-3 py-2" placeholder="Nombre del producto" />
                </label>
              </div>
              <fieldset disabled={!listaParaVenta || guardando || Boolean(intento)} className="max-h-[34rem] space-y-2 overflow-y-auto pr-1">
                {filtrados.length === 0 && <p className="py-4 text-sm text-gray-600">{productos.length ? 'No hay coincidencias para la búsqueda.' : 'No hay productos disponibles para venta presencial.'}</p>}
                {filtrados.map((producto) => {
                  const paso = producto.permite_decimal === 'SI' ? producto.paso_venta || 0.25 : 1;
                  return <div key={producto.id_producto} className="grid grid-cols-[1fr_auto] items-center gap-3 rounded-lg border border-gray-100 p-3">
                    <div><p className="font-medium text-primary-dark">{producto.nombre}</p><p className="text-xs text-gray-500">{referenciaPrecio(producto, producto.precio_venta)} · stock {esGranel(producto) ? `${producto.stock_actual * Number(producto.gramos_unidad_stock) / 1000} kg` : `${producto.stock_actual} ${producto.unidad_medida}`}</p></div>
                    {esGranel(producto) ? <CantidadGranel nombre={producto.nombre} cantidad={cantidades[producto.id_producto] ?? 0} precio={producto.precio_venta} gramosReferencia={Number(producto.gramos_referencia)} stockGramos={producto.stock_actual * Number(producto.gramos_unidad_stock)} onCantidad={g => cambiarCantidad(producto,g)} /> : <input aria-label={`Cantidad de ${producto.nombre}`} type="number" min="0" max={producto.stock_actual} step={paso} value={cantidades[producto.id_producto] ?? 0} onChange={(e) => cambiarCantidad(producto, Number(e.target.value))} className="w-24 rounded-md border border-gray-200 px-2 py-1.5 text-right" />}
                  </div>;
                })}
              </fieldset>
            </section>

            <section className="h-fit rounded-xl bg-white p-5 shadow-sm">
              <h2 className="font-serif text-xl font-bold text-primary-dark">Venta actual</h2>
              <ul className="my-4 space-y-2 text-sm">
                {lineas.length ? lineas.map(({ producto, cantidad }) => <li key={producto.id_producto} className="flex justify-between gap-3"><span>{producto.nombre} — {formatoCantidad(producto,cantidad)}</span><strong>{formatoPrecio(subtotalVenta(producto,producto.precio_venta,cantidad))}</strong></li>) : <li className="text-gray-400">Sin productos.</li>}
              </ul>
              <p className="border-t border-gray-100 pt-3 text-xl font-bold text-primary">Total visual: {formatoPrecio(totalVisual)}</p>
              <p className="mb-4 text-xs text-gray-400">El total definitivo se calcula nuevamente en el servidor.</p>
              <p className="mb-3 text-sm">Vendedor/a de sesión: {sesion?.nombre || sesion?.actor_id}</p>
              <label className="mb-3 block text-sm">Forma de pago<select value={formaPago} disabled={Boolean(intento) || guardando} onChange={(e) => setFormaPago(e.target.value as typeof formaPago)} className="mt-1 w-full rounded-md border border-gray-200 px-3 py-2">{FORMAS_PAGO_VENTA_PRESENCIAL.map((forma) => <option key={forma} value={forma}>{forma}</option>)}</select></label>
              <label className="mb-4 block text-sm">Observación opcional<textarea value={observaciones} disabled={Boolean(intento) || guardando} onChange={(e) => setObservaciones(e.target.value)} maxLength={500} className="mt-1 min-h-20 w-full rounded-md border border-gray-200 px-3 py-2" /></label>
              <button disabled={Boolean(intento) || guardando || !listaParaVenta} className="w-full rounded-md bg-primary px-4 py-2.5 font-semibold text-white disabled:opacity-50">{guardando ? 'Registrando...' : 'Registrar venta'}</button>
            </section>
          </form>
          </>
        )}

        {venta && (
          <div className="mt-6">
            <ComandaVenta resultado={venta} mostrarEnlacePermanente />
          </div>
        )}
      </div>
    </main>
  );
}
