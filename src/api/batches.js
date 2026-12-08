import client from './client';
import { appendInputs } from './services';
import { mapImage } from './social';

/*
 * ---- Tạo ảnh theo lô (cần đăng nhập) ----
 * Đặc tả: note/tach-lo-anh-dang-tiktok.txt. Lô tạo một lần từ nhiều mẫu (mỗi mẫu một lần, nhập nguyên liệu một lần,
 * tạo N ảnh). Sau đó chỉ tạo lại / sửa nguyên liệu / xoá từng ảnh, hoặc xoá cả lô. Nút "Tạo bài đăng" của lô tạo bài
 * bằng createPostFromImages (src/api/social.js); lô và bài độc lập.
 *
 * GET    /image-batches?page=&per_page=                         -> { data: ImageBatch[] (không có images), meta }
 * GET    /image-batches/{id}                                    -> { data: ImageBatch }
 * POST   /image-batches (multipart)                             -> 201 { data: ImageBatch }
 * DELETE /image-batches/{id}                                    -> 204
 * POST   /image-batches/bulk-delete { all? | batch_ids[] }      -> { data: { deleted, skipped } }
 * POST   /image-batches/{id}/cancel                             -> { data: ImageBatch, meta: { cancelled } }  (hủy ảnh đang chờ)
 * GET    /image-batches/{id}/images/{imageId}/inputs            -> { data: { creative, inputs } }
 * POST   /image-batches/{id}/images/{imageId}/regenerate        -> 202 { data: Image }
 * DELETE /image-batches/{id}/images/{imageId}                   -> 204
 * POST   /image-batches/{id}/images/{imageId}/crop (multipart)  -> 200 { data: Image }   (cắt ảnh và tải ảnh lên thủ công)
 */

export const BATCH_STATUS = {
  GENERATING: 'generating',
  COMPLETED: 'completed',
};

const UPLOAD_TIMEOUT = 60_000;

export const BATCH_SOURCE = {
  MANUAL: 'manual',
  AUTO: 'auto',
  // Lô phối đồ (1 đôi giày - nhiều cách phối), worker phối đồ tạo ảnh bằng ChatGPT
  OUTFIT: 'outfit',
};

// Lô kho (note/kho-nguyen-lieu.txt): worker tạo ảnh rảnh tạo sẵn cho sản phẩm x kênh, bài unboxing lấy dùng khi duyệt kỳ
export const BATCH_STOCK = {
  WAITING: 'waiting',
  READY: 'ready',
  USED: 'used',
  FAILED: 'failed',
};

export const BATCH_STOCK_LABEL = {
  [BATCH_STOCK.WAITING]: 'Đang vẽ',
  [BATCH_STOCK.READY]: 'Sẵn sàng',
  [BATCH_STOCK.USED]: 'Đã dùng',
  [BATCH_STOCK.FAILED]: 'Lỗi',
};

// Lô tự động (note/auto-tao-lo.txt): product / group null khi lô tạo tay hoặc đã xoá sản phẩm / nhóm
export const mapBatch = (b) => ({
  id: b.id,
  status: b.status,
  source: b.source ?? BATCH_SOURCE.MANUAL,
  product: b.product ? { id: b.product.id, name: b.product.name, coverUrl: b.product.cover_url } : null,
  group: b.group ?? null,
  channel: b.channel ?? null,
  // Lô kho: { state, usedAt, postId (bài đã dùng lô) }; null = lô thường
  stock: b.stock ? { state: b.stock.state, usedAt: b.stock.used_at ?? null, postId: b.stock.post_id ?? null } : null,
  // Tiêu đề lô: lô phối đồ = hook bìa do worker gửi kèm ảnh bìa; null khi chưa có
  title: b.title ?? null,
  imageCount: b.image_count ?? 0,
  generatingCount: b.generating_count ?? 0,
  // Ảnh chưa worker nào nhận: hủy được bằng cancelBatch
  queuedCount: b.queued_count ?? 0,
  failedCount: b.failed_count ?? 0,
  coverUrl: b.cover_url ?? null,
  postCount: b.post_count ?? 0,
  images: (b.images ?? []).map(mapImage),
  createdAt: b.created_at,
});

