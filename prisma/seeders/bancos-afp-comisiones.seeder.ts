//prisma/seeders/bancos-afp-comisiones.seeder.ts
import { IdentityGenerator } from '../../src/common/utils/uuid.util';
import { ClienteSeed } from './vigencias.helper';

/**
 * Seede para el llenado de la tabla de bancos, tipo de documento, regimen de pensiones y tipo de AFP.
 * En este seeder se insertan los siguientes datos:
 *   - Bancos: BANCO DE CREDITO DEL PERU (BCP), 
 *             BBVA PERU, 
 *             INTERBANK, 
 *             SCOTIABANK PERU, 
 *             BANBIF, 
 *             BANCO PICHINCHA, 
 *             BANCO DE LA NACION
 *   - Tipo de documento: DNI, CE, PASAPORTE
 *   - Regimen de pensiones: ONP, SPP
 *   - Tipo de AFP: INTEGRA, PRIMA, PROFUTURO, HABITAT
 * 
 */

export async function seedBancosAfpComisiones(prisma: ClienteSeed) {
    // Seed de bancos
    const nombresBancos = ['BANCO DE CREDITO DEL PERU (BCP)', 'BBVA PERU', 'INTERBANK', 'SCOTIABANK PERU', 'BANBIF', 'BANCO PICHINCHA', 'BANCO DE LA NACION'];
    const bancosExistentes = await prisma.bancos.findMany({ where: { nombre: { in: nombresBancos } }, select: { nombre: true } });
    const nombresExistentes = new Set(bancosExistentes.map(({ nombre }) => nombre));
    const bancosNuevos = nombresBancos
        .filter((nombre) => !nombresExistentes.has(nombre))
        .map((nombre) => ({ id: IdentityGenerator.generateId(), nombre }));
    if (bancosNuevos.length > 0) {
        await prisma.bancos.createMany({ data: bancosNuevos });
    }

    // Seed de tipo de documento
    const tiposDocumento = [
        { tipo_documento: 'DNI', nombre: 'Documento Nacional de Identidad', longitud_min: 8, longitud_max: 8 },
        { tipo_documento: 'CE', nombre: 'Carné de Extranjería', longitud_min: 9, longitud_max: 12 },
        { tipo_documento: 'PASAPORTE', nombre: 'Pasaporte', longitud_min: 9, longitud_max: 12 },
    ];
    await Promise.all(tiposDocumento.map((tipo) =>
        prisma.tipo_documento.upsert({
            where: { tipo_documento: tipo.tipo_documento },
            update: {
                nombre: tipo.nombre,
                longitud_min: tipo.longitud_min,
                longitud_max: tipo.longitud_max,
                activo: true,
            },
            create: { id: IdentityGenerator.generateId(), activo: true, ...tipo },
        }),
    ));

    // Seed de regimen de pensiones y tipo de AFP (CAT-M2: es_afp explícito)
    const regimenes = [
        { nombre: 'ONP', es_afp: false },
        { nombre: 'SPP', es_afp: true },
    ];
    const regimenesExistentes = await prisma.regimen_pension.findMany({
        where: { nombre: { in: regimenes.map(({ nombre }) => nombre) } },
        select: { id: true, nombre: true, es_afp: true },
    });
    for (const regimen of regimenes) {
        const actual = regimenesExistentes.find(({ nombre }) => nombre === regimen.nombre);
        if (!actual) {
            await prisma.regimen_pension.create({
                data: { id: IdentityGenerator.generateId(), ...regimen },
            });
        } else if (actual.es_afp !== regimen.es_afp) {
            await prisma.regimen_pension.update({
                where: { id: actual.id },
                data: { es_afp: regimen.es_afp },
            });
        }
    }

    // Seed de tipo de AFP
    const spp = await prisma.regimen_pension.findFirstOrThrow({ where: { nombre: 'SPP', es_afp: true } });
    await Promise.all(['INTEGRA', 'PRIMA', 'PROFUTURO', 'HABITAT'].map(async (nombre) => {
        const afp = await prisma.tipo_afp.findFirst({ where: { nombre, id_regimen: spp.id } });
        if (!afp) {
            await prisma.tipo_afp.create({ data: { id: IdentityGenerator.generateId(), nombre, id_regimen: spp.id } });
        }
    }));
}
