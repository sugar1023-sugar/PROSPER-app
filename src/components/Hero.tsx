import React from 'react';

type HeroProps = {
  onShop: () => void;
};

function Hero({ onShop }: HeroProps) {
  return (
    <section className="hero" id="home">
      <div className="hero-content">
        <span className="hero-badge">TECH THAT FITS YOUR LIFE</span>

        <h1>Technology you’ll love. Service you can trust.</h1>

        <h2>Discover your next everyday essential.</h2>

        <p>
          Explore the TechStore catalogue for smartphones, computers, audio
          and more, with real customer reviews to help you choose.
        </p>

        <button className="shop-btn" type="button" onClick={onShop}>
          Shop the catalogue <span aria-hidden="true">→</span>
        </button>
      </div>

      <div className="hero-image">
        <img
          src="https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=1000"
          alt="Smartphone displayed against a clean neutral background"
        />
      </div>
    </section>
  );
}

export default Hero;