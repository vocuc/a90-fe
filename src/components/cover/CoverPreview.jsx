/**
 * Xem trước BÌA theo mẫu bìa bằng HTML/CSS (note/mau-bia.txt: gần giống ảnh content-worker vẽ, không khớp từng px; số dòng
 * hook khớp worker: khung chữ theo số đo worker, tạp chí ngắt dòng bằng magazineLayout.js).
 * Cỡ chữ theo chiều rộng khung (đơn vị cqw), tỉ lệ 3:4 như ảnh TikTok.
 * layout: ghep_4 | tap_chi | hook_anh_dau. images: link các ảnh slide (ghep_4 dùng 4 ảnh đầu). background: link ảnh nền.
 * opacity: độ đậm khung chữ % (ghep_4 / hook_anh_dau), mặc định 100.
 * textColor: màu chữ thường (null = tự động: đen / trắng theo khung, tạp chí trắng).
 * keyColor: màu cụm *...* của bố cục có khung (null = như chữ thường); tạp chí thì accent là màu nhấn.
 * textScale: cỡ chữ hook % so với cỡ gốc (mẫu bìa text_scale), mặc định 100.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MAGAZINE, joined, layoutTitle } from './magazineLayout';

const SAMPLE_HOOK = 'Đi làm mang *giày gì* cho sang?';

/** Chiều rộng (px) của phần tử, cập nhật khi đổi cỡ. */
function useWidth(ref) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

/** Chờ font Noto Serif (Google Fonts) tải xong rồi mới đo chữ, không thì đo bằng font thay thế. */
function useMagazineFont() {
  const [ready, setReady] = useState(() => document.fonts?.check?.(`${MAGAZINE.weight} 20px ${MAGAZINE.font}`) ?? true);
  useEffect(() => {
    if (ready || !document.fonts) return undefined;
    let alive = true;
    document.fonts.load(`${MAGAZINE.weight} 20px ${MAGAZINE.font}`).finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [ready]);
  return ready;
}

/**
 * Chữ bìa tạp chí: nhãn + hook (ngắt dòng, thu nhỏ y như worker) + dòng phụ, vị trí theo số đo worker (px tính từ chiều
 * rộng w của khung, ảnh 3:4).
 */
function MagazineText({ w, hook, label, subtitle, accent, textColor, scale }) {
  useMagazineFont();
  if (!w) return null;
  const { lines, fontPx, lineHeightPx } = layoutTitle(hook, w, scale);
  const color = textColor || '#FFFFFF';
  const x = w * MAGAZINE.marginX;
  const labelTop = (w * 4) / 3 * MAGAZINE.topY;
  const titleTop = labelTop + w * MAGAZINE.labelSize * 1.9;
  const subTop = titleTop + lines.length * lineHeightPx + w * MAGAZINE.subSize * 0.6;
  return (
    <>
      {label && (
        <p
          className="absolute whitespace-nowrap font-bold"
          style={{ left: x, top: labelTop, fontSize: w * MAGAZINE.labelSize, lineHeight: 1, letterSpacing: '0.18em', color: accent }}
        >
          {label}
        </p>
      )}
      {lines.map((line, i) => (
        <p
          key={i}
          aria-hidden={i > 0}
          className="absolute whitespace-pre"
          style={{
            left: x,
            top: titleTop + i * lineHeightPx,
            fontSize: fontPx,
            lineHeight: `${lineHeightPx}px`,
            fontFamily: MAGAZINE.font,
            fontWeight: MAGAZINE.weight,
            color,
          }}
        >
          {line.map(([t, key], k) => (
            <span key={k} style={key ? { color: accent } : undefined}>
              {(k === 0 || /^[?!.,:;…)]/.test(t) ? '' : ' ') + t}
            </span>
          ))}
        </p>
      ))}
      {subtitle && (
        <p
          className="absolute whitespace-nowrap font-semibold"
          style={{ left: x, top: subTop, fontSize: w * MAGAZINE.subSize, lineHeight: 1, color: textColor || 'rgba(235,235,235,1)' }}
        >
          {subtitle}
        </p>
      )}
      <span className="sr-only">{lines.map(joined).join(' ')}</span>
    </>
  );
}

/** Chữ đen trên màu sáng, trắng trên màu tối (như content-worker). */
export const textOn = (hex) => {
  const h = (hex || '#FFFFFF').replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#000000' : '#FFFFFF';
};

