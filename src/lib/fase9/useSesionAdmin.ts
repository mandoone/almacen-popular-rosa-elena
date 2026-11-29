'use client';

import { useCallback, useEffect, useState } from 'react';
import { obtenerSesionAdmin, type SesionAdminPublica } from './cacheSesionAdmin';
import type { Capacidad } from './roles';

function cargarSesion(): Promise<SesionAdminPublica | null> {
  return obtenerSesionAdmin(() =>
    fetch('/api/admin/auth/me', { cache: 'no-store' })
      .then(async (respuesta) => {
        if (respuesta.status === 401) return null;
        if (!respuesta.ok) throw new Error('No se pudo consultar la sesión.');
        const json = await respuesta.json();
        if (!json?.ok || !json.data) throw new Error('Respuesta de sesión inválida.');
        return json.data as SesionAdminPublica;
      })
  );
}

export function useSesionAdmin(habilitada = true) {
  const [sesion, setSesion] = useState<SesionAdminPublica | null>(null);
  const [estadoSesion, setEstadoSesion] = useState<'cargando' | 'lista' | 'sin_sesion' | 'error'>('cargando');

  useEffect(() => {
    if (!habilitada) {
      setSesion(null);
      return;
    }
    let vigente = true;
    setEstadoSesion('cargando');
    cargarSesion().then((actual) => {
      if (!vigente) return;
      setSesion(actual);
      setEstadoSesion(actual ? 'lista' : 'sin_sesion');
    }, () => {
      if (!vigente) return;
      setSesion(null);
      setEstadoSesion('error');
    });
    return () => { vigente = false; };
  }, [habilitada]);

  const tiene = useCallback(
    (capacidad: Capacidad) => sesion?.capacidades.includes(capacidad) ?? false,
    [sesion]
  );
  return { sesion, tiene, estadoSesion };
}
