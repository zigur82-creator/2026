/**
 * 표준공정별 설비 매핑 페이지
 * - 라인선택(라디오), 검색 옵션, 설비별 공정 테이블, 저장/엑셀, 페이징
 */
import { useState, useRef, useCallback, useEffect } from 'react';
import { Select, Input, Button, Radio } from 'antd';
import type { SelectProps } from 'antd';
import {
  SearchOutlined,
  UpOutlined,
  DownOutlined,
  StarOutlined,
  FolderOutlined,
  EllipsisOutlined,
  CheckOutlined,
  DownloadOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { PageLayout, PageHeader, TableWrapper } from '../../../shared/components/layout';
import DataTable from '../../../shared/components/base/DataTable';
import type { Column } from '../../../shared/components/base/DataTable';
import './EqProcessManagePage.css';

const PAGE_SIZE = 16;
const LINE_OPTIONS = ['NP1', 'TP2', 'TP3', 'B/S', 'D/S', 'R/S', 'CAL1', 'SP1', 'NP2', 'CAL2', 'SP2'];

/** 검색 옵션 항목 */
interface SearchCategoryItem {
  label: string;
  value: string;
}

/** 테이블 행 타입 (mock) */
interface EqProcessRecord {
  id: number;
  eq_type: string;
  eq_func_loc: string;
  eq_cd: string;
  eq_name: string;
  major_proc: string;
  mid_proc: string;
  unit_proc: string;
  spc_apply_flg: 'Y' | 'N';
  map_apply_flg: 'Y' | 'N';
  sub_count: number;
}

/** 디바운스 유틸 */
function useDebouncedCallback<T extends (...args: any[]) => void>(
  fn: T,
  delay: number,
): T {
  const fnRef = useRef(fn);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelRef = useRef(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  });

  fnRef.current = fn;

  const debounced = useCallback(
    ((...args: Parameters<T>) => {
      cancelRef.current();
      timeoutRef.current = setTimeout(() => {
        timeoutRef.current = null;
        fnRef.current(...args);
      }, delay);
    }) as T,
    [delay],
  );

  useEffect(() => {
    return () => cancelRef.current();
  }, []);

  return debounced;
}

/** Mock API */
async function fetchEqPrcManagement(params: {
  line_cd: string;
  offset: number;
  count: number;
  spc_apply_flg?: string;
  map_apply_flg?: string;
  search_text?: string;
}): Promise<{ items: EqProcessRecord[]; total_count: number }> {
  await new Promise((r) => setTimeout(r, 300));
  const total = 152;
  const start = params.offset;
  const end = Math.min(start + params.count, total);
  const samples = [
    { eq_func_loc: 'ENTRY(1호 라인)', eq_name: 'NO.1 PAY OFF REEL', major: 'ENTRY', mid: 'POR', unit: 'POR' },
    { eq_func_loc: '전처리(1호 라인)', eq_name: 'WELDER', major: 'ENTRY', mid: 'WELDING', unit: 'WELDER' },
    { eq_func_loc: '전처리(1호 라인)', eq_name: '전처리 폐수 PIT', major: '전처리', mid: '#1 Cleaning', unit: '#1 Cleaning' },
  ];
  const items: EqProcessRecord[] = [];
  for (let i = start; i < end; i++) {
    const s = samples[i % samples.length];
    items.push({
      id: i + 1,
      eq_type: 'A',
      eq_func_loc: s.eq_func_loc,
      eq_cd: String(1000000 + i),
      eq_name: s.eq_name,
      major_proc: s.major,
      mid_proc: s.mid,
      unit_proc: s.unit,
      spc_apply_flg: i % 2 === 0 ? 'Y' : 'N',
      map_apply_flg: i % 3 === 0 ? 'Y' : 'N',
      sub_count: (i % 30) + 1,
    });
  }
  return { items, total_count: total };
}

