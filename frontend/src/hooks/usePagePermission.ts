import { useState, useEffect, useRef } from 'react';
import { checkPagePermission } from '../api/permission';
import type { PagePermissionCheckResponse } from '../api/permission';
import { useUserPermissions } from './useUserPermissions';

export const usePagePermission = (pagePath: string) => {
  const { isLoading: isPermissionsLoading } = useUserPermissions();
  const [pagePermission, setPagePermission] = useState<PagePermissionCheckResponse>({
    has_access: false,
    reason: '',
  });
  const [isLoading, setIsLoading] = useState(true);
  const lastCheckedPathRef = useRef<string>('');
  const isCheckingRef = useRef<boolean>(false);

  useEffect(() => {
    // 권한 정보가 로딩 중이면 대기
    if (isPermissionsLoading) {
      return;
    }

    // 같은 경로를 이미 체크했거나 체크 중이면 실행하지 않음
    if (lastCheckedPathRef.current === pagePath || isCheckingRef.current) {
      return;
    }

    const checkPermission = async () => {
      isCheckingRef.current = true;
      
      console.log(`[usePagePermission] 권한 체크: ${pagePath}`);

      try {
        setIsLoading(true);
        const result = await checkPagePermission(pagePath);
        console.log(`[usePagePermission] 권한 체크 결과: ${pagePath}`, result);
        setPagePermission(result);
        lastCheckedPathRef.current = pagePath;
      } catch (err) {
        console.warn('페이지 권한 체크 실패:', err);
        // 에러 발생 시 기본적으로 접근 거부
        setPagePermission({
          has_access: false,
          reason: '권한 체크 실패',
        });
        lastCheckedPathRef.current = pagePath;
      } finally {
        setIsLoading(false);
        isCheckingRef.current = false;
      }
    };

    checkPermission();
  }, [pagePath, isPermissionsLoading]);

  // pagePath가 변경되면 체크 상태 초기화
  useEffect(() => {
    if (lastCheckedPathRef.current !== pagePath) {
      lastCheckedPathRef.current = '';
      isCheckingRef.current = false;
    }
  }, [pagePath]);

  return {
    hasPermission: pagePermission.has_access,
    isLoading: isLoading || isPermissionsLoading,
    reason: pagePermission.reason,
  };
};

export default usePagePermission;

