// Likes et panier, gardés sur l'appareil : l'API n'a aucune route pour eux.
// On ne garde que des identifiants et des quantités, jamais de prix.

const LIKES_KEY = 'shop.likes'; // [17, 9, 1]
const CART_KEY = 'shop.cart'; // [{ productId: 17, quantity: 2 }]

const read = (key) => {
  try {
    const value = wx.getStorageSync(key);
    return Array.isArray(value) ? value : [];
  } catch (e) {
    return [];
  }
};

const write = (key, value) => {
  try {
    wx.setStorageSync(key, value);
  } catch (e) {
    // stockage plein ou indisponible : on ne bloque pas l'écran
  }
};

// ---- Likes ----
export const getLikes = () => read(LIKES_KEY);

export const isLiked = (productId) => getLikes().includes(productId);

// Retourne le nouvel état : true = aimé, false = retiré.
export const toggleLike = (productId) => {
  const likes = getLikes();
  const next = likes.includes(productId)
    ? likes.filter((id) => id !== productId)
    : [...likes, productId];
  write(LIKES_KEY, next);
  return next.includes(productId);
};

// ---- Panier ----
export const getCart = () => read(CART_KEY);

export const cartCount = () => getCart().reduce((sum, line) => sum + line.quantity, 0);

// Ajoute ou cumule une quantité, sans dépasser le stock connu.
export const addToCart = (productId, quantity, stock) => {
  const cart = getCart();
  const line = cart.find((l) => l.productId === productId);
  const total = (line ? line.quantity : 0) + quantity;
  const capped = Math.min(total, stock);
  if (line) {
    line.quantity = capped;
  } else {
    cart.push({ productId, quantity: capped });
  }
  write(CART_KEY, cart);
  return capped;
};

export const setQuantity = (productId, quantity) => {
  const cart = getCart()
    .map((l) => (l.productId === productId ? { ...l, quantity } : l))
    .filter((l) => l.quantity > 0);
  write(CART_KEY, cart);
};

export const removeFromCart = (productId) => {
  write(
    CART_KEY,
    getCart().filter((l) => l.productId !== productId)
  );
};

export const clearCart = () => write(CART_KEY, []);

// ---- Commande en attente (paiement fait, commande peut-être pas encore créée) ----
const PENDING_KEY = 'shop.pendingOrder';
// { transactionId, items: [{ productId, quantity }], totalLabel }

export const getPendingOrder = () => {
  try {
    const value = wx.getStorageSync(PENDING_KEY);
    return value && value.transactionId ? value : null;
  } catch (e) {
    return null;
  }
};

export const setPendingOrder = (order) => write(PENDING_KEY, order);

export const clearPendingOrder = () => {
  try {
    wx.removeStorageSync(PENDING_KEY);
  } catch (e) {
    // rien à faire : la clé n'existait pas ou le stockage est indisponible
  }
};

// ---- Ajout rapide depuis une carte (bouton « + ») ----
const MAX_PER_LINE = 20;

export const quantityInCart = (productId) => {
  const line = getCart().find((l) => l.productId === productId);
  return line ? line.quantity : 0;
};

// Ajoute 1 exemplaire. Retourne false si le plafond (stock ou 20) est déjà atteint.
export const addOneToCart = (productId, stock) => {
  const cap = Math.min(stock, MAX_PER_LINE);
  if (quantityInCart(productId) >= cap) {
    return false;
  }
  addToCart(productId, 1, cap);
  return true;
};