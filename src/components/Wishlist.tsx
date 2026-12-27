import React, { useEffect, useState } from 'react';
import type { Product } from './Products';

type WishlistProps = {
  items: Product[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  pendingRemovalProductIds: string[];
  onRemove: (product: Product) => Promise<void>;
  onMoveToCart: (
    product: Product,
    selectedSize: string,
    selectedColor: string
  ) => Promise<void>;
  onBack: () => void;
};

type ProductSelection = {
  size: string;
  color: string;
};

function Wishlist({
  items,
  loading,
  error,
  onRetry,
  pendingRemovalProductIds,
  onRemove,
  onMoveToCart,
  onBack,
}: WishlistProps) {
  const [selections, setSelections] = useState<Record<string, ProductSelection>>({});
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const optionsSignature = items
    .map(product => `${product._id}:${product.sizes?.join(',') || ''}:${product.colors?.join(',') || ''}`)
    .join('|');

  useEffect(() => {
    setSelections({});
  }, [optionsSignature]);

  const runAction = async (product: Product, action: () => Promise<void>) => {
    const productId = product._id;
    if (!productId) {
      setActionError('This wishlist item is unavailable because it has no valid product ID.');
      return;
    }

    setBusyProductId(productId);
    setActionError('');
    try {
      await action();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to update this wishlist item.');
    } finally {
      setBusyProductId(null);
    }
  };

  const moveToCart = (product: Product) => {
    const selection = selections[product._id || ''] || { size: '', color: '' };
    if (product.category === 'Clothing' && product.sizes?.length && !selection.size) {
      setActionError(`Please select a size for ${product.name}.`);
      return;
    }
    if (product.category === 'Clothing' && product.colors?.length && !selection.color) {
      setActionError(`Please select a colour for ${product.name}.`);
      return;
    }

    void runAction(product, () => onMoveToCart(product, selection.size, selection.color));
  };

  return (
    <section className="cart wishlist-page">
      <div className="wishlist-header">
        <div>
          <h2>My Wishlist</h2>
          <p>Your saved products, available whenever you sign in.</p>
        </div>
        <button type="button" className="btn btn-outline-dark" onClick={onBack}>
          ← Back to Store
        </button>
      </div>

      {error && (
        <div className="wishlist-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={onRetry}>Try Again</button>
        </div>
      )}
      {actionError && <p className="wishlist-error-message" role="alert">{actionError}</p>}

      {loading ? (
        <p className="wishlist-status" role="status">Loading your wishlist...</p>
      ) : items.length === 0 ? (
        error ? null : (
          <div className="wishlist-empty">
            <h3>Your wishlist is empty</h3>
            <p>Save products you love and they will be waiting here next time.</p>
            <button type="button" onClick={onBack}>Browse Products</button>
          </div>
        )
      ) : (
        <div className="wishlist-grid">
          {items.map((product, index) => {
            const productId = product._id || '';
            const selection = selections[productId] || { size: '', color: '' };
            const unavailable = !productId;
            const busy = busyProductId === productId;
            const pendingRemoval = pendingRemovalProductIds.includes(productId);

            return (
              <article className="wishlist-item" key={productId || `unavailable-${index}`}>
                <div className="wishlist-item-image-wrap">
                  {product.image ? (
                    <img className="wishlist-item-image" src={product.image} alt={product.name} />
                  ) : (
                    <div className="wishlist-image-placeholder" aria-label="Product image unavailable">
                      Image unavailable
                    </div>
                  )}
                </div>

                <div className="wishlist-item-content">
                  <div>
                    <p className="wishlist-category">{product.category || 'Product'}</p>
                    <h3>{product.name || 'Unavailable product'}</h3>
                    <p className="wishlist-price">₦{Number(product.price || 0).toLocaleString()}</p>
                  </div>

                  {unavailable ? (
                    <p className="wishlist-unavailable" role="status">
                      This item is unavailable and cannot be updated.
                    </p>
                  ) : (
                    <>
                      {!pendingRemoval && product.category === 'Clothing' && Boolean(product.sizes?.length || product.colors?.length) && (
                        <div className="wishlist-variants">
                          {Boolean(product.sizes?.length) && (
                            <label>
                              Size
                              <select
                                className="form-control"
                                value={selection.size}
                                onChange={event => setSelections(current => ({
                                  ...current,
                                  [productId]: { ...selection, size: event.target.value },
                                }))}
                              >
                                <option value="">Choose a size</option>
                                {product.sizes?.map(size => <option key={size} value={size}>{size}</option>)}
                              </select>
                            </label>
                          )}
                          {Boolean(product.colors?.length) && (
                            <label>
                              Colour
                              <select
                                className="form-control"
                                value={selection.color}
                                onChange={event => setSelections(current => ({
                                  ...current,
                                  [productId]: { ...selection, color: event.target.value },
                                }))}
                              >
                                <option value="">Choose a colour</option>
                                {product.colors?.map(color => <option key={color} value={color}>{color}</option>)}
                              </select>
                            </label>
                          )}
                        </div>
                      )}

                      <div className="wishlist-item-actions">
                        <button
                          type="button"
                          className="wishlist-primary-button"
                          disabled={busy}
                          onClick={() => pendingRemoval
                            ? void runAction(product, () => onMoveToCart(product, '', ''))
                            : moveToCart(product)}
                        >
                          {busy ? 'Updating...' : pendingRemoval ? 'Retry Wishlist Removal' : 'Move to Cart'}
                        </button>
                        <button
                          type="button"
                          className="wishlist-remove-button"
                          disabled={busy}
                          onClick={() => void runAction(product, () => onRemove(product))}
                        >
                          Remove
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default Wishlist;
