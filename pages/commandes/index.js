// ============================================================================
// COMMANDES : historique de l'utilisateur connecte (session V2).
// Etats : loading -> ready | empty | error
// ============================================================================

import { createLogger } from '../../utils/logger';
import { ordersAPI } from '../../utils/apis/orders';

const log = createLogger('commandes');
const app = getApp();
const { STATE_KEYS } = app.globalData;

const messageFor = (err) => {
  if (err && err.status === 0) {
    return 'Impossible de joindre le serveur. Vérifie ta connexion.';
  }
  if (err && err.status === 401) {
    return 'Ta session a expiré. Réessaie dans un instant.';
  }
  return (err && err.message) || 'Une erreur est survenue.';
};

// Les plus recentes d'abord.
const byNewest = (a, b) => {
  if (a.createdAt && b.createdAt) {
    return a.createdAt < b.createdAt ? 1 : -1;
  }
  return b.id - a.id;
};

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
      const orders = [...(await ordersAPI.list())].sort(byNewest);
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