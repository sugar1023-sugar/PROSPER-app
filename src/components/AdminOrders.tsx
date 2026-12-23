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
};

const statuses = [
  'pending',
  'processing',
  'shipped',
  'delivered',
  'cancelled'
];

function AdminOrders({ token, onBack }: AdminOrdersProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');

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
        throw new Error(data.message || 'Unable to load orders.');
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
        throw new Error(data.message || 'Unable to update order.');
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
    <section className="cart">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2>Admin Orders Dashboard</h2>
          <p>View customer orders and manage their delivery status.</p>
        </div>

        <button className="btn btn-dark" onClick={onBack}>
          ← Back to Store
        </button>
      </div>

      <button className="btn btn-outline-dark mb-4" onClick={loadOrders}>
        Refresh Orders
      </button>

      {error && <p className="text-danger">{error}</p>}

      {loading ? (
        <p>Loading orders...</p>
      ) : orders.length === 0 ? (
        <p>No customer orders have been placed yet.</p>
      ) : (
        <div className="row g-4">
          {orders.map(order => (
            <div className="col-12" key={order._id}>
              <div className="card shadow-sm p-3">
                <div className="d-flex justify-content-between flex-wrap gap-2">
                  <div>
                    <h5>Order #{order._id.slice(-8)}</h5>
                    <p className="mb-1">
                      Customer: {order.customer?.name || order.delivery.fullName}
                    </p>
                    <p className="mb-1">
                      Email: {order.customer?.email || 'Not available'}
                    </p>
                    <small className="text-muted">
                      {new Date(order.createdAt).toLocaleString()}
                    </small>
                  </div>

                  <div>
                    <strong>Total: ₦{order.total.toLocaleString()}</strong>
                    <p className="mt-2 mb-1">Order Status</p>
                    <select
                      className="form-select"
                      value={order.status}
                      disabled={updatingId === order._id}
                      onChange={event =>
                        updateStatus(order._id, event.target.value)
                      }
                    >
                      {statuses.map(status => (
                        <option key={status} value={status}>
                          {status.charAt(0).toUpperCase() + status.slice(1)}
                        </option>
                      ))}
                    </select>
                    {updatingId === order._id && (
                      <small>Updating...</small>
                    )}
                  </div>
                </div>

                <hr />

                <h6>Items Ordered</h6>
                {order.items.map((item, index) => (
                  <p key={index} className="mb-1">
                    {item.productName}
                    {item.size ? ` · Size: ${item.size}` : ''}
                    {item.color ? ` · Colour: ${item.color}` : ''}
                    {' '}— Quantity: {item.quantity} —
                    ₦{item.unitPrice.toLocaleString()} each
                  </p>
                ))}

                <hr />

                <h6>Delivery Details</h6>
                <p className="mb-1">{order.delivery.fullName}</p>
                <p className="mb-1">{order.delivery.phone}</p>
                <p className="mb-0">
                  {order.delivery.address}, {order.delivery.city}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default AdminOrders;
