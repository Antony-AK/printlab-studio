import { createContext, useContext, useState, useEffect } from 'react';

const CartContext = createContext(null);
const CART_KEY = 'dh_cart_items';

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem(CART_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  }, [items]);

  const addItem = (item) => {
    setItems((prev) => [
      ...prev,
      {
        cartItemId: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        ...item
      }
    ]);
  };

  const removeItem = (cartItemId) => {
    setItems((prev) => prev.filter((i) => i.cartItemId !== cartItemId));
  };

  const clearCart = () => setItems([]);

  const totals = items.reduce(
    (acc, item) => {
      acc.subtotalPaise += item.pricing?.subtotalPaise || 0;
      acc.discountPaise += item.pricing?.discountPaise || 0;
      acc.taxPaise += item.pricing?.taxPaise || 0;
      acc.totalPaise += item.pricing?.totalPaise || 0;
      return acc;
    },
    { subtotalPaise: 0, discountPaise: 0, taxPaise: 0, totalPaise: 0 }
  );

  return (
    <CartContext.Provider value={{ items, addItem, removeItem, clearCart, totals }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
