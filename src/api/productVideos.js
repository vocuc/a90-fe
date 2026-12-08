import client from './client';

/*
 * ---- Video tài nguyên của sản phẩm (trang Tài nguyên sản phẩm, tab Video) ----
 * GET    /creator/products/{id}/videos?channel=<id|none>&page=&per_page=  -> { data: Video[], meta }
 * POST   /creator/products/{id}/videos (multipart) video, thumb?, duration?, channel_id? -> 201 { data: Video }
 * DELETE /creator/products/{id}/videos/{videoId}                        -> 204
 * Video: { id, source: shop|flow, channel: {id,name}|null, url, download_url, thumb_url, mime, size_bytes,
 * duration_seconds, original_name, created_at }. Chỉ mp4 / mov, tối đa VIDEO_MAX_MB; mỗi tài khoản thấy video của mình.
 */

export const VIDEO_MAX_MB = 200;
export const VIDEO_ACCEPT = 'video/mp4,video/quicktime,.mp4,.mov';

export const PRODUCT_VIDEO_KEYS = {
  list: (productId, channel) => ['creator', 'products', String(productId), 'videos', channel || 'all'],
  all: (productId) => ['creator', 'products', String(productId), 'videos'],
};

// Video lớn: không giới hạn thời gian tải lên (mặc định client có timeout)
const VIDEO_UPLOAD_TIMEOUT = 0;

const mapVideo = (v) => ({
  id: v.id,
  source: v.source,
  channel: v.channel ?? null,
  url: v.url,
  downloadUrl: v.download_url ?? v.url,
  thumbUrl: v.thumb_url ?? null,
  sizeBytes: v.size_bytes ?? 0,
  duration: v.duration_seconds ?? null,
  name: v.original_name ?? '',
  createdAt: v.created_at,
});

export const listProductVideos = (productId, { page = 1, limit = 20, channel } = {}) =>
  client
    .get(`/creator/products/${productId}/videos`, { params: { page, per_page: limit, ...(channel ? { channel } : {}) } })
    .then(({ data, meta }) => ({ items: data.map(mapVideo), page: meta.current_page, lastPage: meta.last_page, total: meta.total }));

/** Tải 1 video lên. thumb: ảnh bìa (Blob) cắt từ video, duration: giây; onProgress(0..1). */
export function uploadProductVideo(productId, { file, thumb, duration, channelId }, onProgress) {
  const form = new FormData();
  form.append('video', file);
  if (thumb) form.append('thumb', thumb, 'thumb.jpg');
  if (duration != null && Number.isFinite(duration)) form.append('duration', String(duration));
  if (channelId) form.append('channel_id', String(channelId));
  return client
    .post(`/creator/products/${productId}/videos`, form, {
      timeout: VIDEO_UPLOAD_TIMEOUT,
      onUploadProgress: (e) => onProgress?.(e.total ? e.loaded / e.total : 0),
    })
    .then(({ data }) => mapVideo(data));
}

export const deleteProductVideo = (productId, videoId) => client.delete(`/creator/products/${productId}/videos/${videoId}`);

/**
 * Đọc video trên máy: độ dài (giây) + ảnh bìa JPEG (khung hình ở giây 0.5 hoặc giữa video nếu ngắn hơn).
 * Không đọc được (định dạng trình duyệt không phát được) -> { duration: null, thumb: null }, vẫn tải lên được.
 */
export const readVideoMeta = (file) =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    const done = (result) => {
      URL.revokeObjectURL(url);
      resolve(result);
    };
    const timer = setTimeout(() => done({ duration: null, thumb: null }), 15_000);
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.onerror = () => {
      clearTimeout(timer);
      done({ duration: null, thumb: null });
    };
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(0.5, (video.duration || 0) / 2);
    };
    video.onseeked = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : null;
      const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight, 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      try {
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            clearTimeout(timer);
            done({ duration, thumb: blob });
          },
          'image/jpeg',
          0.85,
        );
      } catch {
        clearTimeout(timer);
        done({ duration, thumb: null });
      }
    };
    video.src = url;
  });
