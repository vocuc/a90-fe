import client from './client';

/*
 * ---- Bài đăng ảnh / video, giao cho worker (cần đăng nhập) ----
 * Đặc tả: note/gop-luong-dang-bai.txt (bản mới nhất), note/lap-lich-worker.txt (bài video).
 * Ảnh của bài lấy từ lô ảnh (src/api/batches.js) hoặc lịch sử tạo ảnh.
 * Bấm đăng: chọn worker (thanh tiêu đề trang bài), loại bài (ảnh / video + template), nền tảng (một hoặc nhiều), giờ đăng
 * (mặc định bây giờ). Bài sang "Chờ đăng" (còn sửa / xoá được); tới giờ worker nhận 1 job chứa mọi nền tảng, tự đăng
 * bằng tài khoản trên máy rồi báo lại 1 lần. Lỗi -> "Chờ gửi" kèm last_error; worker im lặng -> "Tạo lại".
 *
 * GET    /social/posts?page=&per_page=&status=&type=&worker_id=&source= -> { data: SocialPost[], meta }
 *        (source: batch | existing | video | lookbook; lookbook = bài lookbook cũ, ảnh upload thẳng)
 * GET    /social/posts/{id}                              -> { data: SocialPost }
 * POST   /social/posts/from-images                       -> 201 { data: SocialPost }
 * POST   /social/posts/{id}/publish { channel_id, type, video_template_id?, product_id?, platforms, scheduled_at, images,
 *        title, content, hashtags }                       -> { data: SocialPost }   (bài sang queued)
 * POST   /social/posts/{id}/retry                        -> { data: SocialPost }   "Đăng lại" (lỗi) / "Tạo lại" (đang đăng)
 *        "Viết lại bằng AI": không lưu vào bài (note/ai-viet-noi-dung-bai-dang.txt)
 * Cài đặt AI viết nội dung nay theo từng kênh: src/api/channels.js (trang /channels/:id, tab Cấu hình)
 * DELETE /social/posts/{id}                              -> 204
 */

// Giới hạn chung khi soạn bài (lớn nhất trong các nền tảng); giới hạn riêng từng nền tảng ở PLATFORMS
export const PHOTO_MAX_COUNT = 35;
export const PHOTO_TITLE_MAX = 90;
export const PHOTO_DESCRIPTION_MAX = 4000;
export const HASHTAG_MAX = 10;

/*
 * Nền tảng đăng bài, cùng thứ tự và giới hạn với backend (App\Enums\SocialPlatform).
 * maxImages: số ảnh tối đa; descriptionMax: nội dung + dòng hashtag tối đa; doneLabel: nhãn khi đăng xong.
 */
export const PLATFORMS = [
  { value: 'tiktok', label: 'TikTok', icon: 'music_note', maxImages: 35, descriptionMax: 4000, doneLabel: 'Đã đăng' },
  { value: 'facebook', label: 'Facebook', icon: 'thumb_up', maxImages: 35, descriptionMax: 63206, doneLabel: 'Đã đăng' },
  { value: 'instagram', label: 'Instagram', icon: 'photo_camera', maxImages: 10, descriptionMax: 2200, doneLabel: 'Đã đăng' },
];
export const platformInfo = (value) => PLATFORMS.find((p) => p.value === value) ?? { value, label: value, icon: 'public', doneLabel: 'Đã đăng' };


/*
 * Trạng thái chung của bài:
 *   generating      Đang chuẩn bị: AI đang viết tiêu đề / nội dung / hashtag (chỉ khi bật AI viết nội dung lúc tạo bài)
 *   pending_review  Chờ gửi: chờ người dùng bấm đăng (đăng lần trước lỗi thì có last_error)
 *   queued          Chờ đăng: đã giao cho worker, chờ tới giờ / worker nhận (không hết hạn). Còn sửa / xoá được
 *   publishing      Đang đăng: worker đã nhận. Khoá: không sửa, không xoá; worker im lặng thì "Tạo lại"
 *   published       Đã đăng xong mọi nền tảng đã chọn
 */
export const POST_STATUS = {
  GENERATING: 'generating',
  PENDING_REVIEW: 'pending_review',
  QUEUED: 'queued',
  PUBLISHING: 'publishing',
  PUBLISHED: 'published',
};

