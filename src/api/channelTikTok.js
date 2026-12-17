import client from './client';

/*
 * ---- Số liệu TikTok theo kênh (note/test-san-pham-moi.txt mục 2, 3). Chỉ ĐỌC, không đăng bài qua đây ----
 * GET    /creator/channels/{id}/tiktok           -> { data: null (chưa kết nối) | { status: active|expired, display_name, username,
 *          avatar_url, connected_at, last_synced_at, has_error, stats: { days, videos, matched } } }
 * GET    /creator/channels/{id}/tiktok/videos?sort=newest|views&page= -> { data: [{ id, social_post_id, caption, is_photo, share_url,
 *          posted_at, views, likes, comments, shares, saves, avg_watch, finish_rate, search_rate }], totals: { views, likes, comments, shares }, meta }
 * GET    /creator/channels/{id}/tiktok/analysis?days=7|15|30|60 -> note/so-lieu-tiktok-studio.txt mục 5
 * GET    /creator/channels/{id}/tiktok/review -> kỳ đánh giá gần nhất | null (mục 6)
 * POST   /creator/channels/{id}/tiktok/reviews/{review}/approve|dismiss -> như trên. 409 REVIEW_DECIDED | LINEUP_CHANGED
 * POST   /creator/channels/{id}/tiktok/authorize -> { data: { url } }  chuyển trình duyệt sang TikTok
 * POST   /creator/tiktok/callback { code, state, error } -> { data: { status: connected|error, reason, channel_id } }
 * POST   /creator/channels/{id}/tiktok/sync      -> như GET ("Đọc ngay"). 409 TIKTOK_SYNC_RUNNING | TIKTOK_NOT_CONNECTED
 * DELETE /creator/channels/{id}/tiktok           -> 204
 */

export const channelTikTokKey = (id) => ['creator', 'channels', String(id), 'tiktok'];

const toConnection = (d) =>
  d && {
    active: d.status === 'active',
    displayName: d.display_name,
    username: d.username,
    avatarUrl: d.avatar_url,
    connectedAt: d.connected_at,
    lastSyncedAt: d.last_synced_at,
    hasError: !!d.has_error,
    stats: d.stats,
  };

export const getChannelTikTok = (id) => client.get(`/creator/channels/${id}/tiktok`).then(({ data }) => toConnection(data));

/** Nằm dưới channelTikTokKey: làm mới kết nối thì danh sách bài cũng tải lại. */
export const channelTikTokVideosKey = (id) => [...channelTikTokKey(id), 'videos'];

export const getChannelTikTokVideos = (id, { sort, page }) =>
  client.get(`/creator/channels/${id}/tiktok/videos`, { params: { sort, page } }).then(({ data, totals, meta }) => ({
    items: data.map((v) => ({
      id: v.id,
      postId: v.social_post_id,
      caption: v.caption,
      isPhoto: v.is_photo,
      url: v.share_url,
      postedAt: v.posted_at,
      views: v.views,
      likes: v.likes,
      comments: v.comments,
      shares: v.shares,
      saves: v.saves,
      avgWatch: v.avg_watch,
      finishRate: v.finish_rate,
      searchRate: v.search_rate,
    })),
    totals,
    lastPage: meta.last_page,
  }));

export const channelTikTokAnalysisKey = (id) => [...channelTikTokKey(id), 'analysis'];

/** sources: object PHP -> mảng (rỗng thì PHP trả []). */
export const getChannelTikTokAnalysis = (id, days) =>
  client.get(`/creator/channels/${id}/tiktok/analysis`, { params: { days } }).then(({ data }) => ({
    ...data,
    sources: Object.entries(data.sources)
      .map(([key, share]) => ({ key, share }))
      .filter((s) => s.share > 0),
  }));

export const channelTikTokReviewKey = (id) => [...channelTikTokKey(id), 'review'];

export const getChannelTikTokReview = (id) => client.get(`/creator/channels/${id}/tiktok/review`).then(({ data }) => data);

export const decideChannelTikTokReview = (id, reviewId, decision) =>
  client.post(`/creator/channels/${id}/tiktok/reviews/${reviewId}/${decision}`).then(({ data }) => data);

/** Rời trang sang màn hình đồng ý của TikTok; xong quay về /mxh/tiktok/author. */
export const authorizeChannelTikTok = async (id) => {
  const { data } = await client.post(`/creator/channels/${id}/tiktok/authorize`);
  window.location.href = data.url;
};

export const sendTikTokCallback = (params) => client.post('/creator/tiktok/callback', params).then(({ data }) => data);

// Kênh đăng nhiều bài phải đọc nhiều trang TikTok: chờ lâu hơn mức chung của client
export const syncChannelTikTok = (id) =>
  client.post(`/creator/channels/${id}/tiktok/sync`, null, { timeout: 120_000 }).then(({ data }) => toConnection(data));

export const disconnectChannelTikTok = (id) => client.delete(`/creator/channels/${id}/tiktok`);
