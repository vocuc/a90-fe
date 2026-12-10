import client from './client';

/**
 * Mẫu bìa của shop, dùng chung mọi kênh (note/mau-bia.txt).
 * GET    /creator/cover-templates            -> { templates, layouts, samples, post_types }
 * POST   /creator/cover-templates            { name, layout, label?, subtitle?, accent?, background_path?, sample_keys? } -> 201 { data }
 *        accent_opacity: độ đậm khung chữ 10-100 % (chỉ bố cục layouts[x].opacity, còn lại luôn 100)
 *        text_color: màu chữ thường #RRGGBB | null (tự động); key_color: màu nhấn cụm *...* (chỉ layouts[x].key_color,
 *        tạp chí thì accent là màu nhấn) | null (như chữ thường)
 *        text_scale: cỡ chữ hook % so với cỡ gốc của bố cục, 60-160 (mặc định 100)
 *        background_path: upload_path từ POST /social/cover-backgrounds, CHỈ để xem trước (bài không dùng); null = bỏ
 * PUT    /creator/cover-templates/{id}       (như POST, gửi phần muốn sửa)
 * DELETE /creator/cover-templates/{id}       -> 204 (bài đã tạo giữ bản chụp)
 */
export const COVER_KEYS = { all: ['creator', 'cover-templates'] };

/** Dạng bài "Ảnh thường" (bài tạo tay, sample_key null). */
export const PLAIN_POST_TYPE = 'anh_thuong';

export const getCoverTemplates = () => client.get('/creator/cover-templates').then(({ data }) => data);

const body = (v) => ({
  name: v.name?.trim(),
  layout: v.layout,
  label: v.label?.trim() || null,
  subtitle: v.subtitle?.trim() || null,
  accent: v.accent || null,
  accent_opacity: v.accent_opacity ?? 100,
  text_color: v.text_color || null,
  key_color: v.key_color || null,
  text_scale: v.text_scale ?? 100,
  background_path: v.background_path || null,
  sample_keys: v.sample_keys ?? [],
});

export const createCoverTemplate = (values) => client.post('/creator/cover-templates', body(values)).then(({ data }) => data);

export const updateCoverTemplate = (id, values) => client.put(`/creator/cover-templates/${id}`, body(values)).then(({ data }) => data);

export const deleteCoverTemplate = (id) => client.delete(`/creator/cover-templates/${id}`);
