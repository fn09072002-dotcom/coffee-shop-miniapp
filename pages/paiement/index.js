// ============================================================================
// PAIEMENT (docs/17-money-path.md)
// Trace enregistrée AVANT le débit, effacée seulement quand la commande existe.
// V2 : le transactionId de la commande est le txnid renvoyé par le paiement.
// Etat de la trace : paying -> paid -> (effacée) ; uncertain : on ne repaie pas.
// ============================================================================

import { createLogger } from '../../utils/logger';
import { productsAPI } from '../../utils/apis/products';
import { ordersAPI } from '../../utils/apis/orders';
import { nativeService } from '../../utils/apis/native';
import { merchantCode } from '../../utils/payment/rail';
import { isDefinitelyUnpaid } from '../../utils/payment/outcome';
import { formatPrice } from '../../utils/formatters/money';
import {
  getCart,
  clearCart,
  getPendingOrder,
  setPendingOrder,
  clearPendingOrder,
} from '../../utils/shop-storage';

const log = createLogger('paiement');
const app = getApp();
const { STATE_KEYS } = app.globalData;

// Référence de l'achat envoyée au paiement (avant d'avoir le txnid).
const makeOrderRef = () => `CMD-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

Page({
  data: {
    rootStyle: '',
    status: 'loading',
    lines: [],
    totalLabel: '',
    issues: [],
    message: '',
    orderId: '',
  },

  onLoad() {
    const { eventBus } = app.globalData;
    this.setData({ rootStyle: eventBus.getState(STATE_KEYS.ROOT_STYLE) || '' });
    this.resume();
  },

  // Une trace existante passe avant tout nouveau paiement.
  resume() {
    const pending = getPendingOrder();
    if (!pending) {
      this.loadSummary();
      return;
    }
    if (pending.state === 'paying' || pending.state === 'uncertain') {
      this.showUncertain(pending);
      return;
    }
    this.showPaid(pending, 'Ton paiement est fait, la commande reste à confirmer.');
  },

  showUncertain(pending) {
    this.setData({
      status: 'uncertain',
      totalLabel: pending.totalLabel,
      message: `Nous ne savons pas si tu as été débité. Ne paie pas une seconde fois. Vérifie ton historique Orange Money. Référence : ${pending.transactionId}`,
    });
  },

  showPaid(pending, message) {
    this.setData({ status: 'pending', totalLabel: pending.totalLabel, message });
  },

  // Stock et prix à jour AVANT de payer.
  async loadSummary() {
    const cart = getCart();
    if (!cart.length) {
      this.setData({ status: 'blocked', issues: ['Ton panier est vide.'] });
      return;
    }
    this.setData({ status: 'loading' });
    try {
      const products = await productsAPI.byIds(cart.map((l) => l.productId));
      const issues = [];
      const lines = [];
      let total = 0;
      cart.forEach((stored) => {
        const p = products.find((item) => item.id === stored.productId);
        if (!p) {
          issues.push("Un café de ton panier n'existe plus.");
          return;
        }
        if (!p.inStock || p.stock < stored.quantity) {
          issues.push(`${p.name} : stock insuffisant.`);
          return;
        }
        total += p.price * stored.quantity;
        lines.push({
          id: p.id,
          name: p.name,
          quantity: stored.quantity,
          unitLabel: p.priceLabel,
          subtotalLabel: formatPrice(p.price * stored.quantity),
        });
      });
      if (issues.length) {
        this.setData({ status: 'blocked', issues });
        return;
      }
      this._amount = total;
      this._items = cart.map((l) => ({ productId: l.productId, quantity: l.quantity }));
      this.setData({ status: 'review', lines, totalLabel: formatPrice(total) });
    } catch (err) {
      log.warn('summary failed:', err);
      this.setData({ status: 'loadError', message: (err && err.message) || 'Erreur réseau.' });
    }
  },

  handleRetryLoad() {
    this.loadSummary();
  },

  async handlePay() {
    if (this.data.status !== 'review' || this._busy) {
      return;
    }
    const code = merchantCode();
    if (code === '0') {
      this.setData({ status: 'error', message: 'Paiement indisponible. Rien n’a été débité.' });
      return;
    }
    const orderRef = makeOrderRef();
    const pending = {
      transactionId: orderRef, // remplacé par le txnid après le paiement
      items: this._items,
      totalLabel: this.data.totalLabel,
      state: 'paying',
    };
    setPendingOrder(pending);
    if (!getPendingOrder()) {
      this.setData({ status: 'error', message: 'Stockage indisponible. Rien n’a été débité.' });
      return;
    }

    this._busy = true;
    this.setData({ status: 'processing', message: 'Paiement en cours…' });
    let result;
    try {
      result = await nativeService.pay({
        amount: this._amount,
        receiver: code,
        receiverName: 'Café Shop',
        orderId: orderRef,
        reference: orderRef,
        description: 'Achat de cafés',
      });
    } catch (err) {
      this._busy = false;
      log.warn('payment failed:', err);
      if (isDefinitelyUnpaid(err)) {
        clearPendingOrder();
        this.setData({ status: 'review' });
        wx.showToast({ title: 'Paiement non effectué', icon: 'none' });
      } else {
        const uncertain = { ...pending, state: 'uncertain' };
        setPendingOrder(uncertain);
        this.showUncertain(uncertain);
      }
      return;
    }

    this._busy = false;
    if (!result || !result.txnid) {
      const uncertain = { ...pending, state: 'uncertain' };
      setPendingOrder(uncertain);
      this.showUncertain(uncertain);
      return;
    }
    const paid = { ...pending, transactionId: result.txnid, state: 'paid' };
    setPendingOrder(paid);
    await this.submit(paid);
  },

  async submit(pending) {
    if (this._busy) {
      return;
    }
    this._busy = true;
    this.setData({ status: 'processing', message: 'Envoi de la commande…' });
    try {
      const order = await ordersAPI.create({
        transactionId: pending.transactionId,
        items: pending.items,
      });
      clearPendingOrder();
      clearCart();
      this.setData({
        status: 'success',
        orderId: order && order.id ? String(order.id) : '',
        totalLabel: pending.totalLabel,
      });
    } catch (err) {
      // Le client a payé : on garde la trace, quelle que soit l'erreur.
      log.warn('create order failed:', err);
      this.showPaid(
        pending,
        `Ton paiement est fait mais la commande n’est pas confirmée (${err.message}). Réessaie. Référence : ${pending.transactionId}`
      );
    } finally {
      this._busy = false;
    }
  },

  // Même txnid qu'avant : le serveur renvoie la commande existante.
  handleFinalize() {
    const pending = getPendingOrder();
    if (pending && pending.state === 'paid') {
      this.submit(pending);
      return;
    }
    this.resume();
  },

  handleRefresh() {
    this.resume();
  },

  handleBackToCart() {
    wx.switchTab({ url: '/pages/panier/index' });
  },

  handleGoHome() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  handleOpenOrders() {
    wx.switchTab({ url: '/pages/commandes/index' });
  },
});