/** Mới nhất trước, có phân trang. channel: id kênh | 'none' (lô không theo kênh) | rỗng = tất cả. stock: chỉ lô kho. */
export const listBatches = ({ page = 1, limit = 20, channel, stock = false } = {}) =>
  client
    .get('/image-batches', { params: { page, per_page: limit, ...(channel ? { channel } : {}), ...(stock ? { stock: 1 } : {}) } })
    .then(({ data, meta }) => ({
      items: data.map(mapBatch),
      page: meta.current_page,
      lastPage: meta.last_page,
      total: meta.total,
    }));

export const getBatch = (id) => client.get(`/image-batches/${id}`).then(({ data }) => mapBatch(data));

/*
 * Giá trị form (DynamicForm) -> inputs gửi đi. Trường ảnh trong form là mảng gồm File (ảnh mới tải lên) hoặc
 * ảnh đã lưu { fileId, url, name } (lấy từ getBatchImageInputs). Ảnh đã lưu gửi bằng keep_files[key][]=fileId.
 * Backend chỉ hỗ trợ trường ảnh 1 file (type image); image_set chưa hỗ trợ nên bỏ qua.
 */
const isFile = (v) => typeof Blob !== 'undefined' && v instanceof Blob;

const splitInputs = (schema, values) => {
  const inputs = {};
  const keepFiles = {};
  schema.forEach((f) => {
    const value = values[f.key];
    if (f.type === 'image_set') return;
    if (f.type === 'image' || f.type === 'image_list') {
      const list = value ?? [];
      const files = list.filter(isFile);
      const kept = list.filter((v) => !isFile(v) && v?.fileId).map((v) => v.fileId);
      if (files.length) inputs[f.key] = f.type === 'image' ? files[0] : files;
      else if (kept.length) keepFiles[f.key] = kept;
      return;
    }
    inputs[f.key] = value;
  });
  return { inputs, keepFiles };
};

/**
 * Tạo lô: trừ tổng phí ngay, ảnh tạo ở nền (status generating).
 * items: [{ creativeId (số), schema (input_schema), values (giá trị form), quantity }]
 * insertLogo: chèn logo shop (ảnh đại diện) vào mọi ảnh của lô (note/logo-tao-anh.txt).
 * workerId: worker tạo ảnh cho cả lô (note/chon-worker-tao-anh.txt), sai -> 422 errors["worker_id"].
 * productId: sản phẩm của các ảnh (backend lưu vào generations.product_id, không gắn vào lô); null -> 0.
 *   Không phải sản phẩm của mình -> 422 errors["product_id"].
 * channelId: kênh lô tạo cho (image_batches / generations.channel_id, lọc Lịch sử tạo ảnh theo kênh); null = không theo kênh.
 */
export function createBatch(items, idempotencyKey, insertLogo = false, workerId = null, productId = null, channelId = null) {
  const form = new FormData();
  items.forEach(({ creativeId, schema, values, quantity }, i) => {
    form.append(`items[${i}][creative_id]`, creativeId);
    form.append(`items[${i}][quantity]`, quantity);
    appendInputs(form, splitInputs(schema, values).inputs, `items[${i}][inputs]`);
  });
  form.append('insert_logo', insertLogo ? '1' : '0');
  if (workerId) form.append('worker_id', workerId);
  if (productId) form.append('product_id', productId);
  if (channelId) form.append('channel_id', channelId);
  form.append('idempotency_key', idempotencyKey);
  return client.post('/image-batches', form, { timeout: UPLOAD_TIMEOUT }).then(({ data }) => mapBatch(data));
}

/**
 * Nguyên liệu đã dùng để tạo ảnh, đổi sang giá trị form: trường ảnh -> [{ fileId, url, name }].
 * Trả { creative, values } ; values = null khi không còn nguyên liệu (file đã bị xoá theo chính sách lưu trữ).
 */
export const getBatchImageInputs = (batchId, image) =>
  client.get(`/image-batches/${batchId}/images/${image.id}/inputs`).then(({ data }) => ({
    creative: data.creative,
    values: data.inputs
      ? Object.fromEntries(
          Object.entries(data.inputs).map(([key, v]) => [
            key,
            Array.isArray(v) && v.some((x) => x && typeof x === 'object' && 'file_id' in x)
              ? v.map((x) => ({ fileId: x.file_id, url: x.url, name: x.name }))
              : v,
          ]),
        )
      : null,
  }));

