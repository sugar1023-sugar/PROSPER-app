
import React, { useState, useEffect, useRef } from 'react';
import { API_BASE_URL } from '../api';
export type Product = {
  id: number | string;
  _id?: string;
  name: string;
  price: number;
  rating: number;
  category: string;
  image: string;
  description: string;
  subcategory?: string;
  sizes?: string[];
  colors?: string[];
};

export type CartItem = Product & {
  quantity: number;
  selectedSize?: string;
  selectedColor?: string;
};

type ProductsProps = {
  onAddToCart: (product: Product & {
    selectedSize?: string;
    selectedColor?: string;
  }) => void;
  onToggleWishlist: (product: Product) => Promise<void>;
  wishlistProductIds: string[];
  searchTerm: string;
  newProduct?: Product | null;
  token?: string | null;
  isAdmin?: boolean;
};

function Products({
  onAddToCart,
  onToggleWishlist,
  wishlistProductIds,
  searchTerm,
  newProduct,
  token,
  isAdmin,
}: ProductsProps) {
  const productsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (searchTerm.trim()) {
      productsRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  }, [searchTerm]);

  const [products, setProducts] = useState<Product[]>([]);
  
  useEffect(() => {
  fetch(`${API_BASE_URL}/api/products`)
    .then((response) => response.json())
    .then((data: Product[]) => setProducts(data))
    .catch((error) => console.error('Error fetching products:', error));
}, []);
useEffect(() => {
  if (newProduct) {
    setProducts((prev) => {
      if (prev.some((product) => product.id === newProduct.id)) {
        return prev;
      }

      return [...prev, newProduct];
    });
  }
}, [newProduct]);
const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortOrder, setSortOrder] = useState('default');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
const [reviews, setReviews] = useState<Record<string, string[]>>({});
  const [reviewText, setReviewText] = useState('');

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editForm, setEditForm] = useState({
    name: '', price: '', rating: '', category: '', image: '', description: '',
    subcategory: '', sizes: '', colors: ''
  });
  const [adminMessage, setAdminMessage] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const [wishlistActionBusy, setWishlistActionBusy] = useState<string | null>(null);
  const [wishlistActionError, setWishlistActionError] = useState('');

  const toggleWishlist = async (product: Product) => {
    if (!product._id) {
      setWishlistActionError('This product cannot be saved because it has no valid product ID.');
      return;
    }

    setWishlistActionBusy(product._id);
    setWishlistActionError('');
    try {
      await onToggleWishlist(product);
    } catch (error) {
      setWishlistActionError(
        error instanceof Error ? error.message : 'Unable to update your wishlist.'
      );
    } finally {
      setWishlistActionBusy(null);
    }
  };

  const isWishlisted = (product: Product) => (
    Boolean(product._id && wishlistProductIds.includes(product._id))
  );

  const startEditing = (product: Product) => {
    setEditingProduct(product);
    setEditForm({
      name: product.name,
      price: String(product.price),
      rating: String(product.rating),
      category: product.category,
      image: product.image,
      description: product.description || '',
      subcategory: product.subcategory || '',
      sizes: (product.sizes || []).join(', '),
      colors: (product.colors || []).join(', ')
    });
    setAdminMessage('');
  };

  const saveProduct = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingProduct || !token) return;

    setAdminLoading(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/products/${editingProduct._id}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            ...editForm,
            price: Number(editForm.price),
            rating: Number(editForm.rating),
            sizes: editForm.sizes.split(',').map(value => value.trim()).filter(Boolean),
            colors: editForm.colors.split(',').map(value => value.trim()).filter(Boolean)
          })
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Update failed.');

      setProducts(prev => prev.map(item =>
        item._id === editingProduct._id ? data : item
      ));
      if (selectedProduct?._id === editingProduct._id) setSelectedProduct(data);
      setEditingProduct(null);
      setAdminMessage('Product updated successfully!');
    } catch (error) {
      setAdminMessage(error instanceof Error ? error.message : 'Update failed.');
    } finally {
      setAdminLoading(false);
    }
  };

  const deleteProduct = async (product: Product) => {
    if (!token || !window.confirm(`Delete ${product.name}?`)) return;

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/products/${product._id}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Delete failed.');

      setProducts(prev => prev.filter(item => item._id !== product._id));
      if (selectedProduct?._id === product._id) setSelectedProduct(null);
      setAdminMessage('Product deleted successfully!');
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Delete failed.');
    }
  };


  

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

