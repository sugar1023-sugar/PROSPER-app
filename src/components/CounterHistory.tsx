import React from 'react';

type CounterHistoryProps = {
  history: string[];
  clearHistory: () => void;
};

function CounterHistory({ history, clearHistory }: CounterHistoryProps)  {
  return (
    <div className="card shadow-sm p-4 mt-4">
      <h4 className="fw-bold">Counter History</h4>
      <button
  className="btn btn-outline-danger btn-sm mt-2 mb-3"
  onClick={clearHistory}
>
  <i className="bi bi-trash me-2"></i>
  Clear History
</button>

      {history.length === 0 ? (
        <p className="text-muted">
          No activities yet.
        </p>
      ) : (
        history.map((activity, index) => (
          <p key={index}>{activity}</p>
        ))
      )}
    </div>
  );
}

export default CounterHistory;