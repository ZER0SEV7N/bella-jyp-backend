//test/modules/core/catalogos/catalogos.controller.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ROLES_KEY } from '@/common/decorators/roles.decorator';
import { CatalogosController } from '@/modules/core/catalogos/controller/catalogos.controller';
import { ListarTiposDocumentoUseCase } from '@/modules/core/catalogos/use-cases/listarTiposDocumento.useCase';
import { ObtenerCatalogosUseCase } from '@/modules/core/catalogos/use-cases/obtenerCatalogos.useCase';

/**
 * Pruebas del endpoint de tipos de documento (CAT-M3).
 */
describe('CatalogosController - tipos de documento', () => {
  let controller: CatalogosController;
  const listarTiposDocumento = { execute: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CatalogosController],
      providers: [
        {
          provide: ObtenerCatalogosUseCase,
          useValue: {
            listarRegimenesPension: jest.fn(),
            listarModalidadesContrato: jest.fn(),
          },
        },
        {
          provide: ListarTiposDocumentoUseCase,
          useValue: listarTiposDocumento,
        },
      ],
    }).compile();

    controller = module.get<CatalogosController>(CatalogosController);
    jest.clearAllMocks();
  });

  it('Debe listar solo los activos por defecto', async () => {
    // Arrange
    listarTiposDocumento.execute.mockResolvedValue([]);

    // Act
    await controller.listarTiposDocumentoPorDefecto();

    // Assert
    expect(listarTiposDocumento.execute).toHaveBeenCalledWith(false);
  });

  it('Debe incluir inactivos cuando el query vale true', async () => {
    // Arrange
    listarTiposDocumento.execute.mockResolvedValue([]);

    // Act
    await controller.listarTiposDocumentoPorDefecto('true');

    // Assert
    expect(listarTiposDocumento.execute).toHaveBeenCalledWith(true);
  });

  it('Debe permitir lectura a RRHH, ADMIN, CONTADOR y ASISTENTE', () => {
    // Arrange
    const rolesEsperados = ['ADMIN', 'CONTADOR', 'RRHH', 'ASISTENTE'];

    // Act
    const roles = Reflect.getMetadata(
      ROLES_KEY,
      CatalogosController.prototype.listarTiposDocumentoPorDefecto
    );

    // Assert
    expect(roles).toEqual(rolesEsperados);
  });
});
