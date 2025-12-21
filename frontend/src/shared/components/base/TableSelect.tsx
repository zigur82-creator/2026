/**
 * 테이블 액션바용 Select 컴포넌트
 */
import React from 'react';
import './TableSelect.css';

export interface TableSelectOption {
  value: string | number;
  label: string;
}

export interface TableSelectProps {
  value: string | number;
  onChange: (value: string) => void;
  options: TableSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
  className?: string;
  minWidth?: string;
}

export default function TableSelect({
  value,
  onChange,
  options,
  placeholder = '전체',
  disabled = false,
  style,
  className,
  minWidth = '200px'
}: TableSelectProps) {
  return (
    <select
      value={value?.toString() || ''}
      onChange={(e) => {
        onChange(e.target.value);
        e.target.blur();
      }}
      className={`table-select ${className || ''}`}
      style={{
        minWidth,
        ...style
      }}
      disabled={disabled}
    >
      <option value="">{placeholder}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value.toString()}>
          {option.label}
        </option>
      ))}
    </select>
  );
}









