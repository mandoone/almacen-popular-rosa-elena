import { capacidadParaRuta, rutaEsODescendiente } from './autorizacion.ts';
import type { Capacidad } from './roles.ts';

const ENLACES = [
  ['/admin', 'Pedidos'],
  ['/admin/vendedor', 'Vendedor'],
  ['/admin/aperturas', 'Aperturas', 'test'],
  ['/admin/productos', 'Productos y stock'],
  ['/admin/inventario', 'Inventario físico', 'test'],
  ['/admin/compras', 'Compras'],
  ['/admin/abastecimiento', 'Abastecimiento'],
  ['/admin/gastos', 'Gastos'],
  ['/admin/caja', 'Caja y arqueo'],
  ['/admin/historiales', 'Historiales y reportes'],
  ['/admin/configuracion-inicial', 'Configuración inicial', 'test'],
  ['/admin/familias', 'Familias y SKU', 'test'],
] as const;

export function enlacesAdmin(capacidades: readonly Capacidad[], esTest: boolean, ruta: string) {
  return ENLACES.filter(([href, , alcance]) => {
    const capacidad = capacidadParaRuta(href);
    return (!alcance || esTest) && capacidad !== null && capacidades.includes(capacidad);
  }).map(([href, texto]) => ({
    href,
    texto,
    activa: href === '/admin' ? ruta === href : rutaEsODescendiente(ruta, href),
  }));
}
