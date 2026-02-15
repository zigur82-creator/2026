/**
 * 리스트 페이지 툴바 - 섹션 타이틀 + 우측 버튼
 */
import type { ReactNode } from 'react';
import './ListPageToolbar.css';

interface ListPageToolbarProps {
  title: string;
  rightContent?: ReactNode;
  className?: string;
}

export default function ListPageToolbar({
  title,
  rightContent,
  className = '',
}: ListPageToolbarProps) {
  return (
    <div className={`list-page-toolbar ${className}`}>
      <h2 className="list-page-section-title">{title}</h2>
      {rightContent && <div className="list-page-toolbar-right">{rightContent}</div>}
    </div>
  );
}
