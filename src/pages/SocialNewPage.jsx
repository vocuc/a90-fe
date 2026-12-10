import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import useSeo from '../hooks/useSeo';
import useIdempotencyKey from '../hooks/useIdempotencyKey';
import Icon from '../components/common/Icon';
import ActionBar from '../components/common/ActionBar';
import CoverImage from '../components/common/CoverImage';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import { TextArea, TextField } from '../components/common/Form';
import A51ImagePicker from '../components/social/A51ImagePicker';
import AiContentSwitch, { useAiContentToggle } from '../components/social/AiContentSwitch';
import { PostChannelSelect } from '../components/social/VideoPostDialogs';
import CoverPreview from '../components/cover/CoverPreview';
import { PHOTO_DESCRIPTION_MAX, PHOTO_TITLE_MAX, createBuiltPost, uploadCoverBackground } from '../api/social';
import { COVER_KEYS, PLAIN_POST_TYPE, getCoverTemplates } from '../api/coverTemplates';

const HOOK_MAX = 200;
const TEXT_MAX = 150;
const CONTENT_MAX = PHOTO_DESCRIPTION_MAX;

const Step = ({ n, title, hint, children }) => (
  <section className="space-y-2">
    <div>
      <h2 className="text-sm font-bold text-on-surface">
        <span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-full bg-primary-container text-[11px] text-on-primary">{n}</span>
        {title}
      </h2>
      {hint && <p className="text-xs text-on-surface-variant">{hint}</p>}
    </div>
    {children}
  </section>
);

