/**
 * 공통 데이터 테이블 컴포넌트
 * - 페이징, 검색필터, 컬럼정렬, 호버 효과 포함
 */
import { useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import { TableRowSkeleton } from './Skeleton';
import './DataTable.css';

export interface Column<T = any> {
  key: string;
  title: string;
  dataIndex?: keyof T;
  width?: number | string;
  align?: 'left' | 'center' | 'right';
  sortable?: boolean;
  fixed?: 'left' | 'right'; // 컬럼 고정 옵션
  render?: (value: any, record: T, index: number) => ReactNode;
}

export interface DataTableProps<T> {
  title?: string;
  columns: Column<T>[];
  dataSource: T[];
  rowKey: string | ((record: T) => string);
  loading?: boolean;
  emptyText?: ReactNode;
  
  // 페이징
  pagination?: {
    current: number;
    pageSize: number;
    total: number;
    onChange: (page: number, pageSize?: number) => void;
    showTotal?: (total: number, range: [number, number]) => ReactNode;
  };
  
  // 검색
  search?: {
    placeholder?: string;
    value: string;
    onChange: (value: string) => void;
    onSearch?: (value: string) => void;
  };
  
  // 정렬
  sort?: {
    field?: string;
    order?: 'asc' | 'desc' | null;
    onChange: (field: string, order: 'asc' | 'desc' | null) => void;
  };
  
  // 엑셀
  excel?: {
    onDownload?: () => void;
    onUpload?: (file: File) => void;
    downloadEnabled?: boolean;
    uploadEnabled?: boolean;
  };
  
  // 필터
  filters?: ReactNode;
  
  // 스타일
  className?: string;
  style?: React.CSSProperties;
  denseRow?: boolean;
  stickyHeader?: boolean; // 헤더 고정 옵션 (기본값: true)
  
  // 이벤트
  onRow?: (record: T, index: number) => {
    onClick?: () => void;
    onDoubleClick?: () => void;
    className?: string;
    style?: React.CSSProperties;
  };
  
  // 스트라이프 행 (짝수 행 배경색)
  striped?: boolean;
}

export default function DataTable<T extends Record<string, any>>({
  title,
  columns,
  dataSource,
  rowKey,
  loading = false,
  emptyText,
  pagination,
  search,
  sort,
  excel,
  filters,
  className = '',
  style,
  denseRow = false,
  stickyHeader = true, // 헤더 고정 기본값: true
  onRow,
  striped = false,
}: DataTableProps<T>) {
  const [hoveredRowIndex, setHoveredRowIndex] = useState<number | null>(null);

  const getRowKey = (record: T, _index: number): string => {
    if (typeof rowKey === 'function') {
      return rowKey(record);
    }
    return String(record[rowKey]);
  };

  const handleSort = (column: Column<T>) => {
    if (!sort || !column.sortable || !column.dataIndex) return;
    
    const field = String(column.dataIndex);
    if (sort.field === field) {
      if (sort.order === 'asc') {
        sort.onChange(field, 'desc');
      } else if (sort.order === 'desc') {
        sort.onChange(field, null);
      } else {
        sort.onChange(field, 'asc');
      }
    } else {
      sort.onChange(field, 'asc');
    }
  };

  const getSortIcon = (column: Column<T>) => {
    if (!sort || !column.sortable || !column.dataIndex) return null;
    const field = String(column.dataIndex);
    if (sort.field !== field) {
      return <span className="sort-icon sort-icon-inactive" />;
    }
    if (sort.order === 'asc') {
      return <span className="sort-icon sort-icon-up sort-icon-active" />;
    }
    if (sort.order === 'desc') {
      return <span className="sort-icon sort-icon-down sort-icon-active" />;
    }
    return <span className="sort-icon sort-icon-inactive" />;
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (search?.onSearch) {
      search.onSearch(search.value);
    }
  };

  const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && excel?.onUpload) {
      excel.onUpload(file);
    }
    // input 초기화
    e.target.value = '';
  };

  return (
    <div className={`data-table-container ${className}`} style={style}>
      {/* 헤더 */}
      {(title || search || excel || filters) && (
        <div className="data-table-header">
          {title && <h2 className="data-table-title">{title}</h2>}
          
          <div className="data-table-toolbar">
            {/* 검색 */}
            {search && (
              <form onSubmit={handleSearch}>
                <input
                  type="text"
                  placeholder={search.placeholder || '검색...'}
                  value={search.value}
                  onChange={(e) => search.onChange(e.target.value)}
                  className="search-input"
                />
                <button type="submit" className="search-button">검색</button>
              </form>
            )}
            
            {/* 필터 */}
            {filters && <div className="data-table-filters">{filters}</div>}
            
            {/* 엑셀 */}
            {excel && (
              <div className="data-table-excel">
                {excel.onDownload && (
                  <button
                    onClick={excel.onDownload}
                    disabled={excel.downloadEnabled === false}
                    className="excel-button"
                  >
                    <img src="/icons/ic_excel_down.svg" alt="" className="excel-icon" />
                    엑셀 다운로드
                  </button>
                )}
                {excel.onUpload && (
                  <>
                    <input
                      type="file"
                      accept=".xlsx, .xls"
                      style={{ display: 'none' }}
                      id="excel-upload-input"
                      onChange={handleExcelUpload}
                    />
                    <label
                      htmlFor="excel-upload-input"
                      className={`excel-button ${excel.uploadEnabled === false ? 'disabled' : ''}`}
                    >
                      <img src="/icons/ic_excel_up.svg" alt="" className="excel-icon" />
                      엑셀 업로드
                    </label>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 테이블 */}
      <div 
        className={`data-table-wrapper ${!stickyHeader ? 'with-scroll' : ''}`}
      >
        <table className={`data-table ${stickyHeader ? 'sticky-header' : ''}`}>
          <thead>
            <tr>
              {columns.map((column, colIndex) => {
                // 고정 컬럼의 left/right 위치 계산
                const getFixedPosition = () => {
                  if (column.fixed === 'left') {
                    return columns.slice(0, colIndex).reduce((acc, col) => {
                      const colWidth = typeof col.width === 'number' ? col.width : parseInt(String(col.width || 0), 10);
                      return acc + (colWidth || 0);
                    }, 0);
                  }
                  if (column.fixed === 'right') {
                    return columns.slice(colIndex + 1).reduce((acc, col) => {
                      const colWidth = typeof col.width === 'number' ? col.width : parseInt(String(col.width || 0), 10);
                      return acc + (colWidth || 0);
                    }, 0);
                  }
                  return undefined;
                };

                const fixedPosition = getFixedPosition();

                return (
                  <th
                    key={column.key}
                    className={`column-header ${column.sortable ? 'sortable' : ''} ${column.fixed ? `column-fixed column-fixed-${column.fixed}` : ''}`}
                    style={{
                      width: column.width,
                      ...(column.fixed === 'left' && fixedPosition !== undefined && {
                        position: 'sticky',
                        left: fixedPosition,
                        zIndex: 3,
                      }),
                      ...(column.fixed === 'right' && fixedPosition !== undefined && {
                        position: 'sticky',
                        right: fixedPosition,
                        zIndex: 3,
                      }),
                    }}
                    onClick={() => handleSort(column)}
                  >
                    <div className="header-content">
                      {column.title}
                      {column.sortable && getSortIcon(column)}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <TableRowSkeleton columns={columns.length} rows={10} denseRow={denseRow} />
            ) : !dataSource || dataSource.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="empty-cell">
                  {emptyText || '데이터가 없습니다.'}
                </td>
              </tr>
            ) : (
              dataSource.map((record, index) => {
                const key = getRowKey(record, index);
                const rowProps = onRow?.(record, index) || {};
                const rowClassName = denseRow 
                  ? `dense-row ${rowProps.className || ''}`.trim()
                  : rowProps.className || '';
                const isExpanded = rowClassName.includes('expanded-row');
                const getRowBackgroundColor = () => {
                  // 마우스 오버 시에는 hover 배경색 우선 적용
                  if (hoveredRowIndex === index) {
                    return '#e9eaef';
                  }
                  // 확장된 행이면 배경색 적용
                  if (isExpanded) return '#f5f5f5';
                  if (rowProps.className?.includes('selected')) return '#F0F4FE';
                  // 스트라이프: 짝수 행(0-based index 홀수) 배경색
                  if (striped && index % 2 === 1) return '#fafafa';
                  return '#ffffff';
                };

                const rowBackgroundColor = getRowBackgroundColor();

                return (
                  <tr
                    key={key}
                    className={rowClassName}
                    onMouseEnter={() => setHoveredRowIndex(index)}
                    onMouseLeave={() => setHoveredRowIndex(null)}
                    onClick={rowProps.onClick}
                    onDoubleClick={rowProps.onDoubleClick}
                    style={{
                      backgroundColor: rowBackgroundColor,
                    }}
                  >
                    {columns.map((column, colIndex) => {
                      const value = column.dataIndex ? record[column.dataIndex] : undefined;
                      
                      // 고정 컬럼의 left/right 위치 계산
                      const getFixedPosition = () => {
                        if (column.fixed === 'left') {
                          return columns.slice(0, colIndex).reduce((acc, col) => {
                            const colWidth = typeof col.width === 'number' ? col.width : parseInt(String(col.width || 0), 10);
                            return acc + (colWidth || 0);
                          }, 0);
                        }
                        if (column.fixed === 'right') {
                          return columns.slice(colIndex + 1).reduce((acc, col) => {
                            const colWidth = typeof col.width === 'number' ? col.width : parseInt(String(col.width || 0), 10);
                            return acc + (colWidth || 0);
                          }, 0);
                        }
                        return undefined;
                      };

                      const fixedPosition = getFixedPosition();
                      
                      return (
                        <td
                          key={column.key}
                          className={column.fixed ? `column-fixed column-fixed-${column.fixed}` : ''}
                          style={{
                            textAlign: column.align || 'left',
                            width: column.width,
                            overflow: 'hidden',
                            wordWrap: 'break-word',
                            ...(column.fixed === 'left' && fixedPosition !== undefined && {
                              position: 'sticky',
                              left: fixedPosition,
                              zIndex: 2,
                              backgroundColor: rowBackgroundColor,
                            }),
                            ...(column.fixed === 'right' && fixedPosition !== undefined && {
                              position: 'sticky',
                              right: fixedPosition,
                              zIndex: 2,
                              backgroundColor: rowBackgroundColor,
                            }),
                          }}
                        >
                          {column.render ? column.render(value, record, index) : value}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 페이징 */}
      {pagination && (() => {
        const totalPages = Math.max(1, Math.ceil(pagination.total / pagination.pageSize));
        const current = pagination.current;
        
        // 페이지 번호 계산 (최대 5개 표시)
        const getPageNumbers = () => {
          const pages: (number | string)[] = [];
          if (totalPages <= 5) {
            for (let i = 1; i <= totalPages; i++) {
              pages.push(i);
            }
          } else {
            if (current <= 3) {
              for (let i = 1; i <= 5; i++) {
                pages.push(i);
              }
            } else if (current >= totalPages - 2) {
              for (let i = totalPages - 4; i <= totalPages; i++) {
                pages.push(i);
              }
            } else {
              for (let i = current - 2; i <= current + 2; i++) {
                pages.push(i);
              }
            }
          }
          return pages;
        };

        const pageNumbers = getPageNumbers();

        return (
          <div className="data-table-pagination">
            {pagination.showTotal && (
              <span className="pagination-total">
                {pagination.showTotal(pagination.total, [
                  (pagination.current - 1) * pagination.pageSize + 1,
                  Math.min(pagination.current * pagination.pageSize, pagination.total),
                ])}
              </span>
            )}
            <div className="pagination-controls">
              <button
                onClick={() => pagination.onChange(pagination.current - 1)}
                disabled={pagination.current === 1}
                className="page-button page-button-prev"
                aria-label="이전 페이지"
              >
                ‹
              </button>
              {pageNumbers.map((page, index) => {
                if (typeof page === 'string') {
                  return (
                    <span key={`ellipsis-${index}`} className="page-ellipsis">
                      ...
                    </span>
                  );
                }
                return (
                  <button
                    key={page}
                    onClick={() => pagination.onChange(page)}
                    className={`page-button page-number ${current === page ? 'active' : ''}`}
                  >
                    {page}
                  </button>
                );
              })}
              <button
                onClick={() => pagination.onChange(pagination.current + 1)}
                disabled={pagination.current >= totalPages}
                className="page-button page-button-next"
                aria-label="다음 페이지"
              >
                ›
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
