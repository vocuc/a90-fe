/**
 * Xem trước BÌA theo mẫu bìa bằng HTML/CSS (note/mau-bia.txt: gần giống ảnh content-worker vẽ, không khớp từng px).
 * Cỡ chữ theo chiều rộng khung (đơn vị cqw), tỉ lệ 3:4 như ảnh TikTok.
 * layout: ghep_4 | tap_chi | hook_anh_dau. images: link các ảnh slide (ghep_4 dùng 4 ảnh đầu). background: link ảnh nền.
 * opacity: độ đậm khung chữ % (ghep_4 / hook_anh_dau), mặc định 100.
 * textColor: màu chữ thường (null = tự động: đen / trắng theo khung, tạp chí trắng).
 * keyColor: màu cụm *...* của bố cục có khung (null = như chữ thường); tạp chí thì accent là màu nhấn.
 */
const SAMPLE_HOOK = 'Đi làm mang *giày gì* cho sang?';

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

function BoxHook({ hook, accent, opacity, textColor, keyColor }) {
  return (
    <div className="absolute inset-x-[5%] top-1/2 -translate-y-1/2 text-center">
      <span
        className="inline rounded-[1cqw] px-[2.5cqw] py-[1cqw] text-[5cqw] font-extrabold italic leading-[1.5] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
        style={{ background: withAlpha(accent, opacity), color: textColor || textOn(accent), fontFamily: "'Be Vietnam Pro', sans-serif" }}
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

export default function CoverPreview({ layout, label, subtitle, accent, opacity = 100, textColor, keyColor, hook, images = [], background, count = 5, className = '' }) {
  const text = (hook || '').trim() || SAMPLE_HOOK;
  const n = images.length || count;

  return (
    <div className={`relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-surface-container [container-type:inline-size] ${className}`}>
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
          <BoxHook hook={text} accent={accent} opacity={opacity} textColor={textColor} keyColor={keyColor} />
        </>
      ) : (
        <>
          <Img src={background} label="Ảnh nền" />
          {layout === 'tap_chi' ? (
            <>
              <div className="absolute inset-x-0 top-0 h-[42%] bg-gradient-to-b from-black/70 to-transparent" />
              <div className="absolute inset-x-[7%] top-[6.5%] text-left">
                {label && (
                  <p className="text-[3.4cqw] font-bold tracking-[0.18em]" style={{ color: accent }}>
                    {label}
                  </p>
                )}
                <p className="mt-[2cqw] text-[10.5cqw] font-bold leading-[1.08] text-white" style={{ fontFamily: 'Cambria, Georgia, serif', color: textColor || undefined }}>
                  {parts(text).map((p, i) => (
                    <span key={i} style={p.key ? { color: accent } : undefined}>
                      {p.text}
                    </span>
                  ))}
                </p>
                {subtitle && (
                  <p className="mt-[2cqw] text-[3.8cqw] font-semibold text-white/90" style={textColor ? { color: textColor } : undefined}>
                    {subtitle.replaceAll('{n}', n)}
                  </p>
                )}
              </div>
            </>
          ) : (
            <BoxHook hook={text} accent={accent} opacity={opacity} textColor={textColor} keyColor={keyColor} />
          )}
        </>
      )}
    </div>
  );
}
