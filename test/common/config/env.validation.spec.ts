//test/common/config/env.validation.spec.ts
import { validateEnv } from '@/common/config/env.validation';

/**
 * Pruebas unitarias para la validación de variables de entorno.
 * Se asegura de que las variables de entorno requeridas estén presentes y cumplan con los criterios de seguridad.
 * También verifica que las variables opcionales se generen correctamente si no se proporcionan.
 * Se incluyen casos de prueba para escenarios felices y excepciones.
 */
describe('EnvValidation - Pruebas Unitarias de Variables de Entorno', () => {
  //Configuración base válida para pruebas
  const validConfig = {
    NODE_ENV: 'test',
    PORT: '3000',
    DATABASE_URL: 'postgresql://postgres:pass@localhost:5432/db_test',
    JWT_ACCESS_SECRET: 'super_secret_access_key_minimum_32_bytes_2026',
    JWT_REFRESH_SECRET: 'super_secret_refresh_key_minimum_32_bytes_2026',
  };

  beforeEach(() => {
    //Mock para console.error para evitar que los errores se impriman en la consola durante las pruebas
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    //Restaura console.error para no contaminar las suites siguientes.
    jest.restoreAllMocks();
  });

  it('Debe validar configuración base y generar valores dinámicos opcionales', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    const result = validateEnv(validConfig);

    // Assert: comprobar el resultado y las interacciones.
    expect(result.NODE_ENV).toBe('test');
    expect(result.DATABASE_URL).toBe(validConfig.DATABASE_URL);
    expect(result.RENIEC_API_URL).toBeUndefined();
    expect(result.FINANCIAL_DATA_ENCRYPTION_KEY).toBeDefined();
    expect(result.FINANCIAL_DATA_ENCRYPTION_KEY.length).toBeGreaterThanOrEqual(
      32
    );
  });

  it('Debe lanzar un error si falta una variable estrictamente requerida como JWT_ACCESS_SECRET', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    const invalidConfig: Record<string, unknown> = {
      ...validConfig,
      JWT_ACCESS_SECRET: undefined,
    };

    // Assert: comprobar el resultado y las interacciones.
    expect(() => validateEnv(invalidConfig)).toThrow(
      'Variables de entorno inválidas'
    );
  });

  it('Debe rechazar llaves JWT_ACCESS_SECRET de menos de 32 caracteres por seguridad', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    const invalidConfig = {
      ...validConfig,
      JWT_ACCESS_SECRET: 'clave_corta_123',
    };

    // Assert: comprobar el resultado y las interacciones.
    expect(() => validateEnv(invalidConfig)).toThrow(
      'Variables de entorno inválidas'
    );
  });

  it('Debe rechazar NODE_ENV con valores fuera del enumerado permitido', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    const invalidConfig = { ...validConfig, NODE_ENV: 'invalid_env' };

    // Assert: comprobar el resultado y las interacciones.
    expect(() => validateEnv(invalidConfig)).toThrow(
      'Variables de entorno inválidas'
    );
  });

  it('Debe aceptar AUDITORIA_HUELLA_SECRETO ausente o vacío y rechazar uno corto', () => {
    // Arrange: preparar el escenario y los datos de la prueba.
    // Assert: comprobar el resultado y las interacciones.
    expect(validateEnv(validConfig).AUDITORIA_HUELLA_SECRETO).toBeUndefined();
    expect(
      validateEnv({ ...validConfig, AUDITORIA_HUELLA_SECRETO: '' })
        .AUDITORIA_HUELLA_SECRETO
    ).toBe('');
    expect(
      validateEnv({ ...validConfig, AUDITORIA_HUELLA_SECRETO: 'a'.repeat(32) })
        .AUDITORIA_HUELLA_SECRETO
    ).toHaveLength(32);
    expect(() =>
      validateEnv({ ...validConfig, AUDITORIA_HUELLA_SECRETO: 'corto' })
    ).toThrow('Variables de entorno inválidas');
  });

  it('Debe validar el régimen laboral de la empresa y la salud de microempresa', () => {
    // Arrange y Act
    const porDefecto = validateEnv(validConfig);
    const micro = validateEnv({
      ...validConfig,
      EMPRESA_REGIMEN_LABORAL: 'MICROEMPRESA',
      EMPRESA_SALUD_MICROEMPRESA: 'ESSALUD',
    });

    // Assert
    expect(porDefecto.EMPRESA_REGIMEN_LABORAL).toBe('GENERAL');
    expect(porDefecto.EMPRESA_SALUD_MICROEMPRESA).toBe('SIS_MYPE');
    expect(micro.EMPRESA_REGIMEN_LABORAL).toBe('MICROEMPRESA');
    expect(micro.EMPRESA_SALUD_MICROEMPRESA).toBe('ESSALUD');
    expect(() =>
      validateEnv({ ...validConfig, EMPRESA_REGIMEN_LABORAL: 'INVALIDO' })
    ).toThrow('Variables de entorno inválidas');
  });

  it('Debe validar las horas ordinarias semanales de la empresa', () => {
    // Arrange y Act
    const porDefecto = validateEnv(validConfig);
    const cuarenta = validateEnv({
      ...validConfig,
      EMPRESA_HORAS_SEMANA_ORDINARIA: '40',
    });

    // Assert
    expect(porDefecto.EMPRESA_HORAS_SEMANA_ORDINARIA).toBe(48);
    expect(cuarenta.EMPRESA_HORAS_SEMANA_ORDINARIA).toBe(40);
    expect(() =>
      validateEnv({ ...validConfig, EMPRESA_HORAS_SEMANA_ORDINARIA: '0' })
    ).toThrow('Variables de entorno inválidas');
  });
});
