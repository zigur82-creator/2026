import { Navigate, useLocation } from 'react-router-dom';
import { usePagePermission } from '../../domains/auth/hooks/usePagePermission';
import Skeleton from './base/Skeleton';
import { useMemo } from 'react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  pagePath: string;
  fallbackPath?: string;
}

const ProtectedRoute = ({ children, pagePath, fallbackPath = '/products' }: ProtectedRouteProps) => {
  const location = useLocation();
  const { hasPermission, isLoading } = usePagePermission(pagePath);

  // 현재 경로와 fallbackPath가 같으면 Navigate를 하지 않음 (무한 루프 방지)
  const shouldRedirect = useMemo(() => {
    // 로딩 중이면 리다이렉트하지 않음
    if (isLoading) {
      return false;
    }
    return !hasPermission && location.pathname !== fallbackPath;
  }, [hasPermission, isLoading, location.pathname, fallbackPath]);

  if (isLoading) {
    return (
      <div style={{ padding: '20px' }}>
        <Skeleton width="100%" height="40px" />
        <Skeleton width="100%" height="40px" style={{ marginTop: '16px' }} />
        <Skeleton width="100%" height="40px" style={{ marginTop: '16px' }} />
      </div>
    );
  }

  if (shouldRedirect) {
    console.log(`[ProtectedRoute] 리다이렉트: ${pagePath} -> ${fallbackPath}, hasPermission: ${hasPermission}, isLoading: ${isLoading}`);
    return <Navigate to={fallbackPath} state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;

