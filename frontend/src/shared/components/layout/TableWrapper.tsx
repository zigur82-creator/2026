/**
 * 테이블 래퍼 컴포넌트
 * 테이블 영역을 감싸는 공통 래퍼
 */
import { ReactNode, forwardRef } from 'react';
import './TableWrapper.css';

interface TableWrapperProps {
  children: ReactNode;
  className?: string;
  id?: string;
}

const TableWrapper = forwardRef<HTMLDivElement, TableWrapperProps>(
  ({ children, className = '', id }, ref) => {
    return (
      <div 
        ref={ref}
        className={`table-wrapper ${className}`}
        id={id}
      >
        {children}
      </div>
    );
  }
);

TableWrapper.displayName = 'TableWrapper';

export default TableWrapper;










