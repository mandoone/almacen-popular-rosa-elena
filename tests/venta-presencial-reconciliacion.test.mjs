import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { crearEscenarioCompra, objetos } from './helpers/compra-identidad-escenario.mjs';
import { enviarIntentoVentaPresencial, prepararIntentoVentaPresencial, RespuestaVentaRechazada } from '../src/lib/fase5/intentoVentaPresencial.ts';
import { validarSolicitudVentaPresencial } from '../src/lib/fase5/ventaPresencial.ts';
import { admiteVentaPresencial } from '../src/lib/fase3b/aperturas.ts';

const actor = 'qa-venta-local';
const sku = 'PROD-QA-CLORO-A';
const solicitud = {
  apertura_id: 'APE-20260924',
  fecha_hora: '2026-09-24T19:59',
  forma_pago: 'efectivo',
  observaciones: 'Fixture local',
  lineas: [{ producto_id: sku, cantidad: 1 }],
};

async function escenarioVenta() {
  const c = await crearEscenarioCompra();
  const gas = c.contexto;
  const Hoja = c.productos.constructor;
  for (const nombre of ['VENTAS', 'DETALLE_VENTAS']) {
    c.hojas[nombre] = new Hoja(nombre, [...gas.COLUMNAS_VENTA_PRESENCIAL[nombre]], [], c.control);
  }
  const aperturas = c.hojas.APERTURAS;
  aperturas.filas[0][aperturas.headers.indexOf('modo_presencial_estado')] = 'activo';
  const formatear = gas.Utilities.formatDate;
  let ahora = solicitud.fecha_hora;
  gas.Utilities.formatDate = (fecha, zona, formato) =>
    formato === "yyyy-MM-dd'T'HH:mm" ? ahora : formatear(fecha, zona, formato);
  const apertura = objetos(aperturas)[0];
  const fuente = await readFile(new URL('../src/app/api/admin/ventas/route.ts', import.meta.url), 'utf8');
  class AppsScriptError extends Error {
    constructor(mensaje, status) {
      super(mensaje);
      this.status = status;
    }
  }
  const imports = {
    'next/server': { NextResponse: { json: (data, opciones) => Response.json(data, opciones) } },
    '@/lib/fase5/ventaPresencial': { validarSolicitudVentaPresencial },
    '@/lib/session': { actorIdFromRequest: () => actor },
    '@/lib/appsScriptPedidos': {
      AppsScriptError,
      crearVentaPresencial(entrada, idempotency_key) {
        try { return gas.crearVentaPresencial_({ ...entrada, idempotency_key }); }
        catch (error) { throw new AppsScriptError(error.message, error.status || error.codigo || 500); }
      },
    },
  };
  const ruta = {};
  vm.runInNewContext(ts.transpileModule(fuente, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, { Error, exports: ruta, require: (nombre) => imports[nombre] ?? assert.fail(nombre) });
  const post = (url, init) => ruta.POST(new Request(new URL(url, 'http://localhost'), init));
  function estado() {
    return structuredClone({
      stock: objetos(c.productos).find(p => p.id_producto === sku).stock_actual,
      ventas: c.hojas.VENTAS.filas,
      detalles: c.hojas.DETALLE_VENTAS.filas,
      movimientos: c.hojas.MOVIMIENTOS_STOCK.filas,
    });
  }
  return { apertura, post, estado, vencer: () => { ahora = '2026-09-24T20:01'; } };
}

test('respuesta perdida tras guardar: recupera la venta después del cierre con idéntico cuerpo y un solo efecto', async () => {
  const c = await escenarioVenta();
  const intento = prepararIntentoVentaPresencial(actor, solicitud, 'ven_qa_respuesta_perdida');
  assert.equal(admiteVentaPresencial(c.apertura, solicitud.fecha_hora), true);
  let reciboOriginal;
  await assert.rejects(enviarIntentoVentaPresencial(intento, actor, async (url, init) => {
    const respuesta = await c.post(url, init);
    assert.equal(respuesta.status, 201);
    reciboOriginal = (await respuesta.json()).data;
    return new Response(null, { status: 502 });
  }), /no permite confirmar/);
  const aplicado = c.estado();
  assert.deepEqual([aplicado.stock, aplicado.ventas.length, aplicado.detalles.length, aplicado.movimientos.length], [3, 1, 1, 1]);

  c.vencer();
  assert.equal(admiteVentaPresencial(c.apertura, '2026-09-24T20:01'), false);
  const recuperada = await enviarIntentoVentaPresencial(intento, actor, (url, init) => {
    assert.equal(init.body, intento.cuerpo);
    assert.equal(JSON.parse(init.body).idempotency_key, 'ven_qa_respuesta_perdida');
    return c.post(url, init);
  });
  assert.deepEqual(recuperada, reciboOriginal);

  const rechazada = (error) => error instanceof RespuestaVentaRechazada && error.estado === 409;
  const cambiada = prepararIntentoVentaPresencial(actor, { ...solicitud, forma_pago: 'transferencia' }, 'ven_qa_respuesta_perdida');
  await assert.rejects(enviarIntentoVentaPresencial(cambiada, actor, c.post), rechazada);
  const nueva = prepararIntentoVentaPresencial(actor, solicitud, 'ven_qa_es_nueva');
  await assert.rejects(enviarIntentoVentaPresencial(nueva, actor, c.post), rechazada);
  assert.deepEqual(c.estado(), aplicado);
});

test('intento que nunca llegó: su misma clave no crea una venta después de vencer', async () => {
  const c = await escenarioVenta();
  const intento = prepararIntentoVentaPresencial(actor, solicitud, 'ven_qa_no_entregada');
  const anterior = c.estado();
  await assert.rejects(enviarIntentoVentaPresencial(intento, actor, async () => {
    throw new TypeError('Red interrumpida');
  }), /Red interrumpida/);
  c.vencer();
  await assert.rejects(enviarIntentoVentaPresencial(intento, actor, c.post),
    (error) => error instanceof RespuestaVentaRechazada && error.estado === 409 &&
      /horario presencial/.test(error.message));
  assert.deepEqual(c.estado(), anterior);
});

test('una sesión de otro actor no puede reenviar el intento desde el panel', async () => {
  const intento = prepararIntentoVentaPresencial(actor, solicitud, 'ven_qa_otro_actor');
  await assert.rejects(enviarIntentoVentaPresencial(intento, 'otro-actor',
    () => assert.fail('No debe enviar una solicitud')), /sesión de la persona/);
});
