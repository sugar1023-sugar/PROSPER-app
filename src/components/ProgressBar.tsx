import React from 'react';

type ProgressBarProps = {
  progress: number;
};

function ProgressBar({ progress }: ProgressBarProps) {
  return (
    <div>
      <div className="d-flex justify-content-between mt-5 mb-2">
        <span className="text-muted">
          Progress
        </span>

        <span className="fw-bold">
          {progress}%
        </span>
      </div>

      <div className="progress" style={{ height: '12px' }}>
        <div
          className="progress-bar bg-primary"
          role="progressbar"
          style={{ width: `${progress}%` }}
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
    </div>
  );
}

export default ProgressBar;