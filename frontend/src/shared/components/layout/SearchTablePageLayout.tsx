/**
 * 검색/테이블 리스트 페이지 공통 레이아웃
 * ProductList, SchedulerList, CrawlingHistory 등에 적용
 *
 * 구조:
 *   PageLayout
 *     └── search-table (flex column)
 *           ├── statusFilterSection? (StatusFilterSection)
 *           ├── toolbar? (ListPageToolbar)
 *           ├── collapsibleOptions? (CollapsibleSearchOptions)
 *           ├── tableActionBar? (TableActionBar - 검색/버튼)
 *           ├── customTopContent? (대시보드 등)
 *           └── tableContent (TableWrapper + children)
 */
import type { ReactNode, RefObject } from 'react';
import PageLayout from './PageLayout';
import PageHeader from './PageHeader';
import TableWrapper from './TableWrapper';
import './SearchTablePageLayout.css';

interface SearchTablePageLayoutProps {
  /** PageLayout props */
  error?: string | null;
  className?: string;
  /** PageHeader - path 기반 자동 타이틀 또는 수동 지정 */
  headerTitle?: string;
  headerRightContent?: ReactNode;
  /** 상태 필터 섹션 (등록상태 라디오 등) */
  statusFilterSection?: ReactNode;
  /** 툴바 (섹션 타이틀 + 액션) */
  toolbar?: ReactNode;
  /** 접힌 검색 옵션 박스 */
  collapsibleOptions?: ReactNode;
  /** 테이블 액션 바 (검색, 버튼) */
  tableActionBar?: ReactNode;
  /** 툴바/테이블 사이 커스텀 콘텐츠 (대시보드 등) */
  customTopContent?: ReactNode;
  /** TableWrapper ref (scrollToTop 등) */
  tableWrapperRef?: RefObject<HTMLDivElement | null>;
  /** 메인 콘텐츠 (DataTable 등) */
  children: ReactNode;
  /** TableWrapper 밖에 렌더링 (모달, 플로팅 버튼 등) */
  extraContent?: ReactNode;
}

export default function SearchTablePageLayout({
  error,
  className = '',
  headerTitle,
  headerRightContent,
  statusFilterSection,
  toolbar,
  collapsibleOptions,
  tableActionBar,
  customTopContent,
  tableWrapperRef,
  children,
  extraContent,
}: SearchTablePageLayoutProps) {
  return (
    <PageLayout
      className={`search-table-page-layout ${className}`}
      error={error}
      header={
        <PageHeader title={headerTitle} rightContent={headerRightContent} />
      }
    >
      <div className="search-table-page-content">
        {statusFilterSection}
        {toolbar}
        {collapsibleOptions}
        {tableActionBar}
        {customTopContent}
        <TableWrapper ref={tableWrapperRef}>{children}</TableWrapper>
        {extraContent}
      </div>
    </PageLayout>
  );
}
