// ============================================================================
// CATALOGUE : recherche, filtre par catégorie, tri, pagination par défilement.
// Le serveur fait tout le travail (search, category, sort, page, limit).
// États : loading → ready | empty | error
// ============================================================================

import { createLogger } from '../../utils/logger';
import { shopAPI } from '../../utils/apis/shop';
import { formatPrice } from '../../utils/shop-format';
import { addOneToCart } from '../../utils/shop-storage';

const log = createLogger('catalogue');
const app = getApp();
const { STATE_KEYS } = app.globalData;

const PAGE_SIZE = 12;
const SEARCH_DELAY_MS = 400;

const SORTS = [
  { value: 'newest', label: 'Nouveautés' },
  { value: 'popular', label: 'Populaires' },
  { value: 'price_asc', label: 'Prix croissant' },
  { value: 'price_desc', label: 'Prix décroissant' },
];

const messageFor = (err) =>
  err && err.status === 0
    ? 'Impossible de joindre le serveur. Vérifie ta connexion.'
    : (err && err.message) || 'Une erreur est survenue.';

const toCard = (product) => ({
  id: product.id,
  name: product.name,
  imageUrl: product.imageUrl,
  inStock: product.inStock,
  stock: product.stock,
  categoryName: product.category ? product.category.name : '',
  priceLabel: formatPrice(product.price),
});

Page({
  data: {
    rootStyle: '',
    status: 'loading', // 'loading' | 'ready' | 'empty' | 'error'
    errorMessage: '',
    products: [],
    categories: [],
    sorts: SORTS,
    search: '',
    category: '', // slug, '' = toutes
    sort: 'newest',
    page: 1,
    totalPages: 1,
    loadingMore: false,
    moreFailed: false,
  },

  onLoad(options) {
    const { eventBus } = app.globalData;
    this.setData({
      rootStyle: eventBus.getState(STATE_KEYS.ROOT_STYLE) || '',
      category: options.category ? decodeURIComponent(options.category) : '',
      search: options.search ? decodeURIComponent(options.search) : '',
    });
    this.loadCategories();
    this.loadFirstPage();
  },

  onUnload() {
    clearTimeout(this._searchTimer);
  },

  // Les pastilles sont un confort : si elles échouent, le catalogue marche quand même.
  async loadCategories() {
    try {
      const list = await shopAPI.categories();
      this.setData({ categories: Array.isArray(list) ? list : [] });
    } catch (err) {
      log.warn('categories failed:', err);
    }
  },

  // Chaque réponse porte le numéro de la requête qui l'a demandée : une réponse
  // en retard (ancienne recherche) est ignorée au lieu d'écraser la liste.
  async fetchPage(page) {
    const { search, category, sort } = this.data;
    return shopAPI.products({
      search: search.trim(),
      category,
      sort,
      page,
      limit: PAGE_SIZE,
    });
  },

  async loadFirstPage() {
    const ticket = (this._ticket = (this._ticket || 0) + 1);
    this.setData({ status: 'loading', errorMessage: '', moreFailed: false, page: 1 });
    try {
      const res = await this.fetchPage(1);
      if (ticket !== this._ticket) {
        return;
      }
      const products = ((res && res.data) || []).map(toCard);
      this.setData({
        products,
        status: products.length ? 'ready' : 'empty',
        page: 1,
        totalPages: (res && res.meta && res.meta.totalPages) || 1,
      });
    } catch (err) {
      if (ticket !== this._ticket) {
        return;
      }
      log.warn('catalogue failed:', err);
      this.setData({ status: 'error', errorMessage: messageFor(err) });
    }
  },

  async loadNextPage() {
    const { page, totalPages, loadingMore, status } = this.data;
    if (status !== 'ready' || loadingMore || page >= totalPages) {
      return;
    }
    const ticket = this._ticket;
    this.setData({ loadingMore: true, moreFailed: false });
    try {
      const res = await this.fetchPage(page + 1);
      if (ticket !== this._ticket) {
        return;
      }
      const more = ((res && res.data) || []).map(toCard);
      this.setData({ products: [...this.data.products, ...more], page: page + 1 });
    } catch (err) {
      log.warn('next page failed:', err);
      this.setData({ moreFailed: true });
    } finally {
      this.setData({ loadingMore: false });
    }
  },

  // Fin de la liste atteinte : on charge la page suivante.
  onReachBottom() {
    this.loadNextPage();
  },

  handleSearchInput(event) {
    const search = event.detail.value;
    this.setData({ search });
    clearTimeout(this._searchTimer);
    this._searchTimer = setTimeout(() => this.loadFirstPage(), SEARCH_DELAY_MS);
  },

  handleSearchClear() {
    clearTimeout(this._searchTimer);
    this.setData({ search: '' });
    this.loadFirstPage();
  },

  handleCategory(event) {
    const slug = event.currentTarget.dataset.slug || '';
    if (slug === this.data.category) {
      return;
    }
    this.setData({ category: slug });
    this.loadFirstPage();
  },

  handleSort(event) {
    const sort = event.currentTarget.dataset.sort;
    if (sort === this.data.sort) {
      return;
    }
    this.setData({ sort });
    this.loadFirstPage();
  },

  handleRetry() {
    this.loadFirstPage();
  },

  handleRetryMore() {
    this.loadNextPage();
  },

  handleReset() {
    clearTimeout(this._searchTimer);
    this.setData({ search: '', category: '', sort: 'newest' });
    this.loadFirstPage();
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
    wx.navigateTo({ url: `/pages/detail/index?id=${event.currentTarget.dataset.id}` });
  },
});