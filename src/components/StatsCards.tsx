import React from 'react';
type StatsCardsProps = {
  count: number;
  progress: number;
};

function StatsCards({ count, progress }: StatsCardsProps) {
  const remaining = 10 - count;

  return (
    <div className="row g-3 mb-4">

      {/* Current Count */}
      <div className="col-md-6">
<div className="card stats-card border-0 shadow-sm p-3">          
<p className="text-muted mb-1">
  <i className="bi bi-123 me-2"></i>
  CURRENT COUNT
</p>          <h2 className="fw-bold text-primary">{count}</h2>
          <small className="text-muted">Your current value</small>
        </div>
      </div>

      {/* Maximum Limit */}
      <div className="col-md-6">
<div className="card stats-card border-0 shadow-sm p-3">          
<p className="text-muted mb-1">
  <i className="bi bi-bullseye me-2"></i>
  MAXIMUM LIMIT
</p>          <h2 className="fw-bold">{10}</h2>
          <small className="text-muted">Counter capacity</small>
        </div>
      </div>

      {/* Progress */}
      <div className="col-md-6">
<div className="card stats-card border-0 shadow-sm p-3">          
<p className="text-muted mb-1">
  <i className="bi bi-graph-up-arrow me-2"></i>
  PROGRESS
</p>          <h2 className="fw-bold text-success">{progress}%</h2>
          <small className="text-muted">Completion rate</small>
        </div>
      </div>

      {/* Remaining */}
      <div className="col-md-6">
<div className="card stats-card border-0 shadow-sm p-3">          
<p className="text-muted mb-1">
  <i className="bi bi-hourglass-split me-2"></i>
  REMAINING
</p>          <h2 className="fw-bold text-warning">{remaining}</h2>
          <small className="text-muted">Until maximum</small>
        </div>
      </div>

    </div>
  );
}

export default StatsCards;
