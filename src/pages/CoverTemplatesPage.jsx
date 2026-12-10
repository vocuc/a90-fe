import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import useSeo from '../hooks/useSeo';
import BackButton from '../components/common/BackButton';
import Dialog from '../components/common/Dialog';
import Icon from '../components/common/Icon';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import { SelectField, TextField } from '../components/common/Form';
import { useConfirm } from '../components/common/ConfirmDialog';
import { useCreatorProfile } from '../hooks/creatorQueries';
import CoverPreview, { textOn } from '../components/cover/CoverPreview';
import {
  COVER_KEYS,
  createCoverTemplate,
  deleteCoverTemplate,
  getCoverTemplates,
  updateCoverTemplate,
} from '../api/coverTemplates';
import { uploadCoverBackground } from '../api/social';

const NAME_MAX = 60;
const LABEL_MAX = 30;
const SUBTITLE_MAX = 60;

/** Ô chọn màu có nút "Tự động" (value null). Bấm "Chọn màu" bắt đầu từ fallback. */
function ColorOrAuto({ label, value, fallback, autoHint, hint, onChange, error }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-on-surface">{label}</p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-pressed={!value}
          className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
            !value ? 'border-primary bg-primary-container/15 text-primary' : 'border-outline-variant/50 text-on-surface-variant'
          }`}
        >
          Tự động
        </button>
        <input
          type="color"
          value={value || fallback}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className={`h-10 w-14 cursor-pointer rounded-lg border bg-transparent ${value ? 'border-primary' : 'border-outline-variant/40 opacity-60'}`}
          aria-label={label}
        />
        <span className="text-xs text-on-surface-variant">{value || autoHint}</span>
      </div>
      {hint && <p className="mt-1 text-[11px] text-on-surface-variant">{hint}</p>}
      {error && <p className="mt-1 text-xs text-error">{error}</p>}
    </div>
  );
}

/** Thêm (template = null) / sửa mẫu bìa: bố cục + ô chữ của bố cục + màu nhấn + dạng bài được dùng, xem trước bên cạnh. */
function TemplateDialog({ template, layouts, samples, onClose }) {
  const queryClient = useQueryClient();
  const firstLayout = Object.keys(layouts)[0];
  const [v, setV] = useState(() => ({
    name: template?.name ?? '',
    layout: template?.layout ?? firstLayout,
    label: template?.label ?? '',
    subtitle: template?.subtitle ?? '',
    accent: template?.accent ?? layouts[firstLayout].default_accent,
    accent_opacity: template?.accent_opacity ?? 100,
    text_color: template?.text_color ?? null,
    key_color: template?.key_color ?? null,
    text_scale: template?.text_scale ?? 100,
    // Ảnh nền CHỈ để xem trước, bài tạo tay / lập kế hoạch vẫn chọn nền riêng
    background_path: template?.background_path ?? null,
    sample_keys: template?.sample_keys ?? Object.keys(samples),
  }));
  const set = (patch) => setV((cur) => ({ ...cur, ...patch }));
  const [bgUrl, setBgUrl] = useState(template?.background_url ?? null);
  const [bgUploading, setBgUploading] = useState(false);
  const [bgError, setBgError] = useState(null);
  const uploadBackground = async (file) => {
    if (!file) return;
    setBgUploading(true);
    setBgError(null);
    try {
      const res = await uploadCoverBackground(file);
      set({ background_path: res.upload_path });
      setBgUrl(res.url);
    } catch (err) {
      setBgError(err?.errors?.image?.[0] ?? err?.errors?.image ?? err?.message ?? 'Không tải được ảnh, thử lại.');
    } finally {
      setBgUploading(false);
    }
  };
  const clearBackground = () => {
    set({ background_path: null });
    setBgUrl(null);
  };
  const layout = layouts[v.layout];
  const has = (field) => layout.fields.includes(field);
  const mutation = useMutation({
    mutationFn: () => (template ? updateCoverTemplate(template.id, v) : createCoverTemplate(v)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: COVER_KEYS.all });
      onClose();
    },
  });
  const errors = mutation.error?.errors ?? {};
  const toggleSample = (key) =>
    set({ sample_keys: v.sample_keys.includes(key) ? v.sample_keys.filter((k) => k !== key) : [...v.sample_keys, key] });

  return (
    <Dialog
      wide
      title={template ? `Sửa mẫu bìa #${template.id}` : 'Thêm mẫu bìa'}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className="flex h-11 items-center rounded-xl px-4 text-sm font-bold text-on-surface-variant hover:bg-surface-container">
            Huỷ
          </button>
          <button
            type="button"
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending || !v.name.trim()}
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary-container text-sm font-bold text-on-primary hover:bg-primary disabled:opacity-50"
          >
            <Icon name={mutation.isPending ? 'progress_activity' : 'save'} className={`text-lg ${mutation.isPending ? 'animate-spin' : ''}`} />
            {template ? 'Lưu mẫu' : 'Thêm mẫu'}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
        <div className="space-y-3">
          <TextField label="Tên mẫu" value={v.name} maxLength={NAME_MAX} onChange={(e) => set({ name: e.target.value })} error={errors.name} />
          <SelectField
            label="Bố cục"
            value={v.layout}
            onChange={(e) => set({ layout: e.target.value, accent: layouts[e.target.value].default_accent })}
            hint={layout.description}
            error={errors.layout}
          >
            {Object.entries(layouts).map(([key, l]) => (
              <option key={key} value={key}>
                {l.name}
                {l.background ? ' (cần ảnh nền)' : ''}
              </option>
            ))}
          </SelectField>
          {has('label') && (
            <TextField
              label="Nhãn nhỏ phía trên"
              value={v.label}
              maxLength={LABEL_MAX}
              placeholder="VD: TOP TUẦN NÀY"
              onChange={(e) => set({ label: e.target.value })}
              error={errors.label}
            />
          )}
          {has('subtitle') && (
            <TextField
              label="Dòng phụ dưới hook"
              value={v.subtitle}
              maxLength={SUBTITLE_MAX}
              placeholder="VD: {n} mẫu • kéo sang xem →"
              hint="{n} = số ảnh sau bìa. Để trống = không có dòng phụ."
              onChange={(e) => set({ subtitle: e.target.value })}
              error={errors.subtitle}
            />
          )}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-on-surface">{layout.key_color ? 'Màu khung' : 'Màu nhấn'}</p>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={v.accent}
                onChange={(e) => set({ accent: e.target.value.toUpperCase() })}
                className="h-10 w-14 cursor-pointer rounded-lg border border-outline-variant/40 bg-transparent"
                aria-label="Màu nhấn"
              />
              <span className="text-xs text-on-surface-variant">{layout.accent}</span>
            </div>
            {layout.opacity && (
              <label className="mt-2 flex items-center gap-2 text-xs text-on-surface">
                <span className="shrink-0 font-semibold">Độ đậm khung</span>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={v.accent_opacity}
                  onChange={(e) => set({ accent_opacity: Number(e.target.value) })}
                  className="w-full accent-primary"
                />
                <span className="w-10 shrink-0 text-right tabular-nums">{v.accent_opacity}%</span>
              </label>
            )}
            {errors.accent_opacity && <p className="mt-1 text-xs text-error">{errors.accent_opacity}</p>}
            {errors.accent && <p className="mt-1 text-xs text-error">{errors.accent}</p>}
          </div>
          <div>
            <label className="flex items-center gap-2 text-xs text-on-surface">
              <span className="shrink-0 font-semibold">Cỡ chữ hook</span>
              <input
                type="range"
                min={60}
                max={160}
                step={5}
                value={v.text_scale}
                onChange={(e) => set({ text_scale: Number(e.target.value) })}
                className="w-full accent-primary"
                aria-label="Cỡ chữ hook"
              />
              <span className="w-10 shrink-0 text-right tabular-nums">{v.text_scale}%</span>
              {v.text_scale !== 100 && (
                <button type="button" onClick={() => set({ text_scale: 100 })} className="shrink-0 text-[11px] font-semibold text-primary">
                  Gốc
                </button>
              )}
            </label>
            <p className="mt-1 text-[11px] text-on-surface-variant">
              So với cỡ gốc của bố cục. Hook dài quá {layout.key_color ? '3 dòng bị cắt bớt' : '3 dòng thì tự thu nhỏ'}, xem trước để chỉnh.
            </p>
            {errors.text_scale && <p className="mt-1 text-xs text-error">{errors.text_scale}</p>}
          </div>
          <ColorOrAuto
            label="Màu chữ thường"
            value={v.text_color}
            fallback={layout.key_color ? textOn(v.accent) : '#FFFFFF'}
            autoHint={layout.key_color ? 'Tự động: đen / trắng theo màu khung' : 'Tự động: trắng'}
            onChange={(c) => set({ text_color: c })}
            error={errors.text_color}
          />
          {layout.key_color && (
            <ColorOrAuto
              label="Màu chữ nhấn"
              value={v.key_color}
              fallback="#FF5CA8"
              autoHint="Không tô: cụm *...* cùng màu chữ thường"
              hint="Tô cho cụm *...* trong hook, VD: Đi làm mang *giày gì* cho sang?"
              onChange={(c) => set({ key_color: c })}
              error={errors.key_color}
            />
          )}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-on-surface">Dùng cho dạng bài</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(samples).map(([key, name]) => {
                const on = v.sample_keys.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleSample(key)}
                    aria-pressed={on}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                      on ? 'border-primary bg-primary-container/15 text-primary' : 'border-outline-variant/50 text-on-surface-variant'
                    }`}
                  >
                    {on && <Icon name="check" className="mr-1 align-[-2px] text-sm" />}
                    {name}
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-on-surface-variant">Không chọn dạng nào thì mẫu chưa dùng được ở đâu.</p>
          </div>
          {mutation.error && !Object.keys(errors).length && <p className="text-xs text-error">{mutation.error.message}</p>}
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold text-on-surface">Xem trước</p>
          <CoverPreview
            layout={v.layout}
            label={v.label}
            subtitle={v.subtitle}
            accent={v.accent}
            opacity={layout.opacity ? v.accent_opacity : 100}
            textColor={v.text_color}
            keyColor={layout.key_color ? v.key_color : null}
            textScale={v.text_scale}
            background={bgUrl}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-outline-variant px-3 py-1.5 text-xs font-semibold text-primary">
              <Icon name={bgUploading ? 'progress_activity' : 'upload'} className={`text-base ${bgUploading ? 'animate-spin' : ''}`} />
              {bgUploading ? 'Đang tải...' : bgUrl ? 'Đổi ảnh mẫu' : 'Tải ảnh mẫu'}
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
            {bgUrl && (
              <button type="button" onClick={clearBackground} className="text-xs font-semibold text-error">
                Bỏ ảnh
              </button>
            )}
          </div>
          {(bgError || errors.background_path) && <p className="mt-1 text-xs text-error">{bgError || errors.background_path}</p>}
          <p className="mt-1 text-[11px] text-on-surface-variant">
            Gần giống ảnh worker vẽ, không khớp từng điểm ảnh.{layout.background
              ? ' Ảnh nền chỉ để xem trước, mỗi bài vẫn chọn nền riêng.'
              : ' Ảnh tải lên (đã ghép sẵn) chỉ để xem trước, worker vẫn ghép 4 ảnh đầu của bài.'}
          </p>
        </div>
      </div>
    </Dialog>
  );
}

/**
 * /seller/cover-templates (Công cụ > Mẫu bìa): mẫu bìa của shop, dùng chung mọi kênh (note/mau-bia.txt). Bài tạo tay và
 * bài lập kế hoạch chọn mẫu theo dạng bài; content-worker vẽ bìa theo mẫu. Sửa / xoá mẫu: bài đã tạo giữ nguyên.
 */
export default function CoverTemplatesPage() {
  useSeo({ title: 'Mẫu bìa', noindex: true });
  const { hasProfile, meLoaded } = useCreatorProfile();
  const queryClient = useQueryClient();
  const { confirm, alert } = useConfirm();
  // null | { template } (sửa) | { template: null } (thêm)
  const [editing, setEditing] = useState(null);
  const { data, error, refetch } = useQuery({ queryKey: COVER_KEYS.all, queryFn: getCoverTemplates, enabled: !!hasProfile });
  const remove = useMutation({
    mutationFn: (t) => deleteCoverTemplate(t.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: COVER_KEYS.all }),
    onError: (err) => alert(err?.message || 'Không xoá được mẫu, vui lòng thử lại.'),
  });

  let body;
  if (!meLoaded) body = <Skeleton className="h-40 w-full" />;
  else if (!hasProfile) {
    body = (
      <EmptyState icon="storefront" message="Bạn cần tạo cửa hàng trước khi quản lý mẫu bìa.">
        <Link to="/seller/settings" className="text-sm font-bold text-primary hover:underline">
          Tạo cửa hàng
        </Link>
      </EmptyState>
    );
  } else if (error) body = <ErrorState error={error} onRetry={refetch} />;
  else if (!data) body = <Skeleton className="h-40 w-full" />;
  else if (!data.templates.length) {
    body = (
      <EmptyState icon="photo_frame" message="Chưa có mẫu bìa nào. Thêm mẫu để tạo bài có bìa (hook in lên ảnh đầu).">
        <button type="button" onClick={() => setEditing({ template: null })} className="text-sm font-bold text-primary hover:underline">
          Thêm mẫu bìa
        </button>
      </EmptyState>
    );
  } else {
    body = (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {data.templates.map((t) => (
          <div key={t.id} className="rounded-2xl border border-surface-container p-2">
            <CoverPreview layout={t.layout} label={t.label} subtitle={t.subtitle} accent={t.accent} opacity={t.accent_opacity} textColor={t.text_color} keyColor={t.key_color} textScale={t.text_scale} background={t.background_url} />
            <p className="mt-2 truncate text-sm font-bold text-on-surface">
              <span className="mr-1 rounded bg-surface-container px-1 py-0.5 text-[10px] font-semibold text-on-surface-variant">ID {t.id}</span>
              {t.name}
            </p>
            <p className="truncate text-[11px] text-on-surface-variant">
              {t.layout_name} ·{' '}
              {t.sample_keys.length ? t.sample_keys.map((k) => data.samples[k] ?? k).join(', ') : 'Chưa gắn dạng bài'}
            </p>
            <div className="mt-1 flex gap-1">
              <button
                type="button"
                onClick={() => setEditing({ template: t })}
                className="flex h-9 flex-1 items-center justify-center gap-1 rounded-lg text-xs font-bold text-primary hover:bg-surface-container"
              >
                <Icon name="edit" className="text-base" />
                Sửa
              </button>
              <button
                type="button"
                aria-label={`Xoá mẫu ${t.name}`}
                onClick={async () => {
                  if (await confirm(`Xoá mẫu "${t.name}"? Bài đã tạo vẫn giữ bìa cũ.`, { confirmLabel: 'Xoá', danger: true })) remove.mutate(t);
                }}
                className="flex size-9 items-center justify-center rounded-lg text-error hover:bg-error-container/40"
              >
                <Icon name="delete" className="text-base" />
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      <header className="sticky top-[60px] z-30 flex items-center gap-2 border-b border-surface-container bg-surface-container-lowest/90 px-2 py-2 backdrop-blur-md">
        <BackButton fallback="/tools" label="Quay lại" />
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-bold text-on-surface">Mẫu bìa</h1>
          <p className="truncate text-[11px] text-on-surface-variant">Dùng chung cho mọi kênh của shop</p>
        </div>
        {data && (
          <button
            type="button"
            onClick={() => setEditing({ template: null })}
            className="flex h-9 items-center gap-1 rounded-full bg-primary-container px-3 text-xs font-bold text-on-primary hover:bg-primary"
          >
            <Icon name="add" className="text-base" />
            Thêm mẫu
          </button>
        )}
      </header>
      <section className="p-4 lg:py-6">{body}</section>
      {editing && data && (
        <TemplateDialog template={editing.template} layouts={data.layouts} samples={data.samples} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
