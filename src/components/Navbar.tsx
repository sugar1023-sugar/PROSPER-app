
import React from 'react';
import logo from '../assets/techstore-logo.png';

type NavbarProps = {
  onCartClick: () => void;
  searchTerm: string;
  onSearchChange: (value: string) => void;
};

function Navbar({ onCartClick, searchTerm, onSearchChange }: NavbarProps) {  return (
    <>
      <nav className="navbar">
<img
  src={logo}
  alt="TechStore"
  className="logo-image"
/>
        <ul className="nav-links">
          <li>Home</li>
          <li>Products</li>
          <li>About</li>
          <li>Contact</li>
        </ul>

        <div className="nav-actions">
          <button className="login-btn">Login</button>

          <button className="cart-btn" onClick={onCartClick}>
            🛒 Cart
          </button>
        </div>
            </nav>

      <div className="category-menu">
        <span>All Categories</span>
        <span>Smartphones</span>
        <span>Laptops</span>
        <span>Headphones</span>
        <span>Smartwatches</span>
        <span>Gaming</span>
      </div>

      <div className="search-container">
        <input
  type="text"
  placeholder="Search for phones, laptops and gadgets..."
  value={searchTerm}
  onChange={(event) => onSearchChange(event.target.value)}
/>
<button onClick={() => onSearchChange(searchTerm.trim())}>
  Search
</button>      </div>
    </>
  );
}

export default Navbar;
