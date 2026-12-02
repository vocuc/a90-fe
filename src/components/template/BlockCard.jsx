import { useLayoutEffect, useRef } from 'react';
import Icon from '../common/Icon';
import { borderCls, inputCls } from './inputs';
import { MAX_PROMPT_LENGTH } from './templateSchema';
import { MAX_BLOCK_TITLE, MAX_OPTIONS, MAX_OPTION_LENGTH, createOption } from './promptTemplate';

/*
 * 1 block prompt (tiêu đề + nội dung + option ngẫu nhiên). Dùng chung cho trang Template (có ghim: truyền onTogglePin)
 * và prompt riêng của Creative (PromptEditor, không ghim).
 */

export default function BlockCard({ block, index, count, onChange, onRemove, onMove, onTogglePin, pinDisabled }) {
  // Ô nội dung tự cao theo nội dung (tối thiểu rows=5), không cần kéo giãn tay
  const contentRef = useRef(null);
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [block.content]);

  return (
    <div
      className={`space-y-2 rounded-xl border bg-surface-container-lowest p-3 ${
        block.pinned ? 'border-primary-container ring-1 ring-primary-container/40' : 'border-outline-variant/40'
      }`}
    >
      {block.pinned && (
        <p className="flex items-center gap-1 text-[11px] font-bold text-primary">
          <Icon name="keep" className="text-sm" />
          Ghim cuối: luôn đứng sau prompt riêng của Creative
        </p>
      )}
      <div className="flex items-center gap-1">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-[11px] font-bold text-primary">
          {index + 1}
        </span>
        <input
          value={block.title}
          maxLength={MAX_BLOCK_TITLE}
          onChange={(e) => onChange({ ...block, title: e.target.value })}
          placeholder="Tiêu đề block, ví dụ: BỐI CẢNH"
          aria-label={`Tiêu đề block ${index + 1}`}
          className={`${inputCls} ${borderCls()} h-9 flex-1 font-semibold`}
        />
        {onTogglePin && (
          <button
            type="button"
            onClick={onTogglePin}
            disabled={pinDisabled}
            aria-pressed={!!block.pinned}
            aria-label={block.pinned ? 'Bỏ ghim block' : 'Ghim block xuống cuối prompt'}
            title={block.pinned ? 'Bỏ ghim' : 'Ghim xuống cuối: đứng sau prompt riêng của Creative (chỉ 1 block)'}
            className={`flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-surface-container disabled:opacity-50 ${
              block.pinned ? 'bg-primary-fixed text-primary' : 'text-outline hover:text-on-surface'
            }`}
          >
            <Icon name={block.pinned ? 'keep' : 'keep_off'} className="text-lg" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onMove(index - 1)}
          disabled={index === 0}
          aria-label="Đưa block lên"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-outline hover:bg-surface-container hover:text-on-surface disabled:opacity-30"
        >
          <Icon name="arrow_upward" className="text-lg" />
        </button>
        <button
          type="button"
          onClick={() => onMove(index + 1)}
          disabled={index === count - 1}
          aria-label="Đưa block xuống"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-outline hover:bg-surface-container hover:text-on-surface disabled:opacity-30"
        >
          <Icon name="arrow_downward" className="text-lg" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          disabled={count === 1}
          aria-label="Xoá block"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-outline hover:bg-error-container/50 hover:text-error disabled:opacity-30"
        >
          <Icon name="delete" className="text-lg" />
        </button>
      </div>
      <textarea
        ref={contentRef}
        value={block.content}
        maxLength={MAX_PROMPT_LENGTH}
        onChange={(e) => onChange({ ...block, content: e.target.value })}
        rows={5}
        spellCheck={false}
        placeholder="Nội dung block..."
        aria-label={`Nội dung block ${index + 1}`}
        className={`${inputCls} ${borderCls()} resize-none overflow-hidden font-mono text-[13px] leading-relaxed`}
      />
      <BlockOptions block={block} index={index} onChange={onChange} />
    </div>
  );
}

// Biến thể nội dung: mỗi lần tạo ảnh backend lấy ngẫu nhiên 1 option nối sau nội dung chính của block
function BlockOptions({ block, index, onChange }) {
  const options = block.options ?? [];
  const setOptions = (next) => onChange({ ...block, options: next });

  return (
    <div className="space-y-1.5">
      {options.length > 0 && (
        <p className="flex items-center gap-1 text-[11px] text-on-surface-variant">
          <Icon name="shuffle" className="text-sm text-primary" />
          Mỗi lần tạo ảnh lấy ngẫu nhiên 1 option, nối sau nội dung block
        </p>
      )}
      {options.map((option, i) => (
        <div key={option._id} className="flex items-start gap-1">
          <span className="mt-2 w-5 shrink-0 text-center text-[11px] font-bold text-outline">{i + 1}</span>
          <textarea
            value={option.text}
            maxLength={MAX_OPTION_LENGTH}
            onChange={(e) => setOptions(options.map((o) => (o._id === option._id ? { ...o, text: e.target.value } : o)))}
            rows={2}
            spellCheck={false}
            placeholder="Nội dung option..."
            aria-label={`Option ${i + 1} của block ${index + 1}`}
            className={`${inputCls} ${borderCls()} flex-1 resize-y font-mono text-[12px] leading-relaxed`}
          />
          <button
            type="button"
            onClick={() => setOptions(options.filter((o) => o._id !== option._id))}
            aria-label={`Xoá option ${i + 1}`}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-outline hover:bg-error-container/50 hover:text-error"
          >
            <Icon name="close" className="text-lg" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setOptions([...options, createOption()])}
        disabled={options.length >= MAX_OPTIONS}
        className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold text-primary hover:bg-primary-fixed/40 disabled:opacity-50"
      >
        <Icon name="add" className="text-base" />
        Thêm option ngẫu nhiên
      </button>
    </div>
  );
}
