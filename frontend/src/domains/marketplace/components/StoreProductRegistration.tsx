/**
 * 스토어별 상품등록 관리 컴포넌트
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { storeProductRegistrationApi } from '../api/storeProductRegistration';
import type { RegisteredProduct } from '../api/storeProductRegistration';
import { marketplaceSettingApi } from '../api/marketplaceSetting';
import type { MarketplaceSetting } from '../api/marketplaceSetting';
import { productApi } from '../../product/api/product';
import type { Product } from '../../product/api/product';
import { DataTable, TableSelect } from '../../../shared/components/base';
import type { Column, TableSelectOption } from '../../../shared/components/base';
import { PageLayout, PageHeader, TableActionBar, TableWrapper, ScrollToTopButton } from '../../../shared/components/layout';
import { Typography, Tooltip } from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import './StoreProductRegistration.css';

const { Text } = Typography;

const PAGE_SIZE = 30;

export default function StoreProductRegistration() {
  const [registeredProducts, setRegisteredProducts] = useState<RegisteredProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [marketplaceSettingId, setMarketplaceSettingId] = useState<number | undefined>(undefined);
  const [marketplaceSettings, setMarketplaceSettings] = useState<MarketplaceSetting[]>([]);
  const [sortBy, setSortBy] = useState('CreatedAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>('desc');
  const tableWrapperRef = useRef<HTMLDivElement>(null);

  // 마켓플레이스 설정 목록 로드
  useEffect(() => {
    loadMarketplaceSettings();
  }, []);

  // 등록된 상품 목록 로드
  useEffect(() => {
    loadRegisteredProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, marketplaceSettingId, sortBy, sortOrder]);

  const loadMarketplaceSettings = async () => {
    try {
      const response = await marketplaceSettingApi.getSettings();
      setMarketplaceSettings(response.data);
    } catch (err: any) {
      console.error('마켓플레이스 설정 목록 로드 실패:', err);
    }
  };

  const loadRegisteredProducts = async () => {
    try {
      setLoading(true);
      setError(null);

      const params: any = {
        page,
        page_size: PAGE_SIZE,
        sort_by: sortBy,
        sort_order: sortOrder || 'desc',
      };

      if (search) {
        params.search = search;
      }

      if (marketplaceSettingId) {
        params.marketplace_setting_id = marketplaceSettingId;
      }

      const response = await storeProductRegistrationApi.getRegisteredProducts(params);
      setRegisteredProducts(response.data.items);
      setTotalPages(response.data.total_pages);
      setTotalCount(response.data.total_count);
    } catch (err: any) {
      console.error('[StoreProductRegistration] 등록된 상품 로드 에러:', err);
      setError(err.message || '등록된 상품 목록을 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setPage(1);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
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
    });
  };

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('ko-KR').format(price) + '원';
  };

  const formatStatus = (status: string | null | undefined) => {
    if (!status) return '-';
    const statusMap: Record<string, { text: string; color: string }> = {
      pending: { text: '대기중', color: '#faad14' },
      registered: { text: '등록완료', color: '#52c41a' },
      failed: { text: '실패', color: '#ff4d4f' },
      updating: { text: '업데이트중', color: '#1890ff' },
    };
    const statusInfo = statusMap[status] || { text: status, color: '#666' };
    return (
      <span style={{ color: statusInfo.color, fontWeight: 500 }}>
        {statusInfo.text}
      </span>
    );
  };

  const handleSort = (field: string, order: 'asc' | 'desc' | null) => {
    const fieldMap: Record<string, string> = {
      'id': 'Id',
      'product_name': 'ProductName',
      'marketplace_name': 'MarketplaceName',
      'status': 'Status',
      'registered_at': 'RegisteredAt',
      'created_at': 'CreatedAt',
    };

    const apiField = fieldMap[field] || field;
    setSortBy(apiField);
    setSortOrder(order);
  };

  const getSortField = () => {
    const fieldMap: Record<string, string> = {
      'Id': 'id',
      'ProductName': 'product_name',
      'MarketplaceName': 'marketplace_name',
      'Status': 'status',
      'RegisteredAt': 'registered_at',
      'CreatedAt': 'created_at',
    };
    return fieldMap[sortBy] || sortBy;
  };

  const columns: Column<RegisteredProduct>[] = [
    {
      key: 'no',
      title: 'NO',
      width: 80,
      align: 'center',
      fixed: 'left',
      render: (_, __, index) => {
        const rowNumber = (page - 1) * PAGE_SIZE + index + 1;
        return <span>{rowNumber}</span>;
      },
    },
    {
      key: 'marketplace_name',
      title: '스토어',
      dataIndex: 'marketplace_name',
      width: 150,
      align: 'center',
      sortable: true,
      render: (value, record) => (
        <div>
          <div style={{ fontWeight: 500 }}>{value}</div>
          <div style={{ fontSize: '12px', color: '#999' }}>{record.marketplace_type}</div>
        </div>
      ),
    },
    {
      key: 'product_name',
      title: '상품명',
      dataIndex: 'product_name',
      width: 300,
      sortable: true,
      render: (value, record) => (
        <div>
          <div style={{ fontWeight: 500, marginBottom: '4px' }}>{value}</div>
          {record.product_url && (
            <a
              href={record.product_url}
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontSize: '12px', color: '#1890ff' }}
              onClick={(e) => e.stopPropagation()}
            >
              상품 링크
            </a>
          )}
        </div>
      ),
    },
    {
      key: 'price',
      title: '가격',
      dataIndex: 'price',
      width: 120,
      align: 'right',
      render: (value) => (value ? formatPrice(value) : '-'),
    },
    {
      key: 'status',
      title: '상태',
      dataIndex: 'status',
      width: 120,
      align: 'center',
      sortable: true,
      render: (value) => formatStatus(value),
    },
    {
      key: 'marketplace_product_id',
      title: '마켓플레이스 상품ID',
      dataIndex: 'marketplace_product_id',
      width: 180,
      align: 'center',
      render: (value) => value || '-',
    },
    {
      key: 'registered_at',
      title: '등록일시',
      dataIndex: 'registered_at',
      width: 180,
      align: 'center',
      sortable: true,
      render: (value) => formatDate(value),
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
    {
      key: 'error_message',
      title: '에러 메시지',
      dataIndex: 'error_message',
      width: 250,
      align: 'left',
      render: (value) => (
        <div style={{ fontSize: '12px', color: value ? '#ff4d4f' : '#999' }}>
          {value || '-'}
        </div>
      ),
    },
  ];

  // 통계 계산
  const stats = {
    total: totalCount,
    registered: registeredProducts.filter((p) => p.status === 'registered').length,
    pending: registeredProducts.filter((p) => p.status === 'pending').length,
    failed: registeredProducts.filter((p) => p.status === 'failed').length,
  };

  return (
    <PageLayout error={error}>
      <PageHeader />
      <div className="store-product-registration-container">
        {/* 상단 통계 요약 카드 */}
        <div className="summary-section">
          <div className="summary-header">
            <Text strong style={{ fontSize: '16px' }}>등록 현황</Text>
          </div>
          <div className="summary-cards">
            <div className="summary-card">
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>전체 등록</Text>
                <Tooltip title="등록된 모든 상품의 개수입니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value">{stats.total.toLocaleString('ko-KR')}개</div>
            </div>
            <div className="summary-card">
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>등록완료</Text>
                <Tooltip title="마켓플레이스에 성공적으로 등록된 상품의 개수입니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value" style={{ color: '#52c41a' }}>{stats.registered.toLocaleString('ko-KR')}개</div>
            </div>
            <div className="summary-card">
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>대기중</Text>
                <Tooltip title="등록 대기 중인 상품의 개수입니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value" style={{ color: '#faad14' }}>{stats.pending.toLocaleString('ko-KR')}개</div>
            </div>
            <div className="summary-card">
              <div className="card-header">
                <Text type="secondary" style={{ fontSize: '13px' }}>실패</Text>
                <Tooltip title="등록에 실패한 상품의 개수입니다.">
                  <QuestionCircleOutlined style={{ color: '#8c8c8c', fontSize: '14px', cursor: 'help' }} />
                </Tooltip>
              </div>
              <div className="card-value" style={{ color: '#ff4d4f' }}>{stats.failed.toLocaleString('ko-KR')}개</div>
            </div>
          </div>
        </div>

        {/* 상품등록 목록 테이블 */}
        <TableActionBar>
        {/* 좌측 정렬: 스토어 필터 */}
        <div style={{ display: 'flex', gap: '8px', marginRight: 'auto', alignItems: 'center' }}>
          {/* 스토어 필터 */}
          <TableSelect
            value={marketplaceSettingId?.toString() || ''}
            onChange={(value) => {
              setMarketplaceSettingId(value ? parseInt(value, 10) : undefined);
              setPage(1);
            }}
            options={marketplaceSettings.map((setting): TableSelectOption => ({
              value: setting.id,
              label: `${setting.marketplace_name} (${setting.marketplace_type})`
            }))}
            placeholder="전체 스토어"
          />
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
        <TableWrapper ref={tableWrapperRef}>
        <DataTable<RegisteredProduct>
          columns={columns}
          dataSource={registeredProducts}
          rowKey="id"
          loading={loading}
          denseRow={true}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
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
      </div>
    </PageLayout>
  );
}

