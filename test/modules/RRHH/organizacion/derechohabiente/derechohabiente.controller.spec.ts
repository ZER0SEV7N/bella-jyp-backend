//test/modules/RRHH/organizacion/derechohabiente/derechohabiente.controller.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import * as fs from 'node:fs';
import { ROLES_KEY } from '@/common/decorators/roles.decorator';
import { DerechohabienteController } from '@/modules/RRHH/organizacion/controllers/derechohabiente.controller';
import { RegistrarDerechohabienteUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/registrarDerechohabiente.useCase';
import { SubirSustentoDerechohabienteUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/subirSustento.useCase';
import { ListarDerechohabientesUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/listarDerechohabientes.useCase';
import { EstadoDerechohabienteUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/estadoDerechohabiente.useCase';
import { DescargarSustentoDerechohabienteUseCase } from '@/modules/RRHH/organizacion/use-cases/derechohabiente/descargarSustento.useCase';

jest.mock('node:fs', () => ({
  __esModule: true,
  createReadStream: jest.fn(),
}));

// * Pruebas unitarias del endpoint de descarga de sustentos de derechohabientes.
describe('DerechohabienteController - Descarga de sustentos', () => {
  let controller: DerechohabienteController;

  const mockDescargarSustentoUseCase = { execute: jest.fn() };

  const idSustento = '018f4a7c-dh00-7000-f000-000000000101';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DerechohabienteController],
      providers: [
        {
          provide: RegistrarDerechohabienteUseCase,
          useValue: { execute: jest.fn() },
        },
        {
          provide: SubirSustentoDerechohabienteUseCase,
          useValue: { execute: jest.fn() },
        },
        {
          provide: ListarDerechohabientesUseCase,
          useValue: { listarPorEmpleado: jest.fn(), obtenerPorId: jest.fn() },
        },
        {
          provide: EstadoDerechohabienteUseCase,
          useValue: { desactivar: jest.fn(), reactivar: jest.fn() },
        },
        {
          provide: DescargarSustentoDerechohabienteUseCase,
          useValue: mockDescargarSustentoUseCase,
        },
      ],
    }).compile();

    controller = module.get<DerechohabienteController>(
      DerechohabienteController
    );
    jest.clearAllMocks();
  });

  it('Debe transmitir el archivo del sustento con su tipo de contenido', async () => {
    // Arrange
    const rutaArchivo = 'C:\\app\\archivos\\derechohabientes\\sustento.pdf';
    const stream = { pipe: jest.fn() };
    const res = {
      type: jest.fn().mockReturnThis(),
      send: jest.fn(),
    };
    const req = {
      user: {
        rol: 'ADMIN',
        empleado_id: '018f4a7c-emp0-7000-f000-000000000202',
      },
    };
    mockDescargarSustentoUseCase.execute.mockResolvedValue({
      rutaArchivo,
      nombreArchivo: 'sustento.pdf',
      tipoContenido: 'application/pdf',
    });
    (fs.createReadStream as jest.Mock).mockReturnValue(stream);

    // Act
    await controller.descargarSustento(idSustento, res as never, req as never);

    // Assert
    expect(mockDescargarSustentoUseCase.execute).toHaveBeenCalledWith(
      idSustento,
      req.user
    );
    expect(fs.createReadStream).toHaveBeenCalledWith(rutaArchivo);
    expect(res.type).toHaveBeenCalledWith('application/pdf');
    expect(res.send).toHaveBeenCalledWith(stream);
  });

  it('Debe exponer el mismo control de acceso que la descarga de contratos', () => {
    // Arrange
    const rolesEsperados = ['ADMIN', 'RRHH', 'CONTADOR', 'EMPLEADO'];

    // Act
    const roles = Reflect.getMetadata(
      ROLES_KEY,
      DerechohabienteController.prototype.descargarSustento
    );

    // Assert
    expect(roles).toEqual(rolesEsperados);
  });
});
