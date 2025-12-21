/**
 * 스켈레톤 UI 컴포넌트
 * 로딩 중일 때 콘텐츠의 구조를 미리 보여주는 스켈레톤 UI
 */
import './Skeleton.css';

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  borderRadius?: number | string;
  className?: string;
  style?: React.CSSProperties;
}

export default function Skeleton({
  width = '100%',
  height = '16px',
  borderRadius = '4px',
  className = '',
  style,
}: SkeletonProps) {
  return (
    <div
      className={`skeleton ${className}`}
      style={{
        width,
        height,
        borderRadius,
        ...style,
      }}
    />
  );
}

/**
 * 테이블 행 스켈레톤
 */
export interface TableRowSkeletonProps {
  columns: number;
  rows?: number;
  denseRow?: boolean;
}

export function TableRowSkeleton({ columns, rows = 5, denseRow = false }: TableRowSkeletonProps) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <tr key={rowIndex} className={`skeleton-row ${denseRow ? 'dense-row' : ''}`}>
          {Array.from({ length: columns }).map((_, colIndex) => (
            <td key={colIndex}>
              <Skeleton width="80%" height="12px" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
