import type { Prisma } from '@prisma/client';
import {
  ejecutarEnTransaccionAuditoria,
  obtenerClienteTransaccionAuditoria,
} from '@/common/prisma/contexto-transaccion-auditoria.util';

describe('contexto-transaccion-auditoria.util - AUD-F2', () => {
  it('Debe exponer el cliente tx solo durante la ejecución de la transacción', async () => {
    // Arrange
    const tx = { id: 'tx-cliente' } as unknown as Prisma.TransactionClient;

    // Act
    const durante = await ejecutarEnTransaccionAuditoria(tx, async () =>
      obtenerClienteTransaccionAuditoria()
    );
    const despues = obtenerClienteTransaccionAuditoria();

    // Assert
    expect(durante).toBe(tx);
    expect(despues).toBeNull();
  });

  it('Debe aislar el cliente tx entre transacciones concurrentes', async () => {
    // Arrange: dos transacciones con clientes distintos que esperan mutuamente de forma asíncrona.
    const txA = { id: 'tx-a' } as unknown as Prisma.TransactionClient;
    const txB = { id: 'tx-b' } as unknown as Prisma.TransactionClient;
    const esperar = () => new Promise((resolve) => setTimeout(resolve, 5));

    // Act
    const [vistaA, vistaB] = await Promise.all([
      ejecutarEnTransaccionAuditoria(txA, async () => {
        await esperar();
        return obtenerClienteTransaccionAuditoria();
      }),
      ejecutarEnTransaccionAuditoria(txB, async () => {
        await esperar();
        return obtenerClienteTransaccionAuditoria();
      }),
    ]);

    // Assert
    expect(vistaA).toBe(txA);
    expect(vistaB).toBe(txB);
  });
});
