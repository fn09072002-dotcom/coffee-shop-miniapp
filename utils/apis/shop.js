import { config } from '../config.js';

// Render peut mettre du temps à se réveiller après une période d'inactivité.
const TIMEOUT_MS = 20000;

// Le back renvoie { statusCode, error, message, details }.
const messageOf = (data) => {
  if (data && typeof data === 'object') {
    if (Array.isArray(data.details) && data.details.length) {
      return data.details.join(' · ');
    }
    if (typeof data.message === 'string' && data.message) {
      return data.message;
    }
  }
  return 'La requête a échoué.';
};

const toQueryString = (query) => {
  const pairs = Object.keys(query || {})
    .filter((k) => query[k] !== undefined && query[k] !== null && query[k] !== '')
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(query[k])}`);
  return pairs.length ? `?${pairs.join('&')}` : '';
};

const shopRequest = (path, { method = 'GET', query, body, withMsisdn = false } = {}) =>
  new Promise((resolve, reject) => {
    wx.request({
      url: `${config.BASE_URL}${path}${toQueryString(query)}`,
      method,
      data: body,
      timeout: TIMEOUT_MS,
      header: {
        'Content-Type': 'application/json',
        ...(withMsisdn ? { 'X-Msisdn': config.MSISDN } : {}),
      },
      success({ statusCode, data }) {
        if (statusCode >= 200 && statusCode < 300) {
          resolve(data);
          return;
        }
        reject({ status: statusCode, message: messageOf(data) });
      },
      fail(err) {
        reject({ status: 0, message: (err && err.errMsg) || 'Réseau indisponible' });
      },
    });
  });

export const shopAPI = {
  categories: () => shopRequest('/categories'),
  products: (query) => shopRequest('/products', { query }),
  bestSellers: (limit = 6) => shopRequest('/products/best-sellers', { query: { limit } }),
  product: (id) => shopRequest(`/products/${id}`),
  createOrder: (payload) =>
    shopRequest('/orders', { method: 'POST', body: payload, withMsisdn: true }),
  orders: () => shopRequest('/orders', { withMsisdn: true }),
  order: (id) => shopRequest(`/orders/${id}`, { withMsisdn: true }),
};