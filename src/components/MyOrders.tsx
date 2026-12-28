import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../api';

type Order = {
  _id: string;
  items: {
    productName: string;
    quantity: number;
    unitPrice: number;
    size?: string;
    color?: string;
  }[];
  total: number;
  delivery: {
    fullName: string;
    phone: string;
    address: string;
    city: string;
  };
  status: string;
  createdAt: string;
};

type MyOrdersProps = {
  token: string;
  onBack: () => void;
};

function MyOrders({ token, onBack }: MyOrdersProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOrders = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await fetch(`${API_BASE_URL}/api/orders`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || 'Unable to load your orders.');
      }

      setOrders(data.orders || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your orders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [token]);

  const statusClass = (status: string) => {
    switch (status) {
      case 'delivered':
        return 'text-success';
      case 'cancelled':
        return 'text-danger';
      case 'shipped':
        return 'text-primary';
      default:
        return 'text-warning';
    }
  };
  const orderStatuses = ['pending', 'processing', 'shipped', 'delivered'];
  const statusLabel = (status: string) => status.charAt(0).toUpperCase() + status.slice(1);

  return (
    <section className="cart my-orders-page" aria-labelledby="my-orders-heading">
      <div className="order-page-header">
        <div>
          <span className="page-eyebrow">Your account</span>
          <h2 id="my-orders-heading">My orders</h2>
          <p>View your purchases and track your delivery status.</p>
        </div>

        <button type="button" className="admin-secondary-button" onClick={onBack}>
          ← Back to Store
        </button>
      </div>

      <button type="button" className="admin-secondary-button order-refresh-button" onClick={loadOrders} disabled={loading}>
        {loading ? 'Refreshing…' : 'Refresh orders'}
      </button>

      {error && <p className="orders-error" role="alert">{error}</p>}

      {loading ? (
        <p className="orders-loading" role="status">Loading your orders…</p>
      ) : orders.length === 0 ? (
        <div className="orders-empty-state">
          <h4>You have no orders yet.</h4>
          <p>Your purchases will appear here after checkout.</p>
          <button type="button" className="admin-primary-button" onClick={onBack}>
            Start Shopping
          </button>
        </div>
      ) : (
        <div className="row g-4">
          {orders.map(order => (
            <div className="col-12" key={order._id}>
              <article className="card shadow-sm p-3 order-tracking-card">
                <div className="order-card-heading">
                  <div>
                    <h3>Order #{order._id.slice(-8)}</h3>
                    <p className="order-placed-date">
                      Placed {new Date(order.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    <strong className="order-total">₦{order.total.toLocaleString()}</strong>
                    <span className={`order-status-badge ${statusClass(order.status)}`}>
                      {statusLabel(order.status)}
                    </span>
                  </div>
                </div>

                {order.status === 'cancelled' ? (
                  <p className="order-cancelled-notice" role="status">
                    This order was cancelled.
                  </p>
                ) : (
                  <ol className="order-progress" aria-label={`Order status: ${order.status}`}>
                    {orderStatuses.map((status, index) => {
                      const currentIndex = orderStatuses.indexOf(order.status);
                      const isComplete = currentIndex >= index;
                      return (
                        <li
                          key={status}
                          className={`${isComplete ? 'is-complete' : ''}${status === order.status ? ' is-current' : ''}`}
                        >
                          <span className="order-progress-marker" aria-hidden="true">
                            {isComplete ? '✓' : index + 1}
                          </span>
                          <span>{statusLabel(status)}</span>
                        </li>
                      );
                    })}
                  </ol>
                )}

                <details className="order-details">
                  <summary>Order details and delivery</summary>
                  <h4>Items ordered</h4>
                  <ul className="order-item-list">
                    {order.items.map((item, index) => (
                      <li key={`${order._id}-${index}`}>
                        <span>
                          {item.productName}
                          {item.size ? ` · Size: ${item.size}` : ''}
                          {item.color ? ` · Colour: ${item.color}` : ''}
                        </span>
                        <span>× {item.quantity} · ₦{item.unitPrice.toLocaleString()} each</span>
                      </li>
                    ))}
                  </ul>
                  <h4>Delivery information</h4>
                  <p className="mb-1">{order.delivery.fullName}</p>
                  <p className="mb-1">{order.delivery.phone}</p>
                  <p className="mb-0">{order.delivery.address}, {order.delivery.city}</p>
                </details>
              </article>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default MyOrders;
