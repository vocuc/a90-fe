import client from './client';
import { mapBatch } from './batches';

/*
 * ---- Tạo lô tự động (cần đăng nhập) ----
 * Đặc tả: note/auto-tao-lo.txt. Sản phẩm và nhóm creative chỉ dành cho Creator (middleware "creator", 403 khi chưa có shop).
 * Mỗi lô = 1 sản phẩm x các creative Đang bán của 1 nhóm, mỗi creative 1 ảnh; ảnh sản phẩm điền vào trường ảnh có
 * key = field_key. N lô = N sản phẩm ngẫu nhiên ghép N nhóm ngẫu nhiên, không lặp sản phẩm / nhóm (ít hơn N khi không đủ).
 * Xem trước trả seed; gửi lại seed khi tạo để tạo đúng các lô đã xem.
 *
 * GET    /creator/products?page=&per_page=        -> { data: Product[], meta }
 * POST   /creator/products (multipart)            name?, prompt_note?, hashtags[]?, images[i][file], images[i][field_key] -> 201 { data: Product }
 * POST   /creator/products/{id} (multipart)       như trên, images[i][id] (giữ ảnh cũ) thay cho file; không gửi hashtags / prompt_note = bỏ
 *          prompt_note: "Yêu cầu" (tối đa PROMPT_NOTE_MAX ký tự), backend nối vào cuối prompt của mọi Creative khi tạo ảnh
 *          cho sản phẩm (generations.product_id: lô tay, lô tự động, tạo lại); quá dài -> 422 errors["prompt_note"]
 * DELETE /creator/products/{id}                   -> 204
 * PUT    /creator/products/{id}/active            { is_active } -> { data: Product }; sản phẩm tắt không được tạo tự động
 * PUT    /creator/products/{id}/tags              tag sản phẩm (api/productTags.js)
 * GET    /creator/creative-groups?channel_id=     -> { data: CreativeGroup[] } (cũ nhất trước = thứ tự tạo lô)
 * POST   /creator/creative-groups                 { name, channel_id?, creative_ids } -> 201 ; PUT /creator/creative-groups/{id}
 *          channel_id: null = dùng chung mọi kênh; có = chỉ dùng cho kênh đó (xoá kênh thì thành dùng chung)
 *          CreativeGroup.channel: { id, name } | null
 * DELETE /creator/creative-groups/{id}            -> 204
 * GET    /image-batches/auto/preview?count=&seed=&product_ids[]=&channel_id= -> { data: { seed, batches: AutoPlan[] } }
 * POST   /image-batches/auto                      { count, insert_logo, idempotency_key, seed?, worker_id, product_ids?, channel_id? }
 *          channel_id: tạo cho kênh -> nhóm dùng chung + nhóm riêng của kênh; bỏ trống = chỉ nhóm dùng chung
 *          product_ids: chỉ ghép lô từ các sản phẩm người dùng chọn thủ công; bỏ trống = mọi sản phẩm
 *          worker_id: worker tạo ảnh cho mọi lô (note/chon-worker-tao-anh.txt), sai -> 422 errors["worker_id"]
 *          -> 201 { data: { batches: ImageBatch[], requested, stopped: null|no_valid_pair } }
 *          422 AUTO_NOTHING_TO_CREATE.
 */

const UPLOAD_TIMEOUT = 60_000;

export const AUTO_KEYS = {
  products: ['creator', 'products'],
  groups: ['creator', 'creative-groups'],
};

/** Số lô tối đa mỗi lần bấm (khớp AutoBatchService::MAX_COUNT). */
export const AUTO_MAX_COUNT = 100;

/** Kết quả lần "Tạo tự động" gần nhất, trang /batches/auto ghi, danh sách lô đọc để hiện thông báo. */
export const AUTO_RESULT_KEY = ['auto-batch-result'];

