
import React, { useCallback, useState, useEffect } from 'react';
import { API_BASE_URL } from '../api';
import ProductReviews from './ProductReviews';
const isProductList = (data: unknown): data is Product[] => (
  Array.isArray(data) && data.every((product: unknown) => (
    typeof product === 'object' &&
    product !== null &&
    'id' in product &&
    (typeof product.id === 'string' || typeof product.id === 'number') &&
    'name' in product &&
    typeof product.name === 'string' &&
    'price' in product &&
    typeof product.price === 'number' &&
    'category' in product &&
    typeof product.category === 'string' &&
    'image' in product &&
    typeof product.image === 'string' &&
    'description' in product &&
    typeof product.description === 'string'
  ))
);

export type Product = {
  id: number | string;
  _id?: string;
  name: string;
  price: number;
  rating: number;
  ratingAverage?: number;
  reviewCount?: number;
  category: string;
  image: string;
  description: string;
  subcategory?: string;
  sizes?: string[];
  colors?: string[];
};

const hasReviewSummaries = (products: Product[]) =>
  products.some(product => (product.reviewCount ?? 0) > 0);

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
  onSearchChange: (value: string) => void;
  newProduct?: Product | null;
  token?: string | null;
  currentUserId?: string | number | null;
  isCustomer?: boolean;
  onReviewLoginRequired: () => void;
  isAdmin?: boolean;
};