// Trạng thái bài trên từng nền tảng (post.platforms[platform].status)
export const PLATFORM_STATUS = {
  QUEUED: 'queued',
  PUBLISHING: 'publishing',
  PUBLISHED: 'published',
  FAILED: 'failed',
};

// Worker đã nhận bài: không sửa, không xoá
export const isPostLocked = (post) => post.status === POST_STATUS.PUBLISHING;

// Còn sửa / đăng / xoá được: chờ gửi hoặc chờ tới giờ (worker chưa nhận)
export const isPostEditable = (post) => post.status === POST_STATUS.PENDING_REVIEW || post.status === POST_STATUS.QUEUED;

// Trạng thái ảnh trong bài
export const IMAGE_STATUS = {
  QUEUED: 'queued',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
};
export const isImageBusy = (img) => img.status === IMAGE_STATUS.QUEUED || img.status === IMAGE_STATUS.PROCESSING;

/** Khoá chống tạo trùng: tạo 1 lần cho mỗi lần bấm, bấm lại do lỗi mạng thì dùng lại khoá cũ. */
export const newIdempotencyKey = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// ---- Bài đăng ----

const mapCreative = (c) => (c ? { creativeId: c.id, creativeSlug: c.slug, creativeTitle: c.title } : {});

export const mapImage = (img) => ({
  // id ảnh trong bài, giữ nguyên khi tạo lại; ảnh vừa thêm ở bước duyệt (chưa lưu) có id null
  id: img.id,
  // Khoá theo ảnh gốc trong lịch sử tạo ảnh, dùng để không chọn trùng. Ảnh upload thẳng (bài lookbook) không có
  // generation / output: khoá theo id ảnh trong bài
  key: img.output_id ? `${img.generation_id}_${img.output_id}` : `upload_${img.id}`,
  position: img.position,
  generationId: img.generation_id,
  outputId: img.output_id,
  status: img.status,
  // Người dùng đã tắt ảnh ở Lịch sử tạo ảnh: vẫn hiện (làm mờ) nhưng không chọn để đăng
  disabled: !!img.disabled,
  url: img.image_url,
  thumbUrl: img.thumb_url || img.image_url,
  errorMessage: img.error_message ?? null,
  errorCode: img.error_code ?? null,
  // creative | outfit_cover | outfit (ảnh lô phối đồ: không sửa nguyên liệu)
  kind: img.kind ?? 'creative',
  // Outfit OOTD worker phối đồ đã vẽ ảnh này (null = không phải ảnh outfit)
  outfitId: img.outfit_id ?? null,
  creativeSlug: null,
  creativeTitle: null,
  ...mapCreative(img.creative),
});

/** { tiktok: { status, ... } } -> [{ platform, status, postUrl, error, finishedAt }] theo thứ tự PLATFORMS. */
const mapPlatforms = (platforms) =>
  PLATFORMS.filter((p) => platforms?.[p.value]).map((p) => {
    const s = platforms[p.value];
    return {
      platform: p.value,
      status: s.status,
      postUrl: s.post_url ?? null,
      error: s.error ?? null,
      finishedAt: s.finished_at ?? null,
    };
  });

/** Bài video (note/lap-lich-worker.txt): worker dựng + đăng, template, sản phẩm, giờ đăng. Bài ảnh: null. */
const mapVideo = (v) =>
  v
    ? {
        worker: v.worker ? { id: v.worker.id, name: v.worker.name } : null,
        template: {
          id: v.template?.id ?? null,
          name: v.template?.name ?? '',
          videoUrl: v.template?.video_url ?? '',
          imageCount: v.template?.image_count ?? 0,
        },
        product: v.product ? { id: v.product.id, name: v.product.name } : null,
        scheduledAt: v.scheduled_at,
      }
    : null;

