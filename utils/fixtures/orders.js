// ============================================================================
// FIXTURES des commandes (forme de l'API). Servies UNIQUEMENT si USE_MOCKS.
// ============================================================================

/** @type {ReadonlyArray<Object>} */
export const ORDERS_FIXTURE = Object.freeze([
  {
    id: 1,
    status: 'PAID',
    transactionId: 'TXN-FIXTURE-0001',
    total: 9000,
    createdAt: '2026-12-10T10:00:00.000Z',
    items: [
      { productId: 17, productName: 'Café Touba Traditionnel', quantity: 2, lineTotal: 5000 },
      { productId: 3, productName: 'Café de démonstration', quantity: 1, lineTotal: 4000 },
    ],
  },
]);