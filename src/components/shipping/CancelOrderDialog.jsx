import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Dialog from '../common/Dialog';
import Icon from '../common/Icon';
import { FormAlert } from '../common/Form';
import { CANCEL_REASONS, cancelOrder } from '../../api/shipping';

/** Huỷ đơn đã gửi GHN (còn chờ / đang lấy hàng): chọn lý do rồi huỷ trên GHN. onDone: đã huỷ xong. */
export default function CancelOrderDialog({ order, onClose, onDone }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState(CANCEL_REASONS[0].value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Đang huỷ thì không cho đóng, tránh tưởng là chưa huỷ
  const close = useCallback(() => !busy && onClose(), [busy, onClose]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await cancelOrder(order.id, reason);
      queryClient.setQueryData(['shipping', 'orders', 'detail', String(order.id)], next);
      onDone?.(next);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
      // GHN đã đổi trạng thái (vd shipper tới lấy hàng): trang chi tiết cũng phải thấy
      queryClient.invalidateQueries({ queryKey: ['shipping', 'orders', 'detail', String(order.id)] });
    }
    queryClient.invalidateQueries({ queryKey: ['shipping', 'orders', 'list'] });
  };

  return (
    <Dialog
      title="Huỷ đơn GHN"
      subtitle={[order.ghnOrderCode, order.toName, order.toPhone].filter(Boolean).join(' · ')}
      onClose={close}
      footer={
        <>
          <button
            type="button"
            onClick={close}
            disabled={busy}
            className="h-11 flex-1 rounded-xl border border-outline-variant/50 text-sm font-bold text-on-surface hover:bg-surface-container disabled:opacity-50"
          >
            Không huỷ
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-error text-sm font-bold text-on-error shadow-md hover:opacity-90 disabled:opacity-50"
          >
            {busy && <Icon name="progress_activity" className="animate-spin text-lg" />}
            {busy ? 'Đang huỷ...' : 'Huỷ đơn'}
          </button>
        </>
      }
    >
      <p className="text-sm text-on-surface">Đơn sẽ bị huỷ bên GHN và không khôi phục được.</p>
      <fieldset className="space-y-2" disabled={busy}>
        <legend className="mb-1.5 text-xs font-semibold text-on-surface">Lý do huỷ</legend>
        {CANCEL_REASONS.map((r) => (
          <label
            key={r.value}
            className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${
              reason === r.value ? 'border-primary-container bg-primary-container/10' : 'border-outline-variant/40'
            }`}
          >
            <input type="radio" name="cancel-reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} />
            {r.label}
          </label>
        ))}
      </fieldset>
      {error && <FormAlert>{error}</FormAlert>}
    </Dialog>
  );
}
