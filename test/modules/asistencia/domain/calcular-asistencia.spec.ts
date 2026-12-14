import {
  calcularAsistencia,
  diasDeVinculo,
} from '@/modules/asistencia/domain/calcular-asistencia';
import {
  contexto,
  horario48,
  cambiarMarcas,
  dia,
  solicitud,
} from '../../../fixtures/motores.fixture';

describe('asistencia - Reglas aisladas del motor', () => {
  it('Debe validar que el mes completo tiene treinta días remunerables y ningún pendiente', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    // Act: calcular con las entradas preparadas.
    const r = calcularAsistencia(contexto());
    // Act: ejecutar la regla.
    const resultado1 = r.dias_vinculo;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(30);
    // Act: ejecutar la regla.
    const resultado2 = r.dias_trabajados;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(30);
    // Act: ejecutar la regla.
    const resultado3 = r.pendientes;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado3).toBe(0);
    // Act: ejecutar la regla.
    const resultado4 = r.completo;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado4).toBe(true);
  });

  it('Debe validar que el día 31 de ingreso representa un día, no cero', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    // Act: ejecutar la regla.
    const resultado1 = diasDeVinculo('2026-10-31', null, '2026-10');
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(1);
  });

  it('Debe validar que febrero completo conserva treinta y un vínculo parcial conserva sus días efectivos', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    // Act: ejecutar la regla.
    const resultado1 = diasDeVinculo('2026-01-01', null, '2026-02');
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(30);
    // Act: ejecutar la regla.
    const resultado2 = diasDeVinculo('2026-02-15', '2026-02-28', '2026-02');
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(14);
  });

  it('Debe acumular minutos nocturnos trabajados entre las 22:00 y las 06:00', () => {
    // Arrange: marcas de una jornada que ingresa al horario nocturno.
    const c = contexto();
    cambiarMarcas(c, [
      ['ENTRADA', '20:00'],
      ['SALIDA', '23:00'],
    ]);
    // Act: evaluar el día.
    const r = dia(c);
    // Assert: solo la hora posterior a las 22:00 es nocturna.
    expect(r.minutos_nocturnos).toBe(60);
  });

  it('Debe validar que una entrada sin salida es una incidencia pendiente', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, [['ENTRADA', '09:00']]);
    // Act: ejecutar la regla.
    const resultado1 = dia(c).estado;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe('MARCACION_INCOMPLETA');
    // Act: ejecutar la regla.
    const resultado2 = dia(c).falta;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(0);
  });

  it('Debe validar que una salida sin entrada tampoco se descuenta automáticamente como falta', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, [['SALIDA', '18:00']]);
    // Act: ejecutar la regla.
    const resultado1 = dia(c).estado;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe('MARCACION_INCOMPLETA');
    // Act: ejecutar la regla.
    const resultado2 = dia(c).falta;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(0);
  });

  it('Debe validar que la ausencia sin evidencia requiere verificación', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, []);
    // Act: ejecutar la regla.
    const resultado1 = dia(c).estado;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe('AUSENCIA_PENDIENTE');
    // Act: ejecutar la regla.
    const resultado2 = dia(c).falta;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(0);
  });

  it('Debe validar que RRHH puede confirmar la falta conservando las marcas originales', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, []);
    c.decisiones.push({
      fecha: '2026-09-01',
      tipo: 'AUSENCIA',
      datos: { resultado: 'FALTA_INJUSTIFICADA' },
      motivo: 'Ausencia verificada',
    });
    // Act: ejecutar la regla.
    const resultado1 = dia(c).falta;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(1);
    // Act: ejecutar la regla.
    const resultado2 = calcularAsistencia(c).dias_trabajados;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(29);
  });

  it('Debe validar que la tolerancia completa produce seis minutos a las 09:06', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, [
      ['ENTRADA', '09:06'],
      ['SALIDA', '18:00'],
    ]);
    // Act: ejecutar la regla.
    const resultado1 = dia(c).minutos_tardanza;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(6);
  });

  it('Debe validar que la política por exceso produce un minuto a las 09:06', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    c.jornadas[0].politica_tolerancia = 'EXCESO';
    cambiarMarcas(c, [
      ['ENTRADA', '09:06'],
      ['SALIDA', '18:00'],
    ]);
    // Act: ejecutar la regla.
    const resultado1 = dia(c).minutos_tardanza;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(1);
  });

  it('Debe validar que un permiso por horas no borra el sobretiempo del resto del día', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, [
      ['ENTRADA', '10:00'],
      ['SALIDA', '19:00'],
    ]);
    c.solicitudes.push(solicitud('CON_GOCE'));
    // Act: ejecutar la regla.
    const resultado1 = dia(c).minutos_tardanza;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(0);
    // Act: ejecutar la regla.
    const resultado2 = dia(c).minutos_extra_observados;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(60);
  });

  it('Debe validar que un permiso parcial sin goce solo descuenta el intervalo autorizado', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, [
      ['ENTRADA', '10:00'],
      ['SALIDA', '18:00'],
    ]);
    c.solicitudes.push(solicitud('SIN_GOCE'));
    // Act: ejecutar la regla.
    const resultado1 = dia(c).minutos_tardanza;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(0);
    // Act: ejecutar la regla.
    const resultado2 = dia(c).minutos_sin_goce;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(60);
  });

  it('Debe validar que un permiso sin goce que coincide con trabajo exige revisión', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    c.solicitudes.push(solicitud('SIN_GOCE'));
    // Act: ejecutar la regla.
    const alertas = dia(c).alertas;
    // Assert: comprobar el resultado esperado del escenario.
    expect(alertas).toContain('PERMISO_SIN_GOCE_COINCIDE_CON_TRABAJO');
  });

  it('Debe validar que el día entero sin goce no vuelve a descontarse como minutos', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, []);
    c.solicitudes.push(solicitud('SIN_GOCE', null, null));
    // Act: ejecutar la regla.
    const resultado1 = dia(c).sin_goce;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(1);
    // Act: ejecutar la regla.
    const resultado2 = dia(c).minutos_sin_goce;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(0);
  });

  it('Debe validar que las solicitudes pendientes bloquean la aprobación', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    c.solicitudes.push({ ...solicitud('CON_GOCE'), estado: 'EN_REVISION' });
    // Act: ejecutar la regla.
    const alertas = dia(c).alertas;
    // Assert: comprobar el resultado esperado del escenario.
    expect(alertas).toContain('SOLICITUD_PENDIENTE_DE_RESOLUCION');
  });

  it('Debe validar que una licencia subsidiada requiere su liquidación específica', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    c.solicitudes.push({
      ...solicitud('SUBSIDIO'),
      tipo: 'LICENCIA_MEDICA',
    });
    // Act: ejecutar la regla.
    const alertas = dia(c).alertas;
    // Assert: comprobar el resultado esperado del escenario.
    expect(alertas).toContain('SUBSIDIO_REQUIERE_LIQUIDACION_ESPECIFICA');
  });

  it('Debe validar que las cuatro marcas permiten identificar retorno tardío del refrigerio', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, [
      ['ENTRADA', '09:00'],
      ['SALIDA_ALMUERZO', '13:00'],
      ['ENTRADA_ALMUERZO', '14:07'],
      ['SALIDA', '18:00'],
    ]);
    // Act: ejecutar la regla.
    const resultado1 = dia(c).minutos_tardanza;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(7);
    // Act: ejecutar la regla.
    const resultado2 = dia(c).minutos_salida_anticipada;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(0);
  });

  it('Debe validar que la salida anticipada conserva sus minutos exactos', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, [
      ['ENTRADA', '09:00'],
      ['SALIDA', '17:50'],
    ]);
    // Act: ejecutar la regla.
    const resultado1 = dia(c).minutos_salida_anticipada;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(10);
  });

  it('Debe validar que catorce minutos de sobretiempo observado no desaparecen', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, [
      ['ENTRADA', '09:00'],
      ['SALIDA', '18:14'],
    ]);
    c.decisiones.push({
      fecha: '2026-09-01',
      tipo: 'SOBRETIEMPO',
      datos: { reconocer: true },
      motivo: 'Trabajo adicional verificado',
    });
    // Act: ejecutar la regla.
    const resultado1 = dia(c).minutos_extra_25;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(14);
  });

  it('Debe validar que el sobretiempo anterior al ingreso también se observa', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, [
      ['ENTRADA', '08:40'],
      ['SALIDA', '18:00'],
    ]);
    // Act: ejecutar la regla.
    const resultado1 = dia(c).minutos_extra_observados;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(20);
  });

  it('Debe validar que las dos primeras horas adicionales se separan por día', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, [
      ['ENTRADA', '09:00'],
      ['SALIDA', '20:10'],
    ]);
    c.decisiones.push({
      fecha: '2026-09-01',
      tipo: 'SOBRETIEMPO',
      datos: { reconocer: true },
      motivo: 'Trabajo adicional verificado',
    });
    // Act: ejecutar la regla.
    const resultado1 = dia(c).minutos_extra_25;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(120);
    // Act: ejecutar la regla.
    const resultado2 = dia(c).minutos_extra_35;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(10);
  });

  it('Debe validar que una jornada no terminada no genera falta', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    c.ahora = '2026-09-01T15:00:00Z';
    cambiarMarcas(c, []);
    // Act: ejecutar la regla.
    const resultado1 = dia(c).estado;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe('NO_EVALUADO');
    // Act: ejecutar la regla.
    const resultado2 = calcularAsistencia(c).completo;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(false);
  });

  it('Debe validar que una modalidad remota se conserva en el detalle', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    // Act: ejecutar la regla.
    const resultado1 = dia(contexto()).modalidad;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe('REMOTO');
  });

  it('Debe validar que el día médico veintiuno no se paga automáticamente como licencia ordinaria', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    cambiarMarcas(c, []);
    c.solicitudes.push({
      ...solicitud('CON_GOCE', null, null),
      tipo: 'LICENCIA_MEDICA',
    });
    c.solicitudes.push({
      ...solicitud('CON_GOCE', null, null),
      id: 'medica-anterior',
      tipo: 'LICENCIA_MEDICA',
      fecha_inicio: '2026-08-11',
      fecha_fin: '2026-08-30',
    });
    // Act: ejecutar la regla.
    const alertas = dia(c).alertas;
    // Assert: comprobar el resultado esperado del escenario.
    expect(alertas).toContain('LIMITE_ANUAL_DE_VEINTE_DIAS_MEDICOS_SUPERADO');
  });

  it('Debe validar que un sábado laborable se evalúa con las mismas reglas que el resto de días', () => {
    // Arrange: preparar únicamente los datos del escenario; los motores son funciones puras.
    const c = contexto();
    c.jornadas[0].horario = horario48();
    c.jornadas[0].minutos_semana = 2880;
    for (const [tipo, hora] of [
      ['ENTRADA', '09:00'],
      ['SALIDA', '18:00'],
    ])
      c.marcaciones.push({
        id: tipo,
        tipo_marcacion: tipo,
        fecha_hora: `2026-09-05T${hora}:00-05:00`,
        metodo: 'MANUAL',
      });
    // Act: calcular con las entradas preparadas.
    const sabado = calcularAsistencia(c).detalle.find(
      (d) => d.fecha === '2026-09-05'
    );
    // Act: ejecutar la regla.
    const resultado1 = sabado.minutos_programados;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado1).toBe(480);
    // Act: ejecutar la regla.
    const resultado2 = sabado.minutos_trabajados;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado2).toBe(480);
    // Act: ejecutar la regla.
    const resultado3 = sabado.alertas.length;
    // Assert: comprobar el resultado esperado del escenario.
    expect(resultado3).toBe(0);
  });
});
