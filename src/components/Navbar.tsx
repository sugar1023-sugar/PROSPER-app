import React, { useState } from 'react';
import logo from '../assets/techstore-logo.png';

type NavbarUser = { name: string; role: string };

type NavbarProps = {
  onCartClick: () => void;
  onHomeClick: () => void;
  onAdminDashboardClick: () => void;
  onAdminOrdersClick: () => void;
  onMyOrdersClick: () => void;
  onWishlistClick: () => void;
  onArcadeClick: () => void;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  cartCount: number;
  wishlistCount: number;
  user: NavbarUser | null;
  onLoginClick: () => void;
  onLogoutClick: () => void;
};

function Navbar({ onCartClick, onHomeClick, onAdminDashboardClick, onAdminOrdersClick, onMyOrdersClick, onWishlistClick, onArcadeClick, searchTerm, onSearchChange, cartCount, wishlistCount, user, onLoginClick, onLogoutClick }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = window.location.pathname;
  const closeMenu = (action: () => void) => {
    action();
    setMenuOpen(false);
  };

  return (
    <>
      <nav className="navbar">
        <button
          type="button"
          className="logo-home-button"
          aria-label="Go to TechStore home"
          onClick={() => closeMenu(onHomeClick)}
        >
          <img src={logo} alt="" className="logo-image" />
        </button>
        <button
          type="button"
          className="nav-menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen(open => !open)}
        >
          {menuOpen ? 'Close' : 'Menu'}
        </button>
        <ul id="primary-navigation" className={`nav-links${menuOpen ? ' is-open' : ''}`}>
          <li><button type="button" aria-current={pathname === '/' ? 'page' : undefined} onClick={() => closeMenu(onHomeClick)}>Home</button></li>
          <li><button type="button" onClick={() => closeMenu(onArcadeClick)}>Arcade</button></li>
          {user?.role === 'admin' && <>
            <li><button type="button" aria-current={pathname === '/admin' ? 'page' : undefined} onClick={() => closeMenu(onAdminDashboardClick)}>Dashboard</button></li>
            <li><button type="button" aria-current={pathname === '/admin/orders' ? 'page' : undefined} onClick={() => closeMenu(onAdminOrdersClick)}>Admin Orders</button></li>
          </>}
          {user?.role === 'customer' && <>
            <li><button type="button" aria-current={pathname === '/my-orders' ? 'page' : undefined} onClick={() => closeMenu(onMyOrdersClick)}>My Orders</button></li>
            <li><button type="button" aria-current={pathname === '/wishlist' ? 'page' : undefined} onClick={() => closeMenu(onWishlistClick)}>♡ Wishlist {wishlistCount > 0 && <span className="nav-count">{wishlistCount}</span>}</button></li>
          </>}
          <li><button type="button" onClick={() => {
            closeMenu(() => document.getElementById('product-list')?.scrollIntoView({ behavior: 'smooth' }));
          }}>Products</button></li>
          <li className="nav-static-label">About</li>
          <li className="nav-static-label">Contact</li>
        </ul>
        <div className="nav-actions">
          {user ? (
            <>
              <span className="nav-greeting">Hi, {user.name}{user.role === 'admin' ? ' (Admin)' : ''}</span>
              <button className="login-btn" onClick={() => closeMenu(onLogoutClick)}>Logout</button>
            </>
          ) : (
            <button className="login-btn" onClick={() => closeMenu(onLoginClick)}>Login</button>
          )}
          <button
            className="cart-btn"
            aria-current={pathname === '/cart' ? 'page' : undefined}
            aria-label={`Open cart with ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`}
            onClick={() => closeMenu(onCartClick)}
          >
            <span aria-hidden="true">🛒</span> Cart <span className="nav-count">{cartCount}</span>
          </button>
        </div>
      </nav>
      <div className="search-container">
        <label className="nav-search-label" htmlFor="site-product-search">Search TechStore products</label>
        <input id="site-product-search" type="search" placeholder="Search products by name, category or description..."
          value={searchTerm} onChange={(event) => onSearchChange(event.target.value)} />
        <button
          type="button"
          onClick={() => {
            onSearchChange(searchTerm.trim());
            document.getElementById('product-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        >
          Search
        </button>
      </div>
    </>
  );
}
export default Navbar;
