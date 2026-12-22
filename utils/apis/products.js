// ============================================================================
// PRODUITS : catalogue, detail, meilleures ventes, categories.
// Chemin d'une requete : page -> productsAPI -> withFixture -> httpClient
// (jeton + en-tetes ajoutes par le client) -> backend.
// La forme de l'API ne sort jamais d'ici : le mapper la transforme.
// ============================================================================

import { httpClient } from './http.js';
import { withFixture } from './fallback.js';
import { sculpt } from '../json-sculpt/sculpt.js';
import { ProductSchema, CategorySchema } from '../mappers/product.sculpt.js';
import { PRODUCTS_FIXTURE, CATEGORIES_FIXTURE } from '../fixtures/products.js';

/** Les chemins de la ressource, au meme endroit. */
const ENDPOINTS = Object.freeze({
  PRODUCTS: '/products',
  BEST_SELLERS: '/products/best-sellers',
  CATEGORIES: '/categories',
});

// URLSearchParams ecrirait "undefined" pour une valeur absente : on les retire.
const clean = (query) => {
  const out = {};
  Object.keys(query || {}).forEach((key) => {
    const value = query[key];
    if (value !== undefined && value !== null && value !== '') {
      out[key] = value;
    }
  });
  return out;
};

// Meme forme que la reponse de l'API : { data: [...], meta: {...} }.
const fixturePage = (query) => {
  let rows = [...PRODUCTS_FIXTURE];
  if (query.ids) {
    const ids = String(query.ids).split(',').map(Number);
    rows = rows.filter((p) => ids.includes(p.id));
  }
  if (query.category) {
    rows = rows.filter((p) => p.category.slug === query.category);
  }
  if (query.search) {
    const needle = String(query.search).toLowerCase();
    rows = rows.filter((p) => p.name.toLowerCase().includes(needle));
  }
  const limit = Number(query.limit) || 12;
  const page = Number(query.page) || 1;
  return {
    data: rows.slice((page - 1) * limit, page * limit),
    meta: { page, limit, total: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / limit)) },
  };
};

/**
 * Une page du catalogue.
 * @param {{search?: string, category?: string, sort?: string, ids?: string, page?: number, limit?: number}} [params]
 * @returns {Promise<{items: Array<Object>, meta: {page: number, limit: number, total: number, totalPages: number}}>}
 */
const list = async (params = {}) => {
  const query = clean(params);
  const raw = await withFixture(
    () => httpClient.get(ENDPOINTS.PRODUCTS, { query }),
    () => fixturePage(query)
  );
  return {
    items: sculpt.data({ data: (raw && raw.data) || [], to: ProductSchema }),
    meta: (raw && raw.meta) || { page: 1, limit: 0, total: 0, totalPages: 1 },
  };
};

/**
 * Les cafes dont on connait les identifiants (panier, favoris) : prix et stock a jour.
 * Un cafe absent de la reponse n'existe plus.
 * @param {Array<number>} ids
 * @returns {Promise<Array<Object>>}
 */
const byIds = async (ids) => {
  const { items } = await list({ ids: ids.join(','), limit: 50 });
  return items;
};

/**
 * Les meilleures ventes (l'API renvoie directement un tableau).
 * @param {number} [limit=6]
 * @returns {Promise<Array<Object>>}
 */
const bestSellers = async (limit = 6) => {
  const raw = await withFixture(
    () => httpClient.get(ENDPOINTS.BEST_SELLERS, { query: clean({ limit }) }),
    () => PRODUCTS_FIXTURE.slice(0, limit)
  );
  return sculpt.data({ data: Array.isArray(raw) ? raw : [], to: ProductSchema });
};

/**
 * Un cafe par identifiant. Un 404 arrive a la page comme une erreur `status === 404`.
 * @param {string|number} id
 * @returns {Promise<Object|null>}
 */
const get = async (id) => {
  const raw = await withFixture(
    () => httpClient.get(`${ENDPOINTS.PRODUCTS}/${encodeURIComponent(id)}`),
    () => PRODUCTS_FIXTURE.find((p) => String(p.id) === String(id)) || null
  );
  return raw ? sculpt.data({ data: raw, to: ProductSchema }) : null;
};

/** Les types de cafes (pour les pastilles du catalogue). */
const categories = async () => {
  const raw = await withFixture(
    () => httpClient.get(ENDPOINTS.CATEGORIES),
    () => CATEGORIES_FIXTURE
  );
  return sculpt.data({ data: Array.isArray(raw) ? raw : [], to: CategorySchema });
};

export const productsAPI = { list, byIds, bestSellers, get, categories };