import React from 'react';

type CounterDisplayProps = {
  count: number;
};

function CounterDisplay({ count }: CounterDisplayProps) {
  return (
    <div>
      <p className="text-muted fw-semibold">
        CURRENT COUNT
      </p>

      <h1 className="display-1 fw-bold text-primary">
        {count}
      </h1>
    </div>
  );
}

export default CounterDisplay;