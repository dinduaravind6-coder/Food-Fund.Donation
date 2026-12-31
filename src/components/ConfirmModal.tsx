import { useEffect } from 'react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  confirmVariant?: 'primary' | 'secondary' | 'danger';
  onCancel: () => void;
  onConfirm: () => void;
  busy?: boolean;
}

export function ConfirmModal({
  open,
  title,
  body,
  confirmLabel = 'Confirm',
  confirmVariant = 'primary',
  onCancel,
  onConfirm,
  busy = false,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  const confirmClass =
    confirmVariant === 'danger'
      ? 'bg-[#F42E79] text-white hover:bg-[#D11D64]'
      : confirmVariant === 'secondary'
      ? 'bg-[#F42E79] text-white hover:bg-[#D11D64] hover:text-white'
      : 'bg-[#0F62FE] text-white hover:bg-[#0A4EC4]';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B2545]/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={onCancel}
    >
      <div
        className="bg-white border border-[#B9D0EC] rounded-xl max-w-md w-full p-6 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-modal-title" className="text-xl font-bold text-[#0B2545]">
          {title}
        </h2>
        <p className="text-sm text-[#0B2545] leading-relaxed">{body}</p>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-[#B9D0EC] bg-white text-[#0B2545] text-sm font-semibold hover:bg-[#ECF4FF] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${confirmClass}`}
          >
            {busy ? 'Saving...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
