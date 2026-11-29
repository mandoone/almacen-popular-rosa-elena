import type { FormaPagoVentaPresencial, LineaVentaPresencialInput } from './ventaPresencial.ts';

interface SolicitudVenta {
  apertura_id: string;
  fecha_hora: string;
  forma_pago: FormaPagoVentaPresencial;
  observaciones: string;
  lineas: readonly LineaVentaPresencialInput[];
}

export interface IntentoVentaPresencial {
  readonly actor: string;
  readonly cuerpo: string;
}

export function prepararIntentoVentaPresencial(
  actor: string,
  solicitud: SolicitudVenta,
  clave = `ven_${crypto.randomUUID().replace(/-/g, '')}`,
): IntentoVentaPresencial {
  return { actor, cuerpo: JSON.stringify({ ...solicitud, idempotency_key: clave }) };
}

export class RespuestaVentaRechazada extends Error {
  readonly estado: number;

  constructor(mensaje: string, estado: number) {
    super(mensaje);
    this.estado = estado;
  }
}

export async function enviarIntentoVentaPresencial<T>(
  intento: IntentoVentaPresencial,
  actorActual: string,
  solicitar: typeof fetch = fetch,
): Promise<T> {
  if (!actorActual || intento.actor !== actorActual) {
    throw new Error('Recupera la sesión de la persona que inició esta venta.');
  }
  const respuesta = await solicitar('/api/admin/ventas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: intento.cuerpo,
  });
  const json = await respuesta.json().catch(() => null);
  if (respuesta.ok && json?.ok === true && json.data?.venta?.venta_id) return json.data as T;

  if ([400, 401, 403, 404, 409, 422].includes(respuesta.status) &&
      json?.ok === false && typeof json.error === 'string') {
    throw new RespuestaVentaRechazada(json.error, respuesta.status);
  }
  throw new Error('La respuesta no permite confirmar si se registró la venta.');
}