function Products({
  onAddToCart,
  onToggleWishlist,
  wishlistProductIds,
  searchTerm,
  onSearchChange,
  newProduct,
  token,
  currentUserId,
  isCustomer,
  onReviewLoginRequired,
  isAdmin,
}: ProductsProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');

  const loadProducts = useCallback(async (signal?: AbortSignal) => {
    setProductsLoading(true);
    setProductsError('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/products`, { signal });
      const data: unknown = await response.json();
      if (!response.ok) {
        const message = typeof data === 'object' && data !== null && 'error' in data
          ? String(data.error)
          : 'Unable to load products.';
        throw new Error(message);
      }
      if (!isProductList(data)) throw new Error('The product catalogue response was invalid.');
      setProducts(data);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setProductsError(error instanceof Error ? error.message : 'Unable to load products.');
    } finally {
      if (!signal?.aborted) setProductsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadProducts(controller.signal);
    return () => controller.abort();
  }, [loadProducts]);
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
  const [minimumPrice, setMinimumPrice] = useState('');
  const [maximumPrice, setMaximumPrice] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState(searchTerm);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editForm, setEditForm] = useState({
    name: '', price: '', rating: '', category: '', image: '', description: '',
    subcategory: '', sizes: '', colors: ''
  });
  const [adminMessage, setAdminMessage] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const [wishlistActionBusy, setWishlistActionBusy] = useState<string | null>(null);
  const [wishlistActionError, setWishlistActionError] = useState('');

    useEffect(() => {
      if (!hasReviewSummaries(products) && (sortOrder === 'highest-rated' || sortOrder === 'most-reviewed')) {
        setSortOrder('default');
      }
    }, [products, sortOrder]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearchTerm(searchTerm.trim()), 180);
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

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

  const updateProductReviewSummary = useCallback((
    productId: string,
    ratingAverage: number,
    reviewCount: number
  ) => {
    const summary = { ratingAverage, reviewCount };
    setProducts(current => current.map(product => (
      product._id === productId ? { ...product, ...summary } : product
    )));
    setSelectedProduct(current => (
      current?._id === productId ? { ...current, ...summary } : current
    ));
  }, []);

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

      setProducts(prev => prev.map(item => (
        item._id === editingProduct._id
          ? {
            ...data,
            ratingAverage: item.ratingAverage ?? 0,
            reviewCount: item.reviewCount ?? 0,
          }
          : item
      )));
      setSelectedProduct(current => current && current._id === editingProduct._id
        ? {
          ...data,
          ratingAverage: current.ratingAverage ?? 0,
          reviewCount: current.reviewCount ?? 0,
        }
        : current
      );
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


  

  const categories = [...new Set(products.map(product => product.category).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const hasReviewData = products.some(product => (product.reviewCount ?? 0) > 0);
  const featuredProducts = [...products]
    .filter(product => (product.reviewCount ?? 0) > 0)
    .sort((a, b) => (b.reviewCount ?? 0) - (a.reviewCount ?? 0) ||
      (b.ratingAverage ?? 0) - (a.ratingAverage ?? 0))
    .slice(0, 4);
  const searchSuggestions = debouncedSearchTerm
    ? products
      .filter(product => product.name.toLowerCase().includes(debouncedSearchTerm.toLowerCase()))
      .slice(0, 8)
    : [];

  const filteredProducts = products.filter((product) => {
    const query = debouncedSearchTerm.toLowerCase();
    const searchableFields = [
      product.name,
      product.description,
      product.category,
      product.subcategory
    ];
    const matchesSearch = !query || searchableFields.some(field =>
      field?.toLowerCase().includes(query)
    );

    const matchesCategory =
      selectedCategory === 'All' ||
      product.category === selectedCategory;

    const matchesMinimumPrice = minimumPrice === '' || product.price >= Number(minimumPrice);
    const matchesMaximumPrice = maximumPrice === '' || product.price <= Number(maximumPrice);

    return matchesSearch && matchesCategory && matchesMinimumPrice && matchesMaximumPrice;
  });

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (sortOrder === 'low-to-high') {
      return a.price - b.price;
    }

    if (sortOrder === 'high-to-low') {
      return b.price - a.price;
    }

    if (sortOrder === 'highest-rated' && hasReviewData) {
      return (b.ratingAverage ?? 0) - (a.ratingAverage ?? 0) ||
        (b.reviewCount ?? 0) - (a.reviewCount ?? 0);
    }

    if (sortOrder === 'most-reviewed' && hasReviewData) {
      return (b.reviewCount ?? 0) - (a.reviewCount ?? 0);
    }

    return 0;
  });

  return (
<section className="products">
    {featuredProducts.length > 0 && (
      <section className="featured-products" aria-labelledby="featured-products-heading">
        <div className="featured-products-heading">
          <div>
            <span className="page-eyebrow">Chosen by customers</span>
            <h2 id="featured-products-heading">Most reviewed products</h2>
          </div>
          <p>Based on published customer reviews.</p>
        </div>
        <div className="featured-product-grid">
          {featuredProducts.map(product => (
            <article className="featured-product-card" key={product._id || product.id}>
              <img src={product.image} alt={product.name} />
              <div>
                <span className="featured-product-category">{product.category}</span>
                <h3>{product.name}</h3>
                <p className="featured-product-rating">
                  <span aria-label={`${(product.ratingAverage ?? 0).toFixed(1)} out of 5 stars`}>
                    {'★'.repeat(Math.round(product.ratingAverage ?? 0))}
                    {'☆'.repeat(5 - Math.round(product.ratingAverage ?? 0))}
                  </span>
                  {(product.ratingAverage ?? 0).toFixed(1)} · {product.reviewCount} reviews
                </p>
                <strong>₦{product.price.toLocaleString()}</strong>
                <button type="button" onClick={() => {
                  setSelectedSize('');
                  setSelectedColor('');
                  setSelectedProduct(product);
                }}>View product</button>
              </div>
            </article>
          ))}
        </div>
      </section>
    )}
    <div className="shop-categories">
      <h2>Shop by Category</h2>

      <div className="category-cards">
        {productsLoading ? (
          <p className="category-empty" role="status">Loading product categories…</p>
        ) : productsError ? (
          <p className="category-empty">Categories are unavailable while the catalogue is offline.</p>
        ) : categories.length === 0 ? (
          <p className="category-empty">Categories will appear when products are available.</p>
        ) : categories.map(category => (
          <button
            type="button"
            className={`category-card${selectedCategory === category ? ' is-selected' : ''}`}
            key={category}
            onClick={() => {
              setSelectedCategory(category);
              document.getElementById('product-list')?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              });
            }}
          >
            <h3>{category}</h3>
            <span>{products.filter(product => product.category === category).length} products</span>
          </button>
        ))}
      </div>
    </div>

    <h2>Our Products</h2>
      <p>Explore the catalogue and find the right product for you.</p>

      <div className="product-filters" aria-label="Product filters">
        <label>
          <span>Search products</span>
          <input
            className="search-input"
            type="search"
            list="product-search-suggestions"
            placeholder="Search name, description, or category"
            value={searchTerm}
            onChange={event => onSearchChange(event.target.value)}
            aria-label="Search products"
          />
          <datalist id="product-search-suggestions">
            {searchSuggestions.map(product => (
              <option key={product._id || product.id} value={product.name} />
            ))}
          </datalist>
        </label>
        <label>
          <span>Category</span>
          <select value={selectedCategory} onChange={event => setSelectedCategory(event.target.value)}>
            <option value="All">All categories</option>
            {categories.map(category => <option key={category} value={category}>{category}</option>)}
          </select>
        </label>
        <label>
          <span>Minimum price (₦)</span>
          <input
            type="number"
            min="0"
            inputMode="decimal"
            value={minimumPrice}
            onChange={event => setMinimumPrice(event.target.value)}
            placeholder="No minimum"
          />
        </label>
        <label>
          <span>Maximum price (₦)</span>
          <input
            type="number"
            min="0"
            inputMode="decimal"
            value={maximumPrice}
            onChange={event => setMaximumPrice(event.target.value)}
            placeholder="No maximum"
          />
        </label>
        <label>
          <span>Sort by</span>
          <select value={sortOrder} onChange={event => setSortOrder(event.target.value)}>
            <option value="default">Featured order</option>
            <option value="low-to-high">Price: low to high</option>
            <option value="high-to-low">Price: high to low</option>
            {hasReviewData && <>
              <option value="highest-rated">Highest rated</option>
              <option value="most-reviewed">Most reviewed</option>
            </>}
          </select>
        </label>
        <button
          type="button"
          className="clear-product-filters"
          onClick={() => {
            onSearchChange('');
            setSelectedCategory('All');
            setMinimumPrice('');
            setMaximumPrice('');
            setSortOrder('default');
          }}
        >
          Clear filters
        </button>
      </div>
      <p className="product-result-count" aria-live="polite">
        {productsLoading ? 'Loading products…' : `Showing ${sortedProducts.length} of ${products.length} products`}
      </p>
      {(searchTerm.trim() || selectedCategory !== 'All' || minimumPrice || maximumPrice || sortOrder !== 'default') && (
        <div className="active-product-filters" aria-label="Active filters">
          {searchTerm.trim() && <span>Search: “{searchTerm.trim()}”</span>}
          {selectedCategory !== 'All' && <span>Category: {selectedCategory}</span>}
          {minimumPrice && <span>Min: ₦{Number(minimumPrice).toLocaleString()}</span>}
          {maximumPrice && <span>Max: ₦{Number(maximumPrice).toLocaleString()}</span>}
          {sortOrder !== 'default' && <span>Sort: {sortOrder.replaceAll('-', ' ')}</span>}
        </div>
      )}

      {/* Product cards */}
{wishlistActionError && <p className="wishlist-action-error" role="alert">{wishlistActionError}</p>}
{productsError && (
  <div className="catalogue-message catalogue-error" role="alert">
    <p>{productsError}</p>
    <button type="button" onClick={() => void loadProducts()}>Retry loading products</button>
  </div>
)}
<div className="product-container" id="product-list">
      {productsLoading ? (
        <p className="catalogue-message" role="status">Loading the TechStore catalogue…</p>
      ) : productsError ? null : sortedProducts.length === 0 ? (
    <div className="no-results">
      <h3>{products.length === 0 ? 'No products available yet' : 'No products match those filters'}</h3>
      <p>{products.length === 0
        ? 'Please check back later.'
        : 'Try adjusting your search or clearing one or more filters.'}</p>
      {products.length > 0 && (
        <button type="button" className="clear-product-filters" onClick={() => {
          onSearchChange('');
          setSelectedCategory('All');
          setMinimumPrice('');
          setMaximumPrice('');
          setSortOrder('default');
        }}>Reset filters</button>
      )}
    </div>
  ) : (
    sortedProducts.map((product) => (
          <div className="product-card" key={product.id}>

            <img
              src={product.image}
              alt={product.name}
              className="product-image"
            />

            <h3>{product.name}</h3>
            <div className="product-card-rating">
              {(product.reviewCount ?? 0) > 0 ? (
                <>
                  <span className="product-stars" aria-label={`${(product.ratingAverage ?? 0).toFixed(1)} out of 5 stars`}>
                    {'★'.repeat(Math.round(product.ratingAverage ?? 0))}
                    {'☆'.repeat(5 - Math.round(product.ratingAverage ?? 0))}
                  </span>
                  <span className="product-rating-number">{(product.ratingAverage ?? 0).toFixed(1)}</span>
                  <span className="product-review-count">({product.reviewCount})</span>
                </>
              ) : <span className="product-review-count">No customer reviews yet</span>}
            </div>
            <p className="product-card-category">{product.category}</p>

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
                  {(selectedProduct.reviewCount ?? 0) > 0 ? (
                    <>
                      <span className="product-stars" aria-label={`${(selectedProduct.ratingAverage ?? 0).toFixed(1)} out of 5 stars`}>
                        {'★'.repeat(Math.round(selectedProduct.ratingAverage ?? 0))}
                        {'☆'.repeat(5 - Math.round(selectedProduct.ratingAverage ?? 0))}
                      </span>
                      {(selectedProduct.ratingAverage ?? 0).toFixed(1)} / 5
                    </>
                  ) : <span>No customer reviews yet</span>}
                  <span>
                    ({selectedProduct.reviewCount ?? 0} reviews)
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
                  Availability and delivery details are not currently provided.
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

                {selectedProduct._id ? (
                  <ProductReviews
                    key={selectedProduct._id}
                    productId={selectedProduct._id}
                    token={token || null}
                    customerId={currentUserId ?? null}
                    isCustomer={Boolean(isCustomer)}
                    onLoginRequired={onReviewLoginRequired}
                    onSummaryChange={updateProductReviewSummary}
                  />
                ) : (
                  <p className="product-review-error" role="alert">
                    Reviews are unavailable because this product has no valid ID.
                  </p>
                )}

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
