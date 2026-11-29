'use client';

import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import CantidadGranel from '@/components/CantidadGranel';
import { esGranel, subtotalVenta, referenciaPrecio, formatoCantidad } from '@/lib/granel';
import {
  formatearCierreApertura,
  formatearFechaApertura,
  formatearHorarioApertura,
} from '@/lib/fase3b/adminAperturas';
import { fechaHoraSantiago, puedePedirEnApertura, type AperturaPublicaPedidos } from '@/lib/fase3b/pedidosAnticipados';
import { useHoraSantiago } from '@/lib/fase3b/useHoraSantiago';
import { estadoLecturaLista } from '@/lib/fase9/lecturaOperativa';
import {
  descripcionFormatoVenta,
  esProductoGranel,
  idCategoriaVisible,
  nombreCategoriaVisible,
  rutaImagenProducto,
} from '@/lib/fase4/catalogo';
import { CONTACTO_WHATSAPP_NUMERO, LUGAR_APERTURAS } from '@/lib/fase9/contenidoPublico';
import {
  obtenerIntentoCreacionPedido,
  type IntentoCreacionPedido,
} from '@/lib/fase9/idempotenciaCreacionPedido';

function ImagenProducto({ producto }: { producto: Producto }) {
  const [error, setError] = useState(false);
  const src = rutaImagenProducto(producto);
  const tieneImagenAprobada = Boolean(producto.imagen_url?.trim());

  if (error || !tieneImagenAprobada) {
    return (
      <div
        className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-t-lg bg-gray-100 px-3 text-center"
        role="img"
        aria-label={`Imagen pendiente para ${producto.nombre}`}
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="h-10 w-10 text-gray-300" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
        </svg>
        <span className="text-[11px] font-medium leading-tight text-gray-400">
          Imagen por incorporar
        </span>
      </div>
    );
  }

  return (
    <div className="w-full aspect-square relative rounded-t-lg overflow-hidden">
      <Image
        src={src}
        alt={`Imagen de ${producto.nombre}`}
        fill
        className="object-cover"
        onError={() => setError(true)}
        sizes="(max-width: 768px) 33vw, (max-width: 1024px) 25vw, 20vw"
      />
    </div>
  );
}


interface Producto {
  id: string;
  nombre: string;
  precio: number;
  categoria?: string;
  unidad_medida?: string;
  permite_decimal?: string | boolean;
  modo_venta?: 'UNIDAD' | 'GRANEL';
  gramos_referencia?: number;
  gramos_unidad_stock?: number;
  paso_venta?: number;
  imagen_url?: string;
  tipo_disponibilidad?: 'REGULAR' | 'POR_APERTURA';
}

interface ItemCarrito {
  producto: Producto;
  cantidad: number;
}

interface CarritoPanelProps {
  carrito: ItemCarrito[];
  nombre: string;
  telefono: string;
  total: number;
  onNombre: (v: string) => void;
  onTelefono: (v: string) => void;
  onAgregar: (p: Producto) => void;
  onCantidad: (p: Producto, g: number) => void;
  onReducir: (id: string) => void;
  onVaciar: () => void;
  onEnviar: () => void;
  enviando: boolean;
  pedidoHabilitado: boolean;
}

