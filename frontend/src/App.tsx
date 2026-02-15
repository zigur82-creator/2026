import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import koKR from 'antd/locale/ko_KR';
import loadable from '@loadable/component';
import SchedulerList from './domains/product/components/SchedulerList';
import CrawlingHistory from './domains/product/components/CrawlingHistory';
import SystemLog from './domains/system/components/SystemLog';
import RoleList from './domains/auth/components/RoleList';
import MenuList from './domains/auth/components/MenuList';
import UserList from './domains/auth/components/UserList';
import MarketplaceList from './domains/marketplace/components/MarketplaceList';
import CrawlingSiteList from './domains/product/components/CrawlingSiteList';
import SellerDashboard from './domains/seller/components/SellerDashboard';
import MarketplaceSettingList from './domains/marketplace/components/MarketplaceSettingList';
import ApiDocsPage from './domains/marketplace/components/ApiDocsPage';
import StoreProductRegistration from './domains/marketplace/components/StoreProductRegistration';
import EqProcessManagePage from './domains/system/components/EqProcessManagePage';
import SubscriptionPlanList from './domains/payment/components/SubscriptionPlanList';
import PaymentList from './domains/payment/components/PaymentList';
import DefaultLayout from './layouts/DefaultLayout';
import Login from './domains/auth/components/Login';
import Signup from './domains/auth/components/Signup';
import ProtectedRoute from './shared/components/ProtectedRoute';
import Skeleton, { TableRowSkeleton } from './shared/components/base/Skeleton';
import './App.css';
import './domains/product/components/ProductList.css';

// ProductList 로딩 중 스켈레톤 UI
function ProductListSkeleton() {
  return (
    <div className="product-list-container">
      <div className="table-action-bar">
        <div className="table-action-buttons">
          <Skeleton width="300px" height="32px" />
          <div style={{ marginLeft: '16px', display: 'flex', gap: '4px' }}>
            <Skeleton width="120px" height="32px" />
            <Skeleton width="120px" height="32px" />
          </div>
        </div>
      </div>
      <div className="product-table-wrapper">
        <div className="data-table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th className="column-header" style={{ width: 80 }}><Skeleton width="40px" height="12px" /></th>
                <th className="column-header" style={{ width: 120 }}><Skeleton width="50px" height="12px" /></th>
                <th className="column-header" style={{ width: 150 }}><Skeleton width="70px" height="12px" /></th>
                <th className="column-header" style={{ width: 300 }}><Skeleton width="80px" height="12px" /></th>
                <th className="column-header" style={{ width: 90 }}><Skeleton width="60px" height="12px" /></th>
                <th className="column-header" style={{ width: 250 }}><Skeleton width="80px" height="12px" /></th>
                <th className="column-header" style={{ width: 90 }}><Skeleton width="90px" height="12px" /></th>
                <th className="column-header" style={{ width: 90 }}><Skeleton width="60px" height="12px" /></th>
              </tr>
            </thead>
            <tbody>
              <TableRowSkeleton columns={8} rows={10} denseRow={true} />
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ProductList를 lazy loading으로 로드
const ProductList = loadable(() => import('./domains/product/components/ProductList'), {
  fallback: <ProductListSkeleton />,
});

function App() {
  return (
    <ConfigProvider locale={koKR}>
      <Router>
      <Routes>
        {/* 인증 페이지 (AuthLayout 사용) */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        
        {/* 메인 페이지 (DefaultLayout 사용) */}
        <Route
          path="/*"
          element={
            <DefaultLayout>
              <Routes>
                <Route path="/" element={<Navigate to="/products" replace />} />
                <Route 
                  path="/products" 
                  element={
                    <ProtectedRoute pagePath="/products">
                      <ProductList />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/sellers" 
                  element={
                    <ProtectedRoute pagePath="/sellers">
                      <SellerDashboard />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/sellers/marketplace-settings" 
                  element={
                    <ProtectedRoute pagePath="/sellers/marketplace-settings">
                      <MarketplaceSettingList />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/sellers/apidocs" 
                  element={
                    <ProtectedRoute pagePath="/sellers/apidocs">
                      <ApiDocsPage />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/sellers/registered-products" 
                  element={
                    <ProtectedRoute pagePath="/sellers/registered-products">
                      <StoreProductRegistration />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/users" 
                  element={
                    <ProtectedRoute pagePath="/admin/users" fallbackPath="/products">
                      <UserList />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/role" 
                  element={
                    <ProtectedRoute pagePath="/admin/role" fallbackPath="/products">
                      <RoleList />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/menu" 
                  element={
                    <ProtectedRoute pagePath="/admin/menu" fallbackPath="/products">
                      <MenuList />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/scheduler" 
                  element={
                    <ProtectedRoute pagePath="/admin/scheduler" fallbackPath="/products">
                      <SchedulerList />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/crawling/history" 
                  element={
                    <ProtectedRoute pagePath="/admin/crawling/history" fallbackPath="/products">
                      <CrawlingHistory />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/system/log" 
                  element={
                    <ProtectedRoute pagePath="/admin/system/log" fallbackPath="/products">
                      <SystemLog />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/marketplace" 
                  element={
                    <ProtectedRoute pagePath="/admin/marketplace" fallbackPath="/products">
                      <MarketplaceList />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/crawling-sites" 
                  element={
                    <ProtectedRoute pagePath="/admin/crawling-sites" fallbackPath="/products">
                      <CrawlingSiteList />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/subscription-plans" 
                  element={
                    <ProtectedRoute pagePath="/admin/subscription-plans" fallbackPath="/products">
                      <SubscriptionPlanList />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/payments" 
                  element={
                    <ProtectedRoute pagePath="/admin/payments" fallbackPath="/products">
                      <PaymentList />
                    </ProtectedRoute>
                  } 
                />
                <Route
                  path="/admin/equipment/process"
                  element={
                    <ProtectedRoute pagePath="/admin/equipment/process" fallbackPath="/products">
                      <EqProcessManagePage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/admin/crawling-scheduler" element={<Navigate to="/admin/scheduler" replace />} />
                <Route path="/admin/crawling/jobs" element={<Navigate to="/admin/scheduler" replace />} />
                <Route path="/admin/crawling" element={<Navigate to="/admin/scheduler" replace />} />
                <Route path="/crawling" element={<Navigate to="/admin/scheduler" replace />} />
              </Routes>
            </DefaultLayout>
          }
        />
      </Routes>
    </Router>
    </ConfigProvider>
  );
}

export default App;
