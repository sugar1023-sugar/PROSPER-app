
import React from 'react';
import type { CartItem } from './Products';

type CartProps = {
  cart: CartItem[];
  onRemove: (index: number) => void;
  onUpdateQuantity: (index: number, quantity: number) => void;
  onClearCart: () => void;
  onCheckout: () => void;
};


function Cart({ cart, onRemove, onUpdateQuantity, onClearCart, onCheckout }: CartProps) {  const total = cart.reduce(
    (sum, product) => sum + product.price * product.quantity,
    0
  );

  return (
    <section className="cart">
      <h2>🛒 Shopping Cart</h2>

      {cart.length === 0 ? (
        <p>Your cart is currently empty.</p>
      ) : (
        cart.map((product, index) => (
<div className="cart-item" key={`${product.id}-${index}`}>            <h3>{product.name}</h3>

            {product.category === 'Clothing' && (
              <div className="cart-clothing-options">
                {product.selectedSize && <p>Size: {product.selectedSize}</p>}
                {product.selectedColor && <p>Colour: {product.selectedColor}</p>}
              </div>
            )}

            <p>Price: ₦{product.price.toLocaleString()}</p>

            <button
              onClick={() =>
                onUpdateQuantity(index, product.quantity - 1)
              }
              disabled={product.quantity === 1}
            >
              -
            </button>

            <span> {product.quantity} </span>

            <button
              onClick={() =>
                onUpdateQuantity(index, product.quantity + 1)
              }
            >
              +
            </button>

            <p>
              Subtotal: ₦{(product.price * product.quantity).toLocaleString()}
            </p>

            <button onClick={() => onRemove(index)}>
              Remove
            </button>
          </div>
        ))
      )}

<h3 className="cart-total">
  Total: ₦{total.toLocaleString()}
</h3>      <button
  onClick={onClearCart}
  disabled={cart.length === 0}
>
  Clear Cart
</button>

      <button onClick={onCheckout} disabled={cart.length === 0}>
        Proceed to Checkout
      </button>
    </section>
  );
}

export default Cart;
