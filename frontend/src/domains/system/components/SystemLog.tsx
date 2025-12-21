/**
 * 시스템 로그 컴포넌트
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { crawlingApi } from '../../product/api/crawling';
import type { SystemLog as SystemLogType } from '../../product/api/crawling';
import { DataTable, ConnectionStatus } from '../../../shared/components/base';
import type { Column } from '../../../shared/components/base';
import { apiClient } from '../../../shared/api/client';
import { PageLayout, PageHeader, TableActionBar, TableWrapper, ScrollToTopButton } from '../../../shared/components/layout';
import '../../product/components/CrawlingHistory.css';

export default function SystemLog() {
  const [systemLogs, setSystemLogs] = useState<SystemLogType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [selectedLogLevels, setSelectedLogLevels] = useState<Set<string>>(new Set(['Info', 'Warning', 'Error', 'Debug']));
  const [levelCounts, setLevelCounts] = useState<Record<string, number>>({
    'Info': 0,
    'Warning': 0,
    'Error': 0,
    'Debug': 0,
  });
  const [sortBy, setSortBy] = useState('CreatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>('desc');
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const tableWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadSystemLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, sortBy, sortOrder, selectedLogLevels]);

  // SSE 실시간 연결
  useEffect(() => {
    let eventSource: EventSource | null = null;
    let reconnectTimeout: NodeJS.Timeout | null = null;

    const connectSSE = () => {
      try {
        const apiBaseUrl = apiClient.defaults.baseURL || 'http://localhost:8001';
        
        const allowedSortFields = ['Id', 'LogLevel', 'Message', 'CreatedAt'];
        const validSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'CreatedAt';
        
        const params = new URLSearchParams({
          page: page.toString(),
          page_size: '50',
          sort_by: validSortBy,
          sort_order: sortOrder || 'desc',
          log_levels: Array.from(selectedLogLevels).join(','),
        });
        
        if (search) {
          params.append('search', search);
        }
        
        const sseUrl = `${apiBaseUrl}/api/system/logs/sse?${params.toString()}`;
        
        eventSource = new EventSource(sseUrl);

        eventSource.onopen = () => {
          console.log('시스템 로그 SSE 연결 성공');
          setSseConnected(true);
        };

        eventSource.addEventListener('system_log_update', (event) => {
          try {
            const data = JSON.parse(event.data);
            setSystemLogs(data.items || []);
            setTotalCount(data.total_count || 0);
            
            if (data.level_counts) {
              setLevelCounts(data.level_counts);
            }
          } catch (err) {
            console.error('시스템 로그 SSE 데이터 파싱 오류:', err);
          }
        });

        eventSource.onerror = () => {
          console.log('시스템 로그 SSE 연결 끊김, 재연결 시도...');
          setSseConnected(false);
          eventSource?.close();
          
          reconnectTimeout = setTimeout(() => {
            connectSSE();
          }, 3000);
        };
      } catch (err) {
        console.error('시스템 로그 SSE 연결 실패:', err);
        setSseConnected(false);
      }
    };

    const initTimer = setTimeout(() => {
      connectSSE();
    }, 1000);

    return () => {
      clearTimeout(initTimer);
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
      if (eventSource) {
        eventSource.close();
        setSseConnected(false);
      }
    };
  }, [page, search, sortBy, sortOrder, selectedLogLevels]);

  const loadSystemLogs = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await crawlingApi.getSystemLogs({
        page,
        page_size: 50,
        search: search || undefined,
        sort_by: sortBy,
        sort_order: sortOrder || 'desc',
        log_levels: Array.from(selectedLogLevels).join(','),
      });
      
      setSystemLogs(response.data.items);
      setTotalCount(response.data.total_count);
      
      if (response.data.level_counts) {
        setLevelCounts(response.data.level_counts);
      }
    } catch (err: any) {
      console.error('[SystemLog] 로그 로드 에러:', err);
      setError(err.message || '시스템 로그를 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  const handleSort = (field: string, order: 'asc' | 'desc' | null) => {
    const fieldMap: Record<string, string> = {
      'id': 'Id',
      'level': 'LogLevel',
      'message': 'Message',
      'created_at': 'CreatedAt',
    };
    
    const apiField = fieldMap[field] || field;
    setSortBy(apiField);
    setSortOrder(order);
  };
  
  const getSortField = () => {
    const fieldMap: Record<string, string> = {
      'Id': 'id',
      'LogLevel': 'level',
      'Message': 'message',
      'CreatedAt': 'created_at',
    };
    return fieldMap[sortBy] || sortBy;
  };

  const handleSearch = () => {
    setPage(1);
  };

  const scrollToTop = useCallback(() => {
    const scrollContainer = document.getElementById('scrollableDiv');
    if (scrollContainer) {
      scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleString('ko-KR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const systemLogColumns: Column<SystemLogType>[] = [
    {
      key: 'no',
      title: 'NO',
      width: 80,
      align: 'center',
      render: (_, __, index) => {
        const rowNumber = (page - 1) * 50 + index + 1;
        return <span>{rowNumber}</span>;
      },
    },
    {
      key: 'level',
      title: '레벨',
      dataIndex: 'log_level',
      width: 120,
      align: 'center',
      sortable: true,
      render: (value) => {
        const levelClasses: Record<string, string> = {
          'Info': 'log-level-info',
          'Warning': 'log-level-warning',
          'Error': 'log-level-error',
          'Debug': 'log-level-debug',
        };
        const levelLabels: Record<string, string> = {
          'Info': '정보',
          'Warning': '경고',
          'Error': '오류',
          'Debug': '디버그',
        };
        return (
          <span className={`log-level-badge ${levelClasses[value] || ''}`}>
            {levelLabels[value] || value}
          </span>
        );
      },
    },
    {
      key: 'message',
      title: '메시지',
      dataIndex: 'message',
      width: 400,
      align: 'left',
      sortable: true,
      render: (value) => {
        return (
          <div className="message-cell" title={value}>
            {value.length > 150 ? `${value.substring(0, 150)}...` : value}
          </div>
        );
      },
    },
    {
      key: 'exception',
      title: '예외',
      dataIndex: 'exception',
      width: 300,
      align: 'center',
      render: (value) => {
        if (!value) return '-';
        return (
          <div className="exception-cell" title={value}>
            {value.length > 100 ? `${value.substring(0, 100)}...` : value}
          </div>
        );
      },
    },
    {
      key: 'created_at',
      title: '생성일시',
      dataIndex: 'created_at',
      width: 180,
      align: 'center',
      sortable: true,
      render: (value) => formatDate(value),
    },
  ];

  return (
    <PageLayout error={error}>
      <PageHeader 
        rightContent={<ConnectionStatus connected={sseConnected} />}
      />
      
      <TableActionBar>
        {/* 레벨 필터 */}
        <div className="history-level-filter-group" style={{ marginRight: 'auto' }}>
          {['Info', 'Warning', 'Error', 'Debug'].map((level) => {
            const levelLabels: Record<string, string> = {
              'Info': '정보',
              'Warning': '경고',
              'Error': '오류',
              'Debug': '디버그',
            };
            const count = levelCounts[level] || 0;
            return (
              <label key={level} className="history-level-checkbox">
                <input
                  type="checkbox"
                  checked={selectedLogLevels.has(level)}
                  onChange={(e) => {
                    const newSet = new Set(selectedLogLevels);
                    if (e.target.checked) {
                      newSet.add(level);
                    } else {
                      newSet.delete(level);
                    }
                    setSelectedLogLevels(newSet);
                    setPage(1);
                  }}
                />
                <span className="history-level-checkbox-label">
                  {levelLabels[level]} ({count.toLocaleString('ko-KR')})
                </span>
              </label>
            );
          })}
        </div>
        
        {/* 검색 */}
        <div className="table-search-wrapper">
          <input
            type="text"
            placeholder="검색어 입력"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyPress={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSearch();
              }
            }}
            className="table-search-input"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                handleSearch();
              }}
              className="table-search-clear"
              aria-label="검색어 지우기"
            >
              ×
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSearch()}
            className="table-search-icon"
            aria-label="검색"
          >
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
          </button>
        </div>
      </TableActionBar>

      {/* 테이블 영역 */}
      <TableWrapper ref={tableWrapperRef} id="scrollableDiv">
        <DataTable<SystemLogType>
          columns={systemLogColumns}
          dataSource={systemLogs}
          rowKey="id"
          loading={loading}
          denseRow={true}
          pagination={{
            current: page,
            pageSize: 50,
            total: totalCount,
            onChange: handlePageChange,
            showTotal: (total, [start, end]) => `Total: ${total.toLocaleString('ko-KR')} (${start}-${end})`,
          }}
          sort={{
            field: getSortField(),
            order: sortOrder,
            onChange: handleSort,
          }}
        />
      </TableWrapper>

      {/* 최상단 이동 버튼 */}
      <ScrollToTopButton 
        onClick={scrollToTop}
        scrollContainerId="scrollableDiv"
        showAfter={200}
      />
    </PageLayout>
  );
}