<div
  className="category-card"
  onClick={() => {
    setSelectedCategory('Clothing');
    document.getElementById('product-list')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }}
>
  <img src="https://images.unsplash.com/photo-1445205170230-053b83016050?w=500" alt="Clothing" />
  <h3>Clothing</h3>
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
        <option value="Clothing">Clothing</option>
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
{wishlistActionError && <p className="wishlist-action-error" role="alert">{wishlistActionError}</p>}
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

{product.category === 'Clothing' && (
  <div className="clothing-product-info">
    {product.subcategory && <p>{product.subcategory}</p>}
    {product.sizes && product.sizes.length > 0 && (
      <p>Sizes: {product.sizes.join(', ')}</p>
    )}
    {product.colors && product.colors.length > 0 && (
      <p>Colours: {product.colors.join(', ')}</p>
    )}
  </div>
)}

            <h4>₦{product.price.toLocaleString()}</h4>

            <button
              type="button"
              className="wishlist-action-button"
              onClick={() => void toggleWishlist(product)}
              disabled={!product._id || wishlistActionBusy === product._id}
              aria-pressed={isWishlisted(product)}
            >
              {wishlistActionBusy === product._id
                ? 'Updating...'
                : isWishlisted(product) ? '♥ Remove from Wishlist' : '♡ Save to Wishlist'}
            </button>

            <button onClick={() => {
              setSelectedSize('');
              setSelectedColor('');
              setSelectedProduct(product);
            }}>
              View Details
            </button>

            <button onClick={() => {
              if (product.category === 'Clothing') {
                setSelectedSize('');
                setSelectedColor('');
                setSelectedProduct(product);
              } else {
                onAddToCart(product);
              }
            }}>
              Add to Cart
            </button>

            {isAdmin && token && (
              <div className="admin-product-actions">
                <button type="button" onClick={() => startEditing(product)}>Edit</button>
                <button type="button" onClick={() => deleteProduct(product)}>Delete</button>
              </div>
            )}
          </div>
        )))}
      </div>

      
      {adminMessage && <p>{adminMessage}</p>}

      {editingProduct && (
        <div className="product-details">
          <div className="product-details-content">
            <h2>Edit Product</h2>\n            {adminMessage && <p role="alert">{adminMessage}</p>}
            <form id="edit-product-form" onSubmit={saveProduct}>
              <input className="form-control mb-3" placeholder="Product name"
                value={editForm.name} required
                onChange={e => setEditForm({...editForm, name: e.target.value})} />
              <input className="form-control mb-3" type="number" min="1"
                placeholder="Price" value={editForm.price} required
                onChange={e => setEditForm({...editForm, price: e.target.value})} />
              <input className="form-control mb-3" type="number" min="0" max="5"
                step="0.1" placeholder="Rating" value={editForm.rating} required
                onChange={e => setEditForm({...editForm, rating: e.target.value})} />
              <select className="form-select mb-3" value={editForm.category}
                onChange={e => setEditForm({...editForm, category: e.target.value})}>
                <option>Smartphones</option>
                <option>Computers</option>
                <option>Audio Devices</option>
                <option>Entertainment</option>
                <option>Clothing</option>
              </select>

              {editForm.category === 'Clothing' && (
                <>
                  <input className="form-control mb-3"
                    placeholder="Subcategory (e.g. Men's Wear, Shoes)"
                    value={editForm.subcategory}
                    onChange={e => setEditForm({...editForm, subcategory: e.target.value})}
                  />
                  <input className="form-control mb-3"
                    placeholder="Available sizes (e.g. S, M, L, XL)"
                    value={editForm.sizes}
                    onChange={e => setEditForm({...editForm, sizes: e.target.value})}
                  />
                  <input className="form-control mb-3"
                    placeholder="Available colours (e.g. Black, White, Blue)"
                    value={editForm.colors}
                    onChange={e => setEditForm({...editForm, colors: e.target.value})}
                  />
                </>
              )}
              <input className="form-control mb-3" placeholder="Image URL"
                value={editForm.image} required
                onChange={e => setEditForm({...editForm, image: e.target.value})} />
              <textarea className="form-control mb-3" placeholder="Description"
                value={editForm.description} required
                onChange={e => setEditForm({...editForm, description: e.target.value})} />
              <button
                type="button"
                disabled={adminLoading}
                onClick={() => {
                  const form = document.getElementById('edit-product-form') as HTMLFormElement | null;
                  if (form) {
                    if (form.reportValidity()) {
                      form.requestSubmit();
                    }
                  }
                }}
              >
                {adminLoading ? 'Saving...' : 'Save Changes'}
              </button>
              <button type="button" onClick={() => setEditingProduct(null)}>Cancel</button>
            </form>
          </div>
        </div>
      )}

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

                {selectedProduct.category === 'Clothing' && (
                  <div className="clothing-product-info">
                    {selectedProduct.subcategory && (
                      <p>Category: {selectedProduct.subcategory}</p>
                    )}
                    {selectedProduct.sizes && selectedProduct.sizes.length > 0 && (
                      <p>Available Sizes: {selectedProduct.sizes.join(', ')}</p>
                    )}
                    {selectedProduct.colors && selectedProduct.colors.length > 0 && (
                      <p>Available Colours: {selectedProduct.colors.join(', ')}</p>
                    )}
                  </div>
                )}

                <p className="product-availability">
                  <span>●</span> In Stock — Ready to Ship
                </p>

                <p className="delivery-info">
                  🚚 Delivery available across Nigeria
                </p>

                {selectedProduct.category === 'Clothing' && (
                  <div className="clothing-selection">
                    {selectedProduct.sizes && selectedProduct.sizes.length > 0 && (
                      <label>
                        Select Size
                        <select
                          className="form-control mb-3"
                          value={selectedSize}
                          onChange={event => setSelectedSize(event.target.value)}
                        >
                          <option value="">Choose a size</option>
                          {selectedProduct.sizes.map(size => (
                            <option key={size} value={size}>{size}</option>
                          ))}
                        </select>
                      </label>
                    )}

                    {selectedProduct.colors && selectedProduct.colors.length > 0 && (
                      <label>
                        Select Colour
                        <select
                          className="form-control mb-3"
                          value={selectedColor}
                          onChange={event => setSelectedColor(event.target.value)}
                        >
                          <option value="">Choose a colour</option>
                          {selectedProduct.colors.map(color => (
                            <option key={color} value={color}>{color}</option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                )}

                <h3 className="details-price">
                  ₦{selectedProduct.price.toLocaleString()}
                </h3>

                <button
                  type="button"
                  className="wishlist-action-button"
                  onClick={() => void toggleWishlist(selectedProduct)}
                  disabled={!selectedProduct._id || wishlistActionBusy === selectedProduct._id}
                  aria-pressed={isWishlisted(selectedProduct)}
                >
                  {wishlistActionBusy === selectedProduct._id
                    ? 'Updating...'
                    : isWishlisted(selectedProduct) ? '♥ Remove from Wishlist' : '♡ Save to Wishlist'}
                </button>

                {wishlistActionError && (
                  <p className="wishlist-action-error" role="alert">{wishlistActionError}</p>
                )}

                <button
                  onClick={() => {
                    if (
                      selectedProduct.category === 'Clothing' &&
                      selectedProduct.sizes?.length &&
                      !selectedSize
                    ) {
                      alert('Please select a size.');
                      return;
                    }

                    if (
                      selectedProduct.category === 'Clothing' &&
                      selectedProduct.colors?.length &&
                      !selectedColor
                    ) {
                      alert('Please select a colour.');
                      return;
                    }

                    onAddToCart({
                      ...selectedProduct,
                      selectedSize,
                      selectedColor
                    });
                    setSelectedSize('');
                    setSelectedColor('');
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
