import { NotFoundException } from '@nestjs/common';
import { ListarBancosUseCase } from '@/modules/nomina/bancos/use-cases/listarBancos.useCase';

describe('ListarBancosUseCase', () => {
  const prisma = {
    bancos: { findMany: jest.fn(), findUnique: jest.fn() },
  };
  const caso = new ListarBancosUseCase(prisma as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('Debe listar los bancos en orden alfabético con su identificador y nombre', async () => {
    // Arrange: dos bancos disponibles.
    const bancos = [
      { id: 'banco-1', nombre: 'BCP' },
      { id: 'banco-2', nombre: 'Interbank' },
    ];
    prisma.bancos.findMany.mockResolvedValue(bancos);

    // Act: listar los bancos.
    const resultado = await caso.execute();

    // Assert: la consulta no expone columnas innecesarias.
    expect(resultado).toEqual(bancos);
    expect(prisma.bancos.findMany).toHaveBeenCalledWith({
      orderBy: { nombre: 'asc' },
      select: { id: true, nombre: true },
    });
  });

  it('Debe devolver el banco solicitado cuando existe', async () => {
    // Arrange: el identificador corresponde a un banco registrado.
    const banco = { id: 'banco-1', nombre: 'BCP', activo: true };
    prisma.bancos.findUnique.mockResolvedValue(banco);

    // Act: obtener el banco por identificador.
    const resultado = await caso.obtenerPorId('banco-1');

    // Assert: devuelve el registro completo y consulta por su id.
    expect(resultado).toEqual(banco);
    expect(prisma.bancos.findUnique).toHaveBeenCalledWith({
      where: { id: 'banco-1' },
    });
  });

  it('Debe responder 404 cuando el banco no existe', async () => {
    // Arrange: el identificador no existe en el catálogo.
    prisma.bancos.findUnique.mockResolvedValue(null);

    // Act: obtener el banco por identificador.
    const operacion = caso.obtenerPorId('banco-inexistente');

    // Assert: se informa recurso no encontrado.
    await expect(operacion).rejects.toBeInstanceOf(NotFoundException);
    await expect(operacion).rejects.toThrow('Registro no encontrado.');
  });

  it('Debe propagar el fallo de la base de datos al listar', async () => {
    // Arrange: la consulta del catálogo falla.
    prisma.bancos.findMany.mockRejectedValue(new Error('conexión perdida'));

    // Act: listar los bancos.
    const operacion = caso.execute();

    // Assert: el error original llega al filtro global.
    await expect(operacion).rejects.toThrow('conexión perdida');
  });
});
