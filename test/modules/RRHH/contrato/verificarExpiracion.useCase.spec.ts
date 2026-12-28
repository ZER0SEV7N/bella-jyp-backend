//test/modules/RRHH/contrato/verificarExpiracion.useCase.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/common/prisma/prisma.service';
import { VerificarExpiracionContratosUseCase } from '@/modules/RRHH/contrato/use-cases/verificarExpiracion.useCase';

/**
 * Pruebas unitarias exhaustivas para el caso de uso VerificarExpiracionContratosUseCase.
 * Se verifica el comportamiento esperado en diferentes escenarios, incluyendo:
 * - Retorno correcto de la cantidad de contratos próximos a vencer dentro del rango de 30 días.
 * - Manejo de casos donde no hay contratos próximos a vencer.
 * - Validación de la correcta interacción con el servicio Prisma para contar los contratos.
 */
describe('VerificarExpiracionContratosUseCase - Pruebas Unitarias Exhaustivas', () => {
  let useCase: VerificarExpiracionContratosUseCase;

  //Mock del servicio Prisma para simular la interacción con la base de datos
  const mockPrismaService = {
    contratos: { count: jest.fn(), updateMany: jest.fn() },
  };

  //Configuración del módulo de pruebas antes de cada test
  beforeEach(async () => {
    mockPrismaService.contratos.updateMany.mockResolvedValue({ count: 0 });
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VerificarExpiracionContratosUseCase,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    useCase = module.get<VerificarExpiracionContratosUseCase>(
      VerificarExpiracionContratosUseCase
    );
  });

  afterEach(() => jest.clearAllMocks());

  describe('execute()', () => {
    it('Debe retornar la cantidad exacta de contratos próximos a vencer dentro del rango de 30 días', async () => {
      // Arrange: Simulación de que hay 7 contratos próximos a vencer en la base de datos
      mockPrismaService.contratos.count.mockResolvedValue(7);

      // Act: Ejecución del caso de uso para verificar la expiración de contratos
      const cantidad = await useCase.execute();

      // Assert: Verificación de que la cantidad retornada es la esperada y que el método count del servicio Prisma fue llamado con los parámetros correctos
      expect(mockPrismaService.contratos.count).toHaveBeenCalledWith({
        where: {
          estado: 'VIGENTE',
          fecha_fin: {
            gte: expect.any(Date) as unknown,
            lte: expect.any(Date) as unknown,
          },
          deleted_at: null,
        },
      });
      expect(cantidad).toBe(7);
    });

    it('Debe retornar 0 cuando no hay contratos en la ventana de expiración', async () => {
      // Arrange: Simulación de que no hay contratos próximos a vencer en la base de datos
      mockPrismaService.contratos.count.mockResolvedValue(0);

      // Act: ejecutar la operación del componente.
      // Assert: comprobar el resultado y las interacciones.
      const cantidad = await useCase.execute();
      // Assert: comprobar el resultado y las interacciones.
      expect(cantidad).toBe(0);
    });

    it('Debe vencer un contrato solo el día siguiente a fecha_fin según la fecha calendario de Lima', async () => {
      // Arrange: 02:00 UTC del 15-12 sigue siendo 14-12 en Lima (21:00).
      jest.useFakeTimers().setSystemTime(new Date('2026-12-15T02:00:00.000Z'));
      mockPrismaService.contratos.count.mockResolvedValue(0);
      try {
        // Act
        await useCase.execute();

        // Assert: el corte es 14-12-2026 y un contrato con fecha_fin 14-12 sigue vigente.
        expect(mockPrismaService.contratos.updateMany).toHaveBeenCalledWith({
          where: {
            estado: 'VIGENTE',
            fecha_fin: { lt: new Date('2026-12-14T00:00:00.000Z') },
            deleted_at: null,
          },
          data: { estado: 'VENCIDO' },
        });
        expect(mockPrismaService.contratos.count).toHaveBeenCalledWith({
          where: {
            estado: 'VIGENTE',
            fecha_fin: {
              gte: new Date('2026-12-14T00:00:00.000Z'),
              lte: new Date('2027-01-23T00:00:00.000Z'),
            },
            deleted_at: null,
          },
        });
      } finally {
        jest.useRealTimers();
      }
    });

    it('Debe vencer un contrato al iniciar el día siguiente en Lima (05:00 UTC)', async () => {
      // Arrange: 05:00 UTC del 15-12 ya es 15-12 en Lima.
      jest.useFakeTimers().setSystemTime(new Date('2026-12-15T05:00:00.000Z'));
      mockPrismaService.contratos.count.mockResolvedValue(0);
      try {
        // Act
        await useCase.execute();

        // Assert: el contrato con fecha_fin 14-12 pasa a VENCIDO.
        expect(mockPrismaService.contratos.updateMany).toHaveBeenCalledWith({
          where: {
            estado: 'VIGENTE',
            fecha_fin: { lt: new Date('2026-12-15T00:00:00.000Z') },
            deleted_at: null,
          },
          data: { estado: 'VENCIDO' },
        });
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
