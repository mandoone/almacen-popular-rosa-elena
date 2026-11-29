'use client';

import type { ResumenCajaTurnoLectura } from '@/lib/fase8/cajaTurno';
import ArqueoTurno from '@/components/admin/ArqueoTurno';
import { useCallback, useEffect, useState } from 'react';
import { formatearFechaApertura, normalizarAperturaAdminRespuesta, type AperturaAdmin } from '@/lib/fase3b/adminAperturas';

function formatoPrecio(valor: number) {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(valor);
}

async function datosRespuesta(res: Response) {
  const json = await res.json().catch(() => null);
  if (res.status === 401) throw new Error('La sesión expiró. Vuelve a iniciar sesión.');
  if (!res.ok || !json?.ok) throw new Error(json?.error || 'La operación no pudo completarse.');
  return json.data;
}

function ResumenTurno({ resumen }: { resumen: ResumenCajaTurnoLectura }) {
  const tarjetas = [
    ['Ventas presenciales', resumen.total_ventas_presenciales, `${resumen.cantidad_ventas_presenciales} ventas`],
    ['Pedidos anticipados', resumen.total_pedidos_anticipados, `${resumen.cantidad_pedidos_anticipados} pedidos`],
    ['Total vigente', resumen.total_general, 'No incluye cancelados'],
    ['Pendiente por cobrar', resumen.total_pendiente_pago, `${resumen.cantidad_pendientes_pago} pendientes`],
    ['Efectivo esperado', resumen.total_efectivo_esperado, 'Incluye efectivo al retirar cobrado'],
    ['Transferencias', resumen.total_transferencia, 'Pagos registrados'],
  ] as const;

  return <>
    {(resumen.advertencias.length > 0 || resumen.cantidad_pendientes_pago > 0) && (
      <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <p className="font-semibold">Revisión necesaria antes de un cierre futuro</p>
        <ul className="mt-1 list-disc pl-5">
          {resumen.cantidad_pendientes_pago > 0 && <li>Hay pagos pendientes por cobrar.</li>}
          {resumen.advertencias.map((aviso) => <li key={aviso}>{aviso}</li>)}
        </ul>
      </div>
    )}

    <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tarjetas.map(([titulo, total, detalle]) => (
        <article key={titulo} className="rounded-xl bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">{titulo}</p>
          <p className="mt-1 text-2xl font-bold text-primary-dark">{formatoPrecio(total)}</p>
          <p className="mt-1 text-xs text-gray-400">{detalle}</p>
        </article>
      ))}
    </section>

    <section className="mt-5 grid gap-4 rounded-xl bg-white p-5 shadow-sm sm:grid-cols-3">
      <div><p className="text-sm text-gray-500">Total cobrado</p><strong>{formatoPrecio(resumen.total_cobrado)}</strong></div>
      <div><p className="text-sm text-gray-500">Efectivo al retirar</p><strong>{formatoPrecio(resumen.total_efectivo_al_retirar)}</strong></div>
      <div><p className="text-sm text-gray-500">Cancelados separados</p><strong>{resumen.cantidad_cancelados} · {formatoPrecio(resumen.total_cancelado)}</strong></div>
    </section>

  </>;
}

// Cuando el arqueo está bloqueado, el resumen de solo lectura sigue disponible.
function ResumenSinArqueo({ aperturaId }: { aperturaId: string }) {
  const [resumen, setResumen] = useState<ResumenCajaTurnoLectura | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/admin/aperturas/${encodeURIComponent(aperturaId)}/resumen`, {
      cache: 'no-store', signal: controller.signal,
    }).then(datosRespuesta).then((data: ResumenCajaTurnoLectura) => {
      if (!controller.signal.aborted) setResumen(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [aperturaId]);
  if (error) return <p role="alert" className="my-4 text-sm text-red-800">Tampoco se pudo leer el resumen de la apertura.</p>;
  return resumen ? <ResumenTurno resumen={resumen} /> : <p role="status" className="my-4 text-sm">Consultando el resumen por separado…</p>;
}

export default function CajaPorAperturaPage() {
  const [aperturas, setAperturas] = useState<AperturaAdmin[]>([]);
  const [aperturaId, setAperturaId] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const cargarAperturas = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const lista = await datosRespuesta(await fetch('/api/admin/aperturas', { cache: 'no-store' }));
      if (!Array.isArray(lista)) throw new Error('No se recibió la lista de aperturas.');
      setAperturas(lista.map(normalizarAperturaAdminRespuesta).sort((a, b) => b.fecha_apertura.localeCompare(a.fecha_apertura)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las aperturas.');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { void cargarAperturas(); }, [cargarAperturas]);

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-gray-700">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-serif text-2xl font-bold text-primary-dark">Caja por apertura</h1>
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">TEST</span>
            </div>
            <p className="text-sm text-gray-500">Resumen por apertura y arqueo financiero revisado.</p>
          </div>
        </header>

        <section className="mb-6 rounded-xl bg-white p-5 shadow-sm">
          <label className="block max-w-xl text-sm">Apertura
            <select
              disabled={cargando || Boolean(error) || !aperturas.length}
              value={aperturaId}
              onChange={(event) => setAperturaId(event.target.value)}
              className="mt-1 w-full rounded-md border border-gray-200 px-3 py-2"
            >
              <option value="">Selecciona una apertura</option>
              {aperturas.map((apertura) => (
                <option key={apertura.apertura_id} value={apertura.apertura_id}>
                  {formatearFechaApertura(apertura.fecha_apertura)} · {apertura.lugar} · {apertura.estado_apertura.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>
        </section>


        {cargando ? <p role="status" className="text-sm">Cargando aperturas…</p> : error ? (
          <div role="alert" className="rounded bg-red-50 p-4 text-sm text-red-800">
            {error} <button type="button" onClick={() => void cargarAperturas()} className="underline">Reintentar</button>
          </div>
        ) : !aperturas.length ? <p role="status" className="text-sm">No hay aperturas registradas.</p> : !aperturaId ? (
          <p role="status" className="text-sm">Selecciona la fecha del turno para consultar las cifras y sus cierres.</p>
        ) : (
          <ArqueoTurno key={aperturaId} aperturaId={aperturaId}
            renderResumen={(resumen) => <ResumenTurno resumen={resumen} />}
            resumenAlternativo={<ResumenSinArqueo aperturaId={aperturaId} />} />
        )}
      </div>
    </main>
  );
}
