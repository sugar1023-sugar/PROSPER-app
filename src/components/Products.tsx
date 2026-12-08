
import React, { useState, useEffect, useRef } from 'react';
export type Product = {
  id: number;
  name: string;
  price: number;
  rating: number;
  category: string;
  image: string;
  description: string;
};

export type CartItem = Product & {
  quantity: number;
};

type ProductsProps = {
  onAddToCart: (product: Product) => void;
  searchTerm: string;
};

function Products({ onAddToCart, searchTerm }: ProductsProps) {
  const productsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (searchTerm.trim()) {
      productsRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  }, [searchTerm]);

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortOrder, setSortOrder] = useState('default');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Record<number, string[]>>({});
  const [reviewText, setReviewText] = useState('');

  const products: Product[] = [
    {
      id: 1,
      name: 'Smartphone',
      price: 250000,
      rating: 4.5,
category: 'Smartphones',
      image: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=500',
      description: 'A modern smartphone with excellent camera quality and performance.',
    },
    
        {
      id: 5,
      name: 'iPhone 14 Pro',
      price: 850000,
      rating: 4.8,
category: 'Smartphones',
      image: 'https://images.unsplash.com/photo-1678652197831-2d180705cd2c?w=500',
      description: 'Apple iPhone 14 Pro with an advanced camera system and powerful performance.',
    },
    {
      id: 6,
      name: 'iPhone 14 Pro Max',
      price: 950000,
      rating: 4.9,
category: 'Smartphones',
      image: 'https://images.unsplash.com/photo-1678652197831-2d180705cd2c?w=500',
      description: 'Apple iPhone 14 Pro Max with a large display, excellent cameras and powerful performance.',
    },
    {
      id: 2,
      name: 'Laptop',
      price: 650000,
      rating: 4.8,
      category: 'Computers',
      image: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=500',
      description: 'A powerful laptop for work, study, and entertainment.',
    },
    {
      id: 3,
      name: 'Headphones',
      price: 45000,
      rating: 4.2,
      category: 'Audio Devices',
      image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500',
      description: 'Enjoy clear sound and an immersive listening experience.',
    },
    {
      id: 4,
      name: 'Smart Television',
      price: 450000,
      rating: 4.6,
      category: 'Entertainment',
      image: 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=500',
      description: 'A high-quality television for an amazing viewing experience.',
    },
  ];

  // Search and category filtering
  const filteredProducts = products.filter((product) => {
    const matchesSearch = product.name
      .toLowerCase()
      .includes(searchTerm.toLowerCase());

    const matchesCategory =
      selectedCategory === 'All' ||
      product.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  // Price sorting
  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (sortOrder === 'low-to-high') {
      return a.price - b.price;
    }

    if (sortOrder === 'high-to-low') {
      return b.price - a.price;
    }

    return 0;
  });

  return (
<section className="products" ref={productsRef}>
    <div className="shop-categories">
      <h2>Shop by Category</h2>

      <div className="category-cards">

<div
  className="category-card"
  onClick={() => {
    setSelectedCategory('Smartphones');
    document.getElementById('product-list')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }}
>              <img src="https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=500" alt="Smartphones" />
          <h3>Smartphones</h3>
        </div>

<div
  className="category-card"
  onClick={() => {
    setSelectedCategory('Computers');
    document.getElementById('product-list')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }}
>
              <img src="https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=500" alt="Laptops" />
          <h3>Laptops</h3>
        </div>

<div
  className="category-card"
  onClick={() => {
    setSelectedCategory('Audio Devices');
    document.getElementById('product-list')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }}
>
              <img src="https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500" alt="Headphones" />
          <h3>Headphones</h3>
        </div>

<div
  className="category-card"
  onClick={() => {
    setSelectedCategory('Entertainment');
    document.getElementById('product-list')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }}
>
              <img src="https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=500" alt="Televisions" />
          <h3>Entertainment</h3>
        </div>

      </div>
    </div>

    <h2>Our Products</h2>
      <p>Explore our latest electronics</p>

      

      {/* Category filter */}
      <select
        value={selectedCategory}
        onChange={(event) => setSelectedCategory(event.target.value)}
      >
        <option value="All">All Categories</option>
<option value="Smartphones">Smartphones</option>
        <option value="Computers">Computers</option>
        <option value="Audio Devices">Audio Devices</option>
        <option value="Entertainment">Entertainment</option>
      </select>

      {/* Price sorting */}
      <select
        value={sortOrder}
        onChange={(event) => setSortOrder(event.target.value)}
      >
        <option value="default">Sort by Price</option>
        <option value="low-to-high">Price: Low to High</option>
        <option value="high-to-low">Price: High to Low</option>
      </select>

      {/* Product cards */}
<div className="product-container" id="product-list">
      {sortedProducts.length === 0 ? (
    <p className="no-results">
      😕 Sorry, no products found. Try another search.
    </p>
  ) : (
    sortedProducts.map((product) => (
          <div className="product-card" key={product.id}>

            <span className="product-badge">NEW</span>
            {product.name === 'Smartphone' && (
  <span className="sale-badge">SALE</span>
)}

            <img
              src={product.image}
              alt={product.name}
              className="product-image"
            />

            <h3>{product.name}</h3>
<p className="rating">⭐ {product.rating} / 5</p>
<p>💬 {reviews[product.id]?.length || 0} Reviews</p>
<p>{product.category}</p>      

            <h4>₦{product.price.toLocaleString()}</h4>

            <button onClick={() => setSelectedProduct(product)}>
              View Details
            </button>

            <button onClick={() => onAddToCart(product)}>
              Add to Cart
            </button>
          </div>
        )))}
      </div>

      
      {/* Product details popup */}
      {selectedProduct && (
        <div className="product-details">
          <div className="product-details-content">

            <button onClick={() => setSelectedProduct(null)}>
              Close
            </button>

            <div className="product-details-layout">

              {/* LEFT COLUMN: PRODUCT IMAGE */}
              <div className="product-details-left">
                <div className="product-gallery">
                  <div className="main-product-image">
                    <img
                      src={selectedProduct.image}
                      alt={selectedProduct.name}
                    />
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: PRODUCT INFORMATION */}
              <div className="product-details-right">

                <h2>{selectedProduct.name}</h2>

                <p className="details-rating">
                  ⭐ {selectedProduct.rating} / 5
                  <span>
                    ({reviews[selectedProduct.id]?.length || 0} reviews)
                  </span>
                </p>

                <p>{selectedProduct.description}</p>

                <p className="product-availability">
                  <span>●</span> In Stock — Ready to Ship
                </p>

                <p className="delivery-info">
                  🚚 Delivery available across Nigeria
                </p>

                <h3 className="details-price">
                  ₦{selectedProduct.price.toLocaleString()}
                </h3>

                <button
                  onClick={() => {
                    onAddToCart(selectedProduct);
                    setSelectedProduct(null);
                  }}
                >
                  Add to Cart
                </button>

                <textarea
                  placeholder="Write your review..."
                  id="review-input"
                  value={reviewText}
                  onChange={(event) => setReviewText(event.target.value)}
                />

                <button
                  onClick={() => {
                    if (reviewText.trim() === '') return;

                    setReviews((prev) => ({
                      ...prev,
                      [selectedProduct.id]: [
                        ...(prev[selectedProduct.id] || []),
                        reviewText,
                      ],
                    }));

                    setReviewText('');
                  }}
                >
                  Submit Review
                </button>

                <div className="customer-reviews">
                  <h3>Customer Reviews</h3>

                  {reviews[selectedProduct.id]?.length ? (
                    reviews[selectedProduct.id].map((review, index) => (
                      <p key={index}>💬 {review}</p>
                    ))
                  ) : (
                    <p>No reviews yet. Be the first to review!</p>
                  )}
                </div>

                <p>Category: {selectedProduct.category}</p>

              </div>
            </div>
          </div>
        </div>
           )}

    </section>
  );
}

export default Products;
