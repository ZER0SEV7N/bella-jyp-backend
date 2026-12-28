//src/common/prisma/contexto-transaccion-auditoria.util.ts
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Prisma } from '@prisma/client';

/**
 * Almacén asincrónico con el cliente de la transacción interactiva en curso.
 * Permite que la extensión de auditoría lea el estado previo y escriba `audit_log`
 * con el mismo cliente transaccional (AUD-F2), de modo que un rollback revierta ambos.
 */
export const almacenTransaccionAuditoria =
  new AsyncLocalStorage<Prisma.TransactionClient>();

/**
 * Ejecuta un trabajo con la transacción interactiva disponible para la auditoría.
 *
 * @param tx - Cliente transaccional de Prisma.
 * @param trabajo - Callback que se ejecuta dentro de la transacción.
 * @returns El resultado del callback.
 */
export function ejecutarEnTransaccionAuditoria<T>(
  tx: Prisma.TransactionClient,
  trabajo: () => Promise<T>
): Promise<T> {
  return almacenTransaccionAuditoria.run(tx, trabajo);
}

/**
 * Devuelve el cliente transaccional activo si la operación se ejecuta dentro de un
 * `$transaction` interactivo, o `null` fuera de una transacción.
 *
 * @returns Cliente de la transacción activa o `null`.
 */
export function obtenerClienteTransaccionAuditoria(): Prisma.TransactionClient | null {
  return almacenTransaccionAuditoria.getStore() ?? null;
}
