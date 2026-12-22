// ============================================================================
// DÉTAIL D'UN CAFÉ
// États : loading → ready | error. Un 404 devient « Café introuvable ».
// ============================================================================

import { createLogger } from '../../utils/logger';
import { productsAPI } from '../../utils/apis/products';
import { isLiked, toggleLike, addToCart } from '../../utils/shop-storage';

const log = createLogger('detail');
const app = getApp();
const { STATE_KEYS } = app.globalData;

const MAX_QUANTITY = 20;

const messageFor = (err) => {
  if (err && err.status === 404) {
    return 'Café introuvable.';
  }
  if (err && err.status === 0) {
    return 'Impossible de joindre le serveur. Vérifie ta connexion.';
  }
  return (err && err.message) || 'Une erreur est survenue.';
};

Page({
  data: {
    rootStyle: '',
    status: 'loading', // 'loading' | 'ready' | 'error'
    errorMessage: '',
    product: null,
    liked: false,
    quantity: 1,
  },

  onLoad(options) {
    const { eventBus } = app.globalData;
    this.setData({ rootStyle: eventBus.getState(STATE_KEYS.ROOT_STYLE) || '' });

    this._id = Number(options.id);
    this.loadProduct();
  },

  async loadProduct() {
    if (!this._id) {
      this.setData({ status: 'error', errorMessage: 'Café introuvable.' });
      return;
    }
    this.setData({ status: 'loading', errorMessage: '' });
    try {
      const product = await productsAPI.get(this._id);
      if (!product) {
        this.setData({ status: 'error', errorMessage: 'Café introuvable.' });
        return;
      }
      this.setData({
        status: 'ready',
        liked: isLiked(product.id),
        quantity: 1,
        product,
      });
    } catch (err) {
      log.warn('product failed:', err);
      this.setData({ status: 'error', errorMessage: messageFor(err) });
    }
  },

  handleRetry() {
    this.loadProduct();
  },

  handleToggleLike() {
    const liked = toggleLike(this.data.product.id);
    this.setData({ liked });
    wx.showToast({ title: liked ? 'Ajouté aux favoris' : 'Retiré des favoris', icon: 'none' });
  },

  handleMinus() {
    if (this.data.quantity > 1) {
      this.setData({ quantity: this.data.quantity - 1 });
    }
  },

  handlePlus() {
    const max = Math.min(this.data.product.stock, MAX_QUANTITY);
    if (this.data.quantity < max) {
      this.setData({ quantity: this.data.quantity + 1 });
    }
  },

  handleAddToCart() {
    const { product, quantity } = this.data;
    if (!product.inStock) {
      return;
    }
    addToCart(product.id, quantity, product.stock);
    wx.showToast({ title: 'Ajouté au panier', icon: 'success' });
  },
});