const mapPost = (p) => ({
  id: p.id,
  type: p.type ?? POST_TYPE.PHOTO,
  video: mapVideo(p.video),
  // Worker được giao, giờ đăng, nền tảng đã chọn (note/gop-luong-dang-bai.txt)
  worker: p.worker ? { id: p.worker.id, name: p.worker.name } : null,
  scheduledAt: p.scheduled_at ?? null,
  // Bài của kênh (lệnh lập kế hoạch tạo): { id, name } | null
  channel: p.channel ?? null,
  selectedPlatforms: p.selected_platforms ?? [],
  status: p.status,
  source: p.source,
  imageBatchId: p.image_batch_id ?? null,
  aiContent: !!p.ai_content,
  title: p.title ?? '',
  content: p.content ?? '',
  hashtags: p.hashtags ?? [],
  imageCount: p.image_count ?? p.images?.length ?? 0,
  coverUrl: p.cover_url,
  images: (p.images ?? []).map(mapImage),
  platforms: mapPlatforms(p.platforms),
  lastError: p.last_error,
  createdAt: p.created_at,
  publishedAt: p.published_at,
});

/** Mới nhất trước, có phân trang. */
export const listPosts = ({ page = 1, limit = 20, status, type, workerId, source, channelId, date } = {}) =>
  client.get('/social/posts', {
    params: {
      page, per_page: limit, status: status || undefined, type, worker_id: workerId || undefined, source: source || undefined,
      // Lọc theo kênh + ngày đăng (YYYY-MM-DD): tab Lịch đăng của kênh gộp vào /posts (2026-11-25)
      channel_id: channelId || undefined, date: date || undefined,
    },
  }).then(({ data, meta }) => ({
    items: data.map(mapPost),
    page: meta.current_page,
    lastPage: meta.last_page,
    total: meta.total,
  }));

export const getPost = (id) => client.get(`/social/posts/${id}`).then(({ data }) => mapPost(data));

/**
 * Tạo bài từ ảnh của một lô hoặc ảnh đã có trên A51: bài chờ người dùng chọn nền tảng và đăng.
 * channelId: kênh của bài (note/bai-dang-theo-kenh.txt), mọi ảnh / lô phải của kênh này; bài giao worker của kênh.
 * images: [{ generationId, outputId }] theo thứ tự, ảnh đầu làm ảnh bìa. batchId: lô tạo ra bài (nút "Tạo bài đăng" của lô).
 * aiContent: bật "AI viết nội dung" -> bài ở generating tới khi AI viết xong; AI lỗi thì bài dùng nội dung mặc định.
 */
export const createPostFromImages = (channelId, images, idempotencyKey, batchId = null, aiContent = false) =>
  client
    .post('/social/posts/from-images', {
      channel_id: channelId,
      images: images.map((i) => ({ generation_id: i.generationId, output_id: i.outputId })),
      image_batch_id: batchId ?? undefined,
      idempotency_key: idempotencyKey,
      ai_content: aiContent,
    })
    .then(({ data }) => mapPost(data));

/**
 * Bài tạo tay theo DẠNG BÀI + MẪU BÌA (note/mau-bia.txt): content-worker dựng bìa + chữ từng ảnh, bài "Đang chuẩn bị"
 * tới khi dựng xong. sampleKey null = "Ảnh thường". images: [{ generationId, outputId, text }].
 * cover: { templateId, generationId?, outputId? } (ảnh nền riêng nếu mẫu cần).
 */
/** Ảnh nền bìa tải từ máy (note/mau-bia.txt): POST /social/cover-backgrounds (multipart image) -> { upload_path, url }. */
export const uploadCoverBackground = (file) => {
  const form = new FormData();
  form.append('image', file);
  return client.post('/social/cover-backgrounds', form, { timeout: 60_000 }).then(({ data }) => data.data);
};

export const createBuiltPost = (channelId, { sampleKey, hook, images, cover, title, content }, idempotencyKey, aiContent = false) =>
  client
    .post('/social/posts/from-images', {
      channel_id: channelId,
      sample_key: sampleKey,
      hook,
      images: images.map((i) => ({ generation_id: i.generationId, output_id: i.outputId, text: i.text || null })),
      cover: {
        template_id: cover.templateId,
        generation_id: cover.generationId ?? null,
        output_id: cover.outputId ?? null,
        upload_path: cover.uploadPath ?? null,
      },
      title: title || null,
      content: content || null,
      idempotency_key: idempotencyKey,
      ai_content: aiContent,
    })
    .then(({ data }) => mapPost(data));

