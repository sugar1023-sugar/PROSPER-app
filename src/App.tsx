
import React, { useState, useEffect, useRef } from 'react';
import { API_BASE_URL } from './api';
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
import AdminOrders from './components/AdminOrders';
import AdminDashboard from './components/AdminDashboard';
import MyOrders from './components/MyOrders';
import Wishlist from './components/Wishlist';
import Arcade from './components/Arcade';
import SnakeGame from './components/SnakeGame';
import BrainBlocks from './components/BrainBlocks';
import ChessHub from './components/ChessHub';

type AuthUser = {
  id: number | string;
  name: string;
  email: string;
  role: string;
  createdAt: number;
};

const WISHLIST_PENDING_REMOVALS_KEY = 'techstore_wishlist_pending_removals';
const PRODUCT_OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

const wishlistPendingRemovalsStorageKey = (userId: string | number) =>
  `${WISHLIST_PENDING_REMOVALS_KEY}:${encodeURIComponent(String(userId))}`;

const readPendingWishlistRemovalIds = (userId: string | number): string[] => {
  const storageKey = wishlistPendingRemovalsStorageKey(userId);
  try {
    const storedValue = localStorage.getItem(storageKey);
    if (!storedValue) return [];

    const parsed: unknown = JSON.parse(storedValue);
    if (!Array.isArray(parsed)) {
      localStorage.removeItem(storageKey);
      return [];
    }

    const validIds = [...new Set(
      parsed.filter((value): value is string =>
        typeof value === 'string' && PRODUCT_OBJECT_ID_PATTERN.test(value)
      )
    )];
    if (validIds.length !== parsed.length) {
      if (validIds.length) {
        localStorage.setItem(storageKey, JSON.stringify(validIds));
      } else {
        localStorage.removeItem(storageKey);
      }
    }
    return validIds;
  } catch {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Storage can be unavailable in restricted browser contexts.
    }
    return [];
  }
};

const writePendingWishlistRemovalIds = (userId: string | number, productIds: string[]) => {
  const storageKey = wishlistPendingRemovalsStorageKey(userId);
  try {
    const validIds = [...new Set(productIds.filter(id => PRODUCT_OBJECT_ID_PATTERN.test(id)))];
    if (validIds.length) {
      localStorage.setItem(storageKey, JSON.stringify(validIds));
    } else {
      localStorage.removeItem(storageKey);
    }
  } catch {
    // The React state remains usable if browser storage is unavailable.
  }
};

