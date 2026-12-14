import { NotFoundException } from '@nestjs/common';
import { BoletasPropiasUseCase } from '@/modules/nomina/planillas/use-case/boletasPropias.useCase';

describe('BoletasPropiasUseCase', () => {
  const prisma = {
    historial_planillas: { findMany: jest.fn(), findFirst: jest.fn() },
  };
  const descargar = { execute: jest.fn() };
  const caso = new BoletasPropiasUseCase(prisma as never, descargar as never);
  const usuarioId = 'usuario-1';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('Debe listar solo las boletas congeladas o declaradas del usuario', async () => {
    // Arrange: el usuario tiene dos boletas disponibles.
    const boletas = [
      { id: 'boleta-2', periodo: '2026-10', estado: 'DECLARADO' },
      { id: 'boleta-1', periodo: '2026-09', estado: 'CONGELADO' },
    ];
    prisma.historial_planillas.findMany.mockResolvedValue(boletas);

    // Act: listar las boletas propias.
    const resultado = await caso.listar(usuarioId);

    // Assert: filtra por estado y pertenencia, y ordena por periodo descendente.
    expect(resultado).toEqual(boletas);
    expect(prisma.historial_planillas.findMany).toHaveBeenCalledWith({
      where: {
        deleted_at: null,
        estado: { in: ['CONGELADO', 'DECLARADO'] },
        empleados: { usuarios: { id: usuarioId } },
      },
      select: {
        id: true,
        periodo: true,
        neto_a_pagar: true,
        estado: true,
      },
      orderBy: { periodo: 'desc' },
      take: 120,
    });
  });

  it('Debe delegar la descarga cuando la boleta pertenece al usuario', async () => {
    // Arrange: la boleta existe y pertenece al solicitante.
    prisma.historial_planillas.findFirst.mockResolvedValue({ id: 'boleta-1' });
    const archivo = { stream: 'pdf', nombre: 'boleta-2026-09.pdf' };
    descargar.execute.mockResolvedValue(archivo);

    // Act: descargar la boleta.
    const resultado = await caso.archivo('boleta-1', usuarioId);

    // Assert: solo descarga después de verificar la pertenencia.
    expect(prisma.historial_planillas.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'boleta-1',
        deleted_at: null,
        empleados: { usuarios: { id: usuarioId } },
      },
      select: { id: true },
    });
    expect(descargar.execute).toHaveBeenCalledWith('boleta-1');
    expect(resultado).toEqual(archivo);
  });

  it('Debe responder 404 cuando la boleta no existe o es de otro usuario', async () => {
    // Arrange: la consulta de pertenencia no devuelve registros.
    prisma.historial_planillas.findFirst.mockResolvedValue(null);

    // Act: intentar descargar la boleta.
    const operacion = caso.archivo('boleta-ajena', 'otro-usuario');

    // Assert: no revela la existencia de planillas ajenas ni genera el PDF.
    await expect(operacion).rejects.toBeInstanceOf(NotFoundException);
    await expect(operacion).rejects.toThrow(
      'La boleta no está disponible para este usuario.'
    );
    expect(descargar.execute).not.toHaveBeenCalled();
  });

  it('Debe propagar el fallo del generador de boletas', async () => {
    // Arrange: la boleta es propia pero el generador falla.
    prisma.historial_planillas.findFirst.mockResolvedValue({ id: 'boleta-1' });
    descargar.execute.mockRejectedValue(new Error('pdf no disponible'));

    // Act: descargar la boleta.
    const operacion = caso.archivo('boleta-1', usuarioId);

    // Assert: el error original llega al filtro global.
    await expect(operacion).rejects.toThrow('pdf no disponible');
  });
});
