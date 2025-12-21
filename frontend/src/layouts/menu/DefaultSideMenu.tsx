import { useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect, useMemo, useRef } from 'react';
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
}

const DefaultSideMenu = ({ collapsed, onToggle }: DefaultSideMenuProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [defaultKey, setDefaultKey] = useState<string[]>([]);
  const [defaultOpenKeys, setDefaultOpenKeys] = useState<string[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);

  // DB에서 메뉴 데이터 로드
  useEffect(() => {
    const loadMenus = async () => {
      try {
        const dbMenus = await getMenus({ is_active: true });
        if (dbMenus && dbMenus.length > 0) {
          // DB 메뉴를 MenuItem 형식으로 변환
          const convertMenuToMenuItem = (menu: Menu): MenuItem => {
            // 자식이 있는 경우 경로를 무시하고 임의의 키 사용
            const hasChildren = menu.children && menu.children.length > 0;
            return {
              key: hasChildren ? `parent-${menu.id}` : menu.key,
              label: menu.label,
              iconPath: menu.icon_path || undefined,
              children: menu.children ? menu.children.map(convertMenuToMenuItem) : undefined,
            };
          };
          const convertedMenus = dbMenus.map(convertMenuToMenuItem);
          setMenuItems(convertedMenus);
        } else {
          setMenuItems([]);
        }
      } catch (error) {
        console.error('메뉴 데이터 로드 실패:', error);
        setMenuItems([]);
      }
    };
    loadMenus();

    // 메뉴 업데이트 이벤트 리스너 등록
    const handleMenuUpdate = () => {
      loadMenus();
    };
    window.addEventListener('menuUpdated', handleMenuUpdate);
    
    return () => {
      window.removeEventListener('menuUpdated', handleMenuUpdate);
    };
  }, []);

  // 현재 경로에 따라 부모 메뉴 자동 확장
  useEffect(() => {
    const findParentKeys = (items: MenuItem[], pathname: string, parentKeys: string[] = []): string[] => {
      for (const item of items) {
        if (item.key === pathname) {
          return parentKeys;
        }
        if (item.children) {
          const found = findParentKeys(item.children, pathname, [...parentKeys, item.key]);
          if (found.length > 0) {
            return found;
          }
        }
      }
      return [];
    };
    
    const parentKeys = findParentKeys(menuItems, location.pathname);
    setDefaultOpenKeys(parentKeys);
    
    // 현재 경로와 일치하는 메뉴 찾기
    const findKeyByPath = (items: MenuItem[], pathname: string): string | null => {
      for (const item of items) {
        if (item.key === pathname) {
          return item.key;
        }
        if (item.children) {
          const found = findKeyByPath(item.children, pathname);
          if (found) return found;
        }
      }
      return null;
    };
    
    const selectedKey = findKeyByPath(menuItems, location.pathname);
    if (selectedKey) {
      setDefaultKey([selectedKey]);
    }
  }, [location.pathname, menuItems]);

  // Accordion 방식 openKeys 변경 핸들러
  const handleAccordionChange = (openKeys: string[]) => {
    setDefaultOpenKeys(openKeys);
  };

  const handleOnClickMenu = (key: string, item?: MenuItem) => () => {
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
        ? handleOnClickMenu(item.key, item)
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
