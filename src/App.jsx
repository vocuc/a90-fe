import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import PageColumn from './components/layout/PageColumn';
import RequireAuth from './components/auth/RequireAuth';
import HomePage from './pages/HomePage';
import CategoriesPage from './pages/CategoriesPage';
import ExplorePage from './pages/ExplorePage';
import CreatorPage from './pages/CreatorPage';
import CreativeDetailPage from './pages/CreativeDetailPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import StoreSettingsPage from './pages/StoreSettingsPage';
import ChannelPage from './pages/ChannelPage';
import SellerProductsPage from './pages/SellerProductsPage';
import AccountPage from './pages/AccountPage';
import PurchaseHistoryPage from './pages/PurchaseHistoryPage';
import CreatePage from './pages/CreatePage';
import PlaceholderPage from './pages/PlaceholderPage';
import ToolsPage from './pages/ToolsPage';
import ToolDetailPage from './pages/ToolDetailPage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import TermsOfServicePage from './pages/TermsOfServicePage';
import TemplateBuilderPage from './pages/TemplateBuilderPage';
import PromptTemplatesPage from './pages/PromptTemplatesPage';
import PromptTemplateFormPage from './pages/PromptTemplateFormPage';
import SupportPage from './pages/SupportPage';
import SocialPostPage from './pages/SocialPostPage';
import SocialPostsPage from './pages/SocialPostsPage';
import SocialNewPage from './pages/SocialNewPage';
import BatchesPage from './pages/BatchesPage';
import BatchNewPage from './pages/BatchNewPage';
import BatchAutoPage from './pages/BatchAutoPage';
import BatchPage from './pages/BatchPage';
import ProductsPage from './pages/ProductsPage';
import InventoryPage from './pages/InventoryPage';
import ProductResourcesPage from './pages/ProductResourcesPage';
import CreativeGroupsPage from './pages/CreativeGroupsPage';
import VideoTemplatesPage from './pages/VideoTemplatesPage';
import WorkersPage from './pages/WorkersPage';
import TopicsPage from './pages/TopicsPage';
import TikTokAuthorPage from './pages/TikTokAuthorPage';
import CoverTemplatesPage from './pages/CoverTemplatesPage';
import VideoTemplateFormPage from './pages/VideoTemplateFormPage';
import ShippingOrdersPage from './pages/ShippingOrdersPage';
import ShippingOrderNewPage from './pages/ShippingOrderNewPage';
import ShippingOrderPage from './pages/ShippingOrderPage';

/** Link bài đăng cũ /tiktok/post/:id, /posts/:id/video -> /posts/:id. */
function LegacyPostRedirect() {
  const { id } = useParams();
  return <Navigate to={`/posts/${id}`} replace />;
}

function LegacyProductEditRedirect() {
  const { id } = useParams();
  return <Navigate to={`/seller/creatives/${id}/edit`} replace />;
}

