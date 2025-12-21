/**
 * 크롤링 이력 컴포넌트
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { crawlingApi } from '../api/crawling';
import type { CrawlingHistoryJob } from '../api/crawling';
import { schedulerApi } from '../api/scheduler';
import type { Scheduler } from '../api/scheduler';
import { DataTable, TableSelect, ConnectionStatus } from '../../../shared/components/base';
import type { Column, TableSelectOption } from '../../../shared/components/base';
import { apiClient } from '../../../shared/api/client';
import { PageLayout, PageHeader, TableActionBar, TableWrapper, ScrollToTopButton } from '../../../shared/components/layout';
import './CrawlingHistory.css';

export default function CrawlingHistory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const schedulerIdFilter = searchParams.get('scheduler_id') ? parseInt(searchParams.get('scheduler_id') || '0', 10) : undefined;
  
  const [crawlingJobs, setCrawlingJobs] = useState<CrawlingHistoryJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [schedulers, setSchedulers] = useState<Scheduler[]>([]);
  const [schedulersLoading, setSchedulersLoading] = useState(false);
  const [sortBy, setSortBy] = useState('CreatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>('desc');
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [stats, setStats] = useState<{
    total_count: number;
    total_items_sum: number;
    success_count: number;
    success_items_sum: number;
    fail_count: number;
    fail_items_sum: number;
    failure_rate: number;
    failure_rate_items: number;
    avg_duration_seconds: number | null;
    last_execution_time: string | null;
  } | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const tableWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadCrawlingHistory();
    loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, sortBy, sortOrder, schedulerIdFilter]);

  // 스케줄러 목록 로드
  useEffect(() => {
    loadSchedulers();
  }, []);

  const loadSchedulers = async () => {
    try {
      setSchedulersLoading(true);
      const allSchedulers: Scheduler[] = [];
      let currentPage = 1;
      let hasMore = true;
      
      while (hasMore) {
        const response = await schedulerApi.getSchedulers({
          page: currentPage,
          page_size: 100,
          sort_by: 'Id',
          sort_order: 'asc',
        });
        
        allSchedulers.push(...response.data.items);
        
        if (currentPage >= response.data.total_pages) {
          hasMore = false;
        } else {
          currentPage++;
        }
      }
      
      setSchedulers(allSchedulers);
    } catch (err: any) {
      console.error('스케줄러 목록 로드 실패:', err);
      setSchedulers([]);
    } finally {
      setSchedulersLoading(false);
    }
  };

  // SSE 실시간 연결
  useEffect(() => {
    let eventSource: EventSource | null = null;
    let reconnectTimeout: NodeJS.Timeout | null = null;

    const connectSSE = () => {
      try {
        const apiBaseUrl = apiClient.defaults.baseURL || 'http://localhost:8001';
        
        const allowedSortFields = ['Id', 'Tasktype', 'SiteType', 'JobType', 'Status', 'TotalItems', 'ProcessedItems', 'SuccessCount', 'FailCount', 'StartedAt', 'CompletedAt', 'CreatedAt'];
        const validSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'CreatedAt';
        
        const params = new URLSearchParams({
          page: page.toString(),
          page_size: '50',
          sort_by: validSortBy,
          sort_order: sortOrder || 'desc',
        });
        
        if (search) {
          params.append('search', search);
        }
        
        if (schedulerIdFilter) {
          params.append('scheduler_id', schedulerIdFilter.toString());
        }
        
        const sseUrl = `${apiBaseUrl}/api/crawling/history/sse?${params.toString()}`;
        
        eventSource = new EventSource(sseUrl);

        eventSource.onopen = () => {
          console.log('SSE 연결 성공');
          setSseConnected(true);
          if (reconnectTimeout) {
            clearTimeout(reconnectTimeout);
            reconnectTimeout = null;
          }
        };

        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            
            if (data.type === 'heartbeat') {
              return;
            }
            
            if (data.success && data.data) {
              setCrawlingJobs(data.data.items);
              setTotalPages(data.data.total_pages);
              setTotalCount(data.data.total_count);
              setLoading(false);
            } else if (data.error) {
              console.error('SSE 데이터 오류:', data.error);
              setError(data.error);
            }
          } catch (err: any) {
            console.error('SSE 메시지 파싱 오류:', err);
          }
        };

        eventSource.onerror = (error) => {
          console.error('SSE 연결 오류:', error);
          setSseConnected(false);
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          reconnectTimeout = setTimeout(() => {
            connectSSE();
          }, 3000);
        };
      } catch (err: any) {
        console.error('SSE 연결 실패:', err);
        setSseConnected(false);
      }
    };

    const initTimer = setTimeout(() => {
      connectSSE();
    }, 500);

    return () => {
      clearTimeout(initTimer);
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
      if (eventSource) {
        console.log('SSE 연결 종료');
        eventSource.close();
        setSseConnected(false);
      }
    };
  }, [page, search, sortBy, sortOrder, schedulerIdFilter]);

  const loadCrawlingHistory = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const allowedSortFields = ['Id', 'Tasktype', 'SiteType', 'JobType', 'Status', 'TotalItems', 'ProcessedItems', 'SuccessCount', 'FailCount', 'StartedAt', 'CompletedAt', 'CreatedAt'];
      const validSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'CreatedAt';
      
      const response = await crawlingApi.getCrawlingHistory({
        page,
        page_size: 50,
        search: search || undefined,
        scheduler_id: schedulerIdFilter,
        sort_by: validSortBy,
        sort_order: sortOrder || 'desc',
      });
      setCrawlingJobs(response.data.items);
      setTotalPages(response.data.total_pages);
      setTotalCount(response.data.total_count);
    } catch (err: any) {
      setError(err.message || '스케줄 로그를 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      setStatsLoading(true);
      const response = await crawlingApi.getCrawlingHistoryStats({
        scheduler_id: schedulerIdFilter || undefined,
      });
      if (response.success) {
        setStats(response.data);
      }
    } catch (err: any) {
      console.error('통계 로드 실패:', err);
      setStats(null);
    } finally {
      setStatsLoading(false);
    }
  };

  const handleSearch = (_value: string) => {
    setPage(1);
  };

  const scrollToTop = useCallback(() => {
    if (tableWrapperRef.current) {
      tableWrapperRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  const formatDuration = (startedAt: string | null | undefined, completedAt: string | null | undefined) => {
    if (!startedAt || !completedAt) return '-';
    try {
      const start = new Date(startedAt).getTime();
      const end = new Date(completedAt).getTime();
      const durationMs = end - start;
      
      if (durationMs < 0) return '-';
      
      const seconds = Math.floor(durationMs / 1000);
      const minutes = Math.floor(seconds / 60);
      const hours = Math.floor(minutes / 60);
      
      if (hours > 0) {
        return `${hours}시간 ${minutes % 60}분 ${seconds % 60}초`;
      } else if (minutes > 0) {
        return `${minutes}분 ${seconds % 60}초`;
      } else {
        return `${seconds}초`;
      }
    } catch (e) {
      return '-';
    }
  };

  // formatRelativeTime 함수는 현재 사용되지 않음 (향후 사용 가능성을 위해 주석 처리)
  // const formatRelativeTime = (dateString: string | null | undefined) => {
  //   if (!dateString) return '-';
  //   try {
  //     const date = new Date(dateString);
  //     const now = new Date();
  //     const diffMs = now.getTime() - date.getTime();
  //     const diffSeconds = Math.floor(diffMs / 1000);
  //     const diffMinutes = Math.floor(diffSeconds / 60);
  //     const diffHours = Math.floor(diffMinutes / 60);
  //     const diffDays = Math.floor(diffHours / 24);
  //     
  //     if (diffDays > 0) {
  //       return `${diffDays}일 전`;
  //     } else if (diffHours > 0) {
  //       return `${diffHours}시간 전`;
  //     } else if (diffMinutes > 0) {
  //       return `${diffMinutes}분 전`;
  //     } else if (diffSeconds > 0) {
  //       return `${diffSeconds}초 전`;
  //     } else {
  //       return '방금 전';
  //     }
  //   } catch (e) {
  //     return '-';
  //   }
  // };

  const formatType = (type: string | null | undefined) => {
    if (!type) return '-';
    const typeMap: Record<string, string> = {
      'CRAWL': '크롤링',
      'UPDATE': '업데이트',
      'DELETE': '삭제',
    };
    return typeMap[type] || type;
  };

  const formatStatus = (status: string | null | undefined) => {
    if (!status) return '-';
    const statusMap: Record<string, string> = {
      'Pending': '대기',
      'Running': '실행중',
      'Completed': '완료',
      'Failed': '실패',
    };
    return statusMap[status] || status;
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  const handleSort = (field: string, order: 'asc' | 'desc' | null) => {
    const fieldMap: Record<string, string> = {
      'id': 'Id',
      'tasktype': 'Tasktype',
      'site_type': 'SiteType',
      'job_type': 'JobType',
      'status': 'Status',
      'total_items': 'TotalItems',
      'processed_items': 'ProcessedItems',
      'success_count': 'SuccessCount',
      'fail_count': 'FailCount',
      'started_at': 'StartedAt',
      'completed_at': 'CompletedAt',
      'created_at': 'CreatedAt',
    };
    
    const apiField = fieldMap[field] || field;
    setSortBy(apiField);
    setSortOrder(order);
  };
  
  const getSortField = () => {
    const fieldMap: Record<string, string> = {
      'Id': 'id',
      'Tasktype': 'tasktype',
      'SiteType': 'site_type',
      'JobType': 'job_type',
      'Status': 'status',
      'TotalItems': 'total_items',
      'ProcessedItems': 'processed_items',
      'SuccessCount': 'success_count',
      'FailCount': 'fail_count',
      'StartedAt': 'started_at',
      'CompletedAt': 'completed_at',
      'CreatedAt': 'created_at',
    };
    return fieldMap[sortBy] || sortBy;
  };

  const getStatusClass = (status: string) => {
    const classMap: Record<string, string> = {
      'Pending': 'status-pending',
      'Running': 'status-running',
      'Completed': 'status-completed',
      'Failed': 'status-failed',
    };
    return classMap[status] || '';
  };

  const crawlingColumns: Column<CrawlingHistoryJob>[] = [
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
      key: 'tasktype',
      title: '작업구분',
      dataIndex: 'tasktype',
      width: 120,
      align: 'center',
      sortable: true,
      render: (value) => formatType(value),
    },
    {
      key: 'site_type',
      title: '사이트',
      dataIndex: 'site_type',
      width: 120,
      align: 'center',
      sortable: true,
      render: (value) => value || '-',
    },
    {
      key: 'job_type',
      title: '작업유형',
      dataIndex: 'job_type',
      width: 120,
      align: 'center',
      sortable: true,
      render: (value) => value || '-',
    },
    {
      key: 'status',
      title: '상태',
      dataIndex: 'status',
      width: 100,
      align: 'center',
      sortable: true,
      render: (value) => (
        <span className={`status-badge ${getStatusClass(value)}`}>
          {formatStatus(value)}
        </span>
      ),
    },
    {
      key: 'total_items',
      title: '전체 항목',
      dataIndex: 'total_items',
      width: 100,
      align: 'right',
      sortable: true,
      render: (value) => (value ?? 0).toLocaleString('ko-KR'),
    },
    {
      key: 'success_count',
      title: '성공',
      dataIndex: 'success_count',
      width: 100,
      align: 'right',
      sortable: true,
      render: (value) => (
        <span style={{ color: '#52c41a', fontWeight: 500 }}>
          {(value ?? 0).toLocaleString('ko-KR')}
        </span>
      ),
    },
    {
      key: 'fail_count',
      title: '실패',
      dataIndex: 'fail_count',
      width: 100,
      align: 'right',
      sortable: true,
      render: (value) => (
        <span style={{ color: value && value > 0 ? '#ff4d4f' : 'inherit', fontWeight: value && value > 0 ? 500 : 'normal' }}>
          {(value ?? 0).toLocaleString('ko-KR')}
        </span>
      ),
    },
    {
      key: 'duration',
      title: '소요시간',
      width: 150,
      align: 'center',
      render: (_, record) => formatDuration(record.started_at, record.completed_at),
    },
    {
      key: 'started_at',
      title: '시작시간',
      dataIndex: 'started_at',
      width: 180,
      align: 'center',
      sortable: true,
      render: (value) => formatDate(value),
    },
    {
      key: 'completed_at',
      title: '완료시간',
      dataIndex: 'completed_at',
      width: 180,
      align: 'center',
      sortable: true,
      render: (value) => formatDate(value),
    },
    {
      key: 'created_at',
      title: '등록일시',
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

      {/* 대시보드 */}
      <div style={{
        margin: '16px',
        padding: '16px',
        backgroundColor: '#f5f5f5',
        borderRadius: '4px',
        border: '1px solid #d9d9d9'
      }}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: 'bold' }}>
          {schedulerIdFilter ? `스케줄러 #${schedulerIdFilter} 통계` : '전체 통계'}
        </h3>
        {statsLoading ? (
          <div style={{ textAlign: 'center', padding: '20px' }}>로딩 중...</div>
        ) : stats ? (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '12px'
          }}>
            <div style={{
              padding: '12px',
              backgroundColor: '#fff',
              borderRadius: '4px',
              border: '1px solid #e8e8e8'
            }}>
              <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>전체 합계</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold' }}>
                {(stats.total_items_sum ?? 0).toLocaleString('ko-KR')}
              </div>
            </div>
            <div style={{
              padding: '12px',
              backgroundColor: '#fff',
              borderRadius: '4px',
              border: '1px solid #e8e8e8'
            }}>
              <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>전체 성공</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#52c41a' }}>
                {(stats.success_items_sum ?? 0).toLocaleString('ko-KR')}
              </div>
            </div>
            <div style={{
              padding: '12px',
              backgroundColor: '#fff',
              borderRadius: '4px',
              border: '1px solid #e8e8e8'
            }}>
              <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>전체 실패</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#ff4d4f' }}>
                {(stats.fail_items_sum ?? 0).toLocaleString('ko-KR')}
              </div>
            </div>
            <div style={{
              padding: '12px',
              backgroundColor: '#fff',
              borderRadius: '4px',
              border: '1px solid #e8e8e8'
            }}>
              <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>아이템 실패율</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: stats.failure_rate_items > 30 ? '#ff4d4f' : stats.failure_rate_items > 10 ? '#faad14' : '#52c41a' }}>
                {stats.failure_rate_items.toFixed(2)}%
              </div>
            </div>
            <div style={{
              padding: '12px',
              backgroundColor: '#fff',
              borderRadius: '4px',
              border: '1px solid #e8e8e8'
            }}>
              <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>작업 성공 건수</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#52c41a' }}>
                {(stats.success_count ?? 0).toLocaleString('ko-KR')}
              </div>
            </div>
            <div style={{
              padding: '12px',
              backgroundColor: '#fff',
              borderRadius: '4px',
              border: '1px solid #e8e8e8'
            }}>
              <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>작업 실패 건수</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: '#ff4d4f' }}>
                {(stats.fail_count ?? 0).toLocaleString('ko-KR')}
              </div>
            </div>
            <div style={{
              padding: '12px',
              backgroundColor: '#fff',
              borderRadius: '4px',
              border: '1px solid #e8e8e8'
            }}>
              <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>작업 실패율</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold', color: stats.failure_rate > 30 ? '#ff4d4f' : stats.failure_rate > 10 ? '#faad14' : '#52c41a' }}>
                {stats.failure_rate.toFixed(2)}%
              </div>
            </div>
            <div style={{
              padding: '12px',
              backgroundColor: '#fff',
              borderRadius: '4px',
              border: '1px solid #e8e8e8'
            }}>
              <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>평균 소요시간</div>
              <div style={{ fontSize: '18px', fontWeight: 'bold' }}>
                {stats.avg_duration_seconds !== null && stats.avg_duration_seconds !== undefined 
                  ? (() => {
                      const totalSeconds = Math.floor(stats.avg_duration_seconds);
                      const hours = Math.floor(totalSeconds / 3600);
                      const minutes = Math.floor((totalSeconds % 3600) / 60);
                      const secs = totalSeconds % 60;
                      
                      if (hours > 0) {
                        return `${hours}시간 ${minutes}분 ${secs}초`;
                      } else if (minutes > 0) {
                        return `${minutes}분 ${secs}초`;
                      } else {
                        return `${secs}초`;
                      }
                    })()
                  : '-'
                }
              </div>
            </div>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>통계 데이터가 없습니다.</div>
        )}
      </div>
      
      <TableActionBar>
        {/* 스케줄러 ID 필터 */}
        <TableSelect
          value={schedulerIdFilter?.toString() || ''}
          onChange={(value) => {
            const newParams = new URLSearchParams(searchParams);
            if (value) {
              newParams.set('scheduler_id', value);
            } else {
              newParams.delete('scheduler_id');
            }
            setSearchParams(newParams);
            setPage(1);
          }}
          options={schedulers.map((scheduler): TableSelectOption => ({
            value: scheduler.id,
            label: `#${scheduler.id} - ${scheduler.category || scheduler.type || '스케줄러'}${scheduler.job_content ? ` (${scheduler.job_content})` : ''}`
          }))}
          placeholder="전체"
          disabled={schedulersLoading}
        />
        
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
                handleSearch(search);
              }
            }}
            className="table-search-input"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                handleSearch('');
              }}
              className="table-search-clear"
              aria-label="검색어 지우기"
            >
              ×
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSearch(search)}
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
      <TableWrapper ref={tableWrapperRef}>
        <DataTable<CrawlingHistoryJob>
          columns={crawlingColumns}
          dataSource={crawlingJobs}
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
      <ScrollToTopButton onClick={scrollToTop} />
    </PageLayout>
  );
}
