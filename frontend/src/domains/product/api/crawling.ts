/**
 * 크롤링 API
 */
import { apiClient } from '../../../shared/api/client';

export interface CrawlingJob {
  id: number;
  site_type: string;
  job_type: string;
  status: string;
  total_items: number;
  processed_items: number;
  success_count: number;
  fail_count: number;
  started_at?: string;
  completed_at?: string;
  error_log?: string;
}

export interface CrawlingHistoryJob {
  id: number;
  tasktype?: string;
  site_type: string;
  job_type: string;
  status: string;
  total_items: number;
  processed_items: number;
  success_count: number;
  fail_count: number;
  parameters?: string;
  error_log?: string;
  started_at?: string;
  completed_at?: string;
  created_at?: string;
  category?: string;
  job_content?: string;
}

export interface SystemLog {
  id: number;
  log_level: string;
  source?: string;
  message: string;
  exception?: string;
  stack_trace?: string;
  additional_data?: string;
  created_at?: string;
}

export interface CrawlingHistoryResponse {
  success: boolean;
  data: {
    items: CrawlingHistoryJob[];
    total_count: number;
    page: number;
    page_size: number;
    total_pages: number;
  };
}

export interface SystemLogsResponse {
  success: boolean;
  data: {
    items: SystemLog[];
    total_count: number;
    page: number;
    page_size: number;
    total_pages: number;
    level_counts?: Record<string, number>;
  };
}

export interface CrawlingJobListResponse {
  success: boolean;
  data: {
    items: CrawlingJob[];
    total_count: number;
    page: number;
    page_size: number;
  };
}

export interface StartCrawlingRequest {
  site_type?: string;
  job_type?: string;
  parameters?: Record<string, any>;
}

export interface StartCrawlingResponse {
  success: boolean;
  job_id: number;
  site_id: number;
  message: string;
}

export interface CrawlingSite {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
}

export interface CrawlingHistoryStats {
  success: boolean;
  data: {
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
  };
}

export const crawlingApi = {
  /**
   * 크롤링 작업 시작
   */
  startCrawling: async (request: StartCrawlingRequest): Promise<StartCrawlingResponse> => {
    const response = await apiClient.post('/api/product/crawling/start', request);
    return response.data;
  },

  /**
   * 크롤링 작업 목록 조회
   */
  getJobs: async (params: {
    page?: number;
    page_size?: number;
    status?: string;
  }): Promise<CrawlingJobListResponse> => {
    const response = await apiClient.get('/api/product/jobs', { params });
    return response.data;
  },

  /**
   * 크롤링 사이트 목록 조회
   */
  getSites: async (): Promise<{ sites: CrawlingSite[] }> => {
    const response = await apiClient.get('/api/crawling/sites');
    return response.data;
  },

  /**
   * 도매꾹 크롤링 실행
   */
  crawlDomeggook: async (params: {
    type?: string;
    keyword?: string;
    pages?: number;
  }): Promise<any> => {
    const response = await apiClient.post('/api/crawling/crawl/domeggook', params);
    return response.data;
  },

  /**
   * 크롤링 로그 조회
   */
  getCrawlingHistory: async (params: {
    page?: number;
    page_size?: number;
    search?: string;
    status?: string;
    site_type?: string;
    tasktype?: string;
    scheduler_id?: number;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
  }): Promise<CrawlingHistoryResponse> => {
    const response = await apiClient.get('/api/crawling/history', { params });
    return response.data;
  },

  /**
   * 시스템 로그 조회
   */
  getSystemLogs: async (params: {
    page?: number;
    page_size?: number;
    search?: string;
    log_level?: string;
    log_levels?: string;  // 쉼표로 구분된 여러 레벨
    source?: string;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
  }): Promise<SystemLogsResponse> => {
    const response = await apiClient.get('/api/system/logs', { params });
    return response.data;
  },

  /**
   * 크롤링 히스토리 통계 조회
   */
  getCrawlingHistoryStats: async (params: {
    scheduler_id?: number;
  }): Promise<CrawlingHistoryStats> => {
    const response = await apiClient.get('/api/crawling/history/stats', { params });
    return response.data;
  },
};






