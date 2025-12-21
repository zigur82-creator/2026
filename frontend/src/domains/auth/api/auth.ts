import { apiClient } from '../../../shared/api/client';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  refresh_token?: string;
  user?: {
    id: string;
    email: string;
    name: string;
  };
}

export interface SignupRequest {
  email: string;
  password: string;
  name: string;
}

export interface SignupResponse {
  message: string;
  user?: {
    id: string;
    email: string;
    name: string;
  };
}

/**
 * 로그인 API
 */
export const login = async (data: LoginRequest) => {
  const response = await apiClient.post<LoginResponse>('/auth/login', data);
  return response;
};

/**
 * 회원가입 API
 */
export const signup = async (data: SignupRequest) => {
  const response = await apiClient.post<SignupResponse>('/auth/signup', data);
  return response;
};

/**
 * 로그아웃 API
 */
export const logout = async () => {
  const response = await apiClient.post('/auth/logout');
  return response;
};

/**
 * 토큰 갱신 API
 */
export const refreshToken = async (refreshToken: string) => {
  const response = await apiClient.post<LoginResponse>('/auth/refresh', {
    refresh_token: refreshToken,
  });
  return response;
};





