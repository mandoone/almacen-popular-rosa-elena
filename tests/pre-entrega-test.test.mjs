import test from 'node:test';
import assert from 'node:assert/strict';
import { capacidadParaRuta } from '../src/lib/fase9/autorizacion.ts';
import { enlacesAdmin } from '../src/lib/fase9/navegacionAdmin.ts';
import { CAPACIDADES_POR_ROL } from '../src/lib/fase9/roles.ts';
import { invalidarSesionAdmin, obtenerSesionAdmin } from '../src/lib/fase9/cacheSesionAdmin.ts';
import { admiteVentaPresencial, vigenciaApertura } from '../src/lib/fase3b/aperturas.ts';
import { puedePedirEnApertura, seleccionarAperturaActivaParaPedidos } from '../src/lib/fase3b/pedidosAnticipados.ts';
import { coincideFiltroRegistros, estadoLecturaLista, textoOperativoVisible, valoresCajaCompra } from '../src/lib/fase9/lecturaOperativa.ts';

const apertura = {
  apertura_id: 'APE-20260919',
  fecha_apertura: '2026-09-19',
  hora_inicio: '11:00',
  hora_termino: '15:00',
  cierre_pedidos_anticipados: '2026-09-17T23:59',
  estado_apertura: 'activa',
  pedidos_anticipados_estado: 'activo',
  modo_presencial_estado: 'activo',
};

test('navegación usa las capacidades de cada rol y señala una sola sección activa', () => {
  for (const capacidades of Object.values(CAPACIDADES_POR_ROL)) {
    const enlaces = enlacesAdmin(capacidades, true, '/admin/familias/simulador');
    assert.ok(enlaces.every(({ href }) => capacidades.includes(capacidadParaRuta(href))));
    assert.deepEqual(enlaces.filter(e => e.activa).map(e => e.href),
      capacidades.includes('productos:gestionar') ? ['/admin/familias'] : []);
  }
  const ventas = enlacesAdmin(CAPACIDADES_POR_ROL.venta, true, '/admin');
  assert.deepEqual(ventas.map(e => e.href), ['/admin', '/admin/vendedor', '/admin/productos']);
  assert.deepEqual(ventas.filter(e => e.activa).map(e => e.href), ['/admin']);
});

test('Aperturas es visible para Operación y el permiso de escritura sigue siendo Administración', () => {
  const capacidades = CAPACIDADES_POR_ROL.operacion;
  assert.ok(enlacesAdmin(capacidades, true, '/admin/aperturas').some(e => e.href === '/admin/aperturas' && e.activa));
  assert.ok(capacidades.includes(capacidadParaRuta('/api/admin/aperturas', 'GET')));
  assert.ok(!capacidades.includes(capacidadParaRuta('/api/admin/aperturas', 'POST')));
  assert.ok(!capacidades.includes(capacidadParaRuta('/api/admin/aperturas/APE-20260919', 'PATCH')));
  assert.equal(capacidadParaRuta('/admin/aperturas', 'HEAD'), 'aperturas:ver');
  assert.equal(capacidadParaRuta('/admin/aperturas', 'POST'), 'configuracion:gestionar');
  assert.equal(capacidadParaRuta('/admin/aperturas/otra-ruta', 'GET'), 'configuracion:gestionar');
  assert.equal(capacidadParaRuta('/api/admin/aperturas/APE-20260919/estado', 'POST'), 'configuracion:gestionar');
  assert.equal(capacidadParaRuta('/api/admin/aperturas/APE-20260919/productos', 'GET'), 'productos:gestionar');
  assert.equal(capacidadParaRuta('/api/admin/aperturas/APE-20260919/productos', 'PATCH'), 'productos:gestionar');
  assert.ok(!enlacesAdmin(CAPACIDADES_POR_ROL.administracion, false, '/admin').some(e => e.href === '/admin/aperturas'));
});

test('la lectura de sesión se comparte y se puede reintentar tras error o 401', async () => {
  invalidarSesionAdmin();
  let lecturas = 0;
  const error = () => { lecturas += 1; return Promise.reject(new Error('lectura fallida')); };
  const primera = obtenerSesionAdmin(error);
  assert.equal(obtenerSesionAdmin(error), primera);
  await assert.rejects(primera, /lectura fallida/);
  assert.equal(lecturas, 1);
  assert.equal(await obtenerSesionAdmin(async () => null), null);
  const valida = { actor_id: 'qa', rol: 'operacion', capacidades: [] };
  assert.deepEqual(await obtenerSesionAdmin(async () => valida), valida);
  invalidarSesionAdmin();
});

