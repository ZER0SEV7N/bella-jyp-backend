//test/modules/RRHH/organizacion/empleados/validacionesEmpleado.spec.ts
import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  encontrarIdentidad,
  validarEntidadesEmpleado,
} from '@/modules/RRHH/organizacion/use-cases/empleado/helper/validacionesEmpleado';

/**
 * Pruebas de `encontrarIdentidad`: valida el formato del DNI antes de llamar a RENIEC y conserva
 * los errores HTTP del adaptador (404 del proveedor y 503 por configuración) en lugar de
 * convertirlos en un 400 genérico (EMP-F9).
 */
describe('encontrarIdentidad - Validación de DNI antes de RENIEC', () => {
  const adapter = { consultarDni: jest.fn() };

  // FIRST: cada prueba parte de mocks limpios.
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('Debe consultar RENIEC con un DNI de 8 dígitos cuando faltan nombre y apellido', async () => {
    // Arrange: el proveedor devuelve los nombres del ciudadano.
    adapter.consultarDni.mockResolvedValue({
      nombre: 'Ana',
      apellido_paterno: 'Quispe',
      apellido_materno: 'Rojas',
    });

    // Act: resolver la identidad de un DNI válido.
    const resultado = await encontrarIdentidad(adapter as never, '70112233');

    // Assert: se consulta una sola vez y se combinan los apellidos.
    expect(adapter.consultarDni).toHaveBeenCalledWith('70112233');
    expect(resultado).toEqual({ nombre: 'Ana', apellido: 'Quispe Rojas' });
  });

  it('Debe ignorar un documento de 8 caracteres que no sea numérico y no llamar a RENIEC', async () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Act: un documento como `../a?b=c` tiene 8 caracteres pero no es un DNI.
    const resultado = await encontrarIdentidad(adapter as never, '../a?b=c');

    // Assert: no llega al proveedor y se respeta lo enviado (sin datos).
    expect(adapter.consultarDni).not.toHaveBeenCalled();
    expect(resultado).toEqual({ nombre: null, apellido: null });
  });

  it('Debe propagar el 404 del adaptador en lugar de convertirlo en 400', async () => {
    // Arrange: el DNI no existe en RENIEC.
    adapter.consultarDni.mockRejectedValue(
      new NotFoundException(
        'RENIEC no tiene información para el DNI consultado.'
      )
    );

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      encontrarIdentidad(adapter as never, '00000000')
    ).rejects.toThrow(NotFoundException);
  });

  it('Debe propagar el 503 del adaptador cuando falta RENIEC_API_URL', async () => {
    // Arrange: la configuración del proveedor está incompleta.
    adapter.consultarDni.mockRejectedValue(
      new ServiceUnavailableException('Falta RENIEC_API_URL.')
    );

    // Act: ejecutar la operación del componente.
    // Assert: comprobar el resultado y las interacciones.
    await expect(
      encontrarIdentidad(adapter as never, '70112233')
    ).rejects.toThrow(ServiceUnavailableException);
  });
});

describe('validarEntidadesEmpleado - validación cruzada cargo-área (EMP-F6)', () => {
  const prisma = {
    area: { findUnique: jest.fn() },
    cargo: { findUnique: jest.fn(), findFirst: jest.fn() },
    jornada: { findUnique: jest.fn() },
    tipo_documento: { findUnique: jest.fn() },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.area.findUnique.mockResolvedValue({ id: 'area-2', activo: true });
    prisma.cargo.findUnique.mockResolvedValue({ id: 'cargo-2', activo: true });
    prisma.cargo.findFirst.mockResolvedValue({
      id: 'cargo-2',
      id_area: 'area-2',
    });
  });

  it('Debe completar el cargo actual al editar solo area_id', async () => {
    // Arrange: el payload solo trae el área nueva.
    // Act
    await validarEntidadesEmpleado(
      prisma as never,
      { area_id: 'area-2' },
      { area_id: 'area-1', cargo_id: 'cargo-1', jornada_id: null }
    );

    // Assert
    expect(prisma.cargo.findFirst).toHaveBeenCalledWith({
      where: { id: 'cargo-1', id_area: 'area-2', deleted_at: null },
    });
  });

  it('Debe completar el área actual al editar solo cargo_id', async () => {
    // Arrange: el payload solo trae el cargo nuevo.
    // Act
    await validarEntidadesEmpleado(
      prisma as never,
      { cargo_id: 'cargo-2' },
      { area_id: 'area-1', cargo_id: 'cargo-1', jornada_id: null }
    );

    // Assert: primero verifica que el cargo nuevo esté activo y luego su área.
    expect(prisma.cargo.findUnique).toHaveBeenCalledWith({
      where: { id: 'cargo-2', deleted_at: null },
      select: { id: true, activo: true },
    });
    expect(prisma.cargo.findFirst).toHaveBeenCalledWith({
      where: { id: 'cargo-2', id_area: 'area-1', deleted_at: null },
    });
  });

  it('Debe rechazar si el cargo efectivo no pertenece al área efectiva', async () => {
    // Arrange: el cargo nuevo es de otra área.
    prisma.cargo.findFirst.mockResolvedValue(null);

    // Act
    const operacion = validarEntidadesEmpleado(
      prisma as never,
      { cargo_id: 'cargo-2' },
      { area_id: 'area-1', cargo_id: 'cargo-1', jornada_id: null }
    );

    // Assert
    await expect(operacion).rejects.toThrow(BadRequestException);
  });

  it('Debe omitir la consulta cruzada si la edición no envía área ni cargo', async () => {
    // Arrange y Act
    await validarEntidadesEmpleado(
      prisma as never,
      { nombre: 'Solo nombre' },
      { area_id: 'area-1', cargo_id: 'cargo-1', jornada_id: null }
    );

    // Assert
    expect(prisma.cargo.findFirst).not.toHaveBeenCalled();
  });
});