/**
 * Tạo lại một ảnh của lô. Ảnh mới thay vào đúng vị trí cũ (cùng id), status queued:
 * trang tự hỏi lại lô tới khi ảnh xong. Ảnh cũ (đã tạo xong) bị máy chủ TẮT trong lịch sử tạo ảnh (2026-12-04),
 * bài đăng đang chứa ảnh cũ sẽ bỏ qua ảnh đó như ảnh người dùng tự tắt.
 * edit: { schema, values } khi người dùng sửa nguyên liệu; bỏ trống = dùng lại nguyên liệu cũ.
 */
export function regenerateBatchImage(batchId, image, idempotencyKey, edit) {
  const url = `/image-batches/${batchId}/images/${image.id}/regenerate`;
  if (!edit) return client.post(url, { idempotency_key: idempotencyKey }).then(({ data }) => mapImage(data));

  const { inputs, keepFiles } = splitInputs(edit.schema, edit.values);
  const form = new FormData();
  appendInputs(form, inputs);
  Object.entries(keepFiles).forEach(([key, ids]) => ids.forEach((id) => form.append(`keep_files[${key}][]`, id)));
  form.append('idempotency_key', idempotencyKey);
  return client.post(url, form, { timeout: UPLOAD_TIMEOUT }).then(({ data }) => mapImage(data));
}

/**
 * "Cắt ảnh": ảnh đã cắt trên trình duyệt ghi đè ảnh gốc (đổi cả ảnh trong lịch sử tạo ảnh và bài đăng dùng ảnh này). file: Blob JPEG.
 * Máy chủ trả ảnh với image_url / thumb_url mới (file mới, url khác nên trình duyệt không dùng ảnh cache).
 */
export function cropBatchImage(batchId, image, file) {
  const form = new FormData();
  form.append('image', file, `crop_${image.id}.jpg`);
  return client
    .post(`/image-batches/${batchId}/images/${image.id}/crop`, form, { timeout: UPLOAD_TIMEOUT })
    .then(({ data }) => mapImage(data));
}

export const UPLOAD_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const UPLOAD_IMAGE_MAX_MB = 10;

/**
 * "Tải lên": người dùng tự chọn ảnh từ máy thay cho ảnh của lô. Dùng chung endpoint ghi đè ảnh của "Cắt ảnh".
 * file: File ảnh JPG / PNG / WebP.
 */
export function uploadBatchImage(batchId, image, file) {
  const form = new FormData();
  form.append('image', file, file.name || `upload_${image.id}.jpg`);
  return client
    .post(`/image-batches/${batchId}/images/${image.id}/crop`, form, { timeout: UPLOAD_TIMEOUT })
    .then(({ data }) => mapImage(data));
}

/** Xoá một ảnh khỏi lô (ảnh vẫn còn trong lịch sử tạo ảnh). Lô phải còn ít nhất 1 ảnh. */
export const deleteBatchImage = (batchId, image) => client.delete(`/image-batches/${batchId}/images/${image.id}`);

/**
 * "Hủy ảnh đang chờ": ảnh chưa worker nào nhận thành lỗi; ảnh đang tạo / đã xong giữ nguyên.
 * Trả { batch, cancelled } (số ảnh đã hủy, 0 khi không còn ảnh chờ).
 */
export const cancelBatch = (id) =>
  client.post(`/image-batches/${id}/cancel`).then(({ data, meta }) => ({ batch: mapBatch(data), cancelled: meta?.cancelled ?? 0 }));

/** Xoá lô khi không còn ảnh đang tạo. Bài đăng đã tạo và ảnh trong lịch sử tạo ảnh vẫn giữ. */
export const deleteBatch = (id) => client.delete(`/image-batches/${id}`);

/**
 * Xoá nhiều lô: all = true (mọi lô của mình) hoặc batchIds. Lô còn ảnh đang tạo bị bỏ qua.
 * Ảnh trong lịch sử tạo ảnh và bài đăng đã tạo vẫn giữ.
 * POST /image-batches/bulk-delete { all?, batch_ids? } -> { data: { deleted, skipped } }
 */
// all + channel: chỉ xoá mọi lô của kênh đang lọc
export const bulkDeleteBatches = ({ all = false, batchIds = [], channel }) =>
  client.post('/image-batches/bulk-delete', all ? { all: true, ...(channel ? { channel } : {}) } : { batch_ids: batchIds }).then(({ data }) => data);
