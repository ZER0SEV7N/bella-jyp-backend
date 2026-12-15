import { CargaMasivaFilaSchema } from '@jyp/shared-contracts';

const filaValida = {
  tipo_documento: 'DNI',
  nro_documento: '70998877',
  nombre: 'Roberto',
  apellido: 'Flores Gomez',
  sexo: 'MASCULINO',
  estado_civil: 'SOLTERO',
  fecha_nacimiento: '1992-04-10',
  nacionalidad: 'PERUANA',
  referencia_direccion: 'Frente al parque',
  email: 'roberto@jyp.pe',
  telefono: '987654321',
  direccion: 'Av. Central 123',
  departamento: 'LIMA',
  provincia: 'LIMA',
  distrito: 'SAN ISIDRO',
  ubigeo: '150131',
  fecha_inicio: '2026-01-15',
  asig_familiar: false,
  area: 'Oficina Central',
  cargo: 'Contador Principal',
  sueldo_basico: 3500,
  regimen_pension: 'ONP',
  regimen_salud: 'ESSALUD_REGULAR',
};

describe('CargaMasivaFilaSchema - SC-F4', () => {
  it('Debe rechazar el valor SCTR en regimen_salud del esquema CSV compartido', () => {
    // Arrange: fila con el régimen de salud obsoleto SCTR.
    const fila = { ...filaValida, regimen_salud: 'SCTR' };

    // Act: validar la fila contra el contrato publicado.
    const resultado = CargaMasivaFilaSchema.safeParse(fila);

    // Assert: el contrato rechaza SCTR e informa el campo regimen_salud.
    expect(resultado.success).toBe(false);
    if (!resultado.success)
      expect(
        resultado.error.issues.some((issue) =>
          issue.path.includes('regimen_salud')
        )
      ).toBe(true);
  });

  it('Debe aceptar los regímenes de salud vigentes del esquema CSV compartido', () => {
    // Arrange y Act: validar filas con ESSALUD_REGULAR, EPS y ESSALUD_Y_EPS.
    const resultados = ['ESSALUD_REGULAR', 'EPS', 'ESSALUD_Y_EPS'].map(
      (regimen_salud) =>
        CargaMasivaFilaSchema.safeParse({ ...filaValida, regimen_salud })
    );

    // Assert: los tres regímenes coexistentes siguen siendo válidos.
    expect(resultados.every((resultado) => resultado.success)).toBe(true);
  });
});
