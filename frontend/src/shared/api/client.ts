/**
 * API 클라이언트 설정
 */
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

// 스케줄러 실행용 클라이언트 (더 긴 타임아웃)
export const schedulerExecuteClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 60000, // 60초 타임아웃 (백그라운드 작업 시작까지의 시간)
});

// 요청 인터셉터
apiClient.interceptors.request.use(
  (config) => {
    // 프록시 요청의 경우 JWT 토큰을 추가하지 않음 (HMAC 서명 사용)
    const isProxyRequest = config.url?.includes('/api/marketplace/proxy');
    
    // 이미 Authorization 헤더가 설정되어 있으면 덮어쓰지 않음 (HMAC 서명 등)
    const hasAuthorization = config.headers.Authorization || config.headers.authorization;
    
    if (!isProxyRequest && !hasAuthorization) {
      // 인증 토큰 추가
      const token = localStorage.getItem('access_token') || sessionStorage.getItem('access_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 응답 인터셉터
apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    if (error.response?.status === 401) {
      // 인증 실패 처리
      const refreshToken = localStorage.getItem('refresh_token') || sessionStorage.getItem('refresh_token');
      
      // 리프레시 토큰이 있으면 토큰 갱신 시도
      if (refreshToken && !error.config._retry) {
        error.config._retry = true;
        try {
          const { refreshToken: refreshTokenFn } = await import('../../domains/auth/api/auth');
          const response = await refreshTokenFn(refreshToken);
          
          // 새 토큰 저장
          if (response.data?.access_token) {
            const isRemember = localStorage.getItem('access_token') !== null;
            if (isRemember) {
              localStorage.setItem('access_token', response.data.access_token);
              if (response.data.refresh_token) {
                localStorage.setItem('refresh_token', response.data.refresh_token);
              }
            } else {
              sessionStorage.setItem('access_token', response.data.access_token);
              if (response.data.refresh_token) {
                sessionStorage.setItem('refresh_token', response.data.refresh_token);
              }
            }
            
            // 원래 요청 재시도
            error.config.headers.Authorization = `Bearer ${response.data.access_token}`;
            return apiClient(error.config);
          }
        } catch (refreshError) {
          // 토큰 갱신 실패 시 로그아웃
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          sessionStorage.removeItem('access_token');
          sessionStorage.removeItem('refresh_token');
          
          // 로그인 페이지로 리다이렉트 (현재 페이지가 로그인/회원가입 페이지가 아닐 때만)
          if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/signup')) {
            window.location.href = '/login';
          }
        }
      } else {
        // 리프레시 토큰이 없으면 바로 로그아웃
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        sessionStorage.removeItem('access_token');
        sessionStorage.removeItem('refresh_token');
        
        if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/signup')) {
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;







