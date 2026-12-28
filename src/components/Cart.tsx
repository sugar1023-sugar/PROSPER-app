import React from 'react';
import type { CartItem } from './Products';

type CartProps = {
  cart: CartItem[];
  onRemove: (index: number) => void;
  onUpdateQuantity: (index: number, quantity: number) => void;
  onClearCart: () => void;
  onCheckout: () => void;
};

function Cart({ cart, onRemove, onUpdateQuantity, onClearCart, onCheckout }: CartProps) {
  const itemCount = cart.reduce((count, product) => count + product.quantity, 0);
  const total = cart.reduce((sum, product) => sum + product.price * product.quantity, 0);

  return (
    <section className="cart shopping-cart-page" aria-labelledby="cart-heading">
      <header className="cart-page-heading">
        <div>
          <span className="page-eyebrow">Your selection</span>
          <h2 id="cart-heading">Shopping cart</h2>
          <p>{itemCount} {itemCount === 1 ? 'item' : 'items'} ready for checkout</p>
        </div>
      </header>

      {cart.length === 0 ? (
        <div className="cart-empty-state">
          <span aria-hidden="true" className="empty-state-icon">🛒</span>
          <h3>Your cart is waiting</h3>
          <p>Browse the catalogue and add products you’d like to purchase.</p>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-line-items">
            {cart.map((product, index) => (
              <article className="cart-item" key={`${product.id}-${product.selectedSize || ''}-${product.selectedColor || ''}`}>
                <div className="cart-product-image-wrap">
                  {product.image
                    ? <img src={product.image} alt={product.name} className="cart-product-image" />
                    : <div className="cart-image-placeholder" role="img" aria-label={`Image unavailable for ${product.name}`}>Image unavailable</div>}
                </div>
                <div className="cart-product-info">
                  <span className="cart-product-category">{product.category}</span>
                  <h3>{product.name}</h3>
                  {(product.selectedSize || product.selectedColor) && (
                    <p className="cart-product-variant">
                      {product.selectedSize ? `Size: ${product.selectedSize}` : ''}
                      {product.selectedSize && product.selectedColor ? ' · ' : ''}
                      {product.selectedColor ? `Colour: ${product.selectedColor}` : ''}
                    </p>
                  )}
                  <p className="cart-unit-price">₦{product.price.toLocaleString()} <span>each</span></p>
                </div>
                <div className="cart-item-controls">
                  <div className="quantity-control" aria-label={`Quantity for ${product.name}`}>
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${product.name}`}
                      onClick={() => onUpdateQuantity(index, product.quantity - 1)}
                      disabled={product.quantity === 1}
                    >−</button>
                    <span aria-live="polite">{product.quantity}</span>
                    <button
                      type="button"
                      aria-label={`Increase quantity of ${product.name}`}
                      onClick={() => onUpdateQuantity(index, product.quantity + 1)}
                    >+</button>
                  </div>
                  <strong className="cart-line-total">₦{(product.price * product.quantity).toLocaleString()}</strong>
                  <button type="button" className="cart-remove-button" onClick={() => onRemove(index)}>
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </div>

          <aside className="cart-summary" aria-label="Order summary">
            <h3>Order summary</h3>
            <div className="cart-summary-row">
              <span>Subtotal</span>
              <strong>₦{total.toLocaleString()}</strong>
            </div>
            <p className="cart-summary-note">Delivery information is collected at checkout.</p>
            <div className="cart-summary-total">
              <span>Total</span>
              <strong>₦{total.toLocaleString()}</strong>
            </div>
            <button type="button" className="cart-checkout-button" onClick={onCheckout}>
              Continue to checkout
            </button>
            <button type="button" className="cart-clear-button" onClick={onClearCart}>
              Clear cart
            </button>
          </aside>
        </div>
      )}
    </section>
  );
}

export default Cart;