/** Hook -> các đoạn [{ text, key }]: phần trong *...* là từ khoá (tô màu nhấn ở bố cục tạp chí). */
const parts = (hook) =>
  hook
    .split(/\*([^*]+)\*/)
    .map((text, i) => ({ text, key: i % 2 === 1 }))
    .filter((p) => p.text);

const Placeholder = ({ label }) => (
  <div className="flex size-full items-center justify-center bg-surface-container text-[9cqw] font-bold text-on-surface-variant/40">{label}</div>
);

const Img = ({ src, label }) =>
  src ? <img src={src} alt="" className="size-full object-cover" /> : <Placeholder label={label} />;

/** #RRGGBB + độ đậm % -> rgba() */
const withAlpha = (hex, opacity = 100) => {
  const h = (hex || '#FFFFFF').replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0);
  return `rgba(${r}, ${g}, ${b}, ${Math.min(100, Math.max(0, opacity ?? 100)) / 100})`;
};

/**
 * Khung chữ kiểu TikTok, số đo theo content-worker (cw/kieu_chu.py BIA_TIKTOK[1] + cw/overlay.py) để xuống dòng giống ảnh
 * thật: cỡ chữ 4.8% chiều rộng, lề 6% mỗi bên, đệm ngang 0.6 / dọc 0.3 cỡ chữ, dòng cao 1.35, font Be Vietnam Pro 800
 * nghiêng (index.html tải từ Google Fonts), ngắt dòng cân như worker.
 */
function BoxHook({ hook, accent, opacity, textColor, keyColor, scale = 1 }) {
  // Cỡ chữ 4.8% chiều rộng x scale; đệm theo cỡ chữ (0.6 / 0.3 em) nên tự to nhỏ theo
  return (
    <div className="absolute inset-x-[6%] top-1/2 -translate-y-1/2 text-center [text-wrap:balance]">
      <span
        className="inline rounded-[1cqw] px-[0.6em] py-[0.3em] font-extrabold italic leading-[1.35] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
        style={{ fontSize: `${4.8 * scale}cqw`, background: withAlpha(accent, opacity), color: textColor || textOn(accent), fontFamily: "'Be Vietnam Pro', sans-serif" }}
      >
        {parts(hook).map((p, i) => (
          <span key={i} style={p.key && keyColor ? { color: keyColor } : undefined}>
            {p.text}
          </span>
        ))}
      </span>
    </div>
  );
}

export default function CoverPreview({ layout, label, subtitle, accent, opacity = 100, textColor, keyColor, textScale = 100, hook, images = [], background, count = 5, className = '' }) {
  const text = (hook || '').trim() || SAMPLE_HOOK;
  const n = images.length || count;
  const rootRef = useRef(null);
  const w = useWidth(rootRef);
  const scale = (textScale || 100) / 100;

  return (
    <div ref={rootRef} className={`relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-surface-container [container-type:inline-size] ${className}`}>
      {layout === 'ghep_4' ? (
        <>
          {/* Mẫu có ảnh xem trước (đã ghép sẵn) mà chưa có ảnh bài: hiện 1 ảnh thay cho 4 ô */}
          {background && !images.length ? (
            <Img src={background} label="" />
          ) : (
            <div className="grid size-full grid-cols-2 gap-[0.6cqw] bg-white">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="overflow-hidden">
                  <Img src={images[i]} label={`#${i + 1}`} />
                </div>
              ))}
            </div>
          )}
          <BoxHook hook={text} accent={accent} opacity={opacity} textColor={textColor} keyColor={keyColor} scale={scale} />
        </>
      ) : (
        <>
          <Img src={background} label="Ảnh nền" />
          {layout === 'tap_chi' ? (
            <>
              <div className="absolute inset-x-0 top-0 h-[42%] bg-gradient-to-b from-black/70 to-transparent" />
              <MagazineText
                w={w}
                hook={text}
                label={label}
                subtitle={subtitle ? subtitle.replaceAll('{n}', n) : null}
                accent={accent}
                textColor={textColor}
                scale={scale}
              />
            </>
          ) : (
            <BoxHook hook={text} accent={accent} opacity={opacity} textColor={textColor} keyColor={keyColor} scale={scale} />
          )}
        </>
      )}
    </div>
  );
}
