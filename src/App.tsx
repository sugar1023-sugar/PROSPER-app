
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
import AddProduct from './components/AddProduct';

type AuthUser = {
  id: number;
  name: string;
  email: string;
  role: string;
  createdAt: number;
};

function App() {

const [showCart, setShowCart] = useState(false);
const [cart, setCart] = useState<CartItem[]>([]);
const [email, setEmail] = useState('');
const [subscribed, setSubscribed] = useState(false);
const [searchTerm, setSearchTerm] = useState('');
const [newProduct, setNewProduct] = useState<Product | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('techstore_token'));
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [showLogin, setShowLogin] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [registerName, setRegisterName] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    if (!token) {
      setAuthUser(null);
      return;
    }

    fetch('http://localhost:3000/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Your session has expired. Please log in again.');
        }
        setAuthUser(data.user);
      })
      .catch(() => {
        localStorage.removeItem('techstore_token');
        setToken(null);
        setAuthUser(null);
      });
  }, [token]);

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthMessage('');
    setAuthLoading(true);

    try {
      const response = await fetch('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Login failed. Please check your details.');
      }

      localStorage.setItem('techstore_token', data.token);
      setToken(data.token);
      setAuthUser(data.user);
      setLoginPassword('');
      setShowLogin(false);
      setAuthMessage('');
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthMessage('');
    setAuthLoading(true);

    try {
      const response = await fetch('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: registerName,
          email: loginEmail,
          password: loginPassword
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Registration failed.');
      }

      localStorage.setItem('techstore_token', data.token);
      setToken(data.token);
      setAuthUser(data.user);
      setLoginPassword('');
      setRegisterName('');
      setShowRegister(false);
      setShowLogin(false);
      setAuthMessage('');
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : 'Registration failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await fetch('http://localhost:3000/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (error) {
        console.error('Logout request failed:', error);
      }
    }

    localStorage.removeItem('techstore_token');
    setToken(null);
    setAuthUser(null);
    setNewProduct(null);
  };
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
  user={authUser}
  onLoginClick={() => {
    setAuthMessage('');
    setShowLogin(true);
  }}
  onLogoutClick={handleLogout}
/>

{showLogin && (
  <div className="product-details">
    <div className="product-details-content" style={{ maxWidth: '450px', margin: '10vh auto', padding: '2rem' }}>
      <button type="button" onClick={() => setShowLogin(false)} style={{ float: 'right' }}>
        Close
      </button>
      <h2 className="mb-3">{showRegister ? 'Create Your TechStore Account' : 'Login to TechStore'}</h2>

      <form onSubmit={showRegister ? handleRegister : handleLogin}>
        {showRegister && (
          <input
            className="form-control mb-3"
            type="text"
            placeholder="Full name"
            value={registerName}
            onChange={(event) => setRegisterName(event.target.value)}
            required
          />
        )}
        <input
          className="form-control mb-3"
          type="email"
          placeholder="Email address"
          value={loginEmail}
          onChange={(event) => setLoginEmail(event.target.value)}
          required
        />
        <input
          className="form-control mb-3"
          type="password"
          placeholder="Password (minimum 8 characters)"
          value={loginPassword}
          onChange={(event) => setLoginPassword(event.target.value)}
          minLength={8}
          required
        />
        {authMessage && <p className="text-danger mb-3">{authMessage}</p>}
        <button className="btn btn-dark w-100" type="submit" disabled={authLoading}>
          {authLoading
            ? (showRegister ? 'Creating account...' : 'Logging in...')
            : (showRegister ? 'Create Account' : 'Login')}
        </button>
      </form>

      <p className="mt-3 text-center">
        {showRegister ? 'Already have an account?' : "Don't have an account?"}
        {' '}
        <button
          type="button"
          className="btn btn-link"
          onClick={() => {
            setShowRegister(!showRegister);
            setAuthMessage('');
            setLoginPassword('');
          }}
        >
          {showRegister ? 'Login' : 'Create Account'}
        </button>
      </p>
    </div>
  </div>
)}
{showCart && (
  <Cart
    cart={cart}
    onRemove={removeFromCart}
    onUpdateQuantity={updateQuantity}
    onClearCart={clearCart}
  />
)}

<Hero />
<div className="promo-banner">
  <div className="promo-content">
    <span className="promo-tag">SPECIAL OFFER</span>
    <h2>Upgrade Your Tech Today!</h2>
    <p>
      Discover amazing deals on smartphones, laptops and accessories.
    </p>
    <button
      onClick={() =>
        document.getElementById('product-list')?.scrollIntoView({
          behavior: 'smooth',
        })
      }
    >
      Shop Now →
    </button>
    </div>

  <div className="promo-image">
    <img
      src="https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=500"
      alt="Featured smartphone"
    />
  </div>
</div>

{/* Customer Benefits */}
<div className="benefits-section">
  <div className="benefit-card">
    <span>🚚</span>
    <h3>Fast Delivery</h3>
    <p>Get your orders delivered quickly.</p>
  </div>

  <div className="benefit-card">
    <span>🛡️</span>
    <h3>Secure Payments</h3>
    <p>Shop confidently with secure checkout.</p>
  </div>

  <div className="benefit-card">
    <span>🎧</span>
    <h3>24/7 Support</h3>
    <p>We're always here to help you.</p>
  </div>
</div>

{authUser?.role === 'admin' && token && (
  <AddProduct token={token} onProductAdded={setNewProduct} />
)}

<Products
  onAddToCart={addToCart}
  searchTerm={searchTerm}
  newProduct={newProduct}
  token={token}
  isAdmin={authUser?.role === 'admin'}
/>
{/* Newsletter Section */}
<div className="newsletter-section">
  <h2>Stay Updated with TechStore</h2>
  <p>
    Subscribe to receive updates about new products,
    exclusive offers and special deals.
  </p>

  <form
  className="newsletter-form"
  onSubmit={(event) => {
    event.preventDefault();
    setSubscribed(true);
  }}
>
  <input
    type="email"
    placeholder="Enter your email address"
    value={email}
    onChange={(event) => {
      setEmail(event.target.value);
      setSubscribed(false);
    }}
    required
  />

  <button type="submit">
    Subscribe
  </button>
</form>

{subscribed && (
  <p className="subscribe-success">
    🎉 Thank you for subscribing to TechStore!
  </p>
)}
</div>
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

      {/* TechStore Footer */}
<footer className="techstore-footer">
  <div className="footer-content">

    <div className="footer-about">
      <h2>TechStore.</h2>
      <p>
        Your trusted destination for quality electronics,
        modern gadgets and amazing deals.
      </p>
    </div>

    <div className="footer-links">
      <h3>Quick Links</h3>
      <a href="#home">Home</a>
      <a href="#product-list">Products</a>
      <a href="#product-list">Shop Now</a>
    </div>

    <div className="footer-contact">
      <h3>Customer Support</h3>
      <p>Email: support@techstore.com</p>
      <p>We're here to help you.</p>
    </div>

  </div>

  <div className="footer-bottom">
    <p>© 2026 TechStore. All rights reserved.</p>
  </div>
</footer>

    </div>
  );
}

export default App;
