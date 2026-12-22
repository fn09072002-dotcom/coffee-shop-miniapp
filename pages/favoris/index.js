// ============================================================================
// FAVORIS
// Le téléphone ne garde que les identifiants aimés. Nom, prix, image et stock
// sont relus sur l'API à chaque affichage.
// États : loading → ready | empty | error
// ============================================================================

import { createLogger } from '../../utils/logger';
import { productsAPI } from '../../utils/apis/products';
import { getLikes, toggleLike, addOneToCart } from '../../utils/shop-storage';

const log = createLogger('favoris');
const app = getApp();
const { STATE_KEYS } = app.globalData;

const messageFor = (err) =>
  err && err.status === 0
    ? 'Impossible de joindre le serveur. Vérifie ta connexion.'
    : (err && err.message) || 'Une erreur est survenue.';

Page({
  data: {
    rootStyle: '',
    status: 'loading', // 'loading' | 'ready' | 'empty' | 'error'
    errorMessage: '',
    products: [],
  },

  onLoad() {
    const { eventBus } = app.globalData;
    this.setData({ rootStyle: eventBus.getState(STATE_KEYS.ROOT_STYLE) || '' });
  },

  // Un onglet reste en mémoire : on recharge à chaque affichage.
  onShow() {
    const tabBar = typeof this.getTabBar === 'function' && this.getTabBar();
    if (tabBar) {
      tabBar.setData({ selected: 1 });
    }
    this.loadFavorites();
  },

  async loadFavorites() {
    const ids = getLikes();
    if (!ids.length) {
      this.setData({ status: 'empty', products: [] });
      return;
    }
    // Pas de « Chargement » si une liste est déjà affichée : évite le clignotement.
    if (!this.data.products.length) {
      this.setData({ status: 'loading', errorMessage: '' });
    }
    try {
      const items = await productsAPI.byIds(ids);
      const found = {};
      items.forEach((p) => {
        found[p.id] = p;
      });
      // Un café absent de la réponse n'existe plus : on le retire des favoris.
      ids.filter((id) => !found[id]).forEach((id) => toggleLike(id));
      const products = ids.filter((id) => found[id]).map((id) => found[id]);
      this.setData({ status: products.length ? 'ready' : 'empty', products });
    } catch (err) {
      log.warn('favorites failed:', err);
      this.setData({ status: 'error', errorMessage: messageFor(err) });
    }
  },

  handleRetry() {
    this.loadFavorites();
  },

  handleUnlike(event) {
    const id = Number(event.currentTarget.dataset.id);
    toggleLike(id);
    const products = this.data.products.filter((p) => p.id !== id);
    this.setData({ products, status: products.length ? 'ready' : 'empty' });
  },

  handleAddToCart(event) {
    const id = Number(event.currentTarget.dataset.id);
    const stock = Number(event.currentTarget.dataset.stock);
    if (addOneToCart(id, stock)) {
      wx.showToast({ title: 'Ajouté au panier', icon: 'success' });
    } else {
      wx.showToast({ title: 'Quantité maximale atteinte', icon: 'none' });
    }
  },

  handleOpenProduct(event) {
    wx.navigateTo({ url: `/pages/detail/index?id=${event.currentTarget.dataset.id}` });
  },

  handleGoHome() {
    wx.switchTab({ url: '/pages/index/index' });
  },
});