function App() {

const [showCart, setShowCart] = useState(
  () => window.location.pathname === '/cart'
);
const [showCheckout, setShowCheckout] = useState(
  () => window.location.pathname === '/checkout'
);
const [showAdminOrders, setShowAdminOrders] = useState(
  () => window.location.pathname === '/admin/orders'
);
const [showAdminDashboard, setShowAdminDashboard] = useState(
  () => window.location.pathname === '/admin'
);
const [showMyOrders, setShowMyOrders] = useState(
  () => window.location.pathname === '/my-orders'
);
const [showWishlist, setShowWishlist] = useState(
  () => window.location.pathname === '/wishlist'
);
const [showArcade, setShowArcade] = useState(
  () => window.location.pathname === '/arcade'
);
const [showSnake, setShowSnake] = useState(
  () => window.location.pathname === '/arcade/snake'
);
const [showBrainBlocks, setShowBrainBlocks] = useState(
  () => window.location.pathname === '/arcade/brain-blocks'
);
const [showChess, setShowChess] = useState(
  () => window.location.pathname === '/arcade/chess'
);
const [checkoutLoading, setCheckoutLoading] = useState(false);
const [checkoutError, setCheckoutError] = useState('');
const [orderNumber, setOrderNumber] = useState('');
const [checkoutSuccess, setCheckoutSuccess] = useState(false);
const [deliveryDetails, setDeliveryDetails] = useState({
  fullName: '',
  phone: '',
  address: '',
  city: ''
});

const openCart = () => {
  window.history.pushState({}, '', '/cart');
  setShowSnake(false);
  setShowBrainBlocks(false);
  setShowChess(false);
  setShowArcade(false);
  setShowCart(true);
  setShowCheckout(false);
  setShowAdminOrders(false);
  setShowAdminDashboard(false);
  setShowMyOrders(false);
  setShowWishlist(false);
};

const openHome = () => {
  window.history.pushState({}, '', '/');
  setShowSnake(false);
  setShowBrainBlocks(false);
  setShowChess(false);
  setShowArcade(false);
  setShowCart(false);
  setShowCheckout(false);
  setShowAdminOrders(false);
  setShowAdminDashboard(false);
  setShowMyOrders(false);
  setShowWishlist(false);
};

const openArcade = () => {
  window.history.pushState({}, '', '/arcade');
  setShowSnake(false);
  setShowBrainBlocks(false);
  setShowChess(false);
  setShowArcade(true);
  setShowCart(false);
  setShowCheckout(false);
  setShowAdminOrders(false);
  setShowAdminDashboard(false);
  setShowMyOrders(false);
  setShowWishlist(false);
};

const openCheckout = () => {
  setShowSnake(false);
  setShowBrainBlocks(false);
  setShowChess(false);
  setShowArcade(false);
  setCheckoutError('');
  setCheckoutSuccess(false);
  window.history.pushState({}, '', '/checkout');
  setShowCart(false);
  setShowCheckout(true);
  setShowAdminOrders(false);
  setShowAdminDashboard(false);
  setShowMyOrders(false);
  setShowWishlist(false);
};

const returnToCart = () => {
  window.history.pushState({}, '', '/cart');
  setShowSnake(false);
  setShowBrainBlocks(false);
  setShowChess(false);
  setShowArcade(false);
  setShowCart(true);
  setShowCheckout(false);
  setShowAdminOrders(false);
  setShowAdminDashboard(false);
  setShowMyOrders(false);
  setShowWishlist(false);
};

const openAdminOrders = () => {
  if (authUser?.role !== 'admin' || !token) return;
  setShowSnake(false);
  setShowBrainBlocks(false);
  setShowChess(false);
  setShowArcade(false);
  window.history.pushState({}, '', '/admin/orders');
  setShowCart(false);
  setShowCheckout(false);
  setShowAdminOrders(true);
  setShowAdminDashboard(false);
  setShowMyOrders(false);
  setShowWishlist(false);
};

const openAdminDashboard = () => {
  if (authUser?.role !== 'admin' || !token) return;
  setShowSnake(false);
  setShowBrainBlocks(false);
  setShowChess(false);
  setShowArcade(false);
  window.history.pushState({}, '', '/admin');
  setShowCart(false);
  setShowCheckout(false);
  setShowAdminOrders(false);
  setShowAdminDashboard(true);
  setShowMyOrders(false);
  setShowWishlist(false);
};

const openMyOrders = () => {
  if (authUser?.role !== 'customer' || !token) return;
  setShowSnake(false);
  setShowBrainBlocks(false);
  setShowChess(false);
  setShowArcade(false);
  window.history.pushState({}, '', '/my-orders');
  setShowCart(false);
  setShowCheckout(false);
  setShowAdminOrders(false);
  setShowAdminDashboard(false);
  setShowMyOrders(true);
  setShowWishlist(false);
};

const openWishlist = () => {
  if (authUser?.role !== 'customer' || !token) return;
  setShowSnake(false);
  setShowBrainBlocks(false);
  setShowChess(false);
  setShowArcade(false);
  window.history.pushState({}, '', '/wishlist');
  setShowCart(false);
  setShowCheckout(false);
  setShowAdminOrders(false);
  setShowAdminDashboard(false);
  setShowMyOrders(false);
  setShowWishlist(true);
};

useEffect(() => {
  const handleBack = () => {
    setShowCart(window.location.pathname === '/cart');
    setShowCheckout(window.location.pathname === '/checkout');
    setShowAdminOrders(window.location.pathname === '/admin/orders');
    setShowAdminDashboard(window.location.pathname === '/admin');
    setShowMyOrders(window.location.pathname === '/my-orders');
    setShowWishlist(window.location.pathname === '/wishlist');
    setShowArcade(window.location.pathname === '/arcade');
    setShowSnake(window.location.pathname === '/arcade/snake');
    setShowBrainBlocks(window.location.pathname === '/arcade/brain-blocks');
    setShowChess(window.location.pathname === '/arcade/chess');
  };
  window.addEventListener('popstate', handleBack);
  return () => window.removeEventListener('popstate', handleBack);
}, []);
const [cart, setCart] = useState<CartItem[]>(() => {
  try {
    const savedCart = localStorage.getItem('techstore_cart');
    return savedCart ? JSON.parse(savedCart) as CartItem[] : [];
  } catch {
    return [];
  }
});

useEffect(() => {
  localStorage.setItem('techstore_cart', JSON.stringify(cart));
}, [cart]);
const [searchTerm, setSearchTerm] = useState('');
const [newProduct, setNewProduct] = useState<Product | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('techstore_token'));
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [wishlistError, setWishlistError] = useState('');
  const [wishlistRefreshKey, setWishlistRefreshKey] = useState(0);
  const [pendingWishlistRemovalIds, setPendingWishlistRemovalIds] = useState<string[]>([]);
  const [pendingWishlistRemovalUserId, setPendingWishlistRemovalUserId] = useState<string | null>(null);
  const wishlistMutationVersion = useRef(0);
  const wishlistOwnerRef = useRef('');
  const wishlistCartAddedRef = useRef<{ userId: string | null; productIds: Set<string> }>({
    userId: null,
    productIds: new Set(),
  });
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

    fetch(`${API_BASE_URL}/api/auth/me`, {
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

  useEffect(() => {
    if (!token || authUser?.role !== 'customer') {
      setPendingWishlistRemovalIds([]);
      setPendingWishlistRemovalUserId(null);
      wishlistCartAddedRef.current = { userId: null, productIds: new Set() };
      return;
    }

    const userId = String(authUser.id);
    const pendingIds = readPendingWishlistRemovalIds(authUser.id);
    setPendingWishlistRemovalUserId(userId);
    setPendingWishlistRemovalIds(pendingIds);
    wishlistCartAddedRef.current = { userId, productIds: new Set(pendingIds) };
  }, [token, authUser?.id, authUser?.role]);

  useEffect(() => {
    if (!token || authUser?.role !== 'customer') {
      wishlistOwnerRef.current = '';
      setWishlist([]);
      setWishlistLoading(false);
      setWishlistError('');
      return;
    }

    let active = true;
    const ownerKey = `${token}:${authUser.id}`;
    wishlistOwnerRef.current = ownerKey;
    const requestVersion = wishlistMutationVersion.current;
    setWishlist([]);
    setWishlistLoading(true);
    setWishlistError('');

    fetch(`${API_BASE_URL}/api/wishlist`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Unable to load your wishlist.');
        }
        if (!Array.isArray(data.items)) {
          throw new Error('The wishlist response was invalid.');
        }
        if (active && requestVersion === wishlistMutationVersion.current) {
          setWishlist(data.items);
        }
      })
      .catch(error => {
        if (active && requestVersion === wishlistMutationVersion.current) {
          setWishlistError(error instanceof Error ? error.message : 'Unable to load your wishlist.');
        }
      })
      .finally(() => {
        if (active && requestVersion === wishlistMutationVersion.current) {
          setWishlistLoading(false);
        }
      });

    return () => {
      active = false;
      if (wishlistOwnerRef.current === ownerKey) wishlistOwnerRef.current = '';
    };
  }, [token, authUser?.id, authUser?.role, wishlistRefreshKey]);

  const removeWishlistProduct = async (productId: string) => {
    if (!token || authUser?.role !== 'customer') {
      throw new Error('Please log in with a customer account to update your wishlist.');
    }

    const ownerKey = `${token}:${authUser.id}`;
    wishlistMutationVersion.current += 1;
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/wishlist/${encodeURIComponent(productId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await response.json();
      if (!response.ok && response.status !== 404) {
        throw new Error(data.error || 'Unable to remove this product from your wishlist.');
      }
    } catch (error) {
      if (wishlistOwnerRef.current === ownerKey) {
        setWishlistRefreshKey(current => current + 1);
      }
      throw error;
    }

    if (wishlistOwnerRef.current !== ownerKey) return;
    if (wishlistCartAddedRef.current.userId === String(authUser.id)) {
      wishlistCartAddedRef.current.productIds.delete(productId);
    }
    const remainingPendingIds = readPendingWishlistRemovalIds(authUser.id)
      .filter(id => id !== productId);
    writePendingWishlistRemovalIds(authUser.id, remainingPendingIds);
    setPendingWishlistRemovalIds(current => current.filter(id => id !== productId));
    setWishlist(current => current.filter(product => product._id !== productId));
    setWishlistLoading(false);
    setWishlistError('');
  };

  const toggleWishlistProduct = async (product: Product) => {
    if (!token || authUser?.role !== 'customer') {
      setAuthMessage('Please log in with a customer account to save products to your wishlist.');
      setShowRegister(false);
      setShowLogin(true);
      return;
    }
    if (!product._id) {
      throw new Error('This product cannot be saved because it has no valid product ID.');
    }

    if (wishlist.some(item => item._id === product._id)) {
      await removeWishlistProduct(product._id);
      return;
    }

    const ownerKey = `${token}:${authUser.id}`;
    wishlistMutationVersion.current += 1;
    let data: { error?: string; product?: Product };
    try {
      const response = await fetch(`${API_BASE_URL}/api/wishlist`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ productId: product._id }),
      });
      data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to save this product to your wishlist.');
      }
    } catch (error) {
      if (wishlistOwnerRef.current === ownerKey) {
        setWishlistRefreshKey(current => current + 1);
      }
      throw error;
    }

    if (wishlistOwnerRef.current !== ownerKey) return;
    const savedProduct = data.product?._id ? data.product : product;
    setWishlist(current => (
      current.some(item => item._id === product._id)
        ? current
        : [savedProduct, ...current]
    ));
    setWishlistLoading(false);
    setWishlistError('');
  };

  const moveWishlistProductToCart = async (
    product: Product,
    selectedSize: string,
    selectedColor: string
  ) => {
    if (!product._id) {
      throw new Error('This wishlist item is unavailable because it has no valid product ID.');
    }
    if (!token || authUser?.role !== 'customer') {
      throw new Error('Please log in with a customer account to move items to your cart.');
    }
    const ownerKey = `${token}:${authUser.id}`;
    const userId = String(authUser.id);
    const persistedPendingIds = readPendingWishlistRemovalIds(authUser.id);
    if (wishlistCartAddedRef.current.userId !== userId) {
      wishlistCartAddedRef.current = {
        userId,
        productIds: new Set(persistedPendingIds),
      };
      setPendingWishlistRemovalUserId(userId);
      setPendingWishlistRemovalIds(persistedPendingIds);
    } else {
      wishlistCartAddedRef.current.productIds = new Set(persistedPendingIds);
    }

    if (wishlistCartAddedRef.current.productIds.has(product._id)) {
      await removeWishlistProduct(product._id);
      return;
    }

    const catalogResponse = await fetch(`${API_BASE_URL}/api/products`);
    const catalog = await catalogResponse.json();
    if (!catalogResponse.ok) {
      throw new Error(catalog.error || 'Unable to check current product availability.');
    }
    if (!Array.isArray(catalog)) {
      throw new Error('The product catalogue response was invalid.');
    }
    if (wishlistOwnerRef.current !== ownerKey) {
      throw new Error('Your account changed. Please retry moving this product to your cart.');
    }

    const currentProduct = (catalog as Product[]).find(item => item._id === product._id);
    if (!currentProduct) {
      await removeWishlistProduct(product._id);
      throw new Error('This product is no longer available and has been removed from your wishlist.');
    }

    const requiresSize = currentProduct.category === 'Clothing' && Boolean(currentProduct.sizes?.length);
    const requiresColor = currentProduct.category === 'Clothing' && Boolean(currentProduct.colors?.length);
    if (requiresSize && (!selectedSize || !currentProduct.sizes?.includes(selectedSize))) {
      setWishlist(current => current.map(item => item._id === product._id ? currentProduct : item));
      throw new Error('Product options changed. Please select an available size before moving it to your cart.');
    }
    if (requiresColor && (!selectedColor || !currentProduct.colors?.includes(selectedColor))) {
      setWishlist(current => current.map(item => item._id === product._id ? currentProduct : item));
      throw new Error('Product options changed. Please select an available colour before moving it to your cart.');
    }

    addToCart({
      ...currentProduct,
      selectedSize: requiresSize ? selectedSize : '',
      selectedColor: requiresColor ? selectedColor : '',
    });
    wishlistCartAddedRef.current.productIds.add(product._id);
    const pendingIds = [...wishlistCartAddedRef.current.productIds];
    writePendingWishlistRemovalIds(authUser.id, pendingIds);
    setPendingWishlistRemovalUserId(userId);
    setPendingWishlistRemovalIds(pendingIds);
    try {
      await removeWishlistProduct(product._id);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to remove this product from your wishlist.';
      throw new Error(`The product was added to your cart, but wishlist removal failed. Retry to remove it from your wishlist. It will not be added to your cart again. ${message}`);
    }
  };

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthMessage('');
    setAuthLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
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
      wishlistOwnerRef.current = '';
      setWishlist([]);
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
      const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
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
      wishlistOwnerRef.current = '';
      setWishlist([]);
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
        await fetch(`${API_BASE_URL}/api/auth/logout`, {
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
    wishlistOwnerRef.current = '';
    setWishlist([]);
    setWishlistError('');
    setNewProduct(null);
  };
  const addToCart = (product: Product & {
    selectedSize?: string;
    selectedColor?: string;
  }) => {
    setCart(prev => {
      const existingProduct = prev.find(item =>
        item.id === product.id &&
        item.selectedSize === (product.selectedSize || '') &&
        item.selectedColor === (product.selectedColor || '')
      );

      if (existingProduct) {
        return prev.map(item =>
          item.id === product.id &&
          item.selectedSize === (product.selectedSize || '') &&
          item.selectedColor === (product.selectedColor || '')
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...prev, {
        ...product,
        selectedSize: product.selectedSize || '',
        selectedColor: product.selectedColor || '',
        quantity: 1
      }];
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


  const handleCheckout = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (checkoutLoading) return;

    if (!token) {
      setCheckoutError('Please log in before placing your order.');
      setShowLogin(true);
      return;
    }

    if (cart.length === 0) {
      setCheckoutError('Your cart is empty.');
      return;
    }

    setCheckoutLoading(true);
    setCheckoutError('');

    try {
      const response = await fetch(`${API_BASE_URL}/api/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          items: cart.map(item => ({
            productId: item._id || item.id,
            quantity: item.quantity,
            size: item.selectedSize || '',
            color: item.selectedColor || ''
          })),
          delivery: deliveryDetails
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Could not place your order.');
      }

      setOrderNumber(data.order.id);
      setCheckoutSuccess(true);
      setCart([]);
    } catch (error) {
      setCheckoutError(
        error instanceof Error ? error.message : 'Something went wrong.'
      );
    } finally {
      setCheckoutLoading(false);
    }
  };

  return (
    
<div className={`container py-5 ${darkMode ? 'dark-dashboard' : 'light-dashboard'}`}>
<Navbar
  onCartClick={openCart}
  onHomeClick={openHome}
  onAdminOrdersClick={openAdminOrders}
  onAdminDashboardClick={openAdminDashboard}
  onMyOrdersClick={openMyOrders}
  onWishlistClick={openWishlist}
  onArcadeClick={openArcade}
  searchTerm={searchTerm}
  onSearchChange={setSearchTerm}
  cartCount={cart.reduce((count, item) => count + item.quantity, 0)}
  wishlistCount={wishlist.length}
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
          <>
            <label className="form-field-label" htmlFor="auth-full-name">Full name</label>
            <input
              id="auth-full-name"
              className="form-control mb-3"
              type="text"
              autoComplete="name"
              value={registerName}
              onChange={(event) => setRegisterName(event.target.value)}
              required
            />
          </>
        )}
        <label className="form-field-label" htmlFor="auth-email">Email address</label>
        <input
          id="auth-email"
          className="form-control mb-3"
          type="email"
          autoComplete="email"
          value={loginEmail}
          onChange={(event) => setLoginEmail(event.target.value)}
          required
        />
        <label className="form-field-label" htmlFor="auth-password">Password</label>
        <input
          id="auth-password"
          className="form-control mb-3"
          type="password"
          autoComplete={showRegister ? 'new-password' : 'current-password'}
          value={loginPassword}
          onChange={(event) => setLoginPassword(event.target.value)}
          minLength={8}
          required
        />
        {authMessage && <p className="text-danger mb-3" role="alert">{authMessage}</p>}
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
{showChess ? (
  authUser?.role === 'customer' && token ? (
    <ChessHub
      playerName={authUser.name}
      token={token}
      onBack={openArcade}
    />
  ) : (
    <section className="cart">
      <h2>Login Required</h2>
      <p>Please log in with a customer account to play.</p>
      <button className="btn btn-dark" onClick={() => {
        setAuthMessage('Please log in with a customer account to play.');
        setShowLogin(true);
      }}>Login to Play</button>
    </section>
  )
) : showBrainBlocks ? (
  authUser?.role === 'customer' && token ? (
    <BrainBlocks
      playerName={authUser.name}
      token={token}
      onBack={openArcade}
    />
  ) : (
    <section className="cart">
      <h2>Login Required</h2>
      <p>Please log in with a customer account to play.</p>
      <button className="btn btn-dark" onClick={() => {
        setAuthMessage('Please log in with a customer account to play.');
        setShowLogin(true);
      }}>Login to Play</button>
    </section>
  )
) : showSnake ? (
  authUser?.role === 'customer' && token ? (
    <SnakeGame
      playerName={authUser.name}
      token={token}
      onBack={openArcade}
    />
  ) : (
    <section className="cart">
      <h2>Login Required</h2>
      <p>Please log in with a customer account to play.</p>
      <button className="btn btn-dark" onClick={() => {
        setAuthMessage('Please log in with a customer account to play.');
        setShowLogin(true);
      }}>Login to Play</button>
    </section>
  )
) : showArcade ? (
  <Arcade
    userName={authUser?.name || ''}
    token={token || ''}
    isLoggedIn={authUser?.role === 'customer' && !!token}
    onBack={openHome}
    onPlaySnake={() => {
      if (authUser?.role !== 'customer' || !token) {
        setAuthMessage('Please log in with a customer account to play.');
        setShowLogin(true);
        return;
      }
      window.history.pushState({}, '', '/arcade/snake');
      setShowArcade(false);
      setShowSnake(true);
      setShowBrainBlocks(false);
  setShowChess(false);
    }}
    onPlayBrainBlocks={() => {
      if (authUser?.role !== 'customer' || !token) {
        setAuthMessage('Please log in with a customer account to play.');
        setShowLogin(true);
        return;
      }
      window.history.pushState({}, '', '/arcade/brain-blocks');
      setShowArcade(false);
      setShowSnake(false);
      setShowBrainBlocks(true);
    }}
    onPlayChess={() => {
      if (authUser?.role !== 'customer' || !token) {
        setAuthMessage('Please log in with a customer account to play.');
        setShowLogin(true);
        return;
      }
      window.history.pushState({}, '', '/arcade/chess');
      setShowArcade(false);
      setShowSnake(false);
      setShowBrainBlocks(false);
      setShowChess(true);
    }}
    onLoginRequired={() => {
      setAuthMessage('Please log in with a customer account to play.');
      setShowLogin(true);
    }}
  />
) : showAdminDashboard ? (
  authUser?.role === 'admin' && token ? (
    <AdminDashboard
      token={token}
      onBack={openHome}
      onOpenOrders={openAdminOrders}
    />
  ) : (
    <section className="cart">
      <h2>Access Denied</h2>
      <p>Only administrators can view the store dashboard.</p>
      <button className="btn btn-dark" onClick={openHome}>Return to Store</button>
    </section>
  )
) : showAdminOrders ? (
  authUser?.role === 'admin' && token ? (
    <AdminOrders token={token} onBack={openHome} onDashboard={openAdminDashboard} />
  ) : (
    <section className="cart">
      <h2>Access Denied</h2>
      <p>Only administrators can view customer orders.</p>
      <button className="btn btn-dark" onClick={openHome}>Return to Store</button>
    </section>
  )
) : showMyOrders ? (
  authUser?.role === 'customer' && token ? (
    <MyOrders token={token} onBack={openHome} />
  ) : (
    <section className="cart">
      <h2>Access Denied</h2>
      <p>Please log in with a customer account to view your orders.</p>
      <button className="btn btn-dark" onClick={openHome}>Return to Store</button>
    </section>
  )
) : showWishlist ? (
  authUser?.role === 'customer' && token ? (
    <Wishlist
      items={wishlist}
      loading={wishlistLoading}
      error={wishlistError}
      onRetry={() => setWishlistRefreshKey(current => current + 1)}
      pendingRemovalProductIds={wishlist.flatMap(product => (
        product._id &&
        authUser &&
        pendingWishlistRemovalUserId === String(authUser.id) &&
        pendingWishlistRemovalIds.includes(product._id)
          ? [product._id]
          : []
      ))}
      onRemove={product => {
        if (!product._id) {
          return Promise.reject(new Error('This wishlist item has no valid product ID.'));
        }
        return removeWishlistProduct(product._id);
      }}
      onMoveToCart={moveWishlistProductToCart}
      onBack={openHome}
    />
  ) : token && !authUser ? (
    <section className="cart wishlist-page">
      <h2>Checking your account…</h2>
      <p>Your wishlist will appear when sign-in is verified.</p>
    </section>
  ) : (
    <section className="cart wishlist-page">
      <h2>Wishlist unavailable</h2>
      <p>Please log in with a customer account to view your wishlist.</p>
      <button className="btn btn-dark" onClick={() => {
        setAuthMessage('Please log in with a customer account to view your wishlist.');
        setShowRegister(false);
        setShowLogin(true);
      }}>Log In</button>
      <button className="btn btn-outline-dark" onClick={openHome}>Return to Store</button>
    </section>
  )
) : showCheckout ? (
  <section className="cart checkout-page" aria-labelledby="checkout-heading">
    {checkoutSuccess ? (
      <div className="checkout-success-state" role="status">
        <span className="checkout-success-icon" aria-hidden="true">✓</span>
        <h2>Order placed successfully</h2>
        <p>Thank you for shopping with TechStore.</p>
        <p>Your order reference</p>
        <strong className="checkout-order-reference">{orderNumber}</strong>
        <p>Your order has been saved successfully.</p>
        <button type="button" className="cart-checkout-button" onClick={openHome}>
          Continue Shopping
        </button>
      </div>
    ) : (
      <>
        <header className="checkout-heading">
          <span className="page-eyebrow">Almost there</span>
          <h2 id="checkout-heading">Delivery and checkout</h2>
          <p>Enter the delivery details for this order.</p>
        </header>

        <form className="checkout-layout" onSubmit={handleCheckout}>
          <div className="checkout-fields">
            <h3>Delivery details</h3>
            <label htmlFor="delivery-full-name">Full name</label>
            <input
              id="delivery-full-name"
              className="form-control"
              type="text"
              autoComplete="name"
              value={deliveryDetails.fullName}
              onChange={event => setDeliveryDetails({ ...deliveryDetails, fullName: event.target.value })}
              required
            />

            <label htmlFor="delivery-phone">Phone number</label>
            <input
              id="delivery-phone"
              className="form-control"
              type="tel"
              autoComplete="tel"
              value={deliveryDetails.phone}
              onChange={event => setDeliveryDetails({ ...deliveryDetails, phone: event.target.value })}
              required
            />

            <label htmlFor="delivery-address">Delivery address</label>
            <textarea
              id="delivery-address"
              className="form-control"
              autoComplete="street-address"
              value={deliveryDetails.address}
              onChange={event => setDeliveryDetails({ ...deliveryDetails, address: event.target.value })}
              required
            />

            <label htmlFor="delivery-city">City</label>
            <input
              id="delivery-city"
              className="form-control"
              type="text"
              autoComplete="address-level2"
              value={deliveryDetails.city}
              onChange={event => setDeliveryDetails({ ...deliveryDetails, city: event.target.value })}
              required
            />
          </div>

          <aside className="checkout-order-summary">
            <h3>Order summary</h3>
            {cart.map(item => (
              <div className="checkout-summary-item" key={`${String(item.id)}-${item.selectedSize || ''}-${item.selectedColor || ''}`}>
                <div>
                  <strong>{item.name}</strong>
                  <span>
                    {item.selectedSize ? `Size: ${item.selectedSize} · ` : ''}
                    {item.selectedColor ? `Colour: ${item.selectedColor} · ` : ''}
                    Qty {item.quantity}
                  </span>
                </div>
                <strong>₦{(item.price * item.quantity).toLocaleString()}</strong>
              </div>
            ))}
            <div className="checkout-summary-total">
              <span>Order total</span>
              <strong>₦{cart.reduce((sum, item) => sum + item.price * item.quantity, 0).toLocaleString()}</strong>
            </div>
            <p className="checkout-payment-note">Payment is not collected in this checkout flow.</p>

          {checkoutError && (
            <p className="checkout-error" role="alert">{checkoutError}</p>
          )}

          <button
            className="cart-checkout-button"
            type="submit"
            disabled={checkoutLoading || cart.length === 0}
            aria-busy={checkoutLoading}
          >
            {checkoutLoading ? 'Placing order…' : 'Place order'}
          </button>
          </aside>
        </form>

        <button type="button" className="cart-clear-button checkout-back-button" onClick={returnToCart}>
          Back to Cart
        </button>
      </>
    )}
  </section>
) : showCart ? (
  <>
    <Cart
      cart={cart}
      onRemove={removeFromCart}
      onUpdateQuantity={updateQuantity}
      onClearCart={clearCart}
      onCheckout={() => {
        if (!token) {
          setAuthMessage('Please log in before checkout.');
          setShowLogin(true);
        } else {
          openCheckout();
        }
      }}
    />
    <button className="btn btn-dark mt-3" onClick={openHome}>
      ← Continue Shopping
    </button>
  </>
) : (
  <>

<Hero onShop={() =>
  document.getElementById('product-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
} />

{/* Store information */}
<div className="benefits-section">
  <div className="benefit-card">
    <span aria-hidden="true">★</span>
    <h3>Real customer reviews</h3>
    <p>Read ratings and reviews from customers who have received their order.</p>
  </div>

  <div className="benefit-card">
    <span aria-hidden="true">✓</span>
    <h3>Clear order details</h3>
    <p>Review your order summary and provide delivery details at checkout.</p>
  </div>

  <div className="benefit-card">
    <span aria-hidden="true">↗</span>
    <h3>Order status updates</h3>
    <p>See your current order status from your account’s order history.</p>
  </div>
</div>

{authUser?.role === 'admin' && token && (
  <AddProduct token={token} onProductAdded={setNewProduct} />
)}

<Products
  onAddToCart={addToCart}
  onToggleWishlist={toggleWishlistProduct}
  wishlistProductIds={wishlist.flatMap(product => product._id ? [product._id] : [])}
  searchTerm={searchTerm}
  onSearchChange={setSearchTerm}
  newProduct={newProduct}
  token={token}
  currentUserId={authUser?.id ?? null}
  isCustomer={authUser?.role === 'customer'}
  onReviewLoginRequired={() => {
    setAuthMessage('Please log in with a customer account to submit a product review.');
    setShowRegister(false);
    setShowLogin(true);
  }}
  isAdmin={authUser?.role === 'admin'}
/>
{/* Newsletter Section */}
<div className="newsletter-section">
  <h2>Stay Updated with TechStore</h2>
  <p>Newsletter subscriptions are coming soon. This feature is not available yet.</p>
</div>
<details className="counter-demo">
  <summary>Open the classroom counter demo</summary>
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
      </details>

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
  </>
)}

    </div>
  );
}

export default App;
