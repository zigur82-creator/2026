import { useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect, useMemo } from 'react';
import type { MenuItemType } from '../../shared/components/base/menu';
import SliderMenu from '../../shared/components/base/menu/SliderMenu';
import {
  CaretRightOutlined,
  MenuOutlined,
  AppstoreOutlined,
  UserOutlined,
  SettingOutlined,
  DashboardOutlined,
  FileOutlined,
  FolderOutlined,
  HomeOutlined,
  TeamOutlined,
  ShopOutlined,
  ShoppingOutlined,
  DatabaseOutlined,
  BarChartOutlined,
  TableOutlined,
  FormOutlined,
  CalendarOutlined,
  BellOutlined,
  MailOutlined,
  MessageOutlined,
  CustomerServiceOutlined,
  SafetyOutlined,
  LockOutlined,
  KeyOutlined,
  ToolOutlined,
  BuildOutlined,
} from '@ant-design/icons';
import styled from 'styled-components';
import { getMenus, type Menu } from '../../domains/auth/api/menu';

interface DefaultSideMenuProps {
  collapsed: boolean;
  onToggle: () => void;
}

export interface MenuItem {
  key: string;
  label: string;
  iconPath?: string;
  children?: MenuItem[];
  originalKey?: string; // 원본 경로 키 (경로 매칭용)
}

const MENU_CACHE_KEY = 'app_side_menu_items';

