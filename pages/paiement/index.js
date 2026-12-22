// ============================================================================
// PAIEMENT SIMULÉ + CRÉATION DE LA COMMANDE
//
// Règle d'or : un paiement ne doit ni se perdre ni se faire deux fois.
//  - la commande en attente est ENREGISTRÉE AVANT l'appel réseau ;
//  - un réessai renvoie le MÊME transactionId : le serveur ne crée pas de doublon ;
//  - on ne vide le panier qu'après la réponse 201.
//
// États : loading | review | processing | pending | success | blocked | error | loadError
// ============================================================================

import { createLogger } from '../../utils/logger';
import { shopAPI } from '../../utils/apis/shop';
import { formatPrice } from '../../utils/shop-format';
import { ordersAPI } from '../../utils/apis/orders';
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

const SIMULATED_PAYMENT_MS = 1200;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Un identifiant par tentative de paiement : lettres, chiffres, "-" (max 64 caractères).
const makeTransactionId = () =>
  `TXN-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

// Le serveur a clairement refusé (400, 404, 409...) : rien n'a été créé.
// Pas de réponse (status 0) ou erreur serveur (5xx) : on ne sait pas.
const isRefusal = (err) => err && err.status >= 400 && err.status < 500;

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

    // Une commande payée mais pas confirmée par le serveur passe avant tout.
    const pending = getPendingOrder();
    if (pending) {
      this.setData({
        status: 'pending',
        totalLabel: pending.totalLabel || '',
        message:
          "Une commande payée n'a pas encore été confirmée. Ta commande n'est pas perdue : appuie sur « Finaliser ».",
      });
      return;
    }
    this.loadSummary();
  },

  // Relit le panier sur l'API : stock et prix à jour AVANT de payer.
  async loadSummary() {
    const cart = getCart();
    if (!cart.length) {
      this.setData({ status: 'blocked', issues: ['Ton panier est vide.'] });
      return;
    }
    this.setData({ status: 'loading' });
    try {
      const res = await shopAPI.products({
        ids: cart.map((l) => l.productId).join(','),
        limit: 50,
      });
      const byId = {};
      ((res && res.data) || []).forEach((p) => {
        byId[p.id] = p;
      });

      const issues = [];
      const lines = [];
      let total = 0;
      cart.forEach((stored) => {
        const p = byId[stored.productId];
        if (!p) {
          issues.push("Un café de ton panier n'existe plus.");
          return;
        }
        if (!p.inStock || p.stock < stored.quantity) {
          issues.push(`${p.name} : stock insuffisant.`);
          return;
        }
        const subtotal = p.price * stored.quantity;
        total += subtotal;
        lines.push({
          id: p.id,
          name: p.name,
          quantity: stored.quantity,
          unitLabel: formatPrice(p.price),
          subtotalLabel: formatPrice(subtotal),
        });
      });

      if (issues.length) {
        this.setData({ status: 'blocked', issues });
        return;
      }
      this._items = cart.map((l) => ({ productId: l.productId, quantity: l.quantity }));
      this.setData({ status: 'review', lines, totalLabel: formatPrice(total) });
    } catch (err) {
      log.warn('summary failed:', err);
      this.setData({
        status: 'loadError',
        message:
          err && err.status === 0
            ? 'Impossible de joindre le serveur. Vérifie ta connexion.'
            : (err && err.message) || 'Une erreur est survenue.',
      });
    }
  },

  handleRetryLoad() {
    this.loadSummary();
  },

  // Le client confirme, puis le paiement est simulé.
  handlePay() {
    if (this.data.status !== 'review' || this._busy) {
      return;
    }
    wx.showModal({
      title: 'Paiement simulé',
      content: `Confirmer le paiement de ${this.data.totalLabel} ?`,
      confirmText: 'Payer',
      cancelText: 'Annuler',
      success: (res) => {
        if (res.confirm) {
          this.pay();
        }
      },
    });
  },

  async pay() {
    if (this._busy) {
      return;
    }
    this._busy = true;
    this.setData({ status: 'processing', message: 'Paiement en cours…' });
    await sleep(SIMULATED_PAYMENT_MS); // le « paiement »

    // Le paiement est fait : on le note AVANT de parler au serveur.
    const pending = {
      transactionId: makeTransactionId(),
      items: this._items,
      totalLabel: this.data.totalLabel,
    };
    setPendingOrder(pending);
    this._busy = false;
    await this.submit(pending);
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
      // 201 reçu : la commande existe. Seulement maintenant, on nettoie.
      clearPendingOrder();
      clearCart();
      this.setData({
        status: 'success',
        orderId: order && order.id ? String(order.id) : '',
        totalLabel: pending.totalLabel,
      });
    } catch (err) {
      log.warn('create order failed:', err);
      if (isRefusal(err)) {
        // Refus clair du serveur : aucune commande créée, rien à reprendre.
        clearPendingOrder();
        this.setData({
          status: 'error',
          message: (err && err.message) || 'La commande a été refusée.',
        });
      } else {
        // Réseau coupé ou erreur serveur : on garde la commande en attente.
        this.setData({
          status: 'pending',
          totalLabel: pending.totalLabel,
          message:
            'Connexion interrompue. Ta commande est conservée : appuie sur « Finaliser » pour la confirmer, sans être débité une seconde fois.',
        });
      }
    } finally {
      this._busy = false;
    }
  },

  // Même transactionId qu'avant : le serveur renvoie la commande existante.
  handleFinalize() {
    const pending = getPendingOrder();
    if (!pending) {
      this.loadSummary();
      return;
    }
    this.submit(pending);
  },

  handleBackToCart() {
    wx.switchTab({ url: '/pages/panier/index' });
  },

  handleGoHome() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  // La page Commandes sera créée à l'étape suivante.
  handleOpenOrders() {
    wx.switchTab({
      url: '/pages/commandes/index',
      fail: () => wx.showToast({ title: 'Page bientôt disponible', icon: 'none' }),
    });
  },
});