// ============================================================================
// ACCUEIL : meilleures ventes de l'API de cafés
// États de la page : loading → ready | empty | error
// ============================================================================

import { createLogger } from '../../utils/logger';
import { shopAPI } from '../../utils/apis/shop';
import { addOneToCart } from '../../utils/shop-storage';

const log = createLogger('home');
const app = getApp();
const { STATE_KEYS } = app.globalData;

// Après ce délai, on prévient le client que le serveur (Render) se réveille.
const SLOW_AFTER_MS = 5000;

// 2500 → "2 500 FCFA"
const formatPrice = (amount) => `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;

// On ne garde que ce que l'écran affiche, avec le prix déjà formaté.
const toCard = (product) => ({
  id: product.id,
  name: product.name,
  imageUrl: product.imageUrl,
  inStock: product.inStock,
  stock: product.stock,
  categoryName: product.category ? product.category.name : '',
  priceLabel: formatPrice(product.price),
});

const messageFor = (err) =>
  err && err.status === 0
    ? 'Impossible de joindre le serveur. Vérifie ta connexion.'
    : (err && err.message) || 'Une erreur est survenue.';

Page({
  data: {
    rootStyle: '',
    status: 'loading', // 'loading' | 'ready' | 'empty' | 'error'
    slow: false,
    errorMessage: '',
    products: [],
  },

  onLoad() {
    const { eventBus } = app.globalData;

    // Le style (thème + zones sûres) est lisible tout de suite.
    this.setData({ rootStyle: eventBus.getState(STATE_KEYS.ROOT_STYLE) || '' });
    this._unsubRoot = eventBus.onState(STATE_KEYS.ROOT_STYLE, (style) => {
      this.setData({ rootStyle: style || '' });
    });

    // Le catalogue est public : pas besoin d'attendre l'identité du host.
    this.loadBestSellers();
  },

    onShow() {
    const tabBar = typeof this.getTabBar === 'function' && this.getTabBar();
    if (tabBar) {
      tabBar.setData({ selected: 0 });
    }
  },

  onUnload() {
    clearTimeout(this._slowTimer);
    if (typeof this._unsubRoot === 'function') {
      this._unsubRoot();
    }
  },

  async loadBestSellers() {
    this.setData({ status: 'loading', slow: false, errorMessage: '' });
    this._slowTimer = setTimeout(() => this.setData({ slow: true }), SLOW_AFTER_MS);

    try {
      const list = await shopAPI.bestSellers();
      // /products/best-sellers renvoie directement un tableau.
      const products = (Array.isArray(list) ? list : []).map(toCard);
      this.setData({ products, status: products.length ? 'ready' : 'empty' });
    } catch (err) {
      log.warn('best-sellers failed:', err);
      this.setData({ status: 'error', errorMessage: messageFor(err) });
    } finally {
      clearTimeout(this._slowTimer);
      this.setData({ slow: false });
    }
  },

  handleRetry() {
    this.loadBestSellers();
  },

  // Ces deux pages seront créées aux étapes suivantes.
  handleOpenCatalogue() {
    wx.navigateTo({
      url: '/pages/catalogue/index',
      fail: () => wx.showToast({ title: 'Page bientôt disponible', icon: 'none' }),
    });
  },

  handleAddToCart(event) {
    const id = Number(event.currentTarget.dataset.id);
    const stock = Number(event.currentTarget.dataset.stock);
    if (addOneToCart(id, stock)) {
      wx.showToast({ title: 'Ajout\u00e9 au panier', icon: 'success' });
    } else {
      wx.showToast({ title: 'Quantit\u00e9 maximale atteinte', icon: 'none' });
    }
  },
  handleOpenProduct(event) {
    const { id } = event.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/detail/index?id=${id}`,
      fail: () => wx.showToast({ title: 'Page bientôt disponible', icon: 'none' }),
    });
  },
});