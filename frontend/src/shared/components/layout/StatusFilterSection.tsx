/**
 * 상태/필터 섹션 컴포넌트
 * ProductList 등록상태 섹션 패턴 - 라벨 + 필터(라디오 등) + 우측 액션
 */
import type { ReactNode } from 'react';
import './StatusFilterSection.css';

interface StatusFilterSectionProps {
  label?: string;
  children: ReactNode;
  rightContent?: ReactNode;
  className?: string;
}

export default function StatusFilterSection({
  label,
  children,
  rightContent,
  className = '',
}: StatusFilterSectionProps) {
  return (
    <div className={`status-filter-section ${className}`}>
      {label && <span className="status-filter-label">{label}</span>}
      <div className="status-filter-content">{children}</div>
      {rightContent && <div className="status-filter-actions">{rightContent}</div>}
    </div>
  );
}