export const AUTO_STOP = {
  NO_VALID_PAIR: 'no_valid_pair',
  // Lô phối đồ: không đủ sản phẩm đang hoạt động (có ảnh)
  NO_PRODUCT: 'no_product',
};

// Product::PROMPT_NOTE_MAX ở backend
export const PROMPT_NOTE_MAX = 2000;

export const mapProduct = (p) => ({
  id: p.id,
  name: p.name,
  promptNote: p.prompt_note ?? '',
  isActive: p.is_active !== false,
  coverUrl: p.cover_url,
  images: p.images.map((i) => ({ id: i.id, url: i.url, thumbUrl: i.thumb_url ?? i.url, fieldKey: i.field_key })),
  hashtags: (p.hashtags ?? []).map((h) => h.name),
  // Tag sản phẩm (AI gắn, chủ shop sửa): nhãn ngắn + { kieu, got, mau[], phong_cach[], dip[] } + nguồn từng trường ai|owner
  aiLabel: p.ai_label ?? '',
  tags: p.tags ?? null,
  tagSources: p.tag_sources ?? {},
  // Gắn tag bằng AI được không (có ảnh trường anh_san_pham)
  taggable: !!p.taggable,
  autoBatchCount: p.auto_batch_count,
  // Số ảnh đã tạo xong cho sản phẩm (không tính ảnh lỗi / đang tạo / đã tắt)
  generatedImageCount: p.generated_image_count ?? 0,
  // false: sản phẩm người khác chia sẻ cho mình (chỉ tạo ảnh, không sửa / xoá / bật tắt / chia sẻ)
  isOwner: p.is_owner !== false,
  ownerName: p.owner?.name ?? null,
  // Số tài khoản đang được chia sẻ (chỉ chủ sản phẩm có)
  shareCount: p.share_count ?? 0,
  createdAt: p.created_at,
});

const mapGroup = (g) => ({
  id: g.id,
  name: g.name,
  // null = dùng chung mọi kênh
  channel: g.channel ?? null,
  creatives: g.creatives.map((c) => ({
    id: c.id,
    slug: c.slug,
    title: c.title,
    coverUrl: c.cover_url,
    status: c.status,
    isHidden: c.is_hidden,
  })),
  createdAt: g.created_at,
});

export const listProducts = ({ page = 1, limit = 20 } = {}) =>
  client.get('/creator/products', { params: { page, per_page: limit } }).then(({ data, meta }) => ({
    items: data.map(mapProduct),
    page: meta.current_page,
    lastPage: meta.last_page,
    total: meta.total,
  }));

/** Mọi sản phẩm của mình (tải hết các trang, 50 sản phẩm / trang), dùng cho ô chọn sản phẩm. */
export async function listAllProducts() {
  const first = await listProducts({ page: 1, limit: 50 });
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, first.lastPage - 1) }, (_, i) => listProducts({ page: i + 2, limit: 50 })),
  );
  return [first, ...rest].flatMap((p) => p.items);
}

/**
 * Lưu sản phẩm. images: [{ id?, file?, fieldKey }] theo thứ tự hiển thị; ảnh đã lưu gửi id, ảnh mới gửi file.
 * hashtags: tên không có #. id: sửa sản phẩm, bỏ trống: tạo mới.
 */
export function saveProduct({ id, name, promptNote = '', hashtags = [], images }) {
  const form = new FormData();
  if (name) form.append('name', name);
  if (promptNote) form.append('prompt_note', promptNote);
  hashtags.forEach((h) => form.append('hashtags[]', h));
  images.forEach((img, i) => {
    if (img.file) form.append(`images[${i}][file]`, img.file);
    else form.append(`images[${i}][id]`, img.id);
    form.append(`images[${i}][field_key]`, img.fieldKey);
  });
  const url = id ? `/creator/products/${id}` : '/creator/products';
  return client.post(url, form, { timeout: UPLOAD_TIMEOUT }).then(({ data }) => mapProduct(data));
}