test('una apertura guardada activa pero vencida queda fuera de ambos canales', () => {
  const ahora = '2026-11-28T12:00';
  assert.equal(vigenciaApertura(apertura, ahora), 'vencida');
  assert.equal(admiteVentaPresencial(apertura, ahora), false);
  assert.equal(seleccionarAperturaActivaParaPedidos([apertura], ahora).tipo, 'no_disponible');
  assert.equal(seleccionarAperturaActivaParaPedidos([
    { ...apertura, cierre_pedidos_anticipados: '2026-12-01T23:59' },
  ], ahora).tipo, 'no_disponible');
  assert.equal(apertura.estado_apertura, 'activa');
});

test('cada canal mantiene sus horarios y los límites inclusivos', () => {
  assert.equal(admiteVentaPresencial(apertura, '2026-09-19T10:59'), false);
  assert.equal(admiteVentaPresencial(apertura, '2026-09-19T11:00'), true);
  assert.equal(admiteVentaPresencial(apertura, '2026-09-19T15:00'), true);
  assert.equal(admiteVentaPresencial(apertura, '2026-09-19T15:01'), false);
  assert.equal(admiteVentaPresencial({ ...apertura, modo_presencial_estado: 'pausado' }, '2026-09-19T13:00'), false);
  const resultado = seleccionarAperturaActivaParaPedidos([apertura], apertura.cierre_pedidos_anticipados);
  assert.equal(resultado.tipo, 'disponible');
  assert.equal(puedePedirEnApertura(resultado.apertura, '2026-09-18T00:00'), false);
  assert.equal(seleccionarAperturaActivaParaPedidos([
    { ...apertura, estado_apertura: 'programada' },
  ], '2026-09-17T12:00').tipo, 'no_disponible');
});

test('horario inválido, fecha inexistente o conflicto no habilitan una apertura', () => {
  assert.equal(vigenciaApertura({ ...apertura, hora_termino: '09:00' }, '2026-09-19T12:00'), 'horario_invalido');
  assert.equal(vigenciaApertura({ ...apertura, fecha_apertura: '2026-09-31' }, '2026-09-19T12:00'), 'horario_invalido');
  assert.equal(seleccionarAperturaActivaParaPedidos([apertura, apertura], '2026-09-17T12:00').tipo, 'conflicto');
});

test('carga, falla, lectura vacía y lista con datos son estados excluyentes', () => {
  assert.equal(estadoLecturaLista(true, false, 0), 'cargando');
  assert.equal(estadoLecturaLista(false, true, 0), 'error');
  assert.equal(estadoLecturaLista(false, true, 10), 'error');
  assert.equal(estadoLecturaLista(false, false, 0), 'vacia');
  assert.equal(estadoLecturaLista(false, false, 10), 'lista');
});

test('filtro QA y saneamiento de pantalla conservan los registros originales', () => {
  assert.equal(coincideFiltroRegistros('FAM-QA-C5-ECO', 'comerciales'), false);
  assert.equal(coincideFiltroRegistros('FAM-QA-C5-ECO', 'pruebas'), true);
  assert.equal(coincideFiltroRegistros('FAM-CLORO-1L-ECO', 'comerciales'), true);
  assert.equal(coincideFiltroRegistros('FAM-TEST-VISUAL', 'todos'), true);
  assert.equal(textoOperativoVisible('Cloro QA EconÃ³mico'), 'Cloro QA Económico');
  assert.equal(textoOperativoVisible('Fixture sintÃ©tico'), 'Fixture sintético');
  assert.equal(textoOperativoVisible('Árbol Cañón'), 'Árbol Cañón');
});

test('caja para compra toma los tres importes de un solo registro y conserva un cero confirmado', () => {
  assert.deepEqual(valoresCajaCompra({ saldo_cuenta: 10000, efectivo_disponible: 5000,
    presupuesto_confirmado: 4000, presupuesto_calculado: 13250 }),
  { saldo: 10000, efectivo: 5000, presupuesto: 4000, soloCalculado: false });
  assert.deepEqual(valoresCajaCompra(null), { saldo: '', efectivo: '', presupuesto: '', soloCalculado: false });
  assert.equal(valoresCajaCompra({ presupuesto_confirmado: 0, presupuesto_calculado: 13000 }).presupuesto, 0);
  assert.equal(valoresCajaCompra({ presupuesto_confirmado: '', presupuesto_calculado: 13000 }).soloCalculado, true);
});
