/**
 * 테이블 액션 바 컴포넌트
 * 검색, 버튼 등 테이블 상단 액션 영역
 */
import { ReactNode } from 'react';
import './TableActionBar.css';

interface TableActionBarProps {
  children: ReactNode;
  className?: string;
}

export default function TableActionBar({ children, className = '' }: TableActionBarProps) {
  return (
    <div className={`table-action-bar ${className}`}>
      <div className="table-action-buttons">
        {children}
      </div>
    </div>
  );
}


