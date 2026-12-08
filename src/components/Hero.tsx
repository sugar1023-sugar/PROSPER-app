import React from 'react';

function Hero() {
  return (
    <section className="hero">
      <div className="hero-content">
        <span className="hero-badge">NEW ARRIVALS</span>

        <h1>Discover Amazing Technology</h1>

        <h2>Your One-Stop Electronics Store</h2>

        <p>
          Discover the latest smartphones, laptops,
          headphones and other amazing gadgets
          at affordable prices.
        </p>

        <button className="shop-btn">
          Shop Now →
        </button>
      </div>

      <div className="hero-image">
        <img
          src="https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800"
          alt="Modern smartphone"
        />
      </div>
    </section>
  );
}

export default Hero;