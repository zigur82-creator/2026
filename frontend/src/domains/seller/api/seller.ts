/**
 * 판매자 API - SaaS 드롭시핑 자동화 서비스
 */
import { apiClient } from '../../../shared/api/client';

export interface Marketplace {
  id: number;
  name: string;
  type: string;
  status: 'connected' | 'disconnected' | 'error';
  last_sync_time: string | null;
}

// 1. 핵심 요약 영역 (KPI)
export interface SubscriptionPlan {
  plan_name: string; // Starter / Pro / Enterprise
  max_products: number;
  base_price: number;
  price_per_product: number;
}

export interface AutomationStatus {
  status: 'normal' | 'partial_error' | 'stopped';
  message: string;
  error_count: number;
}

export interface KPISummary {
  current_plan: SubscriptionPlan;
  managed_products_count: number; // 자동 관리 중인 상품 수
  max_products: number;
  estimated_monthly_fee: number;
  automation_status: AutomationStatus;
}

// 2. 자동 관리 대상 현황 (과금 핵심)
export interface ProductManagementStatus {
  total_managed_products: number;
  active_products: number;
  inactive_products: number;
  today_added_products: number;
  scheduled_removal_products: number;
}

export interface AutomationFeatures {
  price_automation_count: number; // 가격 자동 조정 상품 수
  inventory_automation_count: number; // 재고 자동 연동 상품 수
  order_automation_count: number; // 주문 자동 처리 상품 수
}

// 3. 비용 & 과금 상세
export interface BillingDetails {
  base_fee: number;
  additional_products_fee: number;
  overage_fee: number;
  discount_amount: number;
  promotion_discount: number;
  monthly_total: number;
  next_billing_date: string;
}

export interface ProductCountTrend {
  date: string;
  count: number;
}

export interface MonthlyCostTrend {
  month: string;
  cost: number;
}

// 4. 주문 & 매출 요약
export interface OrderSummary {
  today_orders: number;
  monthly_orders: number;
  auto_processed_orders_ratio: number; // 자동 처리된 주문 비율 (%)
  total_revenue: number;
  estimated_time_saved: number; // 자동화로 절감된 시간 (시간)
}

// 5. 자동화 로그 & 알림
export interface AutomationLog {
  id: number;
  type: 'price_change' | 'inventory_update' | 'order_processed' | 'error';
  message: string;
  product_name?: string;
  timestamp: string;
  status: 'success' | 'failed' | 'warning';
}

export interface Alert {
  id: number;
  level: 'error' | 'warning' | 'info';
  message: string;
  timestamp: string;
  action_required: boolean;
}

// 6. 연동 채널 상태
export interface IntegrationStatus {
  marketplace_id: number;
  marketplace_name: string;
  marketplace_type: string;
  status: 'connected' | 'disconnected' | 'error';
  last_sync_time: string | null;
  supplier_api_status: 'connected' | 'disconnected' | 'error';
}

export interface SellerDashboardData {
  // 기본 정보
  selected_marketplace: Marketplace | null;
  available_marketplaces: Marketplace[];
  last_updated: string;

  // 1. 핵심 요약 영역
  kpi_summary: KPISummary;

  // 2. 자동 관리 대상 현황
  product_management_status: ProductManagementStatus;
  automation_features: AutomationFeatures;

  // 3. 비용 & 과금 상세
  billing_details: BillingDetails;
  product_count_trend: ProductCountTrend[]; // 일별 관리 상품 수 변화
  monthly_cost_trend: MonthlyCostTrend[]; // 월별 비용 추이

  // 4. 주문 & 매출 요약
  order_summary: OrderSummary;

  // 5. 자동화 로그 & 알림
  recent_automation_logs: AutomationLog[];
  alerts: Alert[];

  // 6. 연동 채널 상태
  integration_statuses: IntegrationStatus[];
}

export interface SellerDashboardResponse {
  success: boolean;
  data: SellerDashboardData;
}

export const sellerApi = {
  /**
   * 판매자 대시보드 데이터 조회
   */
  getDashboard: async (marketplaceSiteId?: number): Promise<SellerDashboardResponse> => {
    const params = marketplaceSiteId ? { marketplace_site_id: marketplaceSiteId } : {};
    const response = await apiClient.get('/api/sellers/dashboard', { params });
    return response.data;
  },
};

