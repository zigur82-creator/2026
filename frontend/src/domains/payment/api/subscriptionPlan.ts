/**
 * 요금제 관리 API
 */
import { apiClient } from '../../../shared/api/client';

export interface SubscriptionPlan {
  id: number;
  plan_name: string;
  plan_code: string;
  description?: string;
  price: number;
  billing_cycle: string;
  max_users?: number;
  max_products?: number;
  max_crawling_jobs?: number;
  max_marketplaces?: number;
  features?: string;
  is_active: boolean;
  is_featured: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface SubscriptionPlanCreate {
  plan_name: string;
  plan_code: string;
  description?: string;
  price: number;
  billing_cycle?: string;
  max_users?: number;
  max_products?: number;
  max_crawling_jobs?: number;
  max_marketplaces?: number;
  features?: string;
  is_active?: boolean;
  is_featured?: boolean;
  sort_order?: number;
}

export interface SubscriptionPlanUpdate {
  plan_name?: string;
  plan_code?: string;
  description?: string;
  price?: number;
  billing_cycle?: string;
  max_users?: number;
  max_products?: number;
  max_crawling_jobs?: number;
  max_marketplaces?: number;
  features?: string;
  is_active?: boolean;
  is_featured?: boolean;
  sort_order?: number;
}

export interface SubscriptionPlanListResponse {
  success: boolean;
  data: {
    items: SubscriptionPlan[];
    total_count: number;
    page: number;
    page_size: number;
    total_pages: number;
  };
}

export interface SubscriptionPlanResponse {
  success: boolean;
  data: SubscriptionPlan;
}

export const subscriptionPlanApi = {
  /**
   * 요금제 목록 조회
   */
  getPlans: async (params: {
    page?: number;
    page_size?: number;
    search?: string;
    is_active?: boolean;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
  }): Promise<SubscriptionPlanListResponse> => {
    const response = await apiClient.get('/api/subscription-plans', { params });
    return response.data;
  },

  /**
   * 요금제 상세 조회
   */
  getPlan: async (planId: number): Promise<SubscriptionPlanResponse> => {
    const response = await apiClient.get(`/api/subscription-plans/${planId}`);
    return response.data;
  },

  /**
   * 요금제 생성
   */
  createPlan: async (
    planData: SubscriptionPlanCreate
  ): Promise<SubscriptionPlanResponse> => {
    const response = await apiClient.post('/api/subscription-plans', planData);
    return response.data;
  },

  /**
   * 요금제 수정
   */
  updatePlan: async (
    planId: number,
    planData: SubscriptionPlanUpdate
  ): Promise<SubscriptionPlanResponse> => {
    const response = await apiClient.put(`/api/subscription-plans/${planId}`, planData);
    return response.data;
  },

  /**
   * 요금제 삭제
   */
  deletePlan: async (planId: number): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.delete(`/api/subscription-plans/${planId}`);
    return response.data;
  },
};