/** Chi tiết 1 sản phẩm (trang Tài nguyên sản phẩm). */
export const getProduct = (id) => client.get(`/creator/products/${id}`).then(({ data }) => mapProduct(data));

export const deleteProduct = (id) => client.delete(`/creator/products/${id}`);

/** Công tắc Hoạt động / Tắt: tạo lô tự động chỉ dùng sản phẩm đang hoạt động. */
export const setProductActive = (id, isActive) =>
  client.put(`/creator/products/${id}/active`, { is_active: isActive }).then(({ data }) => mapProduct(data));

/**
 * Chia sẻ / bỏ chia sẻ hàng loạt (nút "Chia sẻ" cạnh "Thêm sản phẩm"):
 * POST /creator/products/shares { action: share|unshare, emails, all?: true, product_ids?: [] } -> { data: { product_count } }
 * Chỉ thêm / bớt các email gửi lên, người đang được chia sẻ khác giữ nguyên. all: mọi sản phẩm hiện có của mình.
 * 422: errors["emails.i"] theo dòng email, errors.product_ids.
 */
export const bulkShareProducts = ({ action, emails, all = false, productIds = [] }) =>
  client
    .post('/creator/products/shares', all ? { action, emails, all: true } : { action, emails, product_ids: productIds })
    .then(({ data }) => ({ productCount: data.product_count }));

const IMAGE_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/**
 * GET /creator/products/{id}/images/{imageId}/file -> file ảnh (qua API, cùng domain). Signed URL S3 không tải bằng
 * fetch được (bucket không cho CORS). Trả File để gửi lên như ảnh người dùng tự chọn khi tạo lô tay.
 */
export async function getProductImageFile(productId, image) {
  const blob = await client.get(`/creator/products/${productId}/images/${image.id}/file`, {
    responseType: 'blob',
    timeout: UPLOAD_TIMEOUT,
  });
  const type = blob.type || 'image/jpeg';
  return new File([blob], `${image.fieldKey || `product_${image.id}`}.${IMAGE_EXT[type] ?? 'jpg'}`, { type, lastModified: Date.now() });
}

/** channelId: chỉ nhóm dùng được cho kênh (dùng chung + riêng của kênh); bỏ trống = mọi nhóm. */
export const listGroups = (channelId) =>
  client.get('/creator/creative-groups', { params: { channel_id: channelId || undefined } }).then(({ data }) => data.map(mapGroup));

/** channelId: rỗng / null = dùng chung mọi kênh. */
export function saveGroup({ id, name, channelId, creativeIds }) {
  const body = { name, channel_id: channelId ? Number(channelId) : null, creative_ids: creativeIds };
  const req = id ? client.put(`/creator/creative-groups/${id}`, body) : client.post('/creator/creative-groups', body);
  return req.then(({ data }) => mapGroup(data));
}

export const deleteGroup = (id) => client.delete(`/creator/creative-groups/${id}`);

/** productIds: sản phẩm chọn thủ công, rỗng = mọi sản phẩm. channelId: rỗng = chỉ nhóm dùng chung. */
export const previewAuto = (count, productIds = [], channelId = '') =>
  client
    .get('/image-batches/auto/preview', {
      params: { count, product_ids: productIds.length ? productIds : undefined, channel_id: channelId || undefined },
    })
    .then(({ data }) => ({
      seed: data.seed,
      batches: data.batches.map((b) => ({
        product: { id: b.product.id, name: b.product.name, coverUrl: b.product.cover_url },
        group: b.group,
        creatives: b.creatives.map((c) => ({ id: c.id, title: c.title })),
      })),
    }));

