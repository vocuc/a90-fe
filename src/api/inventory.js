import client from './client';

/*
 * ---- Tồn kho (note/ton-kho.txt), cần hồ sơ người bán. Mỗi ảnh = 1 đôi giày, kèm giấy ghi tay "ô - size / SKU" ----
 * GET    /creator/inventories?view=stock|duplicate|review|sold&sizes[]=&q=&page=&per_page=
 *        -> { data, meta, counts: { stock, reading, review, duplicate, sold }, sizes: [{ size, count }] (còn trong kho), reader_online }
 *        q: "#o01" / "#size36" / "#sku01" khớp đúng; chữ khác khớp đầu SKU hoặc đầu số ô
 * POST   /creator/inventories            multipart images[] (1..20) -> 201 { data: [Item (read_status reading)] }
 * PUT    /creator/inventories/{id}       { slot, size, sku } (gửi trường nào sửa trường đó)
 * PUT    /creator/inventories/{id}/sold  { sold: bool }
 * POST   /creator/inventories/{id}/read  máy đọc lại từ đầu
 * DELETE /creator/inventories/{id}
 */

export const INVENTORY_KEY = ['creator', 'inventories'];
export const IMAGE_MAX_MB = 10;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const READ_STATUS = { READING: 'reading', DONE: 'done', REVIEW: 'review' };

const UPLOAD_TIMEOUT = 120_000;

const mapItem = (i) => ({
  id: i.id,
  imageUrl: i.image_url,
  thumbUrl: i.thumb_url,
  slot: i.slot ?? '',
  size: i.size ?? '',
  sku: i.sku ?? '',
  hashtags: i.hashtags ?? [],
  readStatus: i.read_status,
  readNote: i.read_note,
  isDuplicate: i.is_duplicate,
  soldAt: i.sold_at,
  createdAt: i.created_at,
});

export const listInventories = ({ page = 1, limit = 40, view, sizes, q } = {}) =>
  client
    .get('/creator/inventories', { params: { page, per_page: limit, view, sizes: sizes?.length ? sizes : undefined, q: q || undefined } })
    .then(({ data, meta, counts, sizes: stockSizes, reader_online: readerOnline }) => ({
      items: data.map(mapItem),
      page: meta.current_page,
      lastPage: meta.last_page,
      counts,
      sizes: stockSizes,
      readerOnline,
    }));

/** Mỗi lần gửi 1 ảnh: hiện được tiến độ, 1 ảnh lỗi không làm hỏng các ảnh khác. */
export const uploadInventory = (file) => {
  const body = new FormData();
  body.append('images[]', file);
  return client.post('/creator/inventories', body, { timeout: UPLOAD_TIMEOUT });
};

export const updateInventory = (id, values) => client.put(`/creator/inventories/${id}`, values).then(({ data }) => mapItem(data));

export const setInventorySold = (id, sold) => client.put(`/creator/inventories/${id}/sold`, { sold }).then(({ data }) => mapItem(data));

export const rereadInventory = (id) => client.post(`/creator/inventories/${id}/read`).then(({ data }) => mapItem(data));

export const deleteInventory = (id) => client.delete(`/creator/inventories/${id}`);
