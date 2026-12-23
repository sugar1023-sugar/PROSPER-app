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
        throw new Error(data.message || 'Unable to load your orders.');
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

  return (
    <section className="cart">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-4">
        <div>
          <h2>My Orders</h2>
          <p>View your purchases and track your delivery status.</p>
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
        <p>Loading your orders...</p>
      ) : orders.length === 0 ? (
        <div className="text-center py-5">
          <h4>You have no orders yet.</h4>
          <p>Your purchases will appear here after checkout.</p>
          <button className="btn btn-dark" onClick={onBack}>
            Start Shopping
          </button>
        </div>
      ) : (
        <div className="row g-4">
          {orders.map(order => (
            <div className="col-12" key={order._id}>
              <div className="card shadow-sm p-3">
                <div className="d-flex justify-content-between flex-wrap gap-2">
                  <div>
                    <h5>Order #{order._id.slice(-8)}</h5>
                    <small className="text-muted">
                      Placed: {new Date(order.createdAt).toLocaleString()}
                    </small>
                  </div>

                  <div>
                    <strong>Total: ₦{order.total.toLocaleString()}</strong>
                    <p className="mt-2 mb-0">
                      Status:{' '}
                      <strong className={statusClass(order.status)}>
                        {order.status.charAt(0).toUpperCase() + order.status.slice(1)}
                      </strong>
                    </p>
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

export default MyOrders;