/** seed: của lần xem trước (tạo đúng các lô đã xem); bỏ trống thì hệ thống tự chọn ngẫu nhiên. */
export const createAuto = ({ count, insertLogo, seed, workerId, productIds = [], channelId = '' }, idempotencyKey) =>
  client
    .post('/image-batches/auto', {
      count,
      insert_logo: insertLogo,
      idempotency_key: idempotencyKey,
      seed,
      worker_id: workerId,
      product_ids: productIds.length ? productIds : undefined,
      channel_id: channelId ? Number(channelId) : undefined,
    })
    .then(({ data }) => ({
      batches: data.batches.map(mapBatch),
      requested: data.requested,
      stopped: data.stopped,
    }));

/*
 * ---- Lô phối đồ (mode=outfit, "1 đôi giày - nhiều cách phối") ----
 * Mỗi lô = 1 sản phẩm (ít lô phối đồ nhất trước) x N ảnh: ảnh 1 là bìa (ảnh sản phẩm + câu hook), các ảnh sau là
 * outfit phối với đôi giày, worker phối đồ tạo bằng ChatGPT. Không trừ tiền, không dùng nhóm creative.
 * GET  /image-batches/auto/preview?mode=outfit&count=&images_per_batch=&product_ids[]=
 *        -> { data: { images_per_batch, batches: [{ product, images }] } }
 * POST /image-batches/auto { mode: 'outfit', count, images_per_batch, insert_logo, idempotency_key, worker_id, product_ids? }
 *        worker_id: worker loại outfit, bắt buộc -> 422 errors["worker_id"]
 *        -> 201 { data: { batches, requested, stopped: null|no_product } } ; 422 OUTFIT_NO_PRODUCT
 * POST /image-batches/{id}/retry-failed { idempotency_key } -> 202 { data: { requeued, batch } } (chỉ lô phối đồ)
 */
export const OUTFIT_IMAGES = { min: 2, max: 10, default: 5 };

/*
 * use_product (công tắc "Dùng ảnh sản phẩm", mặc định tắt trên trang): false -> lô không gắn sản phẩm, tạo đúng count lô
 * (preview trả batches[].product = null); worker vẽ outfit theo ảnh gốc outfit + người mẫu OOTD, ảnh bìa dựng từ ảnh
 * outfit đã vẽ của lô. Không gửi = true (như cũ).
 */
export const previewOutfit = (count, imagesPerBatch, productIds = [], useProduct = true) =>
  client
    .get('/image-batches/auto/preview', {
      params: {
        mode: 'outfit',
        count,
        images_per_batch: imagesPerBatch,
        use_product: useProduct ? 1 : 0,
        product_ids: useProduct && productIds.length ? productIds : undefined,
      },
    })
    .then(({ data }) => ({
      imagesPerBatch: data.images_per_batch,
      useProduct: data.use_product !== false,
      batches: data.batches.map((b) => ({
        product: b.product ? { id: b.product.id, name: b.product.name, coverUrl: b.product.cover_url } : null,
        images: b.images,
      })),
    }));

/** channelId: kênh lô tạo cho (chỉ ghi vào lô / ảnh để lọc Lịch sử tạo ảnh), rỗng = không theo kênh. */
export const createOutfit = ({ count, imagesPerBatch, insertLogo, workerId, productIds = [], useProduct = true, channelId = '' }, idempotencyKey) =>
  client
    .post('/image-batches/auto', {
      mode: 'outfit',
      count,
      images_per_batch: imagesPerBatch,
      insert_logo: insertLogo,
      idempotency_key: idempotencyKey,
      worker_id: workerId,
      use_product: useProduct,
      product_ids: useProduct && productIds.length ? productIds : undefined,
      channel_id: channelId ? Number(channelId) : undefined,
    })
    .then(({ data }) => ({
      batches: data.batches.map(mapBatch),
      requested: data.requested,
      stopped: data.stopped,
    }));

export const retryFailedOutfit = (batchId, idempotencyKey) =>
  client
    .post(`/image-batches/${batchId}/retry-failed`, { idempotency_key: idempotencyKey })
    .then(({ data }) => ({ requeued: data.requeued, batch: mapBatch(data.batch) }));
