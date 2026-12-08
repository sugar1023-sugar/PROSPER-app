
import React, { useState, useEffect } from 'react';
import Cart from './components/Cart';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Header from './components/Header';
import CounterDisplay from './components/CounterDisplay';
import ProgressBar from './components/ProgressBar';
import CounterButtons from './components/CounterButtons';
import StatsCards from './components/StatsCards';
import CounterHistory from './components/CounterHistory';
import ResetConfirmation from './components/ResetConfirmation';
import Products, { type Product, type CartItem } from './components/Products';

function App() {

const [showCart, setShowCart] = useState(false);
const [cart, setCart] = useState<CartItem[]>([]);
const [searchTerm, setSearchTerm] = useState('');
  const addToCart = (product: Product) => {
  setCart(prev => {
    const existingProduct = prev.find(
      item => item.id === product.id
    );

    if (existingProduct) {
      return prev.map(item =>
        item.id === product.id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      );
    }

    return [...prev, { ...product, quantity: 1 }];
  });
};
  const removeFromCart = (index: number) => {
  setCart(prev => prev.filter((_, i) => i !== index));
};
const clearCart = () => {
  const confirmed = window.confirm(
    'Are you sure you want to clear your cart?'
  );

  if (confirmed) {
    setCart([]);
  }
};
const updateQuantity = (index: number, quantity: number) => {
  setCart(prev =>
    prev.map((item, i) =>
      i === index
        ? { ...item, quantity: Math.max(1, quantity) }
        : item
    )
  );
};
  const [count, setCount] = useState<number>(() => {
    const savedCount = localStorage.getItem('counter');

    return savedCount !== null ? Number(savedCount) : 0;
  });

  useEffect(() => {
    localStorage.setItem('counter', String(count));
  }, [count]);

  const [darkMode, setDarkMode] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  // Keep the rest of your existing code here

  const progress = count * 10;

  const increase = () => {
  setCount(c => Math.min(c + 1, 10));

  setHistory(prev => ['Increased counter', ...prev]);
};

  const decrease = () => {
  setCount(c => Math.max(c - 1, 0));

  setHistory(prev => ['Decreased counter', ...prev]);
};

const reset = () => {
  setShowReset(true);
};
const confirmReset = () => {
  setCount(0);
  setShowReset(false);
};
  const clearHistory = () => {
  setHistory([]);
};

  return (
    
<div className={`container py-5 ${darkMode ? 'dark-dashboard' : 'light-dashboard'}`}>
<Navbar
  onCartClick={() => setShowCart(!showCart)}
  searchTerm={searchTerm}
  onSearchChange={setSearchTerm}
/>
{showCart && (
  <Cart
    cart={cart}
    onRemove={removeFromCart}
    onUpdateQuantity={updateQuantity}
    onClearCart={clearCart}
  />
)}

<Hero />
<Products
  onAddToCart={addToCart}
  searchTerm={searchTerm}
/>
 <div className="text-end mb-3">
  <button
    className="btn btn-dark"
    onClick={() => setDarkMode(!darkMode)}
  >
    {darkMode ? '☀️ Light Mode' : '🌙 Dark Mode'}
  </button>
</div>
      <StatsCards
  count={count}
  progress={progress}
  
/>

<CounterHistory
  history={history}
  clearHistory={clearHistory}
/>
{showReset && (
  <ResetConfirmation
    onCancel={() => setShowReset(false)}
    onConfirm={confirmReset}
  />
)}

      <div
        className="card shadow-lg border-0 mx-auto"
        style={{
          maxWidth: '500px',
          borderRadius: '20px'
        }}
      >
        <div className="card-body p-5 text-center">

          <CounterDisplay count={count} />

          <ProgressBar progress={progress} />

          <CounterButtons
            increase={increase}
            decrease={decrease}
            reset={reset}
            count={count}
          />

          {count === 10 && (
            <div className="alert alert-success mt-4 mb-0">
              🎉 Congratulations! Maximum count reached.
            </div>
          )}

          {count === 0 && (
            <div className="alert alert-secondary mt-4 mb-0">
              Counter is currently at zero.
            </div>
          )}

        </div>
      </div>

      <p className="text-center text-muted mt-4 small">
        Built with React, TypeScript and Bootstrap
      </p>

    </div>
  );
}

export default App;
