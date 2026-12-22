// ============================================================================
// SCHEMA D'UNE COMMANDE : de la forme de l'API au modele d'ecran.
// L'API renvoie { id, status, transactionId, total, createdAt,
//                 items: [{ productId, quantity, lineTotal, ... }] }.
// ============================================================================

import { formatPrice } from '../formatters/money.js';
import { formatCardDate } from '../formatters/date.js';

const STATUS_LABELS = {
  PAID: 'Payée',
  PENDING: 'En attente',
  CANCELLED: 'Annulée',
};

const itemName = (item) =>
  item.productName || item.name || (item.product && item.product.name) || `Café n°${item.productId}`;

export const OrderSchema = {
  id: '@link.id',
  transactionId: '@link.transactionId',
  createdAt: '@link.createdAt',

  statusLabel: (data) => STATUS_LABELS[data.status] || data.status || '',
  dateLabel: (data) => formatCardDate(data.createdAt),
  totalLabel: (data) => (typeof data.total === 'number' ? formatPrice(data.total) : ''),

  lines: (data) =>
    (data.items || []).map((item, index) => ({
      key: `${data.id}-${item.productId || index}`,
      name: itemName(item),
      quantity: item.quantity,
      lineLabel: typeof item.lineTotal === 'number' ? formatPrice(item.lineTotal) : '',
    })),
};