export default function App() {
  return (
    <Routes>
      {/* Desktop: trang danh sách trải rộng; trang biểu mẫu / đọc chữ nằm trong PageColumn (cột 640px ở giữa) */}
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="tools" element={<ToolsPage />} />
        {/* Danh mục không còn là tab, chỉ vào từ nút "Xem tất cả" ở trang chủ */}
        <Route path="categories" element={<CategoriesPage />} />
        {/* Tab "Bộ sưu tập" cũ đã đổi thành Danh mục */}
        <Route path="collection" element={<Navigate to="/categories" replace />} />
        <Route path="explore" element={<ExplorePage />} />
        <Route path="creators/:username" element={<CreatorPage />} />
        <Route element={<PageColumn />}>
          <Route path="tools/:slug" element={<ToolDetailPage />} />
          <Route path="*" element={<PlaceholderPage title="Không tìm thấy trang" icon="error" />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route path="seller/creatives" element={<SellerProductsPage />} />
          {/* Tạo lô tự động (note/auto-tao-lo.txt). Không dùng seller/products: link cũ của Quản lý Creative */}
          <Route path="seller/items" element={<ProductsPage />} />
          {/* Tài nguyên của 1 sản phẩm: ảnh / phối đồ / video, lọc theo kênh */}
          <Route path="seller/items/:id/resources" element={<ProductResourcesPage />} />
          {/* Tồn kho: ảnh giày trong kho, ô / size / SKU (note/ton-kho.txt) */}
          <Route path="seller/inventory" element={<InventoryPage />} />
          <Route path="seller/creative-groups" element={<CreativeGroupsPage />} />
          {/* Template prompt: các block ghép thành prompt dùng chung cho nhiều Creative (note/template-prompt.txt) */}
          <Route path="seller/prompt-templates" element={<PromptTemplatesPage />} />
          {/* Quản lý video template (note/quan-ly-video-template.txt) */}
          <Route path="seller/video-templates" element={<VideoTemplatesPage />} />
          {/* Worker admin gắn cho shop, chỉ xem (note/quan-ly-worker.txt) */}
          <Route path="seller/workers" element={<WorkersPage />} />
          {/* Tạo ảnh theo lô (note/tach-lo-anh-dang-tiktok.txt). Trang rộng, tự chia cột trên desktop */}
          <Route path="batches" element={<BatchesPage />} />
          <Route path="batches/new" element={<BatchNewPage />} />
          <Route path="batches/auto" element={<BatchAutoPage />} />
          <Route path="batches/:id" element={<BatchPage />} />
          {/* Bài đăng ảnh / video giao cho worker (note/gop-luong-dang-bai.txt). Trang rộng, tự chia cột trên desktop */}
          <Route path="posts" element={<SocialPostsPage />} />
          <Route path="posts/new" element={<SocialNewPage />} />
          <Route path="posts/:id" element={<SocialPostPage />} />
          {/* Link cũ của bài video: bài ảnh / video dùng chung trang /posts/:id */}
          <Route path="posts/:id/video" element={<LegacyPostRedirect />} />
          {/* Tạo đơn GHN từ ảnh chat (note/tao-don-ghn-tu-anh.txt). Cần hồ sơ người bán + kết nối GHN */}
          <Route path="shipping-orders" element={<ShippingOrdersPage />} />
          <Route path="shipping-orders/new" element={<ShippingOrderNewPage />} />
          <Route path="shipping-orders/:id" element={<ShippingOrderPage />} />
          {/* Link cũ /tiktok/... */}
          <Route path="tiktok" element={<Navigate to="/posts" replace />} />
          <Route path="tiktok/new" element={<Navigate to="/posts/new" replace />} />
          <Route path="tiktok/post/:id" element={<LegacyPostRedirect />} />
          {/* Trang đăng bài cũ không có id: về danh sách */}
          <Route path="tiktok/post" element={<Navigate to="/posts" replace />} />
          {/* Tab Người bán đã gộp vào trang Tài khoản */}
          <Route path="seller" element={<Navigate to="/account" replace />} />
          <Route path="seller/prompts/new" element={<Navigate to="/seller/creatives/new" replace />} />
          {/* Đường dẫn /store cũ: trang người bán đã gộp vào Tài khoản */}
          <Route path="store/*" element={<Navigate to="/account" replace />} />
          {/* Trang Cá nhân cũ đã đổi thành Tài khoản */}
          <Route path="profile" element={<Navigate to="/account" replace />} />
          {/* Lịch sử tạo ảnh: lưới thẻ ảnh như Khám phá, trải rộng trên desktop */}
          <Route path="account/history" element={<PurchaseHistoryPage />} />
          {/* Kênh TikTok + kế hoạch nội dung (note/xay-kenh-tiktok/dac-ta-giai-doan-1.txt): ở Công cụ > Quản lý, nhiều kênh / tài khoản (danh sách ở /seller/channel) */}
          <Route path="seller/channel" element={<ChannelPage />} />
          <Route path="channels" element={<Navigate to="/seller/channel" replace />} />
          <Route path="channels/:id" element={<ChannelPage />} />
          {/* Chủ đề nội dung của shop, dùng chung mọi kênh (2026-12-04) */}
          <Route path="seller/topics" element={<TopicsPage />} />
          <Route path="seller/cover-templates" element={<CoverTemplatesPage />} />
          <Route element={<PageColumn />}>
            <Route path="create" element={<CreatePage />} />
            <Route path="seller/settings" element={<StoreSettingsPage />} />
            <Route path="seller/video-templates/new" element={<VideoTemplateFormPage />} />
            <Route path="seller/video-templates/:id/edit" element={<VideoTemplateFormPage />} />
            <Route path="seller/ai-content" element={<Navigate to="/seller/channel?tab=settings" replace />} />
            <Route path="account" element={<AccountPage />} />
            {/* Redirect URI đăng ký với TikTok: kết nối kênh để đọc số liệu (note/test-san-pham-moi.txt) */}
            <Route path="mxh/tiktok/author" element={<TikTokAuthorPage />} />
          </Route>
        </Route>
      </Route>
      <Route element={<AppLayout showNav={false} />}>
        <Route path="creatives/:slug" element={<CreativeDetailPage />} />
        <Route element={<PageColumn />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="privacy" element={<PrivacyPolicyPage />} />
          <Route path="terms" element={<TermsOfServicePage />} />
          <Route path="support" element={<SupportPage />} />
        </Route>
      </Route>
      {/* Tạo/sửa Creative bằng Template Builder: toàn màn hình, ngoài AppLayout */}
      <Route element={<RequireAuth />}>
        <Route path="seller/creatives/new" element={<TemplateBuilderPage />} />
        <Route path="seller/creatives/:id/edit" element={<TemplateBuilderPage />} />
        <Route path="seller/prompt-templates/new" element={<PromptTemplateFormPage />} />
        <Route path="seller/prompt-templates/:id/edit" element={<PromptTemplateFormPage />} />
      </Route>
      <Route path="template-builder" element={<Navigate to="/seller/creatives/new" replace />} />
      {/* Link cũ /seller/products/... (Quản lý sản phẩm đã đổi thành Quản lý Creative) */}
      <Route path="seller/products" element={<Navigate to="/seller/creatives" replace />} />
      <Route path="seller/products/new" element={<Navigate to="/seller/creatives/new" replace />} />
      <Route path="seller/products/:id/edit" element={<LegacyProductEditRedirect />} />
    </Routes>
  );
}
