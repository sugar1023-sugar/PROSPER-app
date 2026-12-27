import React from 'react';
import logo from '../assets/techstore-logo.png';

type NavbarUser = { name: string; role: string };

type NavbarProps = {
  onCartClick: () => void;
  onHomeClick: () => void;
  onAdminOrdersClick: () => void;
  onMyOrdersClick: () => void;
  onWishlistClick: () => void;
  onArcadeClick: () => void;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  user: NavbarUser | null;
  onLoginClick: () => void;
  onLogoutClick: () => void;
};

function Navbar({ onCartClick, onHomeClick, onAdminOrdersClick, onMyOrdersClick, onWishlistClick, onArcadeClick, searchTerm, onSearchChange, user, onLoginClick, onLogoutClick }: NavbarProps) {
  return (
    <>
      <nav className="navbar">
        <img src={logo} alt="TechStore" className="logo-image" />
        <ul className="nav-links">
          <li onClick={onHomeClick} style={{ cursor: "pointer" }}>Home</li><li onClick={onArcadeClick} style={{ cursor: "pointer" }}>Arcade</li>{user?.role === "admin" && <li onClick={onAdminOrdersClick} style={{ cursor: "pointer" }}>Admin Orders</li>}{user?.role === "customer" && <><li onClick={onMyOrdersClick} style={{ cursor: "pointer" }}>My Orders</li><li onClick={onWishlistClick} style={{ cursor: "pointer" }}>Wishlist</li></>}<li>Products</li><li>About</li><li>Contact</li>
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
