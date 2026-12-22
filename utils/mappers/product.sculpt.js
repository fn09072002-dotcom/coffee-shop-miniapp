// ============================================================================
// SCHEMAS DES PRODUITS ET DES CATEGORIES.
// Transforme la reponse de l'API en modele d'ecran : les pages ne voient
// jamais la forme brute (category imbriquee, prix en nombre...).
// ============================================================================

import { formatPrice } from '../formatters/money.js';

/**
 * Un cafe tel que l'API V2 le renvoie :
 * { id, name, slug, description, origin, intensity, price, imageUrl,
 *   stock, inStock, salesCount, category: { id, name, slug } }
 */
export const ProductSchema = {
  id: '@link.id',
  name: '@link.name',
  description: '@link.description',
  origin: '@link.origin',
  intensity: '@link.intensity',
  imageUrl: '@link.imageUrl',
  price: '@link.price',
  stock: '@link.stock',

  // Achetable seulement s'il est en stock ET qu'il en reste.
  inStock: (data) => data.inStock === true && data.stock > 0,

  // 2500 -> « 2 500 F »
  priceLabel: (data) => formatPrice(data.price),

  categoryName: (data) => (data.category ? data.category.name : ''),
};

/** Une categorie : { id, name, slug, ... } */
export const CategorySchema = {
  id: '@link.id',
  name: '@link.name',
  slug: '@link.slug',
};