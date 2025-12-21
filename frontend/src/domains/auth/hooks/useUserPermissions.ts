import { useState, useEffect } from 'react';
import { getUserPermissions } from '../api/permission';
import type { UserPermissionsResponse } from '../api/permission';

export const useUserPermissions = () => {
  const [permissions, setPermissions] = useState<UserPermissionsResponse>({
    is_admin: false,
    is_active: false,
    permissions: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const fetchPermissions = async () => {
      try {
        setIsLoading(true);
        const data = await getUserPermissions();
        setPermissions(data);
        setError(null);
      } catch (err) {
        console.warn('권한 API 호출 실패, 기본 권한으로 설정:', err);
        setPermissions({
          is_admin: false,
          is_active: false,
          permissions: [],
        });
        setError(err instanceof Error ? err : new Error('권한 조회 실패'));
      } finally {
        setIsLoading(false);
      }
    };

    fetchPermissions();
  }, []);

  return {
    data: permissions,
    isLoading,
    error,
    refetch: async () => {
      try {
        setIsLoading(true);
        const data = await getUserPermissions();
        setPermissions(data);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err : new Error('권한 조회 실패'));
      } finally {
        setIsLoading(false);
      }
    },
  };
};

export default useUserPermissions;

