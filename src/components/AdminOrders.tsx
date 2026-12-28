import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../api';

type Order = {
  _id: string;
  customer?: {
    name?: string;
    email?: string;
  };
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

type AdminOrdersProps = {
  token: string;
  onBack: () => void;
  onDashboard: () => void;
};

const statuses = [
  'pending',
  'processing',
  'shipped',
  'delivered',
  'cancelled'
];

function AdminOrders({ token, onBack, onDashboard }: AdminOrdersProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const statusLabel = (status: string) => status.charAt(0).toUpperCase() + status.slice(1);

  const loadOrders = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await fetch(`${API_BASE_URL}/api/admin/orders`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || 'Unable to load orders.');
      }

      setOrders(data.orders || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [token]);

  const updateStatus = async (orderId: string, status: string) => {
    try {
      setUpdatingId(orderId);
      setError('');

      const response = await fetch(
        `${API_BASE_URL}/api/admin/orders/${orderId}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ status })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || 'Unable to update order.');
      }

      setOrders(current =>
        current.map(order =>
          order._id === orderId
            ? { ...order, status: data.order.status }
            : order
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <section className="cart admin-orders-page" aria-labelledby="admin-orders-heading">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <span className="page-eyebrow">Store administration</span>
          <h2 id="admin-orders-heading">Order management</h2>
          <p>View customer orders and manage their delivery status.</p>
        </div>

        <div className="admin-dashboard-actions">
          <button className="admin-secondary-button" onClick={onBack}>← Back to Store</button>
          <button className="admin-primary-button" onClick={onDashboard}>Dashboard</button>
        </div>
      </div>

      <button className="admin-secondary-button admin-refresh-button" onClick={loadOrders} disabled={loading}>
        {loading ? 'Refreshing…' : 'Refresh orders'}
      </button>

      {error && <p className="admin-orders-error" role="alert">{error}</p>}

      {loading ? (
        <p role="status" className="admin-orders-loading">Loading orders…</p>
      ) : orders.length === 0 ? (
        <div className="admin-orders-empty">
          <h3>No orders yet</h3>
          <p>Orders will appear here when customers complete checkout.</p>
        </div>
      ) : (
        <div className="admin-order-list">
          {orders.map(order => (
            <article className="admin-order-card" key={order._id}>
                <div className="admin-order-card-header">
                  <div>
                    <span className="admin-order-reference">Order #{order._id.slice(-8)}</span>
                    <p>
                      Customer: {order.customer?.name || order.delivery.fullName}
                    </p>
                    <p>
                      Email: {order.customer?.email || 'Not available'}
                    </p>
                    <small>
                      {new Date(order.createdAt).toLocaleString()}
                    </small>
                  </div>

                  <div className="admin-order-status-controls">
                    <strong className="admin-order-total">₦{order.total.toLocaleString()}</strong>
                    <span className={`admin-status admin-status-${order.status}`}>{statusLabel(order.status)}</span>
                    <label htmlFor={`admin-order-status-${order._id}`}>Update status</label>
                    <select
                      id={`admin-order-status-${order._id}`}
                      className="form-select"
                      value={order.status}
                      disabled={updatingId === order._id}
                      onChange={event =>
                        updateStatus(order._id, event.target.value)
                      }
                    >
                      {statuses.map(status => (
                        <option key={status} value={status}>
                          {statusLabel(status)}
                        </option>
                      ))}
                    </select>
                    {updatingId === order._id && (
                      <small role="status">Updating…</small>
                    )}
                  </div>
                </div>

                <div className="admin-order-details-grid">
                  <section>
                    <h3>Items</h3>
                    <ul>
                      {order.items.map((item, index) => (
                        <li key={`${order._id}-${index}`}>
                          <span>
                            {item.productName}
                            {item.size ? ` · Size: ${item.size}` : ''}
                            {item.color ? ` · Colour: ${item.color}` : ''}
                          </span>
                          <span>Qty {item.quantity} · ₦{item.unitPrice.toLocaleString()} each</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section>
                    <h3>Delivery</h3>
                    <p>{order.delivery.fullName}</p>
                    <p>{order.delivery.phone}</p>
                    <p>{order.delivery.address}, {order.delivery.city}</p>
                  </section>
                </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default AdminOrders;
