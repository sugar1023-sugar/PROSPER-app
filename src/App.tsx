
import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import CounterDisplay from './components/CounterDisplay';
import ProgressBar from './components/ProgressBar';
import CounterButtons from './components/CounterButtons';
import StatsCards from './components/StatsCards';
import CounterHistory from './components/CounterHistory';
import ResetConfirmation from './components/ResetConfirmation';

function App() {

  const [count, setCount] = useState<number>(() => {
    const savedCount = localStorage.getItem('counter');

    return savedCount !== null ? Number(savedCount) : 0;
  });

  useEffect(() => {
    localStorage.setItem('counter', String(count));
  }, [count]);

  const [darkMode, setDarkMode] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [history, setHistory] = useState<string[]>([]);

  // Keep the rest of your existing code here

  const progress = count * 10;

  const increase = () => {
  setCount(c => Math.min(c + 1, 10));

  setHistory(prev => ['Increased counter', ...prev]);
};

  const decrease = () => {
  setCount(c => Math.max(c - 1, 0));

  setHistory(prev => ['Decreased counter', ...prev]);
};

const reset = () => {
  setShowReset(true);
};
const confirmReset = () => {
  setCount(0);
  setShowReset(false);
};
  const clearHistory = () => {
  setHistory([]);
};

  return (
<div className={`container py-5 ${darkMode ? 'dark-dashboard' : 'light-dashboard'}`}>
      <Header />
      <div className="text-end mb-3">
  <button
    className="btn btn-dark"
    onClick={() => setDarkMode(!darkMode)}
  >
    {darkMode ? '☀️ Light Mode' : '🌙 Dark Mode'}
  </button>
</div>
      <StatsCards
  count={count}
  progress={progress}
  
/>

<CounterHistory
  history={history}
  clearHistory={clearHistory}
/>
{showReset && (
  <ResetConfirmation
    onCancel={() => setShowReset(false)}
    onConfirm={confirmReset}
  />
)}

      <div
        className="card shadow-lg border-0 mx-auto"
        style={{
          maxWidth: '500px',
          borderRadius: '20px'
        }}
      >
        <div className="card-body p-5 text-center">

          <CounterDisplay count={count} />

          <ProgressBar progress={progress} />

          <CounterButtons
            increase={increase}
            decrease={decrease}
            reset={reset}
            count={count}
          />

          {count === 10 && (
            <div className="alert alert-success mt-4 mb-0">
              🎉 Congratulations! Maximum count reached.
            </div>
          )}

          {count === 0 && (
            <div className="alert alert-secondary mt-4 mb-0">
              Counter is currently at zero.
            </div>
          )}

        </div>
      </div>

      <p className="text-center text-muted mt-4 small">
        Built with React, TypeScript and Bootstrap
      </p>

    </div>
  );
}

export default App;