const Chip = ({ on, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={on}
    className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
      on ? 'border-primary bg-primary-container/15 text-primary' : 'border-outline-variant/50 text-on-surface-variant hover:bg-surface-container'
    }`}
  >
    {children}
  </button>
);

/** Chữ điền sẵn ở ô chữ ảnh thứ k (vd Top N: "#k "). */
const prefixFor = (type, k) => (type?.text_prefix ? type.text_prefix.replaceAll('{k}', k) : '');

/**
 * /posts/new: bài tạo tay theo DẠNG BÀI + MẪU BÌA (note/mau-bia.txt). Chọn kênh -> dạng bài (Ảnh thường / Top N) -> mẫu
 * bìa -> ảnh nền bìa (mẫu cần) -> ảnh các slide (ảnh của kênh) -> hook + chữ từng ảnh + caption. Content-worker dựng bìa
 * và chữ, xong thì bài sang "Chờ gửi" ở trang bài. Bật "AI viết nội dung" thì AI viết caption sau khi dựng xong.
 */
export default function SocialNewPage() {
  useSeo({ title: 'Tạo bài đăng', noindex: true });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const idem = useIdempotencyKey();
  const ai = useAiContentToggle();
  const { data, error: loadError, refetch } = useQuery({ queryKey: COVER_KEYS.all, queryFn: getCoverTemplates });

  const [channelId, setChannelId] = useState('');
  const [typeKey, setTypeKey] = useState(PLAIN_POST_TYPE);
  const [templateId, setTemplateId] = useState(null);
  // [] | [ảnh lịch sử tạo ảnh { key, generationId, outputId, ... }] | [ảnh tải từ máy { key, uploadPath, url }]
  const [background, setBackground] = useState([]);
  const [bgUploading, setBgUploading] = useState(false);
  const [bgError, setBgError] = useState(null);
  const [selected, setSelected] = useState([]);
  const [hook, setHook] = useState('');
  // key ảnh -> chữ; chưa sửa thì dùng chữ điền sẵn của dạng bài
  const [texts, setTexts] = useState({});
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const goBack = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/posts', { replace: true }));

  const type = data?.post_types.find((t) => t.key === typeKey);
  const templates = useMemo(() => (data?.templates ?? []).filter((t) => t.sample_keys.includes(typeKey)), [data, typeKey]);
  const template = templates.find((t) => t.id === templateId) ?? null;
  const needsBackground = !!template?.needs_background;
  const textOf = (img, k) => texts[img.key] ?? prefixFor(type, k);

  const changeChannel = (v) => {
    setChannelId(v);
    // Ảnh đã chọn thuộc kênh cũ -> bỏ
    setSelected([]);
    setBackground([]);
  };
  const changeType = (key) => {
    setTypeKey(key);
    setTemplateId(null);
    setTexts({});
  };

  const uploaded = background[0]?.uploadPath ? background[0] : null;
  const uploadBackground = async (file) => {
    if (!file) return;
    setBgUploading(true);
    setBgError(null);
    try {
      const res = await uploadCoverBackground(file);
      setBackground([{ key: `upload:${res.upload_path}`, uploadPath: res.upload_path, url: res.url }]);
    } catch (err) {
      setBgError(err?.errors?.image?.[0] ?? err?.errors?.image ?? err?.message ?? 'Không tải được ảnh, thử lại.');
    } finally {
      setBgUploading(false);
    }
  };

  const count = selected.length;
  const countOk = type && count >= type.min && count <= type.max;
  const ready = channelId && type && template && countOk && hook.trim() && (!needsBackground || background.length === 1);

  const submit = async () => {
    setLoading(true);
    setError(null);
    setFieldErrors({});
    try {
      const post = await createBuiltPost(
        Number(channelId),
        {
          sampleKey: typeKey === PLAIN_POST_TYPE ? null : typeKey,
          hook: hook.trim(),
          images: selected.map((img, i) => {
            const text = textOf(img, i + 1).trim();
            // Chỉ còn chữ điền sẵn ("#1") = không chữ
            return { ...img, text: text && text !== prefixFor(type, i + 1).trim() ? text : null };
          }),
          cover: {
            templateId: template.id,
            ...(!needsBackground ? {} : uploaded ? { uploadPath: uploaded.uploadPath } : { generationId: background[0].generationId, outputId: background[0].outputId }),
          },
          title: ai.on ? '' : title.trim(),
          content: ai.on ? '' : content.trim(),
        },
        idem.key.current,
        ai.on,
      );
      idem.renew();
      queryClient.invalidateQueries({ queryKey: ['social', 'posts'] });
      if (ai.on) queryClient.invalidateQueries({ queryKey: ['me'] });
      navigate(`/posts/${post.id}`, { replace: true });
    } catch (err) {
      idem.renewAfter(err);
      setFieldErrors(err?.errors ?? {});
      setError(err?.message || 'Không tạo được bài đăng, vui lòng thử lại.');
      setLoading(false);
    }
  };

  let body;
  if (loadError) body = <ErrorState error={loadError} onRetry={refetch} />;
  else if (!data) body = <Skeleton className="h-60 w-full" />;
  else {
    body = (
      <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
        <div className="space-y-6">
          <Step n={1} title="Kênh">
            <PostChannelSelect value={channelId} onChange={changeChannel} hint="Bài giao worker của kênh, chỉ chọn được ảnh tạo cho kênh này." error={fieldErrors.channel_id} />
          </Step>

          <Step n={2} title="Dạng bài" hint={type?.guide}>
            <div className="flex flex-wrap gap-2">
              {data.post_types.map((t) => (
                <Chip key={t.key} on={t.key === typeKey} onClick={() => changeType(t.key)}>
                  {t.name}
                </Chip>
              ))}
            </div>
          </Step>

          <Step n={3} title="Mẫu bìa" hint="Bìa là slide đầu, hook in lên bìa theo mẫu.">
            {templates.length ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplateId(t.id)}
                    aria-pressed={t.id === templateId}
                    className={`rounded-xl border-2 p-1 text-left ${t.id === templateId ? 'border-primary' : 'border-transparent hover:border-outline-variant/50'}`}
                  >
                    <CoverPreview layout={t.layout} label={t.label} subtitle={t.subtitle} accent={t.accent} opacity={t.accent_opacity} textColor={t.text_color} keyColor={t.key_color} textScale={t.text_scale} hook={hook} />
                    <p className="mt-1 truncate text-[11px] font-semibold text-on-surface">{t.name}</p>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState icon="photo_frame" message={`Chưa có mẫu bìa nào dùng cho dạng "${type?.name}".`}>
                <Link to="/seller/cover-templates" className="text-sm font-bold text-primary hover:underline">
                  Thêm mẫu bìa
                </Link>
              </EmptyState>
            )}
            {fieldErrors['cover.template_id'] && <p className="text-xs text-error">{fieldErrors['cover.template_id']}</p>}
          </Step>

          {needsBackground && (
            <Step n={4} title="Ảnh nền bìa" hint="1 ảnh riêng: chọn ảnh của kênh (không trùng ảnh trong bài) hoặc tải ảnh từ máy.">
              {uploaded ? (
                <div className="flex items-end gap-3">
                  <img src={uploaded.url} alt="Ảnh nền bìa" className="h-40 w-28 rounded-lg object-cover" />
                  <button type="button" onClick={() => setBackground([])} className="inline-flex items-center gap-1 text-xs font-semibold text-error">
                    <Icon name="close" className="text-base" />
                    Bỏ ảnh tải lên
                  </button>
                </div>
              ) : (
                <>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-outline-variant px-3 py-1.5 text-xs font-semibold text-primary">
                    <Icon name={bgUploading ? 'progress_activity' : 'upload'} className={`text-base ${bgUploading ? 'animate-spin' : ''}`} />
                    {bgUploading ? 'Đang tải ảnh...' : 'Tải ảnh từ máy'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={bgUploading}
                      onChange={(e) => {
                        uploadBackground(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <A51ImagePicker channelId={channelId} selected={background} onChange={setBackground} max={1} exclude={selected.map((s) => s.key)} />
                </>
              )}
              {bgError && <p className="text-xs text-error">{bgError}</p>}
              {fieldErrors['cover.output_id'] && <p className="text-xs text-error">{fieldErrors['cover.output_id']}</p>}
              {fieldErrors['cover.upload_path'] && <p className="text-xs text-error">{fieldErrors['cover.upload_path']}</p>}
            </Step>
          )}

          <Step
            n={needsBackground ? 5 : 4}
            title="Ảnh trong bài"
            hint={type ? `${type.min === type.max ? type.min : `${type.min} - ${type.max}`} ảnh (chưa tính bìa), theo thứ tự chọn.` : null}
          >
            <A51ImagePicker channelId={channelId} selected={selected} onChange={setSelected} max={type?.max ?? 1} exclude={background.map((b) => b.key)} />
            {fieldErrors.images && <p className="text-xs text-error">{fieldErrors.images}</p>}
          </Step>

          <Step n={needsBackground ? 6 : 5} title="Hook và chữ trên ảnh">
            <TextField
              label="Hook (in lên bìa)"
              value={hook}
              maxLength={HOOK_MAX}
              onChange={(e) => setHook(e.target.value)}
              hint={template?.layout === 'tap_chi' ? 'Cụm trong *...* được tô màu nhấn, vd: Đi làm mang *giày gì*?' : null}
              error={fieldErrors.hook}
            />
            {selected.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-on-surface">Chữ trên từng ảnh (không bắt buộc)</p>
                {selected.map((img, i) => (
                  <div key={img.key} className="flex items-center gap-2">
                    <div className="size-12 shrink-0 overflow-hidden rounded-lg">
                      <CoverImage src={img.thumbUrl || img.url} alt="" className="size-full" />
                    </div>
                    <input
                      value={textOf(img, i + 1)}
                      maxLength={TEXT_MAX}
                      onChange={(e) => setTexts((t) => ({ ...t, [img.key]: e.target.value }))}
                      placeholder={`Ảnh ${i + 1}: để trống = không chữ`}
                      aria-label={`Chữ trên ảnh ${i + 1}`}
                      className="h-11 min-w-0 flex-1 rounded-xl border border-outline-variant/40 bg-surface-container-low px-3 text-sm"
                    />
                  </div>
                ))}
              </div>
            )}
          </Step>

          <Step n={needsBackground ? 7 : 6} title="Caption" hint={ai.on ? 'AI viết tiêu đề, nội dung, hashtag sau khi dựng ảnh xong.' : 'Để trống thì sửa sau ở trang bài.'}>
            {!ai.on && (
              <>
                <TextField label="Tiêu đề" value={title} maxLength={PHOTO_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} error={fieldErrors.title} />
                <TextArea label="Nội dung" value={content} maxLength={CONTENT_MAX} onChange={(e) => setContent(e.target.value)} error={fieldErrors.content} />
              </>
            )}
          </Step>
        </div>

        <aside className="lg:sticky lg:top-[130px] lg:self-start">
          <p className="mb-1.5 text-xs font-semibold text-on-surface">Xem trước bìa</p>
          {template ? (
            <CoverPreview
              layout={template.layout}
              label={template.label}
              subtitle={template.subtitle}
              accent={template.accent}
              opacity={template.accent_opacity}
              textColor={template.text_color}
              keyColor={template.key_color}
              textScale={template.text_scale}
              hook={hook}
              images={selected.map((s) => s.thumbUrl || s.url)}
              background={background[0]?.thumbUrl || background[0]?.url}
            />
          ) : (
            <p className="rounded-xl bg-surface-container p-4 text-xs text-on-surface-variant">Chọn mẫu bìa để xem trước.</p>
          )}
        </aside>
      </div>
    );
  }

  return (
    <>
      <header className="sticky top-[60px] z-30 flex items-center gap-2 border-b border-surface-container bg-surface-container-lowest/90 px-2 py-2 backdrop-blur-md">
        <button type="button" onClick={goBack} aria-label="Quay lại" className="flex size-9 items-center justify-center rounded-full hover:bg-surface-container">
          <Icon name="arrow_back" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-base font-bold text-on-surface">Tạo bài đăng</h1>
      </header>

      <div className="p-4 lg:py-6">{body}</div>
      <ActionBar
        summary={
          count ? (
            <>
              <b className="text-on-surface">{count}</b> ảnh + bìa{type && !countOk ? ` (cần ${type.min} - ${type.max})` : ''}
            </>
          ) : (
            'Chưa chọn ảnh nào'
          )
        }
        top={<AiContentSwitch toggle={ai} />}
        error={error}
        disabled={!ready}
        loading={loading}
        onSubmit={submit}
        label="Tạo bài đăng"
        icon="post_add"
      />
    </>
  );
}