export default function EqProcessManagePage() {
  const [pagination, setPagination] = useState({ limit: PAGE_SIZE, offset: 0 });
  const [currentLine, setCurrentLine] = useState('NP1');
  const [appliedLine, setAppliedLine] = useState('NP1');
  const [isOptionOpen, setIsOptionOpen] = useState(false);
  const [searchCategory, setSearchCategory] = useState<SearchCategoryItem[]>([
    { label: 'spc_apply_flg', value: '' },
    { label: 'map_apply_flg', value: '' },
  ]);
  const [searchValue, setSearchValue] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [data, setData] = useState<EqProcessRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const doBrowse = useCallback((line?: string) => {
    const nextLine = line ?? currentLine;
    setAppliedLine(nextLine);
    setPagination((p) => (p.offset !== 0 ? { ...p, offset: 0 } : p));
  }, [currentLine]);

  const handleBrowse = useDebouncedCallback((line?: string) => {
    doBrowse(line);
  }, 500);

  const searchQueryDebounced = useDebouncedCallback((value: string) => {
    setSearchQuery(value);
  }, 500);

  useEffect(() => {
    searchQueryDebounced(searchValue);
  }, [searchValue, searchQueryDebounced]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetchEqPrcManagement({
          line_cd: appliedLine,
          offset: pagination.offset,
          count: pagination.limit,
          spc_apply_flg: searchCategory.find((c) => c.label === 'spc_apply_flg')?.value || undefined,
          map_apply_flg: searchCategory.find((c) => c.label === 'map_apply_flg')?.value || undefined,
          search_text: searchQuery || undefined,
        });
        if (!cancelled) {
          setData(res.items);
          setTotalCount(res.total_count);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [appliedLine, pagination.offset, pagination.limit, searchCategory, searchQuery]);

  const handleResetFilters = () => {
    setCurrentLine('NP1');
    setAppliedLine('NP1');
    setPagination({ limit: PAGE_SIZE, offset: 0 });
    setSearchValue('');
    setSearchQuery('');
  };

  const handlePageChange = (page: number) => {
    setPagination({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  };

  const onOptionSelect = (label: string, value: string) => {
    setSearchCategory((prev) => [
      ...prev.filter((c) => c.label !== label),
      { label, value },
    ]);
    setPagination((p) => ({ ...p, offset: 0 }));
  };

  const dropdownMenu = [
    { key: 'spc_apply_flg', label: 'SPC 사용여부' },
    { key: 'map_apply_flg', label: '공정 매핑' },
  ];

  const dropdownOptions: Record<string, SelectProps['options']> = {
    'SPC 사용여부': [
      { label: '전체', value: '' },
      { label: '예', value: 'Y' },
      { label: '아니오', value: 'N' },
    ],
    '공정 매핑': [
      { label: '전체', value: '' },
      { label: '예', value: 'Y' },
      { label: '아니오', value: 'N' },
    ],
  };

  const columns: Column<EqProcessRecord>[] = [
    { key: 'eq_type', title: '설비타입', dataIndex: 'eq_type', width: 80 },
    { key: 'eq_func_loc', title: '설비기능 위치명', dataIndex: 'eq_func_loc', width: 140 },
    { key: 'eq_cd', title: '설비코드', dataIndex: 'eq_cd', width: 100 },
    { key: 'eq_name', title: '설비명', dataIndex: 'eq_name', width: 160 },
    {
      key: 'process',
      title: '대공정 | 중공정 | 단위공정',
      width: 200,
      render: (_, r) => `${r.major_proc} | ${r.mid_proc} | ${r.unit_proc}`,
    },
    { key: 'spc_apply_flg', title: 'SPC 사용여부', dataIndex: 'spc_apply_flg', width: 100 },
    { key: 'map_apply_flg', title: '공정 매핑', dataIndex: 'map_apply_flg', width: 90 },
    {
      key: 'sub_count',
      title: '하위설비(건)',
      dataIndex: 'sub_count',
      width: 100,
      render: (v) => (
        <span className="eq-process-sub-count">
          {v}
          <DownOutlined className="eq-process-sub-chevron" />
        </span>
      ),
    },
  ];

  const currentPage = Math.floor(pagination.offset / PAGE_SIZE) + 1;

  return (
    <PageLayout
      className="eq-process-manage-page"
      header={
        <PageHeader
          title="표준공정별 설비 매핑"
          rightContent={
            <div className="eq-process-header-actions">
              <StarOutlined className="eq-process-header-icon" />
              <FolderOutlined className="eq-process-header-icon" />
              <EllipsisOutlined className="eq-process-header-icon" />
            </div>
          }
        />
      }
    >
      <div className="search-table">
        <div className="eq-process-line-section">
          <span className="eq-process-line-label">라인선택</span>
          <Radio.Group
            className="eq-process-line-radio"
            value={currentLine}
            onChange={(e) => {
              const v = e.target.value;
              setCurrentLine(v);
              handleBrowse(v);
            }}
            options={LINE_OPTIONS.map((line) => ({ label: line, value: line }))}
          />
        </div>

        <div className="eq-process-toolbar">
          <h2 className="eq-process-section-title">설비별 공정</h2>
          <div className="eq-process-toolbar-right">
            <Button type="default" icon={<CheckOutlined />} className="eq-process-btn-save">
              저장
            </Button>
            <Button type="default" icon={<DownloadOutlined />}>
              엑셀 다운로드
            </Button>
            <Button type="primary" icon={<UploadOutlined />}>
              엑셀 업로드
            </Button>
            <Button
              type="primary"
              ghost
              className="eq-process-btn-search-option"
              onClick={() => setIsOptionOpen((o) => !o)}
            >
              검색 옵션 설정
              {isOptionOpen ? <UpOutlined /> : <DownOutlined />}
            </Button>
          </div>
        </div>

        {isOptionOpen && (
          <div className="option-box">
            <div className="option-box-inner">
              {dropdownMenu.map((item) => (
                <div key={item.key} className="option-row">
                  <div className="option-group">
                    <span className="search-field-label">{item.label}</span>
                    <Select
                      value={searchCategory.find((c) => c.label === item.key)?.value ?? ''}
                      options={dropdownOptions[item.label]}
                      onChange={(value) => onOptionSelect(item.key, value as string)}
                      style={{ minWidth: 190 }}
                    />
                  </div>
                  {item.key === 'spc_apply_flg' && <div className="search-divider" />}
                </div>
              ))}
              <div className="search-divider" />
              <div className="search-filter-group">
                <span className="search-filter-label">검색필터</span>
                <Input
                  placeholder="설비기능 위치명, 설비코드, 설비명, 대공정, 중공정, 단위공정 검색"
                  allowClear
                  value={searchValue}
                  onChange={(e) => {
                    setSearchValue(e.target.value);
                    setPagination((p) => ({ ...p, offset: 0 }));
                  }}
                  onPressEnter={() => setSearchQuery(searchValue)}
                  style={{ width: 256 }}
                  prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                />
              </div>
            </div>
          </div>
        )}

        <TableWrapper>
          <DataTable<EqProcessRecord>
            className="eq-process-data-table"
            columns={columns}
            dataSource={data}
            rowKey="id"
            loading={loading}
            denseRow
            pagination={{
              current: currentPage,
              pageSize: PAGE_SIZE,
              total: totalCount,
              onChange: handlePageChange,
              showTotal: (total) => `Total: ${total}`,
            }}
          />
        </TableWrapper>
      </div>
    </PageLayout>
  );
}
