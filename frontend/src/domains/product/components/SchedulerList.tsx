/**
 * 스케줄러 목록 컴포넌트
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { schedulerApi } from '../api/scheduler';
import type { Scheduler } from '../api/scheduler';
import DataTable from '../../../shared/components/base/DataTable';
import type { Column } from '../../../shared/components/base/DataTable';
import SchedulerAddModal from './SchedulerAddModal';
import {
  SearchTablePageLayout,
  TableActionBar,
  TableSearch,
  ScrollToTopButton,
} from '../../../shared/components/layout';
import './SchedulerList.css';

export default function SchedulerList() {
  const navigate = useNavigate();
  const [schedulers, setSchedulers] = useState<Scheduler[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('Id');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>('desc');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingSchedulerId, setEditingSchedulerId] = useState<number | undefined>(undefined);
  const [executingIds, setExecutingIds] = useState<Set<number>>(new Set());
  const [updatingStatusIds, setUpdatingStatusIds] = useState<Set<number>>(new Set());
  const [completionPopup, setCompletionPopup] = useState<{ title: string; message: string } | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tableWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadSchedulers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, sortBy, sortOrder]);

  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      if (pollTimeoutRef.current) {
        clearTimeout(pollTimeoutRef.current);
        pollTimeoutRef.current = null;
      }
    };
  }, []);

  // 최상단으로 스크롤
  const scrollToTop = useCallback(() => {
    if (tableWrapperRef.current) {
      tableWrapperRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const loadSchedulers = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await schedulerApi.getSchedulers({
        page,
        page_size: 50,
        search: search || undefined,
        sort_by: sortBy, // 이미 'Id', 'Type' 등의 백엔드 형식으로 저장됨
        sort_order: sortOrder || 'desc',
      });
      setSchedulers(response.data.items);
      setTotalPages(response.data.total_pages);
      setTotalCount(response.data.total_count);
    } catch (err: any) {
      setError(err.message || '스케줄러 목록을 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (value: string) => {
    setPage(1);
    // useEffect가 search 변경을 감지하므로 loadSchedulers는 자동 호출됨
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleString('ko-KR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  const handleSort = (field: string, order: 'asc' | 'desc' | null) => {
    // 컬럼 dataIndex와 API sort_by 필드 매핑
    const fieldMap: Record<string, string> = {
      'id': 'Id',
      'type': 'Type',
      'site': 'Site',
      'category': 'Category',
      'job_content': 'JobContent',
      'job_quantity': 'JobQuantity',
      'job_cycle': 'JobCycle',
      'status': 'Status',
      'last_executed_at': 'LastExecutedAt',
    };
    
    const apiField = fieldMap[field] || field;
    setSortBy(apiField);
    setSortOrder(order);
  };
  
  // API sort_by를 컬럼 dataIndex로 매핑
  const getSortField = () => {
    const fieldMap: Record<string, string> = {
      'Id': 'id',
      'Type': 'type',
      'Site': 'site',
      'Category': 'category',
      'JobContent': 'job_content',
      'JobQuantity': 'job_quantity',
      'JobCycle': 'job_cycle',
      'Status': 'status',
      'LastExecutedAt': 'last_executed_at',
    };
    return fieldMap[sortBy] || sortBy;
  };

  // 작업구분 표시 형식 변환
  const formatType = (type: string) => {
    const typeMap: Record<string, string> = {
      'crawling': '크롤링',
      'sync': '동기화',
      'auto_register': '상품자동등록',
      '상품자동등록': '상품자동등록',
    };
    return typeMap[type] || type;
  };

  // 사이트 표시 형식 변환
  const formatSite = (site: string | undefined) => {
    if (!site) return '-';
    const siteMap: Record<string, string> = {
      'domaekkuk': '도매꾹',
    };
    return siteMap[site] || site;
  };

  const handleAddJob = () => {
    setIsAddModalOpen(true);
  };

  const handleAddSuccess = () => {
    loadSchedulers(); // 목록 새로고침
  };

  const handleEdit = (schedulerId: number) => {
    setEditingSchedulerId(schedulerId);
  };

  const handleEditClose = () => {
    setEditingSchedulerId(undefined);
  };

  const handleEditSuccess = () => {
    loadSchedulers(); // 목록 새로고침
    setEditingSchedulerId(undefined);
  };

  const handleExecute = async (schedulerId: number) => {
    if (executingIds.has(schedulerId)) return;

    const requestTime = Date.now() - 2000;

    try {
      setExecutingIds(prev => new Set(prev).add(schedulerId));
      await schedulerApi.executeScheduler(schedulerId);
      loadSchedulers();

      const POLL_MS = 5000;
      const MAX_POLL_MS = 15 * 60 * 1000;
      const startedAt = Date.now();

      pollIntervalRef.current = window.setInterval(async () => {
        if (Date.now() - startedAt > MAX_POLL_MS) {
          if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
          return;
        }
        try {
          const res = await schedulerApi.getScheduler(schedulerId);
          const lastExec = res.data?.last_executed_at
            ? new Date(res.data.last_executed_at).getTime()
            : 0;
          if (lastExec >= requestTime && pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
            if (pollTimeoutRef.current) {
              clearTimeout(pollTimeoutRef.current);
              pollTimeoutRef.current = null;
            }
            setExecutingIds(prev => {
              const next = new Set(prev);
              next.delete(schedulerId);
              return next;
            });
            loadSchedulers();
            setCompletionPopup({
              title: '스케줄 실행 완료',
              message: '스케줄 실행이 완료되었습니다.',
            });
          }
        } catch {
          // 폴링 중 오류는 무시
        }
      }, POLL_MS);

      const timeoutId = window.setTimeout(() => {
        if (pollIntervalRef.current) {
          clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }
        setExecutingIds(prev => {
          const next = new Set(prev);
          next.delete(schedulerId);
          return next;
        });
      }, MAX_POLL_MS);
      pollTimeoutRef.current = timeoutId;
    } catch (err: any) {
      const errorMessage = err.response?.data?.detail || err.message || '작업 실행에 실패했습니다.';
      alert(`작업 실행 실패: ${errorMessage}`);
      setExecutingIds(prev => {
        const next = new Set(prev);
        next.delete(schedulerId);
        return next;
      });
    }
  };

  const handleDelete = async (schedulerId: number) => {
    if (!confirm('정말로 이 스케줄러를 삭제하시겠습니까?')) {
      return;
    }

    try {
      await schedulerApi.deleteScheduler(schedulerId);
      alert('스케줄러가 삭제되었습니다.');
      loadSchedulers(); // 목록 새로고침
    } catch (err: any) {
      const errorMessage = err.response?.data?.detail || err.message || '스케줄러 삭제에 실패했습니다.';
      alert(`삭제 실패: ${errorMessage}`);
    }
  };

  const handleStatusChange = async (schedulerId: number, newStatus: string) => {
    // 이미 업데이트 중이면 무시
    if (updatingStatusIds.has(schedulerId)) {
      return;
    }

    try {
      setUpdatingStatusIds(prev => new Set(prev).add(schedulerId));
      await schedulerApi.updateScheduler(schedulerId, { status: newStatus });
      loadSchedulers(); // 목록 새로고침
    } catch (err: any) {
      const errorMessage = err.response?.data?.detail || err.message || '상태 변경에 실패했습니다.';
      alert(`상태 변경 실패: ${errorMessage}`);
    } finally {
      setUpdatingStatusIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(schedulerId);
        return newSet;
      });
    }
  };

  const columns: Column<Scheduler>[] = [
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
      key: 'type',
      title: '작업구분',
      dataIndex: 'type',
      width: 120,
      align: 'center',
      sortable: true,
      render: (value) => formatType(value) || '-',
    },
    {
      key: 'site',
      title: '사이트',
      dataIndex: 'site',
      width: 120,
      align: 'center',
      sortable: true,
      render: (value) => formatSite(value),
    },
    {
      key: 'category',
      title: '상품카테고리',
      dataIndex: 'category',
      width: 150,
      align: 'center',
      sortable: true,
      render: (value) => value || '-',
    },
    {
      key: 'job_content',
      title: '작업내용',
      dataIndex: 'job_content',
      width: 200,
      align: 'center',
      sortable: true,
      render: (value) => value || '-',
    },
    {
      key: 'job_quantity',
      title: '작업수량',
      dataIndex: 'job_quantity',
      width: 120,
      align: 'center',
      sortable: true,
      render: (value) => {
        return value ? value.toLocaleString('ko-KR') : '-';
      },
    },
    {
      key: 'job_cycle',
      title: '작업주기',
      dataIndex: 'job_cycle',
      width: 150,
      align: 'center',
      sortable: true,
      render: (value) => value || '-',
    },
    {
      key: 'last_executed_at',
      title: '최근실행',
      dataIndex: 'last_executed_at',
      width: 180,
      align: 'center',
      sortable: true,
      render: (value) => formatDate(value),
    },
    {
      key: 'next_run_at',
      title: '다음실행',
      dataIndex: 'next_run_at',
      width: 180,
      align: 'center',
      render: (value) => formatDate(value),
    },
    {
      key: 'status',
      title: '상태',
      dataIndex: 'status',
      width: 100,
      align: 'center',
      sortable: true,
      render: (value, record) => {
        const isUpdating = updatingStatusIds.has(record.id);
        const currentStatus = value || 'Active';
        const isActive = currentStatus === 'Active';
        return (
          <label className="status-toggle-wrapper">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => {
                e.stopPropagation();
                const newStatus = e.target.checked ? 'Active' : 'Inactive';
                handleStatusChange(record.id, newStatus);
              }}
              disabled={isUpdating}
              className="status-toggle-input"
            />
            <span className={`status-toggle-slider ${isActive ? 'active' : ''} ${isUpdating ? 'updating' : ''}`}>
            </span>
          </label>
        );
      },
    },
    {
      key: 'execute',
      title: '실행',
      width: 100,
      align: 'center',
      render: (_, record) => {
        const isExecuting = executingIds.has(record.id);
        return (
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleExecute(record.id);
            }}
            className="execute-button"
            disabled={isExecuting}
            title={isExecuting ? '실행 중' : '실행'}
            style={{
              opacity: isExecuting ? 0.8 : 1,
              cursor: isExecuting ? 'wait' : 'pointer',
            }}
          >
            {isExecuting ? (
              <svg className="execute-button-spinner" width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="24 12" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M4 3L13 8L4 13V3Z" fill="currentColor"/>
              </svg>
            )}
          </button>
        );
      },
    },
    {
      key: 'edit',
      title: '편집',
      width: 100,
      align: 'center',
      render: (_, record) => {
        return (
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleEdit(record.id);
            }}
            className="edit-button"
            title="편집"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M11.3333 2.00001C11.5084 1.8249 11.7163 1.68603 11.9447 1.5913C12.1731 1.49657 12.4173 1.44775 12.6667 1.44775C12.916 1.44775 13.1602 1.49657 13.3886 1.5913C13.617 1.68603 13.8249 1.8249 14 2.00001C14.1751 2.17512 14.314 2.38301 14.4087 2.61142C14.5034 2.83984 14.5522 3.08401 14.5522 3.33334C14.5522 3.58268 14.5034 3.82685 14.4087 4.05526C14.314 4.28368 14.1751 4.49157 14 4.66668L5.00001 13.6667L1.33334 14.6667L2.33334 11L11.3333 2.00001Z" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        );
      },
    },
    {
      key: 'delete',
      title: '삭제',
      width: 100,
      align: 'center',
      render: (_, record) => {
        return (
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(record.id);
            }}
            className="delete-button"
            title="삭제"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M2 4H14M12.5 4V13.5C12.5 14.0523 12.0523 14.5 11.5 14.5H4.5C3.94772 14.5 3.5 14.0523 3.5 13.5V4M5.5 4V2.5C5.5 1.94772 5.94772 1.5 6.5 1.5H9.5C10.0523 1.5 10.5 1.94772 10.5 2.5V4M6.5 7.5V11.5M9.5 7.5V11.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        );
      },
    },
    {
      key: 'log',
      title: '로그',
      width: 100,
      align: 'center',
      render: (_, record) => {
        return (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', width: '100%' }}>
            <button
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/admin/crawling/history?scheduler_id=${record.id}`);
              }}
              className="log-button"
              title="로그 보기"
              style={{
                cursor: 'pointer',
                background: 'none',
                border: 'none',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M2 3H14M2 8H14M2 13H10" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <SearchTablePageLayout
      error={error}
      tableWrapperRef={tableWrapperRef}
      tableActionBar={
        <TableActionBar>
          <TableSearch
            value={search}
            onChange={setSearch}
            onSearch={handleSearch}
            placeholder="검색어 입력"
          />
          <button onClick={handleAddJob} className="scheduler-add-button">
            작업추가
          </button>
        </TableActionBar>
      }
      extraContent={
        <>
          <SchedulerAddModal
            isOpen={isAddModalOpen}
            onClose={() => setIsAddModalOpen(false)}
            onSuccess={handleAddSuccess}
          />
          <SchedulerAddModal
            isOpen={!!editingSchedulerId}
            onClose={handleEditClose}
            onSuccess={handleEditSuccess}
            schedulerId={editingSchedulerId}
          />
          {completionPopup && (
            <div className="scheduler-completion-overlay" onClick={() => setCompletionPopup(null)}>
              <div className="scheduler-completion-popup" onClick={(e) => e.stopPropagation()}>
                <h3 className="scheduler-completion-title">{completionPopup.title}</h3>
                <p className="scheduler-completion-message">{completionPopup.message}</p>
                <button type="button" className="scheduler-completion-close" onClick={() => setCompletionPopup(null)}>
                  확인
                </button>
              </div>
            </div>
          )}
          <ScrollToTopButton onClick={scrollToTop} />
        </>
      }
    >
      <DataTable<Scheduler>
        columns={columns}
        dataSource={schedulers}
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
    </SearchTablePageLayout>
  );
}

