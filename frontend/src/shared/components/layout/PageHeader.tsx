/**
 * 페이지 헤더 컴포넌트
 * 페이지 제목 표시 (메뉴명 자동 표시 또는 수동 지정)
 */
import { useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { getMenus, type Menu } from '../../../domains/auth/api/menu';
import './PageHeader.css';

interface PageHeaderProps {
  title?: string; // 수동으로 타이틀 지정 (옵션)
  className?: string;
  rightContent?: React.ReactNode; // 우측 영역에 표시할 컴포넌트
}

// 메뉴 데이터 캐시 (메모리)
let menuCache: Menu[] | null = null;
let menuCachePromise: Promise<Menu[]> | null = null;

const loadMenusWithCache = async (): Promise<Menu[]> => {
  if (menuCache) {
    return menuCache;
  }
  
  if (menuCachePromise) {
    return menuCachePromise;
  }
  
  menuCachePromise = getMenus({ is_active: true }).then(menus => {
    menuCache = menus;
    menuCachePromise = null;
    return menus;
  });
  
  return menuCachePromise;
};

// 메뉴 업데이트 시 캐시 초기화
if (typeof window !== 'undefined') {
  window.addEventListener('menuUpdated', () => {
    menuCache = null;
  });
}

export default function PageHeader({ title, className = '', rightContent }: PageHeaderProps) {
  const location = useLocation();
  const [menuTitle, setMenuTitle] = useState<string>(title || '');

  useEffect(() => {
    // title prop이 있으면 그것을 사용
    if (title) {
      setMenuTitle(title);
      return;
    }

    // title이 없으면 메뉴에서 자동으로 찾기 (캐시 활용)
    const loadMenuTitle = async () => {
      try {
        const menus = await loadMenusWithCache();
        
        const findMenuLabel = (items: Menu[], pathname: string): string | null => {
          for (const item of items) {
            // 자식이 있는 메뉴(부모 메뉴)는 경로 매칭에서 제외
            const hasChildren = item.children && item.children.length > 0;
            
            // 자식이 없는 메뉴(leaf node)만 경로 매칭
            if (!hasChildren && item.key === pathname) {
              return item.label;
            }
            
            // 자식 메뉴에서 재귀 탐색
            if (hasChildren) {
              const found = findMenuLabel(item.children, pathname);
              if (found) return found;
            }
          }
          return null;
        };

        const label = findMenuLabel(menus, location.pathname);
        if (label) {
          setMenuTitle(label);
        }
      } catch (error) {
        console.error('메뉴 타이틀 로드 실패:', error);
      }
    };

    loadMenuTitle();
  }, [location.pathname, title]);

  return (
    <>
      <div className={`page-header ${className}`}>
        <span className="page-title">{menuTitle}</span>
        {rightContent && <div className="page-header-right">{rightContent}</div>}
      </div>
      <div className="page-header-bottom"></div>
    </>
  );
}



