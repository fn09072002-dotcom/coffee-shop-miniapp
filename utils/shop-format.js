export const formatPrice = (amount) =>
  `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;