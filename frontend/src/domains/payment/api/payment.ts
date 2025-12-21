/**
 * 결제 관리 API
 */
import { apiClient } from '../../../shared/api/client';

export interface Payment {
  id: number;
  subscription_id: number;
  subscription_status?: string;
  user_id: number;
  user_name?: string;
  user_email?: string;
  plan_id: number;
  plan_name?: string;
  plan_code?: string;
  payment_method: string;
  payment_status: string;
  amount: number;
  currency: string;
  payment_date?: string;
  due_date?: string;
  transaction_id?: string;
  receipt_number?: string;
  payment_gateway?: string;
  payment_details?: string;
  failure_reason?: string;
  refund_amount?: number;
  refund_date?: string;
  refund_reason?: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PaymentCreate {
  subscription_id: number;
  payment_method: string;
  amount: number;
  currency?: string;
  due_date?: string;
  transaction_id?: string;
  receipt_number?: string;
  payment_gateway?: string;
  payment_details?: string;
  notes?: string;
}

export interface PaymentUpdate {
  payment_status?: string;
  payment_date?: string;
  transaction_id?: string;
  receipt_number?: string;
  payment_details?: string;
  failure_reason?: string;
  refund_amount?: number;
  refund_date?: string;
  refund_reason?: string;
  notes?: string;
}

export interface PaymentListResponse {
  success: boolean;
  data: {
    items: Payment[];
    total_count: number;
    page: number;
    page_size: number;
    total_pages: number;
  };
}

export interface PaymentResponse {
  success: boolean;
  data: Payment;
  message?: string;
}

export const paymentApi = {
  /**
   * 결제 내역 목록 조회
   */
  getPayments: async (params: {
    page?: number;
    page_size?: number;
    user_id?: number;
    subscription_id?: number;
    payment_status?: string;
    start_date?: string;
    end_date?: string;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
  }): Promise<PaymentListResponse> => {
    const response = await apiClient.get('/api/payments', { params });
    return response.data;
  },

  /**
   * 결제 내역 상세 조회
   */
  getPayment: async (paymentId: number): Promise<PaymentResponse> => {
    const response = await apiClient.get(`/api/payments/${paymentId}`);
    return response.data;
  },

  /**
   * 결제 내역 생성
   */
  createPayment: async (
    paymentData: PaymentCreate
  ): Promise<PaymentResponse> => {
    const response = await apiClient.post('/api/payments', paymentData);
    return response.data;
  },

  /**
   * 결제 내역 수정
   */
  updatePayment: async (
    paymentId: number,
    paymentData: PaymentUpdate
  ): Promise<PaymentResponse> => {
    const response = await apiClient.put(`/api/payments/${paymentId}`, paymentData);
    return response.data;
  },

  /**
   * 결제 내역 삭제
   */
  deletePayment: async (paymentId: number): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.delete(`/api/payments/${paymentId}`);
    return response.data;
  },
};

