import React, { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '../api';

type DashboardData = {
  summary: {
    totalOrders: number;
    totalSales: number;
    pendingOrders: number;
    deliveredOrders: number;
    productCount: number;
  };
  inventory: {
    stockQuantitiesTracked: boolean;
    categories: { category: string; productCount: number }[];
  };
  recentOrders: {
    _id: string;
    customer?: { name?: string };
    items: { productName: string; quantity: number }[];
    total: number;
    status: string;
    createdAt: string;
  }[];
};

type AdminDashboardProps = {
  token: string;
  onBack: () => void;
  onOpenOrders: () => void;
};

function AdminDashboard({ token, onBack, onOpenOrders }: AdminDashboardProps) {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/dashboard`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || data.message || 'Unable to load the admin dashboard.');
      }
      setDashboard(data as DashboardData);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load the admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  return (
    <section className="admin-dashboard-page" aria-labelledby="admin-dashboard-title">
      <header className="admin-dashboard-header">
        <div>
          <span className="admin-eyebrow">Store administration</span>
          <h1 id="admin-dashboard-title">Dashboard</h1>
          <p>Current sales, order activity, and catalogue overview.</p>
        </div>
        <div className="admin-dashboard-actions">
          <button type="button" className="admin-secondary-button" onClick={onBack}>Back to store</button>
          <button type="button" className="admin-primary-button" onClick={onOpenOrders}>Manage orders</button>
        </div>
      </header>

      {error && (
        <div className="admin-dashboard-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void loadDashboard()} disabled={loading}>Retry</button>
        </div>
      )}
      {loading && <p className="admin-dashboard-loading" role="status">Loading dashboard…</p>}

      {dashboard && !loading && (
        <>
          <div className="admin-metric-grid">
            <article className="admin-metric-card">
              <span>Total orders</span>
              <strong>{dashboard.summary.totalOrders.toLocaleString()}</strong>
            </article>
            <article className="admin-metric-card admin-metric-accent">
              <span>Sales from non-cancelled orders</span>
              <strong>₦{dashboard.summary.totalSales.toLocaleString()}</strong>
            </article>
            <article className="admin-metric-card">
              <span>Pending orders</span>
              <strong>{dashboard.summary.pendingOrders.toLocaleString()}</strong>
            </article>
            <article className="admin-metric-card">
              <span>Delivered orders</span>
              <strong>{dashboard.summary.deliveredOrders.toLocaleString()}</strong>
            </article>
            <article className="admin-metric-card">
              <span>Products in catalogue</span>
              <strong>{dashboard.summary.productCount.toLocaleString()}</strong>
            </article>
          </div>

          <div className="admin-dashboard-columns">
            <section className="admin-dashboard-panel">
              <div className="admin-panel-heading">
                <div>
                  <h2>Catalogue overview</h2>
                  <p>Products grouped by their saved category.</p>
                </div>
              </div>
              {!dashboard.inventory.stockQuantitiesTracked && (
                <p className="admin-inventory-note">
                  Stock quantities are not tracked in the product catalogue; low-stock alerts are unavailable.
                </p>
              )}
              {dashboard.inventory.categories.length === 0 ? (
                <p>No products are currently listed.</p>
              ) : (
                <ul className="admin-category-list">
                  {dashboard.inventory.categories.map(category => (
                    <li key={category.category}>
                      <span>{category.category}</span>
                      <strong>{category.productCount}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="admin-dashboard-panel admin-recent-orders">
              <div className="admin-panel-heading">
                <div>
                  <h2>Recent orders</h2>
                  <p>Latest orders currently persisted in the store.</p>
                </div>
                <button type="button" onClick={onOpenOrders}>View all</button>
              </div>
              {dashboard.recentOrders.length === 0 ? (
                <p>No customer orders have been placed yet.</p>
              ) : (
                <ul className="admin-recent-order-list">
                  {dashboard.recentOrders.map(order => (
                    <li key={order._id}>
                      <div>
                        <strong>#{order._id.slice(-8)}</strong>
                        <span>{order.customer?.name || 'Customer'}</span>
                        <small>{new Date(order.createdAt).toLocaleDateString()}</small>
                      </div>
                      <div className="admin-recent-order-total">
                        <strong>₦{order.total.toLocaleString()}</strong>
                        <span className={`admin-status admin-status-${order.status}`}>{order.status}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  );
}

export default AdminDashboard;
