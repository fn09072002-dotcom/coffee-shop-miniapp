// ============================================================================
// COMMANDES : creation, historique, detail.
// Chemin : page -> ordersAPI -> withFixture -> httpClient (jeton Bearer ajoute
// par le client, session ouverte par auth()) -> backend.
// Plus d'en-tete X-Msisdn : le backend connait l'utilisateur par sa session.
// ============================================================================

import { httpClient } from './http.js';
import { withFixture } from './fallback.js';
import { sculpt } from '../json-sculpt/sculpt.js';
import { OrderSchema } from '../mappers/order.sculpt.js';
import { ORDERS_FIXTURE } from '../fixtures/orders.js';

const ENDPOINTS = Object.freeze({
  ORDERS: '/orders',
});

/**
 * L'historique de l'utilisateur connecte.
 * @returns {Promise<Array<Object>>}
 */
const list = async () => {
  const raw = await withFixture(
    () => httpClient.get(ENDPOINTS.ORDERS),
    () => ORDERS_FIXTURE
  );
  // La liste peut arriver en tableau ou dans { data: [...] } : on accepte les deux.
  const rows = Array.isArray(raw) ? raw : (raw && raw.data) || [];
  return sculpt.data({ data: rows, to: OrderSchema });
};

/**
 * Une commande par identifiant (404 si elle n'existe pas ou n'est pas a toi).
 * @param {string|number} id
 * @returns {Promise<Object|null>}
 */
const get = async (id) => {
  const raw = await withFixture(
    () => httpClient.get(`${ENDPOINTS.ORDERS}/${encodeURIComponent(id)}`),
    () => ORDERS_FIXTURE.find((o) => String(o.id) === String(id)) || null
  );
  return raw ? sculpt.data({ data: raw, to: OrderSchema }) : null;
};

/**
 * Cree la commande payee. Renvoyer le MEME transactionId apres une coupure
 * retourne la commande deja creee, sans doublon.
 * Erreurs : 409 (stock ou transactionId deja utilise), 404, 400.
 * @param {{transactionId: string, items: Array<{productId: number, quantity: number}>}} payload
 * @returns {Promise<Object>}
 */
const create = async ({ transactionId, items }) => {
  const raw = await withFixture(
    () => httpClient.post(ENDPOINTS.ORDERS, { transactionId, items }),
    () => ({
      id: Date.now(),
      status: 'PAID',
      transactionId,
      total: 0,
      createdAt: new Date().toISOString(),
      items,
    })
  );
  return sculpt.data({ data: raw, to: OrderSchema });
};

export const ordersAPI = { list, get, create };