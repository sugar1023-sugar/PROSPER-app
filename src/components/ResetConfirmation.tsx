import React from 'react';
type ResetConfirmationProps = {
  onCancel: () => void;
  onConfirm: () => void;
};

function ResetConfirmation({
  onCancel,
  onConfirm
}: ResetConfirmationProps) {  return (
    <div className="card shadow p-4 mt-4">
      <h4 className="fw-bold">Reset Counter?</h4>

      <p className="text-muted">
        Are you sure you want to reset your counter to zero?
      </p>

      <div className="d-flex gap-2">
        <button
  className="btn btn-outline-secondary flex-fill"
  onClick={onCancel}
>
  Cancel
</button>

        <button
  className="btn btn-danger flex-fill"
  onClick={onConfirm}
>
  Yes, Reset
</button>
      </div>
    </div>
  );
}

export default ResetConfirmation;