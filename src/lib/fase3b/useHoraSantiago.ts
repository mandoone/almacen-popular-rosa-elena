'use client';

import { useEffect, useState } from 'react';
import { fechaHoraSantiago } from './pedidosAnticipados';

export function useHoraSantiago(habilitada = true): string {
  const [ahora, setAhora] = useState('');
  useEffect(() => {
    if (!habilitada) return;
    const actualizar = () => setAhora(fechaHoraSantiago());
    actualizar();
    const reloj = window.setInterval(actualizar, 10_000);
    document.addEventListener('visibilitychange', actualizar);
    return () => {
      window.clearInterval(reloj);
      document.removeEventListener('visibilitychange', actualizar);
    };
  }, [habilitada]);
  return ahora;
}
