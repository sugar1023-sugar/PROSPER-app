
import React from 'react';

type NavbarProps = {
  onCartClick: () => void;
};

function Navbar({ onCartClick }: NavbarProps) {
  return (
    <nav className="navbar">
      <h2>TechStore</h2>

      <ul>
        <li>Home</li>
        <li>Products</li>
        <li>About</li>
        <li>Contact</li>
      </ul>

      <button onClick={onCartClick}>
        🛒 Cart
      </button>
    </nav>
  );
}

export default Navbar;
