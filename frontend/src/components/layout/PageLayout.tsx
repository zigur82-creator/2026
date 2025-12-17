/**
 * 페이지 레이아웃 컴포넌트
 * 전체 페이지 컨테이너 및 컨텐츠 래퍼
 */
import { ReactNode } from 'react';
import './PageLayout.css';

interface PageLayoutProps {
  children: ReactNode;
  className?: string;
  error?: string | null;
}

export default function PageLayout({ children, className = '', error }: PageLayoutProps) {
  return (
    <div className={`page-layout-container ${className}`}>
      {error && (
        <div className="error-message">
          {error}
        </div>
      )}
      
      <div className="page-content-wrapper">
        {children}
      </div>
    </div>
  );
}







