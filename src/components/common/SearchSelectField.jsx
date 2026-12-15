import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Icon from './Icon';

/** "Đống Đa" -> "dong da": tìm không phân biệt dấu, hoa thường. */
const normalize = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** Giữ lựa chọn có đủ các từ đã gõ; khớp cả cụm ở cuối / đầu từ lên trước ("quan 1" -> Quận 1 trước Quận 10). */
function search(options, query) {
  const q = normalize(query);
  if (!q) return options;
  const words = q.split(' ');
  const rank = (text) => {
    if (text === q || text.endsWith(` ${q}`)) return 0;
    if (text.startsWith(q) || text.includes(` ${q}`)) return 1;
    return 2;
  };
  return options
    .map((option) => ({ option, text: normalize(option.label) }))
    .filter(({ text }) => words.every((w) => text.includes(w)))
    .sort((a, b) => rank(a.text) - rank(b.text))
    .map(({ option }) => option);
}

/**
 * Ô chọn có ô tìm kiếm, dùng thay SelectField khi danh sách dài. options: [{ value, label }]; chưa chọn thì hiện placeholder.
 * onChange(value) trả đúng kiểu của option.value. Phím mũi tên / Enter / Esc, bấm ra ngoài thì đóng.
 */
export default function SearchSelectField({ label, value, options = [], onChange, placeholder, error, disabled }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const items = useMemo(() => search(options, query), [options, query]);
  const isSelected = (o) => String(o.value) === String(value ?? '');
  const selected = options.find(isSelected);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !rootRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active, items]);

  const toggle = () => {
    if (!open) {
      setQuery('');
      setActive(Math.max(0, options.findIndex(isSelected)));
    }
    setOpen(!open);
  };
  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };
  const pick = (item) => {
    if (!isSelected(item)) onChange(item.value);
    close();
  };
  const onKeyDown = (e) => {
    // Bộ gõ tiếng Việt đang ghép chữ: phím thuộc về bộ gõ
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length) setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[active]) pick(items[active]);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-on-surface">
        {label}
      </label>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        onClick={toggle}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`flex w-full min-w-0 items-center gap-2 rounded-xl border bg-surface-container-low px-3 py-2 text-left text-sm font-medium text-on-surface focus:outline-none focus:ring-2 disabled:opacity-60 ${
          error
            ? 'border-error focus:border-error focus:ring-error/20'
            : 'border-outline-variant/40 focus:border-primary-container focus:ring-primary-container/20'
        }`}
      >
        <span className={`min-w-0 flex-1 truncate ${selected ? '' : 'text-on-surface-variant'}`}>{selected?.label ?? placeholder}</span>
        <Icon name={open ? 'expand_less' : 'expand_more'} className="shrink-0 text-xl text-outline" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-1 shadow-lg">
          {/* text-base trên điện thoại: chữ nhỏ hơn 16px thì iOS tự phóng to trang khi bấm vào ô */}
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Tìm kiếm"
            aria-label={`Tìm ${label.replace('*', '').trim()}`}
            aria-controls={`${id}-list`}
            aria-activedescendant={items[active] ? `${id}-${active}` : undefined}
            autoComplete="off"
            className="w-full rounded-lg border-outline-variant/40 bg-surface-container-low text-base text-on-surface focus:border-primary-container focus:ring-primary-container/20 sm:text-sm"
          />
          <ul ref={listRef} id={`${id}-list`} role="listbox" aria-label={label} className="mt-1 max-h-60 overflow-y-auto">
            {items.map((item, i) => (
              <li
                key={item.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={isSelected(item)}
                onPointerMove={() => i !== active && setActive(i)}
                onClick={() => pick(item)}
                className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ${i === active ? 'bg-surface-container' : ''} ${
                  isSelected(item) ? 'font-bold text-primary' : 'text-on-surface'
                }`}
              >
                <span className="min-w-0 flex-1">{item.label}</span>
                {isSelected(item) && <Icon name="check" className="shrink-0 text-lg" />}
              </li>
            ))}
          </ul>
          {items.length === 0 && <p className="px-3 py-2 text-sm text-on-surface-variant">{options.length ? 'Không tìm thấy.' : placeholder}</p>}
        </div>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-error">
          {error}
        </p>
      )}
    </div>
  );
}