function formatPrecio(n: number) {
  return '$' + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function CarritoPanel({
  carrito,
  nombre,
  telefono,
  total,
  onNombre,
  onTelefono,
  onAgregar,
  onCantidad,
  onReducir,
  onVaciar,
  onEnviar,
  enviando,
  pedidoHabilitado,
}: CarritoPanelProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-serif text-xl font-bold text-primary-dark">
          Tu pedido
        </h2>
        <button
          type="button"
          onClick={onVaciar}
          className="text-xs text-red-500 hover:text-red-700 transition-colors"
        >
          Vaciar
        </button>
      </div>

      {/* Lista de productos */}
      <div className="flex-1 overflow-y-auto space-y-3 mb-4">
        {carrito.map(({ producto, cantidad }) => (
          <div key={producto.id} className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-800 truncate">
                {producto.nombre}
              </p>
              <p className="text-xs text-gray-500">
                {referenciaPrecio(producto, producto.precio)}
              </p>
            </div>
            {esGranel(producto) ? <div className="order-3 w-full"><CantidadGranel nombre={producto.nombre} cantidad={cantidad} precio={producto.precio} gramosReferencia={Number(producto.gramos_referencia)} soloReducir={!pedidoHabilitado} onCantidad={g => onCantidad(producto, g)} /></div> : <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onReducir(producto.id)}
                aria-label={`Quitar una unidad de ${producto.nombre}`}
                className="w-7 h-7 rounded-full bg-primary-light text-primary-dark font-bold text-sm flex items-center justify-center enabled:hover:bg-primary enabled:hover:text-white transition-colors disabled:opacity-50"
              >
                −
              </button>
              <span className="w-6 text-center text-sm font-semibold">
                {cantidad}
              </span>
              <button
                type="button"
                disabled={!pedidoHabilitado}
                onClick={() => onAgregar(producto)}
                aria-label={`Agregar una unidad de ${producto.nombre}`}
                className="w-7 h-7 rounded-full bg-primary-light text-primary-dark font-bold text-sm flex items-center justify-center enabled:hover:bg-primary enabled:hover:text-white transition-colors disabled:opacity-50"
              >
                +
              </button>
            </div>}
            <p className="text-sm font-semibold text-primary-dark w-20 text-right shrink-0">
              {formatPrecio(subtotalVenta(producto, producto.precio, cantidad))}
            </p>
          </div>
        ))}
      </div>

      {/* Total */}
      <div className="border-t border-gray-200 pt-4 mb-4">
        <div className="flex justify-between font-bold text-lg text-primary-dark">
          <span>Total</span>
          <span>{formatPrecio(total)}</span>
        </div>
      </div>

      {/* Datos cliente */}
      <div className="space-y-3 mb-4">
        <label className="block text-sm font-medium text-gray-700">
          Nombre
          <input
            type="text"
            autoComplete="name"
            required
            value={nombre}
            onChange={(e) => onNombre(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Teléfono
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            value={telefono}
            onChange={(e) => onTelefono(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </label>
      </div>

      {/* Botón enviar */}
      <button
        type="button"
        onClick={onEnviar}
        disabled={enviando || !pedidoHabilitado}
        className="w-full bg-green-600 hover:bg-green-700 disabled:bg-green-600/60 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-md transition-colors flex items-center justify-center gap-2 text-sm"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
        </svg>
        {enviando
          ? 'Enviando pedido...'
          : pedidoHabilitado
            ? 'Enviar pedido por WhatsApp'
            : 'Pedidos anticipados no disponibles'}
      </button>
    </div>
  );
}

export default function TiendaPage() {
  const usaCalendarioTest = process.env.NEXT_PUBLIC_APP_ENV === 'test';
  const [productos, setProductos] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contextoCatalogo, setContextoCatalogo] = useState<string | null>(null);
  const [intentoCatalogo, setIntentoCatalogo] = useState(0);
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
  const [carritoHidratado, setCarritoHidratado] = useState(false);
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [categoriaActiva, setCategoriaActiva] = useState('todas');
  const [enviando, setEnviando] = useState(false);
  const [apertura, setApertura] = useState<AperturaPublicaPedidos | null>(null);
  const intentoCreacion = useRef<IntentoCreacionPedido | null>(null);
  const [cargandoApertura, setCargandoApertura] = useState(usaCalendarioTest);
  const [errorApertura, setErrorApertura] = useState<string | null>(null);
  const [intentoApertura, setIntentoApertura] = useState(0);
  const ahora = useHoraSantiago(usaCalendarioTest);
  const relojListo = Boolean(ahora);
  const aperturaVigente = apertura && puedePedirEnApertura(apertura, ahora) ? apertura : null;
  const aperturaId = aperturaVigente?.apertura_id ?? '';
  const estadoCatalogo = estadoLecturaLista(loading, Boolean(error), productos.length);
  const pedidoHabilitado = estadoCatalogo === 'lista' && contextoCatalogo === aperturaId &&
    (!usaCalendarioTest || (!cargandoApertura && Boolean(aperturaVigente)));
  const puedeAumentarAhora = () => pedidoHabilitado &&
    (!usaCalendarioTest || Boolean(apertura && puedePedirEnApertura(apertura, fechaHoraSantiago())));


  useEffect(() => {
    try {
      const saved = localStorage.getItem('carrito-almacen');
      const items = saved ? JSON.parse(saved) : null;
      if (Array.isArray(items)) setCarrito(items);
    } catch {
      // El catálogo sigue utilizable aunque el navegador bloquee el almacenamiento.
    } finally {
      setCarritoHidratado(true);
    }
  }, []);

  useEffect(() => {
    if (!carritoHidratado) return;
    try { localStorage.setItem('carrito-almacen', JSON.stringify(carrito)); } catch {}
  }, [carrito, carritoHidratado]);

  useEffect(() => {
    if (usaCalendarioTest && (cargandoApertura || !relojListo)) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const query = aperturaId ? `?apertura_id=${encodeURIComponent(aperturaId)}` : '';
    fetch(`/api/productos${query}`, { signal: controller.signal, cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('No se pudo cargar el catálogo');
        return res.json();
      })
      .then((data: Producto[]) => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(data)) throw new Error('El catálogo tiene un formato inesperado.');
        setProductos(data);
        setContextoCatalogo(aperturaId);
        if (!data.length || (usaCalendarioTest && !aperturaId)) return;
        setCarrito((actual) => actual.flatMap((item) => {
          const vigente = data.find((p) => p.id === item.producto.id);
          return vigente && item.producto.modo_venta === vigente.modo_venta ? [{ producto: vigente, cantidad: item.cantidad }] : [];
        }));
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'No se pudo cargar el catálogo');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [intentoCatalogo, aperturaId, cargandoApertura, usaCalendarioTest, relojListo]);

  useEffect(() => {
    if (!usaCalendarioTest) return;
    const controller = new AbortController();
    setCargandoApertura(true);
    setErrorApertura(null);
    fetch('/api/aperturas/relevante', { cache: 'no-store', signal: controller.signal })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.ok) {
          throw new Error(json?.error || 'No se pudo consultar la apertura activa.');
        }
        if (!controller.signal.aborted) setApertura(json.data?.apertura ?? null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setApertura(null);
        setErrorApertura(err instanceof Error ? err.message : 'Calendario no disponible.');
      })
      .finally(() => { if (!controller.signal.aborted) setCargandoApertura(false); });
    return () => controller.abort();
  }, [intentoApertura, usaCalendarioTest]);

  const cantidadEnCarrito = (id: string) =>
    carrito.find((i) => i.producto.id === id)?.cantidad ?? 0;

  const establecerCantidad = (producto: Producto, cantidad: number) => {
    if (cantidad > cantidadEnCarrito(producto.id) && !puedeAumentarAhora()) return;
    setCarrito(prev => [...prev.filter(i => i.producto.id !== producto.id), ...(cantidad > 0 ? [{producto, cantidad}] : [])]);
  };
  const agregar = (producto: Producto) => {
    if (!puedeAumentarAhora()) return;
    setCarrito((prev) => {
      const existe = prev.find((i) => i.producto.id === producto.id);
      if (existe)
        return prev.map((i) =>
          i.producto.id === producto.id ? { ...i, cantidad: i.cantidad + 1 } : i
        );
      return [...prev, { producto, cantidad: 1 }];
    });
  };

  const reducir = (id: string) => {
    setCarrito((prev) =>
      prev
        .map((i) => (i.producto.id === id ? { ...i, cantidad: i.cantidad - 1 } : i))
        .filter((i) => i.cantidad > 0)
    );
  };

  const vaciarCarrito = () => setCarrito([]);

  const total = carrito.reduce((acc, i) => acc + subtotalVenta(i.producto, i.producto.precio, i.cantidad), 0);
  const totalItems = carrito.length;
  const categoriasDisponibles = Array.from(
    new Map(
      productos
        .filter((producto) => String(producto.categoria ?? '').trim())
        .map((producto) => [
          idCategoriaVisible(producto.categoria),
          nombreCategoriaVisible(producto.categoria),
        ])
    )
  );

  const enviarPedido = async () => {
    if (enviando) return;
    if (!puedeAumentarAhora()) {
      alert('No hay una apertura activa con pedidos anticipados disponibles.');
      return;
    }
    if (!nombre.trim() || !telefono.trim()) {
      alert('Por favor ingresa tu nombre y teléfono para enviar el pedido.');
      return;
    }

    setEnviando(true);
    try {
      const payloadIntento = {
        nombre_cliente: nombre.trim(),
        telefono: telefono.trim(),
        forma_pago: 'efectivo_al_retirar',
        observaciones: '',
        apertura_id: apertura?.apertura_id,
        carrito: carrito.map((i) => ({
          id_producto: i.producto.id,
          cantidad: i.cantidad,
        })),
      };
      intentoCreacion.current = obtenerIntentoCreacionPedido(
        intentoCreacion.current,
        payloadIntento,
        () => crypto.randomUUID()
      );
      // 1) Registrar el pedido REAL en la base operativa (vía proxy interno de Next).
      //    El servidor valida stock y recalcula precios desde la hoja PRODUCTOS.
      const res = await fetch('/api/pedidos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre_cliente: nombre.trim(),
          telefono: telefono.trim(),
          forma_pago: 'efectivo_al_retirar',
          idempotency_key: intentoCreacion.current.idempotencyKey,
          carrito: carrito.map((i) => ({
            id_producto: i.producto.id,
            cantidad: i.cantidad,
            nombre: i.producto.nombre,
          })),
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        const msg = json?.error || 'No se pudo registrar el pedido. Intenta nuevamente.';
        alert('Error al enviar el pedido: ' + msg);
        return;
      }

      const idPedido: string = json.data.id_pedido;
      const totalReal: number = json.data.total ?? total;
      intentoCreacion.current = null;

      // 2) Abrir WhatsApp con el resumen, incluyendo el N° de pedido real.
      const lista = (json.data.resumen as Array<{nombre_producto: string; cantidad: number; gramos_solicitados?: number; subtotal: number}>)
        .map(i => `• ${i.nombre_producto} — ${i.gramos_solicitados ? formatoCantidad({modo_venta:'GRANEL'},i.gramos_solicitados) : i.cantidad} — ${formatPrecio(i.subtotal)}`)
        .join('\n');

      const mensaje =
        `Hola! Quiero confirmar mi pedido del Almacén Popular Rosa Elena Morales:\n\n` +
        `N° de pedido: ${idPedido}\n\n` +
        `${lista}\n\n` +
        `Total: ${formatPrecio(totalReal)}\n` +
        `Nombre: ${nombre}\n` +
        `Teléfono: ${telefono}\n\n` +
        `Iré a retirar el próximo sábado de apertura. ¡Gracias!`;

      window.open(`https://wa.me/${CONTACTO_WHATSAPP_NUMERO}?text=${encodeURIComponent(mensaje)}`, '_blank');

      // 3) Pedido confirmado: limpiar carrito (el pedido ya vive en la base operativa).
      alert(`¡Pedido registrado! Tu número de pedido es ${idPedido}.`);
      vaciarCarrito();
    } catch {
      alert('No se pudo conectar para registrar el pedido. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  const carritoProps: CarritoPanelProps = {
    carrito,
    nombre,
    telefono,
    total,
    onNombre: setNombre,
    onTelefono: setTelefono,
    onAgregar: agregar,
    onCantidad: establecerCantidad,
    onReducir: reducir,
    onVaciar: vaciarCarrito,
    onEnviar: enviarPedido,
    enviando,
    pedidoHabilitado,
  };

  return (
    <div className="flex flex-col w-full">
      {/* HERO */}
      <section className="bg-primary-dark text-white py-20 px-4 sm:px-6 lg:px-8 text-center">
        <h1 className="font-serif font-bold text-white text-2xl md:text-4xl mb-4">
          Productos disponibles
        </h1>
        <p className="text-primary-light text-sm md:text-lg">
          Precios justos • Sin fines de lucro • Retiro en {LUGAR_APERTURAS}
        </p>
      </section>

      {/* AVISO */}
      <section className="bg-primary-light py-4 px-4 text-center">
        <div className="mx-auto max-w-6xl text-primary-dark">
          <p className="font-medium">
            🗓 Los productos se actualizan cada sábado de apertura. Haz tu pedido
            online y retíralo en el almacén.
          </p>
          {usaCalendarioTest && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm">
            {cargandoApertura ? (
              <span role="status">Consultando próxima apertura…</span>
            ) : aperturaVigente ? (
              <>
                <span className="font-semibold">
                  Próxima apertura: {formatearFechaApertura(aperturaVigente.fecha_apertura)}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {formatearHorarioApertura(aperturaVigente.horario.inicio, aperturaVigente.horario.termino)}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Pedidos hasta{' '}
                  {formatearCierreApertura(aperturaVigente.cierre_pedidos_anticipados)}
                </span>
              </>
            ) : (
              <div>
                <p role={errorApertura ? 'alert' : 'status'}>{errorApertura
                  ? 'No pudimos consultar el calendario. El catálogo sigue disponible para consulta.'
                  : 'No hay una apertura activa con pedidos anticipados disponibles.'}</p>
                <button type="button" className="mt-1 font-semibold underline" onClick={() => setIntentoApertura((n) => n + 1)}>
                  Actualizar disponibilidad
                </button>
              </div>
            )}
            </div>
          )}
        </div>
      </section>

      {/* CATÁLOGO + CARRITO */}
      <section className="bg-background py-12 px-4 sm:px-6 lg:px-8 flex-1">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row gap-8 items-start">
          {/* Grid de productos */}
          <div className="flex-1 min-w-0">
            {estadoCatalogo === 'cargando' && (
              <div role="status" className="flex flex-col items-center justify-center py-24 gap-4">
                <svg
                  className="animate-spin w-10 h-10 text-primary"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                <p className="text-primary font-medium">Cargando catálogo...</p>
              </div>
            )}

            {estadoCatalogo === 'error' && (
              <div className="flex flex-col items-center justify-center py-24 gap-3 text-center">
                <p role="alert" className="text-red-600 font-semibold text-lg">No se pudo cargar el catálogo</p>
                <p className="text-gray-500 text-sm">{error}</p>
                <button
                  type="button"
                  onClick={() => setIntentoCatalogo((intento) => intento + 1)}
                  className="mt-2 rounded-md bg-primary px-5 py-2.5 font-semibold text-white hover:bg-primary-dark"
                >
                  Intentar nuevamente
                </button>
              </div>
            )}

            {estadoCatalogo === 'vacia' && <p role="status" className="py-8 text-gray-600">No hay productos publicados en el catálogo.</p>}
            {estadoCatalogo === 'lista' && (
              <>
                {/* Buscador */}
                <div className="w-full max-w-md mx-auto mb-6 relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 111 11a6 6 0 0116 0z" />
                    </svg>
                  </span>
                  <input
                    type="text"
                    placeholder="Buscar producto..."
                    aria-label="Buscar productos"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    className="w-full bg-white border border-primary-light rounded-lg pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                {categoriasDisponibles.length > 0 && (
                  <div
                    className="mb-8 flex flex-wrap justify-center gap-2"
                    aria-label="Filtrar productos por categoría"
                  >
                    <button
                      type="button"
                      aria-pressed={categoriaActiva === 'todas'}
                      onClick={() => setCategoriaActiva('todas')}
                      className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                        categoriaActiva === 'todas'
                          ? 'border-primary bg-primary text-white'
                          : 'border-primary-light bg-white text-primary-dark hover:border-primary'
                      }`}
                    >
                      Todas las categorías
                    </button>
                    {categoriasDisponibles.map(([id, nombre]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={categoriaActiva === id}
                        onClick={() => setCategoriaActiva(id)}
                        className={`max-w-full rounded-full border px-4 py-2 text-sm font-medium leading-tight transition-colors ${
                          categoriaActiva === id
                            ? 'border-primary bg-primary text-white'
                            : 'border-primary-light bg-white text-primary-dark hover:border-primary'
                        }`}
                      >
                        {nombre}
                      </button>
                    ))}
                  </div>
                )}

                {(() => {
                  const busquedaNormalizada = busqueda.trim().toLowerCase();
                  const productosFiltrados = productos.filter((producto) => {
                    const coincideBusqueda =
                      producto.nombre.toLowerCase().includes(busquedaNormalizada) ||
                      nombreCategoriaVisible(producto.categoria)
                        .toLowerCase()
                        .includes(busquedaNormalizada);
                    const coincideCategoria =
                      categoriaActiva === 'todas' ||
                      idCategoriaVisible(producto.categoria) === categoriaActiva;
                    return coincideBusqueda && coincideCategoria;
                  });
                  if (productosFiltrados.length === 0) {
                    return (
                      <p className="text-center text-gray-500 py-16">
                        No se encontraron productos para tu búsqueda
                      </p>
                    );
                  }
                  return (
              <div className="grid grid-cols-2 gap-3 px-1 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                {productosFiltrados.map((producto) => {
                  const cantidad = cantidadEnCarrito(producto.id);
                  const categoria = nombreCategoriaVisible(producto.categoria);
                  const formato = descripcionFormatoVenta(producto);
                  return (
                    <div key={producto.id} className="bg-white rounded-xl shadow-sm overflow-hidden flex flex-col gap-2">
                       <ImagenProducto producto={producto} />
                       <div className="px-2 md:px-4 pb-2 md:pb-4 flex flex-col gap-2 flex-1">
                       <div className="flex flex-wrap gap-1.5">
                         {categoria && (
                           <span className="rounded-full bg-primary-light/30 px-2 py-1 text-[10px] font-semibold leading-tight text-primary-dark">
                             {categoria}
                           </span>
                         )}
                         {esProductoGranel(producto) && (
                           <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-semibold leading-tight text-amber-900">
                             A granel
                           </span>
                         )}
                       </div>
                       <h3 className="text-xs md:text-sm font-semibold text-primary-dark leading-tight">
                         {producto.nombre}
                       </h3>
                       {formato && (
                         <p className="text-[11px] leading-snug text-gray-500">{formato}</p>
                       )}
                      <p className="font-bold text-sm md:text-lg text-primary">
                        {referenciaPrecio(producto, producto.precio)}
                      </p>
                      {esGranel(producto) ? <CantidadGranel nombre={producto.nombre} cantidad={cantidad} precio={producto.precio} gramosReferencia={Number(producto.gramos_referencia)} soloReducir={!pedidoHabilitado} onCantidad={g => establecerCantidad(producto,g)} /> : cantidad === 0 ? (
                        <button
                          type="button"
                          disabled={!pedidoHabilitado}
                          onClick={() => agregar(producto)}
                          aria-label={`Agregar ${producto.nombre} al pedido`}
                          className="mt-auto bg-primary text-white rounded-md text-xs py-1.5 w-full font-medium enabled:hover:bg-primary-dark transition-colors disabled:opacity-50"
                        >
                          Agregar
                        </button>
                      ) : (
                        <div className="mt-auto flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => reducir(producto.id)}
                            aria-label={`Quitar una unidad de ${producto.nombre}`}
                            className="w-9 h-9 rounded-full bg-primary-light text-primary-dark font-bold text-lg flex items-center justify-center enabled:hover:bg-primary enabled:hover:text-white transition-colors disabled:opacity-50"
                          >
                            −
                          </button>
                          <span className="flex-1 text-center font-semibold text-primary-dark text-lg">
                            {cantidad}
                          </span>
                          <button
                            type="button"
                            disabled={!pedidoHabilitado}
                            onClick={() => agregar(producto)}
                            aria-label={`Agregar una unidad de ${producto.nombre}`}
                            className="w-9 h-9 rounded-full bg-primary-light text-primary-dark font-bold text-lg flex items-center justify-center enabled:hover:bg-primary enabled:hover:text-white transition-colors disabled:opacity-50"
                          >
                            +
                          </button>
                        </div>
                      )}
                      </div>
                    </div>
                  );
                })}
              </div>
                  );
                })()}
              </>
            )}
          </div>

          {/* CARRITO — sidebar desktop */}
          {carrito.length > 0 && (
            <div className="hidden lg:block w-96 shrink-0">
              <div className="sticky top-24 bg-white rounded-xl shadow-md p-6 max-h-[calc(100vh-7rem)] overflow-y-auto">
                <CarritoPanel {...carritoProps} />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* CARRITO — barra inferior móvil */}
      {carrito.length > 0 && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50">
          {carritoAbierto && (
            <div id="carrito-movil" className="bg-white border-t border-primary-light shadow-2xl px-4 pt-4 pb-6 max-h-[80vh] overflow-y-auto">
              <CarritoPanel {...carritoProps} />
            </div>
          )}
          <button
            type="button"
            onClick={() => setCarritoAbierto((o) => !o)}
            aria-expanded={carritoAbierto}
            aria-controls="carrito-movil"
            className="w-full bg-primary text-white flex items-center justify-between px-5 py-4 font-semibold"
          >
            <span className="flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
              </svg>
              {totalItems} {totalItems === 1 ? 'producto' : 'productos'}
            </span>
            <span className="flex items-center gap-2">
              {formatPrecio(total)}
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={`w-4 h-4 transition-transform ${carritoAbierto ? 'rotate-180' : ''}`}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" />
              </svg>
            </span>
          </button>
        </div>
      )}

      {carrito.length > 0 && <div className="lg:hidden h-16" />}
    </div>
  );
}
