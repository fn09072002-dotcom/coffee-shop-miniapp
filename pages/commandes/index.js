// ============================================================================
// COMMANDES : historique du client (identifié par son numéro, en-tête X-Msisdn).
// États : loading → ready | empty | error
// ============================================================================

import { createLogger } from '../../utils/logger';
import { shopAPI } from '../../utils/apis/shop';
import { formatPrice } from '../../utils/shop-format';

const log = createLogger('commandes');
const app = getApp();
const { STATE_KEYS } = app.globalData;

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const STATUS_LABELS = {
  PAID: 'Payée',
  PENDING: 'En attente',
  CANCELLED: 'Annulée',
};

const pad = (n) => String(n).padStart(2, '0');

// Date en français, écrite à la main : le moteur de la mini-app n'a pas la locale fr.
const formatDate = (iso) => {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) {
    return '';
  }
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} à ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const money = (value) => (typeof value === 'number' ? formatPrice(value) : '');

const itemName = (item) =>
  item.productName || item.name || (item.product && item.product.name) || `Café n°${item.productId}`;

const toOrder = (order) => ({
  id: order.id,
  createdAt: order.createdAt || '',
  dateLabel: formatDate(order.createdAt),
  statusLabel: STATUS_LABELS[order.status] || order.status || '',
  totalLabel: money(order.total),
  lines: (order.items || []).map((item, index) => ({
    key: `${order.id}-${item.productId || index}`,
    name: itemName(item),
    quantity: item.quantity,
    lineLabel: money(item.lineTotal),
  })),
});

const messageFor = (err) =>
  err && err.status === 0
    ? 'Impossible de joindre le serveur. Vérifie ta connexion.'
    : (err && err.message) || 'Une erreur est survenue.';

Page({
  data: {
    rootStyle: '',
    status: 'loading', // 'loading' | 'ready' | 'empty' | 'error'
    errorMessage: '',
    orders: [],
  },

  onLoad() {
    const { eventBus } = app.globalData;
    this.setData({ rootStyle: eventBus.getState(STATE_KEYS.ROOT_STYLE) || '' });
  },

  // Un onglet reste en mémoire : on recharge à chaque affichage.
  onShow() {
    const tabBar = typeof this.getTabBar === 'function' && this.getTabBar();
    if (tabBar) {
      tabBar.setData({ selected: 3 });
    }
    this.loadOrders();
  },

  async loadOrders() {
    // Pas de « Chargement » si une liste est déjà affichée : évite le clignotement.
    if (!this.data.orders.length) {
      this.setData({ status: 'loading', errorMessage: '' });
    }
    try {
      const res = await shopAPI.orders();
      // La liste peut arriver en tableau ou dans { data: [...] } : on accepte les deux.
      const raw = Array.isArray(res) ? res : (res && res.data) || [];
      const orders = raw.map(toOrder).sort((a, b) => {
        if (a.createdAt && b.createdAt) {
          return a.createdAt < b.createdAt ? 1 : -1;
        }
        return b.id - a.id;
      });
      this.setData({ orders, status: orders.length ? 'ready' : 'empty' });
    } catch (err) {
      log.warn('orders failed:', err);
      this.setData({ status: 'error', errorMessage: messageFor(err) });
    }
  },

  handleRetry() {
    this.loadOrders();
  },

  handleGoHome() {
    wx.switchTab({ url: '/pages/index/index' });
  },
});