function getCachedMenuItems(): MenuItem[] {
  try {
    const raw = sessionStorage.getItem(MENU_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MenuItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function setCachedMenuItems(items: MenuItem[]): void {
  try {
    sessionStorage.setItem(MENU_CACHE_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

const DefaultSideMenu = ({ collapsed, onToggle }: DefaultSideMenuProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [defaultKey, setDefaultKey] = useState<string[]>([]);
  const [defaultOpenKeys, setDefaultOpenKeys] = useState<string[]>([]);
  // 페이지 로드 시 캐시된 메뉴를 바로 표시 (lazy 로딩으로 인한 빈 메뉴 방지)
  const [menuItems, setMenuItems] = useState<MenuItem[]>(getCachedMenuItems);

  // DB에서 메뉴 데이터 로드 (캐시는 초기 렌더에 이미 반영됨)
  useEffect(() => {
    const convertMenuToMenuItem = (menu: Menu): MenuItem => {
      const hasChildren = menu.children && menu.children.length > 0;
      return {
        key: hasChildren ? `parent-${menu.id}` : menu.key,
        label: menu.label,
        iconPath: menu.icon_path || undefined,
        children: menu.children ? menu.children.map(convertMenuToMenuItem) : undefined,
        originalKey: menu.key,
      };
    };

    const loadMenus = async () => {
      try {
        const dbMenus = await getMenus({ is_active: true });
        if (dbMenus && dbMenus.length > 0) {
          const convertedMenus = dbMenus.map(convertMenuToMenuItem);
          setMenuItems(convertedMenus);
          setCachedMenuItems(convertedMenus);
        } else {
          setMenuItems([]);
          setCachedMenuItems([]);
        }
      } catch (error) {
        console.error('[DefaultSideMenu] 메뉴 데이터 로드 실패:', error);
        setMenuItems([]);
      }
    };
    loadMenus();

    const handleMenuUpdate = () => {
      loadMenus();
    };
    window.addEventListener('menuUpdated', handleMenuUpdate);

    return () => {
      window.removeEventListener('menuUpdated', handleMenuUpdate);
    };
  }, []);

  // 메뉴가 로드된 후 현재 경로에 맞는 메뉴 강조 및 부모 메뉴 열기
  useEffect(() => {
    if (menuItems.length === 0) return;
    
    const pathname = location.pathname;

    // 경로에서 쿼리 파라미터와 해시 제거
    const normalizePath = (p: string): string => p.split('?')[0].split('#')[0];

    const exactMatch = (item: MenuItem, path: string): boolean => {
      if (item.key === path) return true;
      if (item.originalKey != null) {
        if (item.originalKey === path) return true;
        // 쿼리 파라미터가 포함된 originalKey도 비교
        if (normalizePath(item.originalKey) === path) return true;
      }
      return false;
    };

    const pathMatches = (path: string): boolean => {
      const normalizedPath = normalizePath(path);
      return pathname === normalizedPath || pathname.startsWith(normalizedPath + '/');
    };

    type MatchResult = { key: string; parentKeys: string[] };

    const collectWithParents = (
      items: MenuItem[],
      parents: string[] = []
    ): Array<{ item: MenuItem; parentKeys: string[] }> => {
      const out: Array<{ item: MenuItem; parentKeys: string[] }> = [];
      for (const item of items) {
        if (item.children) {
          out.push(...collectWithParents(item.children, [...parents, item.key]));
        }
        out.push({ item, parentKeys: parents });
      }
      return out;
    };

    const findBestMatch = (): MatchResult | null => {
      const candidates = collectWithParents(menuItems);

      const exact = candidates.find(({ item }) => exactMatch(item, pathname));
      if (exact) return { key: exact.item.key, parentKeys: exact.parentKeys };

      const prefixMatches = candidates.filter(({ item }) => {
        const p = item.originalKey ?? item.key;
        return typeof p === 'string' && p.startsWith('/') && pathMatches(p);
      });
      if (prefixMatches.length === 0) return null;

      const byPath = (a: { item: MenuItem }, b: { item: MenuItem }) => {
        const pa = normalizePath((a.item.originalKey ?? a.item.key) as string);
        const pb = normalizePath((b.item.originalKey ?? b.item.key) as string);
        return pb.length - pa.length;
      };
      prefixMatches.sort(byPath);
      const best = prefixMatches[0];
      return { key: best.item.key, parentKeys: best.parentKeys };
    };

    const match = findBestMatch();
    const selectedKey = match?.key ?? null;
    const parentKeys = match?.parentKeys ?? [];
    
    // 선택된 키가 있으면 부모 메뉴를 확실히 열고 선택
    if (selectedKey) {
      setDefaultKey([selectedKey]);
      if (parentKeys.length > 0) {
        setDefaultOpenKeys((prevOpenKeys) => {
          const newOpenKeys = [...new Set([...prevOpenKeys, ...parentKeys])];
          return newOpenKeys;
        });
      }
    } else {
      if (parentKeys.length > 0) {
        setDefaultOpenKeys((prevOpenKeys) => {
          const newOpenKeys = [...new Set([...prevOpenKeys, ...parentKeys])];
          return newOpenKeys;
        });
      }
    }
  }, [menuItems, location.pathname, location.search]);

  // Accordion 방식 openKeys 변경 핸들러
  const handleAccordionChange = (openKeys: string[]) => {
    setDefaultOpenKeys(openKeys);
  };

  const handleOnClickMenu = (key: string) => () => {
    // 자식이 있는 메뉴는 경로 이동하지 않고 펼치기/접기만 수행
    // 접힌 상태에서도 첫 번째 하위 메뉴로 이동하지 않음
    
    // 펼친 상태에서는 accordion 방식으로 동작
    if (defaultOpenKeys.includes(key)) {
      setDefaultOpenKeys((state) => state.filter((k) => k !== key));
    } else {
      handleAccordionChange([...defaultOpenKeys, key]);
    }
  };

  const handleOnClickMenuItem = (path: string) => () => {
    // 메뉴 관리 페이지에서 변경사항이 있는지 확인
    const hasUnsavedChanges = (window as any).__hasMenuChanges;
    if (hasUnsavedChanges && location.pathname === '/admin/menu') {
      const shouldLeave = window.confirm('저장하지 않은 변경사항이 있습니다. 정말로 페이지를 떠나시겠습니까?');
      if (!shouldLeave) {
        return;
      }
    }
    navigate(path);
  };

  // 아이콘 이름을 컴포넌트로 매핑
  const iconMap: Record<string, React.ComponentType<any>> = {
    MenuOutlined,
    AppstoreOutlined,
    UserOutlined,
    SettingOutlined,
    DashboardOutlined,
    FileOutlined,
    FolderOutlined,
    HomeOutlined,
    TeamOutlined,
    ShopOutlined,
    ShoppingOutlined,
    DatabaseOutlined,
    BarChartOutlined,
    TableOutlined,
    FormOutlined,
    CalendarOutlined,
    BellOutlined,
    MailOutlined,
    MessageOutlined,
    CustomerServiceOutlined,
    SafetyOutlined,
    LockOutlined,
    KeyOutlined,
    ToolOutlined,
    BuildOutlined,
  };

  // 1depth 메뉴의 기본 아이콘 할당
  const getFirstDepthIcon = (item: MenuItem) => {
    if (item.iconPath) {
      // 아이콘 이름으로 컴포넌트 찾기
      const IconComponent = iconMap[item.iconPath];
      if (IconComponent) {
        return <IconComponent style={{ fontSize: '20px' }} />;
      }
      // 아이콘 이름이 없으면 이미지 URL로 처리 (기존 호환성)
      return <img src={item.iconPath} alt="" style={{ width: '24px', height: '24px' }} />;
    }
    return null;
  };

  // 모든 레벨에서 하위 메뉴 존재 여부에 따른 아이콘
  const getIconByChildren = (item: MenuItem) => {
    const hasChildren = Array.isArray(item.children) && item.children.length > 0;

    if (hasChildren) {
      // 하위 메뉴가 있는 경우 - CaretRight 아이콘 (CSS에서 상태별 회전 제어)
      return <CaretRightOutlined style={{ opacity: 0.7, fontSize: '12px' }} />;
    } else {
      // 하위 메뉴가 없는 경우 - 동그라미 (CSS로 생성)
      return null; // CSS의 ::before로 동그라미 표시
    }
  };

  // 하위 최대 뎁스 찾기 함수
  const findMaxDepth = (item: MenuItem, currentLevel: number = 1): number => {
    if (!item.children || item.children.length === 0) {
      return currentLevel;
    }
    let maxDepth = currentLevel;
    for (const child of item.children) {
      const childMaxDepth = findMaxDepth(child, currentLevel + 1);
      maxDepth = Math.max(maxDepth, childMaxDepth);
    }
    return maxDepth;
  };

  /**
   * 메뉴 트리에서 모든 키를 수집하는 함수
   */
  const collectAllKeys = (items: MenuItem[]): Map<string, number> => {
    const keyCount = new Map<string, number>();
    
    const traverse = (item: MenuItem) => {
      const count = keyCount.get(item.key) || 0;
      keyCount.set(item.key, count + 1);
      
      if (item.children) {
        item.children.forEach(traverse);
      }
    };
    
    items.forEach(traverse);
    return keyCount;
  };

  /**
   * 중복 키를 제거하는 함수 (첫 번째 항목만 유지)
   */
  const removeDuplicateKeys = (items: MenuItem[]): MenuItem[] => {
    const seenKeys = new Set<string>();
    
    const processItem = (item: MenuItem): MenuItem | null => {
      if (seenKeys.has(item.key)) {
        // 중복 항목 제거 (로그는 상위에서 한 번만 표시)
        return null;
      }
      
      seenKeys.add(item.key);
      
      const processedChildren = item.children
        ? item.children.map(processItem).filter((child): child is MenuItem => child !== null)
        : undefined;
      
      return {
        ...item,
        children: processedChildren,
      };
    };
    
    return items.map(processItem).filter((item): item is MenuItem => item !== null);
  };

  /**
   * 메뉴 트리를 antd Menu 아이템으로 변환
   * - 키는 key로 고정
   * - level 1: 고정 아이콘 / level 2+: children 유무로 아이콘 분기
   * - leaf: onClick, parent: onTitleClick 사용 (antd 권장 패턴)
   */
  const buildMenuItem = (item: MenuItem, level: number = 1): MenuItemType => {
    const hasChildren = Array.isArray(item.children) && item.children.length > 0;
    const children: MenuItemType[] | undefined =
      (item.children?.length ?? 0) > 0
        ? item.children!.map((child) => buildMenuItem(child, level + 1))
        : undefined;

    // 아이콘 결정
    let icon = null;
    if (level === 1) {
      // 1depth: 기본 아이콘 할당
      icon = getFirstDepthIcon(item);
    } else {
      // 2depth 이상: 하위 메뉴 존재 여부에 따른 아이콘
      icon = getIconByChildren(item);
    }

    // 뎁스에 따른 클래스명 생성
    let depthClass = `menu-depth-${level}`;

    // 1뎁스인 경우 하위 최대 뎁스 정보도 함께 추가
    if (level === 1 && hasChildren) {
      const maxDepth = findMaxDepth(item);
      depthClass += ` menu-child-${maxDepth}`;
    }

    return {
      key: item.key,
      label: item.label,
      icon: icon,
      className: depthClass,
      [hasChildren ? 'onTitleClick' : 'onClick']: hasChildren
        ? handleOnClickMenu(item.key)
        : handleOnClickMenuItem(item.key),
      children: children,
    };
  };

  // 중복 키 체크 및 제거 (useMemo로 최적화하여 불필요한 재계산 방지)
  const cleanedMenuItems = useMemo(() => {
    const keyCount = collectAllKeys(menuItems);
    const duplicateKeys = Array.from(keyCount.entries()).filter(([_, count]) => count > 1);
    
    if (duplicateKeys.length > 0) {
      // 중복 키 자동 제거 (로그 없이 조용히 처리)
      return removeDuplicateKeys(menuItems);
    }
    return menuItems;
  }, [menuItems]);

  const menuItemsForRender = useMemo(() => {
    return cleanedMenuItems.map((item) => buildMenuItem(item, 1)) as MenuItemType[];
  }, [cleanedMenuItems]);

  return (
    <SliderWrap $isCollapsed={collapsed}>
      <GlobalSliderMenuStyle>
        <StyledSideWrap>
          <SliderMenu
            width={collapsed ? 64 : 256}
            mode="inline"
            selectedKeys={defaultKey}
            openKeys={collapsed ? [] : defaultOpenKeys}
            onOpenChange={collapsed ? () => {} : handleAccordionChange}
            items={menuItemsForRender}
            onToggle={onToggle}
          />
        </StyledSideWrap>
      </GlobalSliderMenuStyle>
    </SliderWrap>
  );
};

const SliderWrap = styled.div<{ $isCollapsed: boolean }>`
  background: transparent;
  overflow: visible;
  position: relative;
  height: 100%;
  width: ${(props) => (props.$isCollapsed ? '64px' : '256px')};
  min-width: ${(props) => (props.$isCollapsed ? '64px' : '256px')};
  transition: width 0.3s ease, min-width 0.3s ease;
`;

const StyledSideWrap = styled.div`
  height: 100%;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background: var(--ant-color-bg-layout, #2D3040);

  .slider-menu-sider {
    flex: 1 !important;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    .ant-layout-sider-children {
      display: flex;
      flex-direction: column;
      flex: 1;
      overflow: hidden;
  
      .ant-menu.ant-menu-root {
        flex: 1;
      }
    }
  }
`;

// SliderMenu 내부 Ant Design 컴포넌트 스타일 덮어쓰기
const GlobalSliderMenuStyle = styled.div`
  height: 100%;

  /* Ant Design Sider 스타일 덮어쓰기 */
  .ant-layout-sider {
    background: var(--ant-color-bg-layout, #2D3040);
    border-right: 1px solid var(--ant-color-split, rgba(255, 255, 255, 0.1));
    padding: 0;
  }
  
  & ul.ant-menu.ant-menu-root {
    border-right: 0 !important;
    padding: 0 10px;
    width: 100% !important;
    overflow-y: auto !important;
    overflow-x: hidden !important;
  }
`;

export default DefaultSideMenu;
