import React from 'react';
import logo from '../assets/techstore-logo.png';

type NavbarUser = { name: string; role: string };

type NavbarProps = {
  onCartClick: () => void;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  user: NavbarUser | null;
  onLoginClick: () => void;
  onLogoutClick: () => void;
};

function Navbar({ onCartClick, searchTerm, onSearchChange, user, onLoginClick, onLogoutClick }: NavbarProps) {
  return (
    <>
      <nav className="navbar">
        <img src={logo} alt="TechStore" className="logo-image" />
        <ul className="nav-links">
          <li>Home</li><li>Products</li><li>About</li><li>Contact</li>
        </ul>
        <div className="nav-actions">
          {user ? (
            <>
              <span className="me-2">Hi, {user.name}{user.role === 'admin' ? ' (Admin)' : ''}</span>
              <button className="login-btn" onClick={onLogoutClick}>Logout</button>
            </>
          ) : (
            <button className="login-btn" onClick={onLoginClick}>Login</button>
          )}
          <button className="cart-btn" onClick={onCartClick}>🛒 Cart</button>
        </div>
      </nav>
      <div className="category-menu">
        <span>All Categories</span><span>Smartphones</span><span>Laptops</span>
        <span>Headphones</span><span>Smartwatches</span><span>Gaming</span>
      </div>
      <div className="search-container">
        <input type="text" placeholder="Search for phones, laptops and gadgets..."
          value={searchTerm} onChange={(event) => onSearchChange(event.target.value)} />
        <button onClick={() => onSearchChange(searchTerm.trim())}>Search</button>
      </div>
    </>
  );
}
export default Navbar;
