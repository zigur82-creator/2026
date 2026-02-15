/**
 * 스케줄러 API
 */
import { apiClient, schedulerExecuteClient } from '../../../shared/api/client';

export interface Scheduler {
  id: number;
  type: string; // 작업구분 (크롤링, 동기화)
  site?: string; // 사이트 (도매꾹 등)
  category: string; // 상품카테고리
  job_content: string; // 작업내용
  job_quantity?: number; // 작업수량 (크롤링일 때)
  job_cycle: string; // 작업주기
  last_executed_at: string | null; // 최근실행
  next_run_at: string | null; // 다음실행
  status?: string; // 상태
}

export interface SchedulerListResponse {
  success: boolean;
  data: {
    items: Scheduler[];
    total_count: number;
    page: number;
    page_size: number;
    total_pages: number;
  };
}

export interface SchedulerDetailResponse {
  success: boolean;
  data: Scheduler;
}

export const schedulerApi = {
  /**
   * 스케줄러 목록 조회
   */
  getSchedulers: async (params: {
    page?: number;
    page_size?: number;
    search?: string;
    type?: string;
    category?: string;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
  }): Promise<SchedulerListResponse> => {
    const response = await apiClient.get('/api/schedulers', { params });
    return response.data;
  },

  /**
   * 스케줄러 상세 조회
   */
  getScheduler: async (schedulerId: number): Promise<SchedulerDetailResponse> => {
    const response = await apiClient.get(`/api/schedulers/${schedulerId}`);
    return response.data;
  },

  /**
   * 스케줄러 생성
   */
  createScheduler: async (data: Partial<Scheduler>): Promise<SchedulerDetailResponse> => {
    const response = await apiClient.post('/api/schedulers', data);
    return response.data;
  },

  /**
   * 스케줄러 수정
   */
  updateScheduler: async (schedulerId: number, data: Partial<Scheduler>): Promise<SchedulerDetailResponse> => {
    const response = await apiClient.put(`/api/schedulers/${schedulerId}`, data);
    return response.data;
  },

  /**
   * 스케줄러 삭제
   */
  deleteScheduler: async (schedulerId: number): Promise<void> => {
    await apiClient.delete(`/api/schedulers/${schedulerId}`);
  },

  /**
   * 스케줄러 실행 (비동기 작업으로 백그라운드 실행)
   */
  executeScheduler: async (schedulerId: number): Promise<void> => {
    await schedulerExecuteClient.post(`/api/schedulers/${schedulerId}/execute`);
  },
};


