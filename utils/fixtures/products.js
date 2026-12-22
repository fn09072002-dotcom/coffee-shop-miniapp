// ============================================================================
// FIXTURES des produits et des categories (forme de l'API, pas du modele).
// Servies UNIQUEMENT si config.USE_MOCKS est vrai.
// ============================================================================

/** @type {ReadonlyArray<Object>} */
export const PRODUCTS_FIXTURE = Object.freeze([
  {
    id: 17,
    name: 'Café Touba Traditionnel',
    slug: 'touba-traditionnel',
    description: 'Torréfié avec le djar (poivre de Guinée) et le clou de girofle.',
    origin: 'Sénégal',
    intensity: 4,
    price: 2500,
    imageUrl: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800&q=80&auto=format&fit=crop',
    stock: 99997,
    inStock: true,
    salesCount: 213,
    category: { id: 6, name: 'Café Touba', slug: 'cafe-touba' },
  },
  {
    id: 1,
    name: "Moka d'Éthiopie",
    slug: 'moka-ethiopie',
    description: 'Notes florales de jasmin et de fruits rouges, acidité vive.',
    origin: 'Éthiopie',
    intensity: 2,
    price: 6500,
    imageUrl: 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?w=800&q=80&auto=format&fit=crop',
    stock: 39999,
    inStock: true,
    salesCount: 129,
    category: { id: 1, name: 'Arabica', slug: 'arabica' },
  },
  {
    id: 99,
    name: 'Café en rupture (test)',
    slug: 'rupture-test',
    description: 'Produit de test sans stock.',
    origin: 'Test',
    intensity: 3,
    price: 3000,
    imageUrl: '',
    stock: 0,
    inStock: false,
    salesCount: 0,
    category: { id: 3, name: 'Assemblages', slug: 'assemblage' },
  },
]);

/** @type {ReadonlyArray<Object>} */
export const CATEGORIES_FIXTURE = Object.freeze([
  { id: 1, name: 'Arabica', slug: 'arabica' },
  { id: 3, name: 'Assemblages', slug: 'assemblage' },
  { id: 6, name: 'Café Touba', slug: 'cafe-touba' },
]);