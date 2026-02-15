/**
 * 접힘/펼침 검색 옵션 영역 (박스만, 토글은 부모에서 배치)
 */
import type { ReactNode } from 'react';
import './CollapsibleSearchOptions.css';

interface CollapsibleSearchOptionsProps {
  isOpen: boolean;
  children: ReactNode;
  className?: string;
}

export default function CollapsibleSearchOptions({
  isOpen,
  children,
  className = '',
}: CollapsibleSearchOptionsProps) {
  if (!isOpen) return null;
  return (
    <div className={`collapsible-search-options-box ${className}`}>
      <div className="collapsible-search-options-inner">{children}</div>
    </div>
  );
}
