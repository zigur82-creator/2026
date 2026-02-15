/**
 * 테이블 검색 입력 컴포넌트
 * TableActionBar 등에서 재사용
 */
import type { ReactNode } from 'react';
import './TableSearch.css';

interface TableSearchProps {
  value: string;
  onChange: (value: string) => void;
  onSearch?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  prefix?: ReactNode;
  /** 검색 시 호출, Enter 또는 검색 아이콘 클릭 시 */
  className?: string;
  style?: React.CSSProperties;
}

const SearchIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
      d="M6.41667 11.0833C8.994 11.0833 11.0833 8.994 11.0833 6.41667C11.0833 3.83934 8.994 1.75 6.41667 1.75C3.83934 1.75 1.75 3.83934 1.75 6.41667C1.75 8.994 3.83934 11.0833 6.41667 11.0833Z"
      stroke="currentColor"
      strokeWidth="1.16667"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M12.25 12.25L9.71251 9.71252"
      stroke="currentColor"
      strokeWidth="1.16667"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export default function TableSearch({
  value,
  onChange,
  onSearch,
  placeholder = '검색어 입력',
  disabled = false,
  prefix,
  className = '',
  style,
}: TableSearchProps) {
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onSearch?.(value);
    }
  };

  const handleSearchClick = () => {
    onSearch?.(value);
  };

  const handleClear = () => {
    onChange('');
    onSearch?.('');
  };

  return (
    <div
      className={`table-search-wrapper ${className}`}
      style={style}
    >
      {prefix && <div className="table-search-prefix">{prefix}</div>}
      <input
        type="text"
        className="table-search-input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyPress={handleKeyPress}
        disabled={disabled}
        aria-label="검색"
      />
      {value && (
        <button
          type="button"
          onClick={handleClear}
          className="table-search-clear"
          aria-label="검색어 지우기"
        >
          ×
        </button>
      )}
      <button
        type="button"
        onClick={handleSearchClick}
        className="table-search-icon"
        aria-label="검색"
        disabled={disabled}
      >
        <SearchIcon />
      </button>
    </div>
  );
}