// AI đọc ảnh rồi viết: không dùng timeout 15s mặc định
const AI_TIMEOUT = 90_000;

// Nhớ lựa chọn công tắc "AI viết nội dung" lần trước (mặc định bật)
const AI_CONTENT_PREF_KEY = 'a51.social.aiContent';
export const loadAiContentPref = () => {
  try {
    return localStorage.getItem(AI_CONTENT_PREF_KEY) !== '0';
  } catch {
    return true;
  }
};
export const saveAiContentPref = (on) => {
  try {
    localStorage.setItem(AI_CONTENT_PREF_KEY, on ? '1' : '0');
  } catch {
    // Trình duyệt chặn localStorage: không nhớ được, lần sau vẫn bật mặc định
  }
};

/**
 * "Đăng bài" (note/gop-luong-dang-bai.txt): lưu chỉnh sửa + kênh (note/bai-dang-theo-kenh.txt: bài đã có kênh không đổi) + loại bài + nền tảng + giờ đăng, bài sang "Chờ đăng".
 * form: { channelId, type: 'photo'|'video', templateId?, productId?, platforms, scheduledAt (ISO), images, title, content,
 * hashtags }. Ảnh đang có trong bài gửi { image_id }, ảnh vừa thêm gửi { generation_id, output_id }.
 */
export const publishPost = (id, form) =>
  client
    .post(`/social/posts/${id}/publish`, {
      channel_id: form.channelId,
      type: form.type,
      video_template_id: form.type === POST_TYPE.VIDEO ? form.templateId : undefined,
      product_id: form.type === POST_TYPE.VIDEO ? form.productId || null : undefined,
      platforms: form.platforms,
      scheduled_at: form.scheduledAt,
      title: form.title,
      content: form.content,
      hashtags: form.hashtags,
      images: form.images.map((img) =>
        img.id ? { image_id: img.id } : { generation_id: img.generationId, output_id: img.outputId },
      ),
    })
    .then(({ data }) => mapPost(data));

/**
 * "Lập lịch đăng bài" nhiều lô (trang /batches): backend kiểm tra rồi đưa vào queue, mỗi lô thành 1 bài ảnh giao cho worker,
 * giờ đăng dải đều từ startAt (lô đầu) tới endAt (lô cuối) theo thứ tự batchIds. Trả ngay, bài hiện dần ở trang Bài đăng.
 * POST /social/posts/schedule-batches { batch_ids, channel_id (lô phải của kênh), platforms, start_at, end_at, ai_content, idempotency_key }
 *   -> 202 { data: { queued, schedule: [{ batch_id, scheduled_at }] } }
 *   422: batch_ids (lô không có / chưa có ảnh xong / không thuộc kênh), channel_id, platforms, start_at (đã qua), end_at (trước start_at)
 */
export const scheduleBatchPosts = ({ batchIds, channelId, platforms, startAt, endAt, aiContent }, idempotencyKey) =>
  client
    .post('/social/posts/schedule-batches', {
      batch_ids: batchIds,
      channel_id: channelId,
      platforms,
      start_at: startAt,
      end_at: endAt,
      ai_content: aiContent,
      idempotency_key: idempotencyKey,
    })
    .then(({ data }) => ({ queued: data.queued, schedule: data.schedule ?? [] }));

/** "Đăng lại" (bài lỗi) / "Tạo lại" (worker nhận rồi im lặng, có thể đăng trùng): bài về "Chờ đăng". */
export const retryPost = (id) => client.post(`/social/posts/${id}/retry`).then(({ data }) => mapPost(data));

export const deletePost = (id) => client.delete(`/social/posts/${id}`);

