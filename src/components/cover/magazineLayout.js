/**
 * Ngắt dòng hook bìa TẠP CHÍ y như content-worker (FlowKit content-worker/dang/one_shoe_many_looks.py: tokens, wrap,
 * magazine_cover) để phần xem trước khớp ảnh thật, cả trên điện thoại: cùng font Noto Serif 700 (worker:
 * fonts/NotoSerif-VF.ttf, web: Google Fonts trong index.html), cùng số đo theo chiều rộng ảnh, cùng luật ngắt.
 * Sửa luật ở worker thì sửa cả ở đây.
 */
export const MAGAZINE = {
  font: "'Noto Serif', serif",
  weight: 700,
  marginX: 0.07, // lề trái / phải (tỉ lệ chiều rộng)
  topY: 0.065, // nhãn cách mép trên (tỉ lệ CHIỀU CAO)
  labelSize: 0.034,
  titleSize: 0.105,
  titleMin: 0.07, // hook dài: thu nhỏ dần (bước 0.005) tới mức này cho vừa 3 dòng
  titleLines: 3,
  lineHeight: 1.08,
  subSize: 0.038,
};

const KEYWORD_RE = /\d+\s+(?:kiểu|cách|set|look|outfit)(?:\s+(?:phối|mix|mặc|đồ))?/iu;
const QUESTION_RE = /(?:(?:đi|chọn|phối|xỏ|mang|mix)\s+)?(?:giày|đôi|dép)(?:\s+giày)?\s+(?:gì|nào)/iu;

/** Hook -> [[cụm, là từ khoá]]. Từ khoá: phần trong *...*; không có thì cụm "N kiểu ..." hoặc "giày gì / đôi nào" đầu tiên. */
export function tokens(hook) {
  const text = (hook || '').replace(/\s+/g, ' ').trim();
  let marked;
  if (text.includes('*')) {
    marked = text
      .split(/\*([^*]+)\*/)
      .map((p, i) => [p.trim(), i % 2 === 1])
      .filter(([p]) => p);
  } else {
    const m = text.match(KEYWORD_RE) || text.match(QUESTION_RE);
    marked = m
      ? [
          [text.slice(0, m.index).trim(), false],
          [m[0], true],
          [text.slice(m.index + m[0].length).trim(), false],
        ]
      : [[text, false]];
  }
  const out = [];
  for (const [part, key] of marked) {
    if (key) out.push([part, true]);
    else out.push(...part.split(' ').filter(Boolean).map((w) => [w, false]));
  }
  return out.filter(([t]) => t);
}

/** Dấu câu đứng sau từ khoá ("sang" + "?"): viết liền, không cách. */
const glued = (text) => /^[?!.,:;…)]/.test(text);

export const joined = (line) => line.map(([t], i) => (i === 0 || glued(t) ? '' : ' ') + t).join('');

/** Ngắt dòng theo bề rộng (measure(text) -> px), không để 1 chữ lẻ ở dòng cuối nếu kéo xuống vẫn vừa. */
export function wrap(toks, measure, width) {
  // Cụm từ khoá dài hơn cả 1 dòng: tách từng chữ (vẫn tô màu), không thì tràn mép ảnh (như worker, 2026-12-17)
  const pieces = toks.flatMap(([t, key]) => (key && measure(t) > width ? t.split(' ').map((w) => [w, true]) : [[t, key]]));
  const lines = [];
  let line = [];
  for (const tok of pieces) {
    const trial = [...line, tok];
    if (line.length && !glued(tok[0]) && measure(joined(trial)) > width) {
      lines.push(line);
      line = [tok];
    } else line = trial;
  }
  if (line.length) lines.push(line);
  const n = lines.length;
  if (n > 1 && lines[n - 1].length === 1 && !lines[n - 1][0][1] && lines[n - 2].length > 2) {
    const moved = [lines[n - 2][lines[n - 2].length - 1], ...lines[n - 1]];
    if (measure(joined(moved)) <= width) {
      lines[n - 2] = lines[n - 2].slice(0, -1);
      lines[n - 1] = moved;
    }
  }
  return lines;
}

let canvas;
const measurer = (px) => {
  canvas ??= document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `${MAGAZINE.weight} ${px}px ${MAGAZINE.font}`;
  // Worker đo không kerning, không làm tròn (exact_measure) -> canvas tắt kerning cho khớp
  ctx.fontKerning = 'none';
  return (text) => ctx.measureText(text).width;
};

/** Ảnh worker vẽ thường rộng 1080 px: tính bố cục ở cỡ này (cỡ chữ làm tròn như worker) rồi thu theo khung xem trước. */
export const WORKER_WIDTH = 1080;

/**
 * Khung xem trước rộng w px -> { lines: [[[cụm, từ khoá]]], fontPx, lineHeightPx } như worker vẽ ảnh rộng WORKER_WIDTH
 * (thu nhỏ dần, quá 3 dòng thì bỏ phần thừa), cỡ chữ đổi theo tỉ lệ w / WORKER_WIDTH.
 */
export function layoutTitle(hook, w, scale = 1) {
  const r = layoutAt(hook, WORKER_WIDTH, scale);
  const k = w / WORKER_WIDTH;
  return { lines: r.lines, fontPx: r.fontPx * k, lineHeightPx: r.lineHeightPx * k, workerFontPx: r.fontPx };
}

/** scale: cỡ chữ mẫu bìa (text_scale / 100), nhân cả cỡ lớn nhất lẫn cỡ nhỏ nhất như worker. */
function layoutAt(hook, w, scale) {
  const toks = tokens(hook);
  const width = w * (1 - 2 * MAGAZINE.marginX);
  let size = MAGAZINE.titleSize * scale;
  let fontPx;
  let lines;
  for (;;) {
    fontPx = Math.trunc(w * size);
    lines = wrap(toks, measurer(fontPx), width);
    if (lines.length <= MAGAZINE.titleLines || size <= MAGAZINE.titleMin * scale) break;
    size -= 0.005;
  }
  return { lines: lines.slice(0, MAGAZINE.titleLines), fontPx, lineHeightPx: Math.trunc(w * size * MAGAZINE.lineHeight) };
}
