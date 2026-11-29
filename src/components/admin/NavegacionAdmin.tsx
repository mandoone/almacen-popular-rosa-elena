'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { esModoDemoAdmin } from '@/lib/fase3a/adminDemo';
import { invalidarSesionAdmin } from '@/lib/fase9/cacheSesionAdmin';
import { enlacesAdmin } from '@/lib/fase9/navegacionAdmin';
import { useSesionAdmin } from '@/lib/fase9/useSesionAdmin';

const ROLES = { venta: 'Venta', operacion: 'Operación', administracion: 'Administración' };

export default function NavegacionAdmin() {
  const ruta = usePathname();
  const query = useSearchParams();
  const esTest = process.env.NEXT_PUBLIC_APP_ENV?.trim().toLowerCase() === 'test';
  const vistaAdmin = ruta !== '/admin/login' && !esModoDemoAdmin(process.env.NODE_ENV, ruta, query.get('demo'));
  const { sesion, estadoSesion } = useSesionAdmin(vistaAdmin);
  const [cerrando, setCerrando] = useState(false);
  const [error, setError] = useState('');

  async function cerrarSesion() {
    setCerrando(true);
    setError('');
    try {
      const respuesta = await fetch('/api/admin/auth/logout', { method: 'POST' });
      if (!respuesta.ok && respuesta.status !== 401) throw new Error();
      invalidarSesionAdmin();
      window.location.replace('/admin/login');
    } catch {
      setError('No pudimos confirmar el cierre de sesión. Intenta nuevamente.');
      setCerrando(false);
    }
  }

  if (!vistaAdmin) return null;
  const enlaces = enlacesAdmin(sesion?.capacidades ?? [], esTest, ruta);
  return (
    <header className="border-b border-primary/15 bg-white print:hidden">
      <div className="mx-auto max-w-7xl px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-serif text-xl font-bold text-primary-dark">
              Panel de administración
              {esTest && <span className="rounded bg-amber-100 px-2 py-1 font-sans text-xs font-bold text-amber-900">TEST</span>}
            </p>
            {sesion ? (
              <p className="break-words text-sm text-gray-700">{sesion.nombre || sesion.actor_id} · {ROLES[sesion.rol]}</p>
            ) : estadoSesion === 'cargando' ? (
              <p role="status" className="text-sm text-gray-600">Verificando sesión…</p>
            ) : (
              <p role="alert" className="text-sm text-red-800">
                {estadoSesion === 'sin_sesion' ? 'Sesión no disponible. ' : 'No se pudo consultar tu sesión. '}
                {estadoSesion === 'sin_sesion'
                  ? <Link href="/admin/login" className="underline">Iniciar sesión</Link>
                  : <button type="button" onClick={() => window.location.reload()} className="underline">Reintentar</button>}
              </p>
            )}
          </div>
          {sesion && (
            <button type="button" onClick={() => void cerrarSesion()} disabled={cerrando}
              className="rounded-md border border-red-200 px-3 py-2 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-50">
              {cerrando ? 'Cerrando sesión…' : 'Cerrar sesión'}
            </button>
          )}
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
        {enlaces.length > 0 && (
          <nav aria-label="Administración operativa" className="mt-3 flex flex-wrap gap-1.5">
            {enlaces.map(({ href, texto, activa }) => (
              <Link key={href} href={href} prefetch={false}
                aria-current={activa ? (ruta === href ? 'page' : 'location') : undefined}
                className={`rounded-md px-2.5 py-2 text-sm font-medium ${activa ? 'bg-primary text-white' : 'text-primary-dark hover:bg-primary/10'}`}>
                {texto}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}