// ---- Bài đăng video có lịch (note/lap-lich-worker.txt), cần hồ sơ người bán ----
// Bài theo kênh (note/bai-dang-theo-kenh.txt): chọn channel_id, worker của kênh dựng + đăng, chỉ ảnh của kênh
// POST /social/video-posts/auto { channel_id, platforms, count, first_at, gap_min, gap_max, idempotency_key }
//   -> 201 { data: { created, requested, stopped: null|no_template|not_enough_images, post_ids } }
//   không tạo được bài nào: 422 VIDEO_NO_TEMPLATE / VIDEO_NOT_ENOUGH_IMAGES
// POST /social/video-posts { channel_id, platforms, video_template_id, product_id?, images, scheduled_at, idempotency_key } -> 201 { data: post }
//      tab "Thủ công": 1 bài, AI viết nội dung như tự động
// PUT  /social/video-posts/{id} { channel_id (không đổi kênh), platforms, video_template_id, product_id, images, scheduled_at, title, content, hashtags }
//   sửa khi worker chưa nhận (queued) hoặc bài lỗi (pending_review); số ảnh phải bằng số ảnh template
// POST /social/video-posts/{id}/retry   "Đăng lại" (lỗi) / "Tạo lại" (worker nhận rồi im lặng) -> bài về queued
// GET  /social/video-posts/images?channel_id=&product_id=&page=&per_page=  ảnh của kênh (+ sản phẩm), bắt buộc channel_id
// GET  /social/video-posts/templates    template có số ảnh

export const POST_TYPE = { PHOTO: 'photo', VIDEO: 'video' };

export const isVideoPost = (post) => post.type === POST_TYPE.VIDEO;

/** Bài video sửa / xoá được: worker chưa nhận (chờ tới giờ) hoặc lỗi chờ đăng lại. */
export const isVideoEditable = isPostEditable;

export const VIDEO_AUTO_MAX = 50;
export const VIDEO_GAP_MAX_MINUTES = 1440;

export const VIDEO_STOP_MESSAGES = {
  no_template: 'Hết video template có số ảnh.',
  not_enough_images: 'Không còn sản phẩm nào đủ ảnh cho các template.',
};

export const autoCreateVideoPosts = ({ channelId, platforms, count, firstAt, gapMin, gapMax }, idempotencyKey) =>
  client
    .post(
      '/social/video-posts/auto',
      { channel_id: channelId, platforms, count, first_at: firstAt, gap_min: gapMin, gap_max: gapMax, idempotency_key: idempotencyKey },
      // Mỗi bài chờ trừ phí + giao AI viết: không dùng timeout mặc định
      { timeout: AI_TIMEOUT },
    )
    .then(({ data }) => ({ created: data.created, requested: data.requested, stopped: data.stopped, postIds: data.post_ids }));

// Tab "Thủ công": 1 bài, chủ shop chọn kênh / template / sản phẩm / ảnh / giờ đăng; AI viết nội dung (trừ phí, thiếu -> 402)
export const createVideoPost = (form, idempotencyKey) =>
  client
    .post('/social/video-posts', {
      channel_id: form.channelId,
      platforms: form.platforms,
      video_template_id: form.templateId,
      product_id: form.productId || null,
      images: form.images.map((i) => ({ generation_id: i.generationId, output_id: i.outputId })),
      scheduled_at: form.scheduledAt,
      idempotency_key: idempotencyKey,
    })
    .then(({ data }) => mapPost(data));

export const updateVideoPost = (id, form) =>
  client
    .put(`/social/video-posts/${id}`, {
      channel_id: form.channelId,
      platforms: form.platforms,
      video_template_id: form.templateId,
      product_id: form.productId || null,
      images: form.images.map((i) => ({ generation_id: i.generationId, output_id: i.outputId })),
      scheduled_at: form.scheduledAt,
      title: form.title,
      content: form.content,
      hashtags: form.hashtags,
    })
    .then(({ data }) => mapPost(data));

export const retryVideoPost = retryPost;

export const listVideoImages = ({ channelId, productId, page = 1, limit = 40 } = {}) =>
  client
    .get('/social/video-posts/images', { params: { channel_id: channelId, product_id: productId || undefined, page, per_page: limit } })
    .then(({ data, meta }) => ({
      items: data.map((i) => ({
        key: `${i.generation_id}_${i.output_id}`,
        generationId: i.generation_id,
        outputId: i.output_id,
        thumbUrl: i.thumb_url,
        url: i.image_url,
      })),
      page: meta.current_page,
      lastPage: meta.last_page,
    }));

export const listVideoPostTemplates = () =>
  client.get('/social/video-posts/templates').then(({ data }) =>
    data.map((t) => ({ id: t.id, name: t.name, videoUrl: t.video_url, imageCount: t.image_count })),
  );
