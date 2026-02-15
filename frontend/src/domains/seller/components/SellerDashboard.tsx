/**
 * 판매자 정보 및 판매현황 대시보드 컴포넌트
 * SaaS 드롭시핑 자동화 서비스 대시보드
 */
import { useState, useEffect } from 'react';
import { sellerApi, type SellerDashboardData } from '../api/seller';
import { PageLayout, PageHeader } from '../../../shared/components/layout';
import './SellerDashboard.css';

export default function SellerDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dashboardData, setDashboardData] = useState<SellerDashboardData | null>(null);
  const [selectedMarketplaceId, setSelectedMarketplaceId] = useState<number | undefined>(undefined);

  useEffect(() => {
    loadDashboardData();
  }, [selectedMarketplaceId]);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await sellerApi.getDashboard(selectedMarketplaceId);
      setDashboardData(response.data);
      
      // 선택된 마켓플레이스가 없으면 첫 번째 마켓플레이스 선택
      if (!selectedMarketplaceId && response.data.available_marketplaces.length > 0) {
        const firstMarketplaceId = response.data.available_marketplaces[0].id;
        setSelectedMarketplaceId(firstMarketplaceId);
        // 첫 번째 마켓플레이스로 다시 로드
        const reloadResponse = await sellerApi.getDashboard(firstMarketplaceId);
        setDashboardData(reloadResponse.data);
      }
    } catch (err: any) {
      console.error('대시보드 데이터 로드 실패:', err);
      setError(err.response?.data?.detail || '대시보드 데이터를 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('ko-KR', {
      style: 'currency',
      currency: 'KRW',
    }).format(amount);
  };

  const formatNumber = (num: number): string => {
    return new Intl.NumberFormat('ko-KR').format(num);
  };

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'normal':
      case 'connected':
        return '#52c41a';
      case 'partial_error':
      case 'warning':
        return '#faad14';
      case 'stopped':
      case 'disconnected':
      case 'error':
        return '#ff4d4f';
      default:
        return '#8c8c8c';
    }
  };

  const getStatusText = (status: string): string => {
    switch (status) {
      case 'normal':
        return '정상';
      case 'partial_error':
        return '일부 오류';
      case 'stopped':
        return '중단됨';
      case 'connected':
        return '연결됨';
      case 'disconnected':
        return '연결 안 됨';
      case 'error':
        return '오류';
      default:
        return status;
    }
  };

  if (loading) {
    return (
      <PageLayout header={<PageHeader />}>
        <div className="seller-dashboard-loading">
          <div className="loading-spinner"></div>
          <p>데이터를 불러오는 중...</p>
        </div>
      </PageLayout>
    );
  }

  if (error) {
    return (
      <PageLayout error={error} header={<PageHeader />} />
    );
  }

  if (!dashboardData) {
    return (
      <PageLayout header={<PageHeader />}>
        <div className="seller-dashboard-empty">
          <p>활성화된 마켓플레이스가 없습니다.</p>
        </div>
      </PageLayout>
    );
  }

  const { kpi_summary, product_management_status, automation_features, billing_details, 
          order_summary, recent_automation_logs, alerts, integration_statuses, 
          available_marketplaces, product_count_trend, monthly_cost_trend } = dashboardData;

  // 안전한 기본값 설정
  const safeKpiSummary = kpi_summary || {
    current_plan: { plan_name: 'Starter', max_products: 200, base_price: 50000, price_per_product: 500 },
    managed_products_count: 0,
    max_products: 200,
    estimated_monthly_fee: 0,
    automation_status: { status: 'normal', message: '데이터 로딩 중', error_count: 0 }
  };

  const safeProductManagement = product_management_status || {
    total_managed_products: 0,
    active_products: 0,
    inactive_products: 0,
    today_added_products: 0,
    scheduled_removal_products: 0
  };

  const safeAutomationFeatures = automation_features || {
    price_automation_count: 0,
    inventory_automation_count: 0,
    order_automation_count: 0
  };

  const safeBillingDetails = billing_details || {
    base_fee: 0,
    additional_products_fee: 0,
    overage_fee: 0,
    discount_amount: 0,
    promotion_discount: 0,
    monthly_total: 0,
    next_billing_date: new Date().toISOString()
  };

  const safeOrderSummary = order_summary || {
    today_orders: 0,
    monthly_orders: 0,
    auto_processed_orders_ratio: 0,
    total_revenue: 0,
    estimated_time_saved: 0
  };

  const safeIntegrationStatuses = integration_statuses || [];
  const safeProductCountTrend = product_count_trend || [];
  const safeMonthlyCostTrend = monthly_cost_trend || [];
  const safeRecentLogs = recent_automation_logs || [];
  const safeAlerts = alerts || [];
  const safeAvailableMarketplaces = available_marketplaces || [];

  const usagePercentage = safeKpiSummary.max_products > 0 
    ? (safeKpiSummary.managed_products_count / safeKpiSummary.max_products) * 100 
    : 0;
  const isOverLimit = safeKpiSummary.managed_products_count > safeKpiSummary.max_products;

  return (
    <PageLayout
      header={
        <PageHeader
          rightContent={
            safeAvailableMarketplaces.length > 0 && (
              <select
                className="marketplace-selector"
                value={selectedMarketplaceId || ''}
                onChange={(e) => setSelectedMarketplaceId(Number(e.target.value))}
              >
                {safeAvailableMarketplaces.map((mp) => (
                  <option key={mp.id} value={mp.id}>
                    {mp.name}
                  </option>
                ))}
              </select>
            )
          }
        />
      }
    >
      <div className="seller-dashboard">
        {/* 1. 핵심 요약 영역 (KPI) */}
        <div className="kpi-section">
          <div className="kpi-card plan-card">
            <div className="kpi-label">현재 요금제</div>
            <div className="kpi-value plan-name">{safeKpiSummary.current_plan.plan_name}</div>
            <div className="kpi-sub">최대 {formatNumber(safeKpiSummary.max_products)}개</div>
          </div>

          <div className="kpi-card products-card">
            <div className="kpi-label">자동 관리 중인 상품 수</div>
            <div className="kpi-value">
              <span className={isOverLimit ? 'over-limit' : ''}>
                {formatNumber(safeKpiSummary.managed_products_count)}
              </span>
              <span className="kpi-divider">/</span>
              <span>{formatNumber(safeKpiSummary.max_products)}개</span>
            </div>
            <div className="usage-bar">
              <div 
                className={`usage-fill ${isOverLimit ? 'over-limit' : ''}`}
                style={{ width: `${Math.min(usagePercentage, 100)}%` }}
              />
            </div>
            {isOverLimit && (
              <div className="over-limit-warning">
                ⚠️ 한도 초과: 추가 요금이 발생합니다
              </div>
            )}
          </div>

          <div className="kpi-card fee-card">
            <div className="kpi-label">이번 달 예상 요금</div>
            <div className="kpi-value fee-amount">{formatCurrency(safeKpiSummary.estimated_monthly_fee)}</div>
            <div className="kpi-sub">
              기본 {formatCurrency(safeKpiSummary.current_plan.base_price)} + 
              추가 {formatCurrency(Math.max(0, (safeKpiSummary.managed_products_count - safeKpiSummary.current_plan.max_products) * safeKpiSummary.current_plan.price_per_product))}
            </div>
          </div>

          <div className="kpi-card status-card">
            <div className="kpi-label">자동화 상태</div>
            <div className="kpi-value">
              <span 
                className="status-badge"
                style={{ backgroundColor: getStatusColor(safeKpiSummary.automation_status.status) + '20', color: getStatusColor(safeKpiSummary.automation_status.status) }}
              >
                {getStatusText(safeKpiSummary.automation_status.status)}
              </span>
            </div>
            <div className="kpi-sub">{safeKpiSummary.automation_status.message}</div>
            {safeKpiSummary.automation_status.error_count > 0 && (
              <div className="error-count">오류 {safeKpiSummary.automation_status.error_count}건</div>
            )}
          </div>
        </div>

        {/* 2. 자동 관리 대상 현황 & 3. 비용 & 과금 상세 */}
        <div className="dashboard-row-2col">
          <div className="dashboard-section">
            <div className="section-header">
              <h3 className="section-title">자동 관리 대상 현황</h3>
            </div>
            <div className="product-status-grid">
              <div className="status-stat">
                <div className="stat-label">총 관리 상품 수</div>
                <div className="stat-value">{formatNumber(safeProductManagement.total_managed_products)}</div>
              </div>
              <div className="status-stat">
                <div className="stat-label">활성 상품</div>
                <div className="stat-value active">{formatNumber(safeProductManagement.active_products)}</div>
              </div>
              <div className="status-stat">
                <div className="stat-label">비활성 상품</div>
                <div className="stat-value inactive">{formatNumber(safeProductManagement.inactive_products)}</div>
              </div>
              <div className="status-stat">
                <div className="stat-label">오늘 추가</div>
                <div className="stat-value">{formatNumber(safeProductManagement.today_added_products)}</div>
              </div>
            </div>
            <div className="automation-features">
              <h4 className="subsection-title">자동화 적용 상태</h4>
              <div className="feature-list">
                <div className="feature-item">
                  <span className="feature-label">가격 자동화</span>
                  <span className="feature-count">{formatNumber(safeAutomationFeatures.price_automation_count)}개</span>
                </div>
                <div className="feature-item">
                  <span className="feature-label">재고 자동화</span>
                  <span className="feature-count">{formatNumber(safeAutomationFeatures.inventory_automation_count)}개</span>
                </div>
                <div className="feature-item">
                  <span className="feature-label">주문 자동화</span>
                  <span className="feature-count">{formatNumber(safeAutomationFeatures.order_automation_count)}개</span>
                </div>
              </div>
            </div>
          </div>

          <div className="dashboard-section">
            <div className="section-header">
              <h3 className="section-title">비용 & 과금 상세</h3>
            </div>
            <div className="billing-breakdown">
              <div className="billing-item">
                <span className="billing-label">기본 요금</span>
                <span className="billing-value">{formatCurrency(safeBillingDetails.base_fee)}</span>
              </div>
              <div className="billing-item">
                <span className="billing-label">추가 상품 비용</span>
                <span className="billing-value">{formatCurrency(safeBillingDetails.additional_products_fee)}</span>
              </div>
              <div className="billing-item">
                <span className="billing-label">초과 사용량</span>
                <span className="billing-value">{formatCurrency(safeBillingDetails.overage_fee)}</span>
              </div>
              {safeBillingDetails.discount_amount > 0 && (
                <div className="billing-item discount">
                  <span className="billing-label">할인</span>
                  <span className="billing-value">-{formatCurrency(safeBillingDetails.discount_amount)}</span>
                </div>
              )}
              <div className="billing-total">
                <span className="billing-label">이번 달 누적 비용</span>
                <span className="billing-value total">{formatCurrency(safeBillingDetails.monthly_total)}</span>
              </div>
              <div className="billing-next">
                <span className="billing-label">다음 결제일</span>
                <span className="billing-value">{new Date(safeBillingDetails.next_billing_date).toLocaleDateString('ko-KR')}</span>
              </div>
            </div>
            <div className="cost-trend-chart">
              <h4 className="subsection-title">월별 비용 추이</h4>
              <div className="chart-bars-horizontal">
                {safeMonthlyCostTrend.slice(-6).map((item, index) => {
                  const maxCost = safeMonthlyCostTrend.length > 0 ? Math.max(...safeMonthlyCostTrend.map(t => t.cost)) : 0;
                  const height = maxCost > 0 ? (item.cost / maxCost) * 100 : 0;
                  return (
                    <div key={index} className="chart-bar-item">
                      <div className="chart-bar-h" style={{ height: `${height}%` }} />
                      <div className="chart-label">{item.month.split('-')[1]}월</div>
                      <div className="chart-value">{formatCurrency(item.cost)}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* 4. 주문 & 매출 요약 */}
        <div className="dashboard-section">
          <div className="section-header">
            <h3 className="section-title">주문 & 매출 요약</h3>
          </div>
          <div className="order-summary-grid">
            <div className="order-stat">
              <div className="order-label">오늘 주문 수</div>
              <div className="order-value">{formatNumber(safeOrderSummary.today_orders)}</div>
            </div>
            <div className="order-stat">
              <div className="order-label">이번 달 주문 수</div>
              <div className="order-value">{formatNumber(safeOrderSummary.monthly_orders)}</div>
            </div>
            <div className="order-stat">
              <div className="order-label">자동 처리된 주문 비율</div>
              <div className="order-value">{safeOrderSummary.auto_processed_orders_ratio.toFixed(1)}%</div>
            </div>
            <div className="order-stat">
              <div className="order-label">매출 합계</div>
              <div className="order-value revenue">{formatCurrency(safeOrderSummary.total_revenue)}</div>
            </div>
            <div className="order-stat">
              <div className="order-label">자동화로 절감된 시간</div>
              <div className="order-value">{formatNumber(safeOrderSummary.estimated_time_saved)}시간</div>
            </div>
          </div>
        </div>

        {/* 5. 자동화 로그 & 알림 & 6. 연동 채널 상태 */}
        <div className="dashboard-row-2col">
          <div className="dashboard-section">
            <div className="section-header">
              <h3 className="section-title">자동화 로그 & 알림</h3>
            </div>
            {safeAlerts.length > 0 && (
              <div className="alerts-section">
                {safeAlerts.slice(0, 3).map((alert) => (
                  <div key={alert.id} className={`alert-item ${alert.level}`}>
                    <span className="alert-icon">
                      {alert.level === 'error' ? '⚠️' : alert.level === 'warning' ? '⚡' : 'ℹ️'}
                    </span>
                    <span className="alert-message">{alert.message}</span>
                    <span className="alert-time">{new Date(alert.timestamp).toLocaleTimeString('ko-KR')}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="automation-logs">
              {safeRecentLogs.length > 0 ? (
                <div className="log-list">
                  {safeRecentLogs.slice(0, 5).map((log) => (
                    <div key={log.id} className={`log-item ${log.status}`}>
                      <span className="log-type">{log.type}</span>
                      <span className="log-message">{log.message}</span>
                      <span className="log-time">{new Date(log.timestamp).toLocaleTimeString('ko-KR')}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-logs">최근 자동화 로그가 없습니다.</div>
              )}
            </div>
          </div>

          <div className="dashboard-section">
            <div className="section-header">
              <h3 className="section-title">연동 채널 상태</h3>
            </div>
            <div className="integration-list">
              {safeIntegrationStatuses.map((integration) => (
                <div key={integration.marketplace_id} className="integration-item">
                  <div className="integration-header">
                    <span className="integration-name">{integration.marketplace_name}</span>
                    <span 
                      className="integration-status"
                      style={{ color: getStatusColor(integration.status) }}
                    >
                      {getStatusText(integration.status)}
                    </span>
                  </div>
                  <div className="integration-details">
                    <div className="integration-detail">
                      <span className="detail-label">마켓플레이스:</span>
                      <span className="detail-value">{integration.marketplace_type}</span>
                    </div>
                    <div className="integration-detail">
                      <span className="detail-label">공급사 API:</span>
                      <span 
                        className="detail-value"
                        style={{ color: getStatusColor(integration.supplier_api_status) }}
                      >
                        {getStatusText(integration.supplier_api_status)}
                      </span>
                    </div>
                    {integration.last_sync_time && (
                      <div className="integration-detail">
                        <span className="detail-label">마지막 동기화:</span>
                        <span className="detail-value">
                          {new Date(integration.last_sync_time).toLocaleString('ko-KR')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 7. 사용자 액션 버튼 */}
        <div className="dashboard-section">
          <div className="section-header">
            <h3 className="section-title">빠른 작업</h3>
          </div>
          <div className="action-buttons">
            <button className="action-btn primary">
              ➕ 상품 추가
            </button>
            <button className="action-btn secondary">
              📈 요금제 업그레이드
            </button>
            <button className="action-btn secondary">
              ⚙ 자동화 규칙 설정
            </button>
            <button className="action-btn secondary">
              📄 상세 리포트 보기
            </button>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}
