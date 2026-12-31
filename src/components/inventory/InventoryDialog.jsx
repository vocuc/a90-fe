import { useState } from 'react';
import Icon from '../common/Icon';
import Dialog from '../common/Dialog';
import { FormAlert, TextField } from '../common/Form';
import { useConfirm } from '../common/ConfirmDialog';
import BrandInput from './BrandInput';
import { NO_BRAND, READ_STATUS, deleteInventory, rereadInventory, setInventorySold, updateInventory } from '../../api/inventory';

const FIELDS = [
  { key: 'slot', label: 'Số ô', icon: 'grid_view', maxLength: 20 },
  { key: 'size', label: 'Size', icon: 'straighten', maxLength: 10 },
  { key: 'sku', label: 'SKU', icon: 'barcode', maxLength: 30 },
];

const actionCls =
  'flex h-10 items-center justify-center gap-1 rounded-xl border border-outline-variant/50 px-3 text-xs font-bold hover:bg-surface-container disabled:opacity-50';

/** Xem ảnh lớn + sửa nhãn thương hiệu / ô / size / SKU, đã bán, đọc lại, xoá. onChanged: tải lại danh sách. knownBrands: nhãn gợi ý. */
export default function InventoryDialog({ item, knownBrands, onClose, onChanged }) {
  const { confirm } = useConfirm();
  const [values, setValues] = useState({ slot: item.slot, size: item.size, sku: item.sku });
  const [brands, setBrands] = useState(item.brands.filter((b) => b !== NO_BRAND));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
      onClose();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };
  const save = (e) => {
    e.preventDefault();
    // Máy đang đọc mà chỉ sửa nhãn: không gửi ô / size / SKU để máy đọc tiếp
    const keepReading = item.readStatus === READ_STATUS.READING && FIELDS.every(({ key }) => values[key].trim() === item[key]);
    const numbers = keepReading ? {} : Object.fromEntries(FIELDS.map(({ key }) => [key, values[key].trim() || null]));
    run(() => updateInventory(item.id, { ...numbers, brands }));
  };
  const reread = async () => {
    if (await confirm('Máy sẽ đọc lại ảnh và thay ô, size, SKU đang có.', { confirmLabel: 'Đọc lại' })) run(() => rereadInventory(item.id));
  };
  const remove = async () => {
    if (await confirm('Xoá hẳn ảnh này khỏi tồn kho? Bán rồi thì nên bấm "Đã bán" để còn xem lại.', { confirmLabel: 'Xoá', danger: true })) {
      run(() => deleteInventory(item.id));
    }
  };

  return (
    <Dialog
      wide
      title={item.sku ? `SKU ${item.sku}` : 'Chưa có SKU'}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={() => run(() => setInventorySold(item.id, !item.soldAt))} disabled={busy} className={`${actionCls} h-11 flex-1 text-sm`}>
            <Icon name={item.soldAt ? 'undo' : 'sell'} className="text-lg" />
            {item.soldAt ? 'Đưa lại vào kho' : 'Đã bán'}
          </button>
          <button
            type="submit"
            form="inventory-form"
            disabled={busy}
            className="h-11 flex-1 rounded-xl bg-primary-container text-sm font-bold text-on-primary hover:bg-primary disabled:opacity-50"
          >
            Lưu
          </button>
        </>
      }
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <a href={item.imageUrl} target="_blank" rel="noreferrer" title="Mở ảnh gốc" className="block">
          <img src={item.imageUrl} alt="Ảnh tồn kho" className="max-h-[45vh] w-full rounded-xl bg-surface-container object-contain lg:max-h-[65vh]" />
        </a>
        <form id="inventory-form" onSubmit={save} className="space-y-3">
          {item.isDuplicate && <FormAlert>SKU {item.sku} đang trùng với đôi khác trong kho. Sửa lại một trong hai.</FormAlert>}
          {item.readStatus === READ_STATUS.READING && (
            <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800">Máy đang đọc ảnh. Bạn tự nhập ô, size, SKU rồi lưu thì máy sẽ không ghi đè.</p>
          )}
          {item.readNote && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{item.readNote}</p>}
          {error && !error.errors && <FormAlert>{error.message}</FormAlert>}
          <BrandInput value={brands} onChange={setBrands} known={knownBrands} error={error?.errors?.brands} hint="Để trống là nobrand. Nhấn Enter hoặc dấu phẩy để thêm." />
          {FIELDS.map(({ key, ...field }) => (
            <TextField
              key={key}
              {...field}
              value={values[key]}
              onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
              error={error?.errors?.[key]}
              autoComplete="off"
            />
          ))}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={reread} disabled={busy} className={`${actionCls} flex-1 text-on-surface`}>
              <Icon name="document_scanner" className="text-base" />
              Đọc lại
            </button>
            <button type="button" onClick={remove} disabled={busy} className={`${actionCls} flex-1 text-error`}>
              <Icon name="delete" className="text-base" />
              Xoá ảnh
            </button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
