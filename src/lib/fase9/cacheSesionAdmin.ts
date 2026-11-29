import type { Capacidad, RolOperativo } from './roles.ts';

export interface SesionAdminPublica {
  actor_id: string;
  nombre?: string;
  rol: RolOperativo;
  capacidades: Capacidad[];
}

type FetchSesion = () => Promise<SesionAdminPublica | null>;

let solicitudSesion: Promise<SesionAdminPublica | null> | null = null;

export function obtenerSesionAdmin(fetchSesion: FetchSesion): Promise<SesionAdminPublica | null> {
  if (!solicitudSesion) {
    const solicitud = Promise.resolve().then(fetchSesion).then((sesion) => {
      if (!sesion && solicitudSesion === solicitud) solicitudSesion = null;
      return sesion;
    }, (error: unknown) => {
      if (solicitudSesion === solicitud) solicitudSesion = null;
      throw error;
    });
    solicitudSesion = solicitud;
  }
  return solicitudSesion;
}

export function invalidarSesionAdmin(): void {
  solicitudSesion = null;
}
