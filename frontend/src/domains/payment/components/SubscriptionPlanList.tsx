/**
 * 요금제 관리 컴포넌트
 */
import { useState, useEffect } from 'react';
import { subscriptionPlanApi } from '../api/subscriptionPlan';
import type { SubscriptionPlan } from '../api/subscriptionPlan';
import DataTable from '../../../shared/components/base/DataTable';
import type { Column } from '../../../shared/components/base/DataTable';
import { PageLayout, PageHeader, TableActionBar, TableWrapper } from '../../../shared/components/layout';
import './SubscriptionPlanList.css';

const PAGE_SIZE = 20;

export default function SubscriptionPlanList() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('SortOrder');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>('asc');
  // 주요 기능 확장 상태 관리 (요금제 ID를 키로 사용)
  const [expandedFeatures, setExpandedFeatures] = useState<Set<number>>(new Set());
  
  // 모달 상태
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [formData, setFormData] = useState({
    plan_name: '',
    plan_code: '',
    description: '',
    price: 0,
    billing_cycle: 'monthly',
    max_users: undefined as number | undefined,
    max_products: undefined as number | undefined,
    max_crawling_jobs: undefined as number | undefined,
    max_marketplaces: undefined as number | undefined,
    features: '',
    is_active: true,
    is_featured: false,
    sort_order: 0,
  });

  useEffect(() => {
    loadPlans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, sortBy, sortOrder]);

  const loadPlans = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await subscriptionPlanApi.getPlans({
        page,
        page_size: PAGE_SIZE,
        search: search || undefined,
        sort_by: sortBy,
        sort_order: sortOrder || 'asc',
      });
      
      setPlans(response.data.items);
      setTotalCount(response.data.total_count);
    } catch (err: any) {
      console.error('[SubscriptionPlanList] 요금제 로드 에러:', err);
      setError(err.message || '요금제 목록을 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setPage(1);
    loadPlans();
  };

  const handleSort = (field: string, order: 'asc' | 'desc' | null) => {
    const fieldMap: Record<string, string> = {
      'plan_name': 'PlanName',
      'plan_code': 'PlanCode',
      'price': 'Price',
      'billing_cycle': 'BillingCycle',
      'sort_order': 'SortOrder',
      'created_at': 'CreatedAt',
    };
    
    const apiField = fieldMap[field] || field;
    setSortBy(apiField);
    setSortOrder(order);
  };

  const getSortField = () => {
    const fieldMap: Record<string, string> = {
      'PlanName': 'plan_name',
      'PlanCode': 'plan_code',
      'Price': 'price',
      'BillingCycle': 'billing_cycle',
      'SortOrder': 'sort_order',
      'CreatedAt': 'created_at',
    };
    return fieldMap[sortBy] || sortBy;
  };

  const formatPrice = (price: number) => {
    if (price === 0) return '문의';
    return new Intl.NumberFormat('ko-KR').format(price) + '원';
  };

  const formatBillingCycle = (cycle: string) => {
    const cycleMap: Record<string, string> = {
      'monthly': '월간',
      'yearly': '연간',
      'quarterly': '분기',
      'custom': '맞춤형',
    };
    return cycleMap[cycle] || cycle;
  };

  const formatLimit = (value: number | null | undefined) => {
    if (value === null || value === undefined) return '무제한';
    return value.toLocaleString('ko-KR');
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  };

  const parseFeatures = (featuresJson: string | null | undefined): string[] => {
    if (!featuresJson) return [];
    try {
      return JSON.parse(featuresJson);
    } catch {
      return [];
    }
  };

  /**
   * 주요 기능 확장/축소 토글 함수
   * 다른 기능은 접고 선택한 기능만 토글
   */
  const toggleFeatureExpand = (planId: number) => {
    setExpandedFeatures((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(planId)) {
        // 이미 열려있으면 닫기
        newSet.delete(planId);
      } else {
        // 다른 기능 모두 닫고 선택한 기능만 열기
        newSet.clear();
        newSet.add(planId);
      }
      return newSet;
    });
  };

  /**
   * 주요 기능 컬럼 렌더링 함수
   * 기본적으로는 첫 번째 기능만 표시하고, 확장 시 모든 기능을 보여줌
   */
  const renderFeatures = (featuresJson: string | null | undefined, planId: number) => {
    const features = parseFeatures(featuresJson);
    const isExpanded = expandedFeatures.has(planId);
    
    if (features.length === 0) {
      return <span>-</span>;
    }
    
    return (
      <div style={{ 
        textAlign: 'left', 
        overflow: 'hidden',
        boxSizing: 'border-box',
        minWidth: '200px',
      }}>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between', 
          gap: '8px', 
          width: '100%',
          minWidth: 0,
        }}>
          <span style={{ fontWeight: 400, fontSize: '12px' }}>
            {isExpanded ? features[0] : features[0]}
          </span>
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '4px',
            flexShrink: 0,
          }}>
            {!isExpanded && features.length > 1 && (
              <span style={{ 
                fontWeight: 400,
                color: '#999',
                fontSize: '11px',
                flexShrink: 0,
              }}>
                외 {features.length - 1}개
              </span>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleFeatureExpand(planId);
              }}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                padding: '2px 4px',
                display: 'inline-flex',
                alignItems: 'center',
                color: '#1890ff',
                fontSize: '12px',
                flexShrink: 0,
                marginLeft: '4px',
              }}
              title={isExpanded ? '기능 접기' : '기능 펼치기'}
            >
              {isExpanded ? '▼' : '▶'}
            </button>
          </div>
        </div>
        {isExpanded && (
          <div style={{ 
            margin: '0 16px 16px',
            overflow: 'hidden',
            boxSizing: 'border-box',
          }}>
            {features.map((feature, index) => (
              <div 
                key={index} 
                style={{ 
                  marginBottom: index < features.length - 1 ? '4px' : 0,
                  fontSize: '12px',
                  color: '#666',
                  lineHeight: '1.5',
                }}
              >
                • {feature}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const openCreateModal = () => {
    setEditingPlan(null);
    setFormData({
      plan_name: '',
      plan_code: '',
      description: '',
      price: 0,
      billing_cycle: 'monthly',
      max_users: undefined,
      max_products: undefined,
      max_crawling_jobs: undefined,
      max_marketplaces: undefined,
      features: '',
      is_active: true,
      is_featured: false,
      sort_order: 0,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (plan: SubscriptionPlan) => {
    setEditingPlan(plan);
    setFormData({
      plan_name: plan.plan_name,
      plan_code: plan.plan_code,
      description: plan.description || '',
      price: plan.price,
      billing_cycle: plan.billing_cycle,
      max_users: plan.max_users,
      max_products: plan.max_products,
      max_crawling_jobs: plan.max_crawling_jobs,
      max_marketplaces: plan.max_marketplaces,
      features: plan.features || '',
      is_active: plan.is_active,
      is_featured: plan.is_featured,
      sort_order: plan.sort_order,
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingPlan(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      if (editingPlan) {
        await subscriptionPlanApi.updatePlan(editingPlan.id, formData);
      } else {
        await subscriptionPlanApi.createPlan(formData);
      }
      closeModal();
      loadPlans();
    } catch (err: any) {
      alert(err.response?.data?.detail || '저장 중 오류가 발생했습니다.');
    }
  };

  const handleDelete = async (planId: number) => {
    if (!confirm('정말 삭제하시겠습니까?')) return;
    
    try {
      await subscriptionPlanApi.deletePlan(planId);
      loadPlans();
    } catch (err: any) {
      alert(err.response?.data?.detail || '삭제 중 오류가 발생했습니다.');
    }
  };

  const columns: Column<SubscriptionPlan>[] = [
    {
      key: 'no',
      title: 'NO',
      width: 80,
      align: 'center',
      render: (_, __, index) => {
        const rowNumber = (page - 1) * PAGE_SIZE + index + 1;
        return <span>{rowNumber}</span>;
      },
    },
    {
      key: 'plan_name',
      title: '요금제명',
      dataIndex: 'plan_name',
      width: 150,
      align: 'center',
      sortable: true,
    },
    {
      key: 'plan_code',
      title: '코드',
      dataIndex: 'plan_code',
      width: 120,
      align: 'center',
      sortable: true,
    },
    {
      key: 'price',
      title: '가격',
      dataIndex: 'price',
      width: 120,
      align: 'center',
      sortable: true,
      render: (value) => formatPrice(value),
    },
    {
      key: 'billing_cycle',
      title: '결제주기',
      dataIndex: 'billing_cycle',
      width: 100,
      align: 'center',
      sortable: true,
      render: (value) => formatBillingCycle(value),
    },
    {
      key: 'max_users',
      title: '최대 사용자',
      dataIndex: 'max_users',
      width: 100,
      align: 'center',
      render: (value) => formatLimit(value),
    },
    {
      key: 'max_products',
      title: '최대 상품',
      dataIndex: 'max_products',
      width: 100,
      align: 'center',
      render: (value) => formatLimit(value),
    },
    {
      key: 'features',
      title: '주요 기능',
      dataIndex: 'features',
      width: 250,
      align: 'center',
      render: (value, record) => renderFeatures(value, record.id),
    },
    {
      key: 'is_active',
      title: '상태',
      dataIndex: 'is_active',
      width: 80,
      align: 'center',
      render: (value) => (
        <span style={{
          padding: '4px 8px',
          borderRadius: '4px',
          fontSize: '12px',
          backgroundColor: value ? '#f6ffed' : '#fff1f0',
          color: value ? '#52c41a' : '#ff4d4f',
          border: `1px solid ${value ? '#b7eb8f' : '#ffccc7'}`,
        }}>
          {value ? '활성' : '비활성'}
        </span>
      ),
    },
    {
      key: 'sort_order',
      title: '정렬순서',
      dataIndex: 'sort_order',
      width: 80,
      align: 'center',
      sortable: true,
    },
    {
      key: 'created_at',
      title: '생성일',
      dataIndex: 'created_at',
      width: 120,
      align: 'center',
      sortable: true,
      render: (value) => formatDate(value),
    },
    {
      key: 'actions',
      title: '관리',
      width: 120,
      align: 'center',
      render: (_, record) => (
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
          <button
            onClick={() => openEditModal(record)}
            style={{
              padding: '4px 12px',
              backgroundColor: '#1890ff',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            수정
          </button>
          <button
            onClick={() => handleDelete(record.id)}
            style={{
              padding: '4px 12px',
              backgroundColor: '#ff4d4f',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            삭제
          </button>
        </div>
      ),
    },
  ];

  return (
    <PageLayout error={error}>
      <PageHeader />
      
      <TableActionBar>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            onClick={openCreateModal}
            style={{
              padding: '8px 16px',
              backgroundColor: '#52c41a',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: '500',
              height: '40px',
            }}
          >
            + 요금제 추가
          </button>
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
      <TableWrapper>
        <DataTable<SubscriptionPlan>
          columns={columns}
          dataSource={plans}
          rowKey="id"
          loading={loading}
          stickyHeader={true}
          sort={{
            field: getSortField(),
            order: sortOrder,
            onChange: handleSort,
          }}
        />
      </TableWrapper>

      {/* 페이지네이션 */}
      {totalCount > PAGE_SIZE && (
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '8px',
          padding: '20px 0',
        }}>
          <button
            onClick={() => setPage(Math.max(1, page - 1))}
            disabled={page === 1}
            style={{
              padding: '8px 16px',
              border: '1px solid #d9d9d9',
              borderRadius: '4px',
              backgroundColor: page === 1 ? '#f5f5f5' : '#fff',
              cursor: page === 1 ? 'not-allowed' : 'pointer',
            }}
          >
            이전
          </button>
          <span>
            {page} / {Math.ceil(totalCount / PAGE_SIZE)}
          </span>
          <button
            onClick={() => setPage(Math.min(Math.ceil(totalCount / PAGE_SIZE), page + 1))}
            disabled={page >= Math.ceil(totalCount / PAGE_SIZE)}
            style={{
              padding: '8px 16px',
              border: '1px solid #d9d9d9',
              borderRadius: '4px',
              backgroundColor: page >= Math.ceil(totalCount / PAGE_SIZE) ? '#f5f5f5' : '#fff',
              cursor: page >= Math.ceil(totalCount / PAGE_SIZE) ? 'not-allowed' : 'pointer',
            }}
          >
            다음
          </button>
        </div>
      )}

      {/* 모달 */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>{editingPlan ? '요금제 수정' : '요금제 추가'}</h2>
            <form onSubmit={handleSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label>요금제명 *</label>
                  <input
                    type="text"
                    value={formData.plan_name}
                    onChange={(e) => setFormData({ ...formData, plan_name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>코드 *</label>
                  <input
                    type="text"
                    value={formData.plan_code}
                    onChange={(e) => setFormData({ ...formData, plan_code: e.target.value })}
                    required
                    disabled={!!editingPlan}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>설명</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={3}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>가격 *</label>
                  <input
                    type="number"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                    required
                    min="0"
                  />
                </div>
                <div className="form-group">
                  <label>결제주기 *</label>
                  <select
                    value={formData.billing_cycle}
                    onChange={(e) => setFormData({ ...formData, billing_cycle: e.target.value })}
                  >
                    <option value="monthly">월간</option>
                    <option value="yearly">연간</option>
                    <option value="quarterly">분기</option>
                    <option value="custom">맞춤형</option>
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>최대 사용자 (빈값: 무제한)</label>
                  <input
                    type="number"
                    value={formData.max_users || ''}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      max_users: e.target.value ? Number(e.target.value) : undefined 
                    })}
                    min="0"
                  />
                </div>
                <div className="form-group">
                  <label>최대 상품 (빈값: 무제한)</label>
                  <input
                    type="number"
                    value={formData.max_products || ''}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      max_products: e.target.value ? Number(e.target.value) : undefined 
                    })}
                    min="0"
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>최대 크롤링 (빈값: 무제한)</label>
                  <input
                    type="number"
                    value={formData.max_crawling_jobs || ''}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      max_crawling_jobs: e.target.value ? Number(e.target.value) : undefined 
                    })}
                    min="0"
                  />
                </div>
                <div className="form-group">
                  <label>최대 마켓플레이스 (빈값: 무제한)</label>
                  <input
                    type="number"
                    value={formData.max_marketplaces || ''}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      max_marketplaces: e.target.value ? Number(e.target.value) : undefined 
                    })}
                    min="0"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>기능 목록 (JSON 배열)</label>
                <textarea
                  value={formData.features}
                  onChange={(e) => setFormData({ ...formData, features: e.target.value })}
                  rows={5}
                  placeholder='["기능1", "기능2", "기능3"]'
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>정렬순서</label>
                  <input
                    type="number"
                    value={formData.sort_order}
                    onChange={(e) => setFormData({ ...formData, sort_order: Number(e.target.value) })}
                    min="0"
                  />
                </div>
                <div className="form-group" style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                  <label style={{ marginBottom: 0 }}>
                    <input
                      type="checkbox"
                      checked={formData.is_active}
                      onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    />
                    {' '}활성화
                  </label>
                  <label style={{ marginBottom: 0 }}>
                    <input
                      type="checkbox"
                      checked={formData.is_featured}
                      onChange={(e) => setFormData({ ...formData, is_featured: e.target.checked })}
                    />
                    {' '}추천 요금제
                  </label>
                </div>
              </div>

              <div className="form-actions">
                <button type="button" onClick={closeModal} className="btn-cancel">
                  취소
                </button>
                <button type="submit" className="btn-submit">
                  {editingPlan ? '수정' : '추가'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageLayout>
  );
}

