/** Solo para lectura en pantalla. Las ediciones y los contratos conservan el texto de origen. */
const TILDES_HISTORICAS: Record<string, string> = {
  'Ã¡': 'á', 'Ã©': 'é', 'Ã­': 'í', 'Ã³': 'ó', 'Ãº': 'ú', 'Ã±': 'ñ', 'Ã¼': 'ü',
  'Ã‰': 'É', 'Ã“': 'Ó', 'Ã‘': 'Ñ',
};

export function textoOperativoVisible(texto: string): string {
  return texto.replace(/Ã[¡©­³º±¼‰“‘]/gu, (fragmento) => TILDES_HISTORICAS[fragmento]);
}

export type FiltroRegistros = 'comerciales' | 'pruebas' | 'todos';

export function esRegistroDePrueba(id: string): boolean {
  return /^(?:FAM|PROD)-(?:QA|TEST)-/i.test(id);
}

export function coincideFiltroRegistros(id: string, filtro: FiltroRegistros): boolean {
  return filtro === 'todos' || esRegistroDePrueba(id) === (filtro === 'pruebas');
}

export function estadoLecturaLista(cargando: boolean, fallo: boolean, cantidad: number) {
  if (cargando) return 'cargando';
  if (fallo) return 'error';
  return cantidad > 0 ? 'lista' : 'vacia';
}

export const ETIQUETA_POLITICA_MARCA = {
  VARIABLE: 'Marca variable (Económico)',
  EXPLICITA: 'Marca visible',
  NO_APLICA: 'Sin marca pública',
} as const;

function montoGuardado(valor: unknown): number | '' {
  if (typeof valor !== 'number' && (typeof valor !== 'string' || !valor.trim())) return '';
  const numero = Number(valor);
  return Number.isSafeInteger(numero) && numero >= 0 ? numero : '';
}

export function valoresCajaCompra(ultimo: Record<string, unknown> | null) {
  const presupuestoConfirmado = montoGuardado(ultimo?.presupuesto_confirmado);
  return {
    saldo: montoGuardado(ultimo?.saldo_cuenta),
    efectivo: montoGuardado(ultimo?.efectivo_disponible),
    presupuesto: presupuestoConfirmado === '' ? montoGuardado(ultimo?.presupuesto_calculado) : presupuestoConfirmado,
    soloCalculado: presupuestoConfirmado === '' && montoGuardado(ultimo?.presupuesto_calculado) !== '',
  };
}
