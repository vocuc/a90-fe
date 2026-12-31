import { useCallback, useEffect, useRef, useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import useSeo from '../hooks/useSeo';
import Icon from '../components/common/Icon';
import BackButton from '../components/common/BackButton';
import ActionBar from '../components/common/ActionBar';
import CoverImage from '../components/common/CoverImage';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import BrandInput from '../components/inventory/BrandInput';
import InventoryDialog from '../components/inventory/InventoryDialog';
import { useCreatorProfile } from '../hooks/creatorQueries';
import { IMAGE_MAX_MB, IMAGE_TYPES, INVENTORY_KEY, NO_BRAND, READ_STATUS, addInventoryBrands, listInventories, uploadInventory } from '../api/inventory';

const POLL_INTERVAL = 4000;
const SEARCH_DELAY = 300;
const VIEWS = [
  { value: 'stock', label: 'Trong kho' },
  { value: 'duplicate', label: 'Trùng SKU' },
  { value: 'review', label: 'Cần xem lại' },
  { value: 'sold', label: 'Đã bán' },
];
const EMPTY = {
  stock: 'Chưa có ảnh nào trong kho.',
  duplicate: 'Không có SKU nào bị trùng.',
  review: 'Không có ảnh nào cần xem lại.',
  sold: 'Chưa có đôi nào đã bán.',
};

const chipCls = (active) =>
  `shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
    active ? 'bg-primary text-on-primary' : 'bg-surface-container text-primary hover:bg-primary-fixed/60'
  }`;

/** selected: null = xem bình thường; true / false = đang chọn ảnh để thêm nhãn (bấm ảnh là chọn / bỏ chọn). */
function InventoryCard({ item, selected, onOpen, onTag }) {
  const reading = item.readStatus === READ_STATUS.READING;
  const border = selected ? 'border-primary ring-2 ring-primary' : item.isDuplicate ? 'border-error' : item.readStatus === READ_STATUS.REVIEW ? 'border-amber-300' : 'border-outline-variant/40';
  return (
    <li className={`overflow-hidden rounded-2xl border ${border} bg-surface-container-lowest`}>
      <button type="button" onClick={onOpen}
        aria-pressed={selected ?? undefined}
        className="relative block aspect-[3/4] w-full bg-surface-container"
        aria-label={`${selected === null ? 'Xem' : 'Chọn'} ảnh SKU ${item.sku || 'chưa có'}`}
      >
        <CoverImage src={item.thumbUrl} alt="" className={`size-full ${item.soldAt ? 'opacity-60' : ''}`} />
        <span className="absolute left-2 top-2 flex flex-col items-start gap-1 text-[11px] font-bold">
          {item.isDuplicate && <span className="rounded-md bg-error px-1.5 py-0.5 text-on-error">Trùng SKU {item.sku}</span>}
          {item.readStatus === READ_STATUS.REVIEW && <span className="rounded-md bg-amber-400 px-1.5 py-0.5 text-black">Cần xem lại</span>}
          {item.soldAt && <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-white">Đã bán</span>}
        </span>
        {selected !== null && (
          <span className={`absolute right-2 top-2 flex size-7 items-center justify-center rounded-full border-2 border-white shadow ${selected ? 'bg-primary text-on-primary' : 'bg-black/30'}`}>
            {selected && <Icon name="check" className="text-lg" />}
          </span>
        )}
      </button>
      <div className="space-y-1 p-2.5">
        <p className="flex flex-wrap gap-x-1.5">
          {item.brands.map((brand) => (
            <button
              key={brand}
              type="button"
              onClick={() => onTag(`#${brand}`)}
              className={`py-0.5 text-xs font-bold hover:underline ${brand === NO_BRAND ? 'text-outline' : 'text-primary'}`}
            >
              #{brand}
            </button>
          ))}
        </p>
        {reading ? (
          <p className="flex items-center gap-1 text-xs font-semibold text-on-surface-variant">
            <Icon name="progress_activity" className="animate-spin text-base" />
            Đang đọc ảnh
          </p>
        ) : (
          <p className="text-xs text-on-surface-variant">
            SKU <b className="text-on-surface">{item.sku || '?'}</b> · Size <b className="text-on-surface">{item.size || '?'}</b> · Ô{' '}
            <b className="text-on-surface">{item.slot || '?'}</b>
          </p>
        )}
        {item.readNote && <p className="line-clamp-2 text-[11px] text-amber-800">{item.readNote}</p>}
        {!!item.hashtags.length && (
          <p className="flex flex-wrap gap-x-1.5">
            {item.hashtags.map((tag) => (
              <button key={tag} type="button" onClick={() => onTag(`#${tag}`)} className="py-0.5 text-[11px] font-semibold text-primary hover:underline">
                #{tag}
              </button>
            ))}
          </p>
        )}
      </div>
    </li>
  );
}

/** /seller/inventory (Công cụ > Quản lý tồn kho): ảnh giày trong kho, tải thêm ảnh, trùng SKU, nhãn thương hiệu, lọc thương hiệu / size (note/ton-kho.txt). */
export default function InventoryPage() {
  useSeo({ title: 'Quản lý tồn kho', noindex: true });
  const queryClient = useQueryClient();
  const { hasProfile, meLoaded } = useCreatorProfile();
  const inputRef = useRef(null);
  const moreRef = useRef(null);
  const [view, setView] = useState('stock');
  const [brands, setBrands] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [openItem, setOpenItem] = useState(null);
  const [picked, setPicked] = useState(null); // null = không chọn; [id] = đang chọn ảnh để thêm nhãn
  const [newBrands, setNewBrands] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [upload, setUpload] = useState(null); // { done, total }
  const [failed, setFailed] = useState([]); // [{ name, message }]

  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), SEARCH_DELAY);
    return () => clearTimeout(timer);
  }, [text]);

  const { data, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError, isPlaceholderData } = useInfiniteQuery({
    queryKey: [...INVENTORY_KEY, view, brands, sizes, q],
    queryFn: ({ pageParam }) => listInventories({ page: pageParam, view, brands, sizes, q }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.lastPage ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
    enabled: hasProfile,
    refetchInterval: (query) => (query.state.data?.pages[0]?.counts.reading ? POLL_INTERVAL : false),
  });
  // Cuộn gần cuối thì tải tiếp; tải lỗi thì dừng, chờ bấm "Thử lại"
  const canLoadMore = hasNextPage && !isFetchingNextPage && !isFetchNextPageError && !isPlaceholderData;
  useEffect(() => {
    if (!canLoadMore || !moreRef.current) return undefined;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && fetchNextPage(), { rootMargin: '400px' });
    observer.observe(moreRef.current);
    return () => observer.disconnect();
  }, [canLoadMore, fetchNextPage]);
  const latest = data?.pages[0];
  const counts = latest?.counts;
  // Thêm ảnh lúc đang mở trang sau có thể làm 1 đôi hiện ở 2 trang
  const items = data ? [...new Map(data.pages.flatMap((p) => p.items).map((i) => [i.id, i])).values()] : null;
  // Size đang chọn mà vừa hết hàng vẫn hiện để bỏ chọn được
  const sizeOptions = [...(latest?.sizes ?? []), ...sizes.filter((s) => !latest?.sizes.some((o) => o.size === s)).map((size) => ({ size, count: 0 }))];
  const brandOptions = [
    ...(latest?.brands ?? []),
    ...brands.filter((b) => !latest?.brands.some((o) => o.brand === b)).map((brand) => ({ brand, count: 0 })),
  ];
  const knownBrands = (latest?.brands ?? []).map((b) => b.brand);
  const reload = useCallback(() => queryClient.invalidateQueries({ queryKey: INVENTORY_KEY }), [queryClient]);
  const closeDialog = useCallback(() => setOpenItem(null), []);

  const addFiles = async (fileList) => {
    const files = Array.from(fileList ?? []);
    if (!files.length) return;
    const errors = [];
    setFailed([]);
    setUpload({ done: 0, total: files.length });
    for (const [i, file] of files.entries()) {
      if (!IMAGE_TYPES.includes(file.type) || file.size > IMAGE_MAX_MB * 1024 * 1024) {
        errors.push({ name: file.name, message: `chỉ nhận JPG, PNG, WebP tối đa ${IMAGE_MAX_MB}MB` });
      } else {
        try {
          await uploadInventory(file);
        } catch (err) {
          errors.push({ name: file.name, message: err.errors?.['images.0'] ?? err.message });
        }
      }
      setUpload({ done: i + 1, total: files.length });
    }
    setUpload(null);
    setFailed(errors);
    setView('stock');
    reload();
  };

  const toggleBrand = (brand) => setBrands((prev) => (prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]));
  const togglePicked = (id) => setPicked((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  const allPicked = !!picked && !!items?.length && items.every((i) => picked.includes(i.id));
  const togglePickAll = () => {
    const ids = items.map((i) => i.id);
    setPicked((prev) => (allPicked ? prev.filter((id) => !ids.includes(id)) : [...new Set([...prev, ...ids])]));
  };
  const stopPicking = () => {
    setPicked(null);
    setNewBrands([]);
    setSaveError(null);
  };
  const saveBrands = async () => {
    if (!newBrands.length) {
      setSaveError('Nhập ít nhất 1 nhãn.');
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await addInventoryBrands(picked, newBrands);
      stopPicking();
      reload();
    } catch (err) {
      setSaveError(Object.values(err.errors ?? {})[0] ?? err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleSize = (size) => setSizes((prev) => (prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]));

  const addButton = (
    <button
      type="button"
      onClick={() => inputRef.current?.click()}
      disabled={!!upload}
      className="flex h-8 items-center gap-1 rounded-lg bg-primary-container px-3 text-xs font-bold text-on-primary hover:bg-primary disabled:opacity-60"
    >
      <Icon name={upload ? 'progress_activity' : 'add_photo_alternate'} className={`text-base ${upload ? 'animate-spin' : ''}`} />
      {upload ? `Đang tải ${upload.done}/${upload.total}` : 'Thêm ảnh'}
    </button>
  );

  return (
    <>
      <header className="sticky top-[60px] z-30 flex items-center gap-2 border-b border-surface-container bg-surface-container-lowest/90 px-2 py-2 backdrop-blur-md">
        <BackButton fallback="/tools" label="Quay lại" className="flex size-9 items-center justify-center rounded-full hover:bg-surface-container" />
        <h1 className="min-w-0 flex-1 truncate text-base font-bold text-on-surface">Quản lý tồn kho</h1>
        {hasProfile && (
          <span className="mr-2 flex shrink-0 gap-2">
            <button
              type="button"
              aria-pressed={!!picked}
              onClick={() => (picked ? stopPicking() : setPicked([]))}
              disabled={saving}
              className="flex h-8 items-center gap-1 rounded-lg border border-outline-variant/50 px-3 text-xs font-bold text-primary hover:bg-surface-container disabled:opacity-60"
            >
              <Icon name={picked ? 'close' : 'new_label'} className="text-base" />
              {picked ? 'Huỷ' : 'Thêm nhãn'}
            </button>
            {!picked && addButton}
          </span>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </header>

      <section className="space-y-3 p-4 lg:py-6">
        {!meLoaded ? (
          <Skeleton className="h-24 w-full" />
        ) : !hasProfile ? (
          <EmptyState icon="storefront" message="Bạn cần tạo cửa hàng trước khi quản lý tồn kho.">
            <Link to="/seller/settings" className="text-sm font-bold text-primary hover:underline">
              Tạo cửa hàng
            </Link>
          </EmptyState>
        ) : (
          <>
            {!!failed.length && (
              <div role="alert" className="rounded-xl bg-error-container/60 px-3 py-2 text-xs text-on-error-container">
                <b>{failed.length} ảnh chưa tải lên được:</b>
                <ul>
                  {failed.map((f, i) => (
                    <li key={i}>
                      {f.name}: {f.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!!counts?.duplicate && view !== 'duplicate' && (
              <button
                type="button"
                onClick={() => {
                  setView('duplicate');
                  setBrands([]);
                  setSizes([]);
                  setText('');
                }}
                className="flex w-full items-center gap-2 rounded-xl bg-error-container/60 px-3 py-2.5 text-left text-xs font-semibold text-on-error-container"
              >
                <Icon name="warning" className="text-base" />
                <span className="flex-1">Có {counts.duplicate} ảnh trùng SKU, cần sửa lại.</span>
                <span className="font-bold underline">Xem</span>
              </button>
            )}
            {!!counts?.reading && !latest.readerOnline && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Máy đọc ảnh đang tắt. {counts.reading} ảnh đang chờ, bật máy lên sẽ tự đọc tiếp. Bạn cũng có thể bấm vào ảnh để tự nhập.
              </p>
            )}

            <div className="flex gap-2 overflow-x-auto">
              {VIEWS.map((v) => (
                <button key={v.value} type="button" aria-pressed={view === v.value} onClick={() => setView(v.value)} className={chipCls(view === v.value)}>
                  {v.label} <span className="opacity-75">{counts?.[v.value] ?? ''}</span>
                </button>
              ))}
            </div>
            <label className="flex h-10 items-center gap-2 rounded-xl bg-surface-container-low px-3 focus-within:ring-2 focus-within:ring-primary-container/30 sm:max-w-sm">
              <Icon name="search" className="text-lg text-outline" />
              <input
                type="search"
                maxLength={100}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Tìm thương hiệu, SKU, số ô"
                aria-label="Tìm trong tồn kho"
                className="min-w-0 flex-1 border-none bg-transparent p-0 text-sm font-medium text-on-surface placeholder:text-outline focus:outline-none focus:ring-0"
              />
            </label>
            {!!brandOptions.length && (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc theo thương hiệu">
                <span className="text-xs font-bold text-on-surface">Thương hiệu</span>
                {brandOptions.map((b) => (
                  <button key={b.brand} type="button" aria-pressed={brands.includes(b.brand)} onClick={() => toggleBrand(b.brand)} className={chipCls(brands.includes(b.brand))}>
                    <span className="uppercase">{b.brand}</span> <span className="opacity-75">({b.count})</span>
                  </button>
                ))}
                {!!brands.length && (
                  <button type="button" onClick={() => setBrands([])} className="px-1 py-1.5 text-xs font-bold text-primary hover:underline">
                    Bỏ lọc
                  </button>
                )}
              </div>
            )}
            {!!sizeOptions.length && (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc theo size">
                <span className="text-xs font-bold text-on-surface">Size</span>
                {sizeOptions.map((s) => (
                  <button key={s.size} type="button" aria-pressed={sizes.includes(s.size)} onClick={() => toggleSize(s.size)} className={chipCls(sizes.includes(s.size))}>
                    {s.size} <span className="opacity-75">({s.count})</span>
                  </button>
                ))}
                {!!sizes.length && (
                  <button type="button" onClick={() => setSizes([])} className="px-1 py-1.5 text-xs font-bold text-primary hover:underline">
                    Bỏ lọc
                  </button>
                )}
              </div>
            )}

            {error && !items ? (
              <ErrorState error={error} onRetry={refetch} />
            ) : !items ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-[3/4]" />
                ))}
              </div>
            ) : !items.length ? (
              <EmptyState icon="inventory_2" message={q || brands.length || sizes.length ? 'Không có đôi nào khớp bộ lọc.' : EMPTY[view]}>
                {view === 'stock' && !q && !brands.length && !sizes.length && !picked && <div className="mt-2">{addButton}</div>}
              </EmptyState>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {items.map((item) => (
                  <InventoryCard
                    key={item.id}
                    item={item}
                    selected={picked ? picked.includes(item.id) : null}
                    onOpen={() => (picked ? togglePicked(item.id) : setOpenItem(item))}
                    onTag={(tag) => (picked ? togglePicked(item.id) : setText(tag))}
                  />
                ))}
              </ul>
            )}
            {hasNextPage && (
              <div ref={moreRef} className="flex h-9 items-center justify-center text-sm text-on-surface-variant">
                {isFetchNextPageError && !isFetchingNextPage ? (
                  <button type="button" onClick={() => fetchNextPage()} className="font-bold text-primary hover:underline">
                    Chưa tải thêm được. Thử lại
                  </button>
                ) : (
                  <Icon name="progress_activity" className="animate-spin text-xl" />
                )}
              </div>
            )}
          </>
        )}
      </section>
      {picked && (
        <ActionBar
          top={<BrandInput value={newBrands} onChange={setNewBrands} known={knownBrands} />}
          summary={
            <>
              <b className="block text-on-surface">{picked.length ? `Đã chọn ${picked.length} ảnh` : 'Bấm vào ảnh để chọn'}</b>
              {!!items?.length && (
                <button type="button" onClick={togglePickAll} className="py-0.5 font-bold text-primary hover:underline">
                  {allPicked ? 'Bỏ chọn hết' : 'Chọn hết ảnh đang hiện'}
                </button>
              )}
            </>
          }
          error={saveError}
          disabled={!picked.length}
          loading={saving}
          loadingText="Đang lưu..."
          onSubmit={saveBrands}
          icon="save"
          label="Lưu lại"
        />
      )}
      {openItem && <InventoryDialog key={openItem.id} item={openItem} knownBrands={knownBrands} onClose={closeDialog} onChanged={reload} />}
    </>
  );
}
