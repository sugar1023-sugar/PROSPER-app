import React from 'react';

type CounterButtonsProps = {
  increase: () => void;
  decrease: () => void;
  reset: () => void;
  count: number;
};

function CounterButtons({
  increase,
  decrease,
  reset,
  count
}: CounterButtonsProps) {
  return (
    <div>
      <div className="d-flex gap-2 mt-5">

        <button
          className="btn btn-primary flex-fill py-3"
          onClick={increase}
          disabled={count === 10}
        >
          + Increase
        </button>

        <button
          className="btn btn-outline-danger flex-fill py-3"
          onClick={decrease}
          disabled={count === 0}
        >
          - Decrease
        </button>

      </div>

      <button
        className="btn btn-light w-100 mt-3 py-2"
        onClick={reset}
      >
        Reset Counter
      </button>
    </div>
  );
}

export default CounterButtons;