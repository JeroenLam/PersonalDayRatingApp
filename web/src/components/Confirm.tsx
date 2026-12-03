import { useEffect, useRef, type ReactNode } from 'react';

interface ConfirmProps {
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Inline confirmation panel. Focuses the cancel button so Enter never confirms by accident. */
export function Confirm({ message, confirmLabel, danger, busy, onConfirm, onCancel }: ConfirmProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => cancelRef.current?.focus(), []);
  return (
    <div className="confirm card" role="alertdialog" aria-modal="false" aria-label="Confirm">
      <div>{message}</div>
      <div className="button-row">
        <button ref={cancelRef} type="button" className="button subtle" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="button" className={danger ? 'button danger' : 'button'} onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
