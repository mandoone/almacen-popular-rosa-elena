'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { ProductoAdmin } from '@/lib/appsScriptPedidos';
import { solicitarAdmin } from '@/lib/fase8/clienteAdmin';
import { esRegistroDePrueba } from '@/lib/fase9/lecturaOperativa';
import { useSesionAdmin } from '@/lib/fase9/useSesionAdmin';

const COSTOS_SIN_FUENTE = new Set(['PROD-007', 'PROD-013', 'PROD-035', 'PROD-051', 'PROD-053', 'PROD-054']);

export default function ConfiguracionInicial() {
  const { tiene, estadoSesion } = useSesionAdmin();
  const autorizada = tiene('configuracion:gestionar');
  const [productos, setProductos] = useState<ProductoAdmin[] | null>(null);
  const [lectura, setLectura] = useState<'cargando' | 'lista' | 'error'>('cargando');
  const cargar = useCallback(async () => {
    setLectura('cargando');
    try {
      const lista = await solicitarAdmin<ProductoAdmin[]>('/api/admin/productos');
      if (!Array.isArray(lista)) throw new Error('Lectura incompleta.');
      setProductos(lista.filter((p) => !esRegistroDePrueba(p.id_producto)));
      setLectura('lista');
    } catch {
      setProductos(null);
      setLectura('error');
    }
  }, []);
  useEffect(() => { if (autorizada) void cargar(); }, [autorizada, cargar]);

  if (estadoSesion === 'cargando') return <p role="status" className="p-6">Verificando permisos…</p>;
  if (estadoSesion === 'error') return null;
  if (!autorizada) return <main className="p-6">Configuración inicial requiere Administración.</main>;

  const sinCosto = productos?.filter((p) => typeof p.precio_costo !== 'number' ||
    !Number.isFinite(p.precio_costo) || p.precio_costo <= 0) ?? [];
  const sinFuente = sinCosto.filter((p) => COSTOS_SIN_FUENTE.has(p.id_producto)).length;
  const inactivos = sinCosto.filter((p) => p.activo === 'NO' && !COSTOS_SIN_FUENTE.has(p.id_producto)).length;
  const restantes = sinCosto.length - sinFuente - inactivos;
  const estadoMaestro = lectura === 'lista' ? productos?.length ? 'Leído en TEST' : 'Sin registros comerciales' : 'Sin lectura verificada';
  const filas = [
    ['Productos', estadoMaestro, productos?.length ? `${productos.length} SKU comerciales en el maestro. La identidad física requiere revisión por separado.` : 'El diagnóstico se completa con la lectura del maestro.', '/admin/productos'],
    ['Costos', lectura !== 'lista' ? estadoMaestro : sinCosto.length ? 'Requiere conciliación' : 'Sin faltantes en el maestro',
      lectura === 'lista' ? `${sinCosto.length} SKU comerciales sin costo positivo: ${sinFuente} de los seis casos sin fuente positiva, ${inactivos} históricos inactivos y ${restantes} por conciliar con el respaldo de identidad o formato.` : 'La lista de seis casos sin fuente positiva es un pendiente histórico específico.', '/admin/compras'],
    ['Conteo físico', 'Pendiente de conteo', 'El conteo físico aprobado se revisa por SKU.', '/admin/inventario'],
    ['Apertura', 'Revisión operativa', 'Revisar la fecha, los canales habilitados y la oferta especial.', '/admin/aperturas'],
    ['Saldos y arqueo', 'Pendiente al corte', 'Validar efectivo y banco al corte. TEST conserva los turnos de ensayo.', '/admin/caja'],
    ['Mínimos y prioridades', 'Pendiente de revisión', 'Validar los mínimos de referencia y las prioridades para abastecimiento.', '/admin/abastecimiento'],
    ['Identidad Económico y variantes', 'Respuesta de Nadia recibida', 'Cloro Excell 1 L, aceite De Reyes 900 ml y desinfectante Excell 900 ml documentados. Faltan el contenido y envase del limpiador Excell y verificar las variantes.', '/admin/familias/preparacion'],
    ['Imágenes', 'En revisión con Carolina', 'Carolina completa y corrige la carpeta final. Los permisos y créditos se validan por separado.', '/admin/familias/preparacion'],
    ['Acceso personal de Omar', 'Validado en TEST', 'El 28/11 Omar confirmó el ingreso, la identidad, los permisos de Administración y el cierre de sesión de su cuenta personal.', null],
    ['Ensayo operativo', 'Revisión humana pendiente', 'El ensayo técnico está documentado. Queda el turno administrativo de Omar antes de capacitación y corte.', '/admin/historiales'],
  ] as const;

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-8">
      <h1 className="text-3xl font-bold text-primary-dark">Configuración inicial</h1>
      <p>Diagnóstico de preparación de TEST. La autorización de entrega se gestiona por separado.</p>
      {lectura === 'cargando' && <p role="status">Leyendo el maestro de productos…</p>}
      {lectura === 'error' && <p role="alert" className="rounded bg-red-50 p-3 text-red-800">
        No se pudo leer el maestro de TEST.{' '}
        <button type="button" onClick={() => void cargar()} className="underline">Reintentar</button>
      </p>}
      <div className="grid gap-4 md:grid-cols-2">
        {filas.map(([nombre, estado, detalle, href]) => (
          <section key={nombre} className="min-w-0 rounded-xl border bg-white p-4">
            <h2 className="font-semibold">{nombre}</h2>
            <p className="my-2 break-words font-medium text-primary-dark">{estado}</p>
            <p className="text-sm">{detalle}</p>
            {href && <Link href={href} prefetch={false} className="mt-3 inline-block underline">Revisar {nombre.toLowerCase()}</Link>}
          </section>
        ))}
      </div>
    </main>
  );
}
