import { useNavigate } from 'react-router-dom';
import Icon from './Icon';

/**
 * Quay về trang trước trong lịch sử; mở thẳng link (không có trang trước trong app) thì sang trang fallback.
 */
export function useGoBack(fallback = '/') {
  const navigate = useNavigate();
  return () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(fallback, { replace: true }));
}

/** Nút back ở đầu trang: quay về trang trước, không có thì về fallback. */
export default function BackButton({
  fallback = '/',
  label = 'Quay lại',
  className = 'flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-surface-container',
}) {
  const goBack = useGoBack(fallback);
  return (
    <button type="button" onClick={goBack} aria-label={label} className={className}>
      <Icon name="arrow_back" />
    </button>
  );
}
