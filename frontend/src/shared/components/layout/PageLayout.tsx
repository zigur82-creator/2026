/**
 * 페이지 레이아웃 컴포넌트
 * ts-scm-fe의 ComponentWrapper + BreadCrumb + ContentArea 구조와 동일
 * 
 * 구조:
 *   page-layout-container
 *     ├── PageHeader (sticky, page-content-wrapper 밖)
 *     └── page-content-wrapper (flex:1, overflow:auto)
 *          └── children
 */
import type { ReactNode } from 'react';
import './PageLayout.css';

interface PageLayoutProps {
  children: ReactNode;
  header?: ReactNode;
  className?: string;
  error?: string | null;
  style?: React.CSSProperties;
}

export default function PageLayout({ children, header, className = '', error, style }: PageLayoutProps) {
  return (
    <div className={`page-layout-container ${className}`} style={style}>
      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      {header}

      <div className="page-content-wrapper">
        {children}
      </div>
    </div>
  );
}
