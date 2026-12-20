// ============================================================================
// PANIER
// Le téléphone ne garde que { productId, quantity }. Prix, nom, image et stock
// sont relus sur l'API à chaque affichage : le client voit toujours le prix
// actuel, et un café en rupture ou supprimé est repéré.
// États : loading → ready | empty | error
// ============================================================================

import { createLogger } from '../../utils/logger';
import { shopAPI } from '../../utils/apis/shop';
import { formatPrice } from '../../utils/shop-format';
import { getCart, setQuantity, removeFromCart } from '../../utils/shop-storage';

const log = createLogger('panier');
const app = getApp();
const { STATE_KEYS } = app.globalData;

const MAX_QUANTITY = 20;

const messageFor = (err) =>
  err && err.status === 0
    ? 'Impossible de joindre le serveur. Vérifie ta connexion.'
    : (err && err.message) || 'Une erreur est survenue.';

// Transforme une ligne du téléphone + le café frais de l'API en ligne d'écran.
const buildLine = (stored, product) => {
  if (!product) {
    return {
      id: stored.productId,
      name: `Café n°${stored.productId}`,
      imageUrl: '',
      quantity: stored.quantity,
      available: false,
      note: "Ce café n'existe plus.",
    };
  }
  if (!product.inStock || product.stock <= 0) {
    return {
      id: product.id,
      name: product.name,
      imageUrl: product.imageUrl,
      quantity: stored.quantity,
      available: false,
      note: 'Rupture de stock.',
    };
  }
  const quantity = Math.min(stored.quantity, product.stock);
  let note = '';
  if (quantity < stored.quantity) {
    setQuantity(product.id, quantity);
    note = `Quantité réduite au stock disponible (${product.stock}).`;
  }
  return {
    id: product.id,
    name: product.name,
    imageUrl: product.imageUrl,
    quantity,
    stock: product.stock,
    unitPrice: product.price,
    unitLabel: formatPrice(product.price),
    available: true,
    note,
  };
};

// Ajoute à chaque ligne son sous-total, et calcule le total du panier.
const withTotals = (lines) => {
  const full = lines.map((l) =>
    l.available
      ? { ...l, subtotalLabel: formatPrice(l.unitPrice * l.quantity) }
      : { ...l, subtotalLabel: '' }
  );
  const total = full.reduce((sum, l) => (l.available ? sum + l.unitPrice * l.quantity : sum), 0);
  return {
    lines: full,
    totalLabel: formatPrice(total),
    canOrder: full.some((l) => l.available),
  };
};

Page({
  data: {
    rootStyle: '',
    status: 'loading', // 'loading' | 'ready' | 'empty' | 'error'
    errorMessage: '',
    lines: [],
    totalLabel: '',
    canOrder: false,
  },

  onLoad() {
    const { eventBus } = app.globalData;
    this.setData({ rootStyle: eventBus.getState(STATE_KEYS.ROOT_STYLE) || '' });
  },

  // Un onglet reste en mémoire : on recharge à chaque affichage.
   onShow() {
    const tabBar = typeof this.getTabBar === 'function' && this.getTabBar();
    if (tabBar) {
      tabBar.setData({ selected: 2 });
    }
    this.loadCart();
  },

  async loadCart() {
    const cart = getCart();
    if (!cart.length) {
      this.setData({ status: 'empty', lines: [], totalLabel: '', canOrder: false });
      return;
    }
    // Pas de « Chargement » si des lignes sont déjà affichées : évite le clignotement.
    if (!this.data.lines.length) {
      this.setData({ status: 'loading', errorMessage: '' });
    }
    try {
      const res = await shopAPI.products({
        ids: cart.map((l) => l.productId).join(','),
        limit: 50,
      });
      const byId = {};
      ((res && res.data) || []).forEach((p) => {
        byId[p.id] = p;
      });
      const lines = cart.map((stored) => buildLine(stored, byId[stored.productId]));
      this.setData({ status: 'ready', errorMessage: '', ...withTotals(lines) });
    } catch (err) {
      log.warn('cart failed:', err);
      this.setData({ status: 'error', errorMessage: messageFor(err) });
    }
  },

  handleRetry() {
    this.loadCart();
  },

  changeQuantity(id, delta) {
    const lines = this.data.lines.map((l) => {
      if (l.id !== id || !l.available) {
        return l;
      }
      const max = Math.min(l.stock, MAX_QUANTITY);
      const quantity = Math.max(1, Math.min(max, l.quantity + delta));
      setQuantity(id, quantity);
      return { ...l, quantity, note: '' };
    });
    this.setData(withTotals(lines));
  },

  handleMinus(event) {
    this.changeQuantity(event.currentTarget.dataset.id, -1);
  },

  handlePlus(event) {
    this.changeQuantity(event.currentTarget.dataset.id, 1);
  },

  handleRemove(event) {
    removeFromCart(event.currentTarget.dataset.id);
    this.loadCart();
  },

  handleOpenProduct(event) {
    wx.navigateTo({ url: `/pages/detail/index?id=${event.currentTarget.dataset.id}` });
  },

  handleGoHome() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  // La page Paiement sera créée à l'étape suivante.
   handleCheckout() {
    wx.navigateTo({
      url: '/pages/paiement/index',
      fail: (err) =>
        wx.showModal({
          title: 'Navigation impossible',
          content: String((err && err.errMsg) || err),
          showCancel: false,
        }),
    });
  },
});