import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Tree, Button, Input, message, Empty, Flex, Typography, Radio, Divider, Alert, Modal } from 'antd';
import { useLocation } from 'react-router-dom';
import {
  EditOutlined,
  SearchOutlined,
  PlusOutlined,
  MinusCircleFilled,
  SaveOutlined,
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
import type { TreeDataNode, TreeProps } from 'antd';
import { getMenus, createMenu, updateMenu, deleteMenu, type Menu, type MenuCreateRequest, type MenuUpdateRequest } from '../api/menu';
import styled from 'styled-components';
import './RoleList.css';

const { Text } = Typography;

// 아이콘 목록 정의
const iconList = [
  { name: 'MenuOutlined', component: MenuOutlined },
  { name: 'AppstoreOutlined', component: AppstoreOutlined },
  { name: 'UserOutlined', component: UserOutlined },
  { name: 'SettingOutlined', component: SettingOutlined },
  { name: 'DashboardOutlined', component: DashboardOutlined },
  { name: 'FileOutlined', component: FileOutlined },
  { name: 'FolderOutlined', component: FolderOutlined },
  { name: 'HomeOutlined', component: HomeOutlined },
  { name: 'TeamOutlined', component: TeamOutlined },
  { name: 'ShopOutlined', component: ShopOutlined },
  { name: 'ShoppingOutlined', component: ShoppingOutlined },
  { name: 'DatabaseOutlined', component: DatabaseOutlined },
  { name: 'BarChartOutlined', component: BarChartOutlined },
  { name: 'TableOutlined', component: TableOutlined },
  { name: 'FormOutlined', component: FormOutlined },
  { name: 'CalendarOutlined', component: CalendarOutlined },
  { name: 'BellOutlined', component: BellOutlined },
  { name: 'MailOutlined', component: MailOutlined },
  { name: 'MessageOutlined', component: MessageOutlined },
  { name: 'CustomerServiceOutlined', component: CustomerServiceOutlined },
  { name: 'SafetyOutlined', component: SafetyOutlined },
  { name: 'LockOutlined', component: LockOutlined },
  { name: 'KeyOutlined', component: KeyOutlined },
  { name: 'ToolOutlined', component: ToolOutlined },
  { name: 'BuildOutlined', component: BuildOutlined },
];

const MenuList = () => {
  const [menus, setMenus] = useState<Menu[]>([]);
  const [originalMenus, setOriginalMenus] = useState<Menu[]>([]); // 원본 메뉴 데이터 (변경사항 비교용)
  const [searchText, setSearchText] = useState('');
  const [selectedMenu, setSelectedMenu] = useState<Menu | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([]);
  
  // 상세정보 편집 상태
  const [editLabel, setEditLabel] = useState<string>('');
  const [editMenuKey, setEditMenuKey] = useState<string>('');
  const [editIconPath, setEditIconPath] = useState<string>('');
  const [editIsActive, setEditIsActive] = useState<boolean>(true);
  const [hasChanges, setHasChanges] = useState<boolean>(false);
  
  // 선택된 메뉴가 자식을 가지고 있는지 확인
  const hasChildren = useMemo(() => {
    return selectedMenu && selectedMenu.children && selectedMenu.children.length > 0;
  }, [selectedMenu]);
  
  // 알림 상태
  const [alertMessage, setAlertMessage] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  
  // 아이콘 선택 모달 상태
  const [isIconModalOpen, setIsIconModalOpen] = useState<boolean>(false);

  const fetchMenus = useCallback(async () => {
    try {
      const data = await getMenus();
      setMenus(data);
      setOriginalMenus(JSON.parse(JSON.stringify(data))); // 원본 데이터 저장 (deep clone)
      // 모든 노드 확장
      const allKeys = collectAllKeys(data);
      setExpandedKeys(allKeys);
    } catch (error) {
      console.error('메뉴 목록 조회 실패:', error);
      message.error('메뉴 목록을 불러오는데 실패했습니다.');
    }
  }, []);

  const collectAllKeys = (items: Menu[]): React.Key[] => {
    const keys: React.Key[] = [];
    const traverse = (item: Menu) => {
      keys.push(item.id);
      if (item.children) {
        item.children.forEach(traverse);
      }
    };
    items.forEach(traverse);
    return keys;
  };

  useEffect(() => {
    fetchMenus();
  }, [fetchMenus]);

  const handleSearch = (value: string) => {
    setSearchText(value);
  };

  // 최상단 레벨의 마지막 sort_order 계산
  const getLastSortOrder = useCallback(() => {
    if (menus.length === 0) return 0;
    const topLevelMenus = menus.filter(m => !m.parent_id);
    if (topLevelMenus.length === 0) return 0;
    const maxSortOrder = Math.max(...topLevelMenus.map(m => m.sort_order));
    return maxSortOrder + 1;
  }, [menus]);

  const handleAdd = () => {
    const lastSortOrder = getLastSortOrder();
    
    // 기본 메뉴 키 생성 (임시로 사용자가 나중에 수정할 수 있도록)
    const defaultMenuKey = `/menu/new-${Date.now()}`;
    const defaultLabel = '새 메뉴';
    const defaultIconPath = 'MenuOutlined'; // 기본 아이콘
    
    // 임시 메뉴 객체 생성 (로컬 상태에만 추가, DB 저장은 저장 버튼으로)
    const tempMenu: Menu = {
      id: -Date.now(), // 임시 ID (음수로 구분)
      key: defaultMenuKey,
      label: defaultLabel,
      icon_path: defaultIconPath,
      parent_id: undefined,
      sort_order: lastSortOrder,
      is_active: true,
      children: [],
    };
    
    // 즉시 로컬 상태 업데이트
    const updatedMenus = [...menus, tempMenu];
    setMenus(updatedMenus);
    
    // 새로 추가된 메뉴 선택
    setSelectedMenu(tempMenu);
    setEditLabel(tempMenu.label);
    setEditMenuKey(tempMenu.key);
    setEditIconPath(tempMenu.icon_path || '');
    setEditIsActive(tempMenu.is_active);
    setHasChanges(true); // 바로 수정 가능하도록
  };


  const handleDelete = useCallback((menuId: number) => {
    // 로컬 상태에서만 제거 (DB 삭제는 저장 버튼으로)
    const removeMenuFromTree = (items: Menu[], targetId: number): Menu[] => {
      return items
        .filter(item => item.id !== targetId)
        .map(item => ({
          ...item,
          children: item.children ? removeMenuFromTree(item.children, targetId) : undefined,
        }));
    };
    
    const updatedMenus = removeMenuFromTree(menus, menuId);
    setMenus(updatedMenus);
    
    // 선택된 메뉴가 삭제된 경우 선택 해제
    if (selectedMenu?.id === menuId) {
      setSelectedMenu(null);
      setEditLabel('');
      setEditMenuKey('');
      setEditIsActive(true);
      setHasChanges(false);
    } else if (selectedMenu) {
      // 선택된 메뉴가 부모이고 자식이 삭제된 경우, URL을 다시 설정
      const findUpdatedMenu = (items: Menu[], id: number): Menu | null => {
        for (const item of items) {
          if (item.id === id) return item;
          if (item.children) {
            const found = findUpdatedMenu(item.children, id);
            if (found) return found;
          }
        }
        return null;
      };
      const updatedSelectedMenu = findUpdatedMenu(updatedMenus, selectedMenu.id);
      if (updatedSelectedMenu) {
        setSelectedMenu(updatedSelectedMenu);
        const menuHasChildren = updatedSelectedMenu.children && updatedSelectedMenu.children.length > 0;
        if (menuHasChildren) {
          setEditMenuKey(`/parent-menu-${updatedSelectedMenu.id}`);
        } else {
          // 자식이 없어졌다면 원래 URL로 복원
          setEditMenuKey(updatedSelectedMenu.key);
        }
      }
    }
  }, [menus, selectedMenu]);



  const handleSelect = (selectedKeys: React.Key[]) => {
    // 같은 노드를 다시 클릭해도 선택 유지 (토글 방지)
    if (selectedKeys.length === 0) {
      // 이미 선택된 메뉴가 있고, 같은 메뉴를 다시 클릭한 경우 선택 유지
      if (selectedMenu) {
        return;
      }
      // 선택된 메뉴가 없는 경우에만 선택 해제
      setSelectedMenu(null);
      setEditLabel('');
      setEditMenuKey('');
      setEditIconPath('');
      setEditIsActive(true);
      setHasChanges(false);
      return;
    }
    const findMenuById = (items: Menu[], id: number): Menu | null => {
      for (const item of items) {
        if (item.id === id) return item;
        if (item.children) {
          const found = findMenuById(item.children, id);
          if (found) return found;
        }
      }
      return null;
    };
    const selectedId = Number(selectedKeys[0]);
    // 같은 메뉴를 다시 클릭한 경우 선택 유지
    if (selectedMenu && selectedMenu.id === selectedId) {
      return;
    }
    const menu = findMenuById(menus, selectedId);
    if (menu) {
      setSelectedMenu(menu);
      setEditLabel(menu.label);
      // 자식이 있는 경우 자동으로 URL 생성
      const menuHasChildren = menu.children && menu.children.length > 0;
      if (menuHasChildren) {
        setEditMenuKey(`/parent-menu-${menu.id}`);
      } else {
        setEditMenuKey(menu.key);
      }
      setEditIconPath(menu.icon_path || '');
      setEditIsActive(menu.is_active);
      setHasChanges(false);
    } else {
      setSelectedMenu(null);
    }
  };

  // 변경 감지
  useEffect(() => {
    if (selectedMenu) {
      // 자식이 있는 경우 URL 변경은 무시 (자동 설정되므로)
      const menuHasChildren = selectedMenu.children && selectedMenu.children.length > 0;
      const changed = 
        editLabel !== selectedMenu.label ||
        (!menuHasChildren && editMenuKey !== selectedMenu.key) ||
        editIconPath !== (selectedMenu.icon_path || '') ||
        editIsActive !== selectedMenu.is_active;
      setHasChanges(changed);
    }
  }, [editLabel, editMenuKey, editIconPath, editIsActive, selectedMenu]);

  // 상세정보 수정 저장
  const handleDetailUpdate = async () => {
    if (!selectedMenu || !hasChanges) return;
    
    // 자식이 있는 경우 URL을 자동 생성
    const menuHasChildren = selectedMenu.children && selectedMenu.children.length > 0;
    const finalMenuKey = menuHasChildren ? `/parent-menu-${selectedMenu.id}` : editMenuKey;
    
    const updateData: MenuUpdateRequest = {
      label: editLabel,
      menu_key: finalMenuKey,
      icon_path: editIconPath || '',
      is_active: editIsActive,
    };
    
    try {
      // 백엔드 업데이트 먼저 처리
      await updateMenu(selectedMenu.id, updateData);
      
      // 로컬 상태 업데이트
      setSelectedMenu({
        ...selectedMenu,
        label: editLabel,
        key: finalMenuKey,
        icon_path: editIconPath || undefined,
        is_active: editIsActive,
      });
      
      message.success('메뉴가 수정되었습니다.');
      setHasChanges(false);
      
      // 백엔드 업데이트 성공 후 좌측 사이드 메뉴 새로고침 이벤트 발생
      window.dispatchEvent(new CustomEvent('menuUpdated'));
      
      // 메뉴 목록 새로고침 (백그라운드)
      fetchMenus().catch((error) => {
        console.error('메뉴 목록 새로고침 실패:', error);
      });
    } catch (error) {
      console.error('메뉴 수정 실패:', error);
      message.error('메뉴 수정에 실패했습니다.');
    }
  };

  // 메뉴 구조 변경사항 확인
  const hasMenuChanges = useMemo(() => {
    if (originalMenus.length === 0 || menus.length === 0) return false;
    
    // 메뉴를 평탄화하여 비교
    const flattenMenus = (items: Menu[]): Menu[] => {
      const result: Menu[] = [];
      const traverse = (item: Menu) => {
        result.push({
          id: item.id,
          parent_id: item.parent_id,
          sort_order: item.sort_order,
        } as Menu);
        if (item.children) {
          item.children.forEach(traverse);
        }
      };
      items.forEach(traverse);
      return result;
    };
    
    const originalFlat = flattenMenus(originalMenus);
    const currentFlat = flattenMenus(menus);
    
    if (originalFlat.length !== currentFlat.length) return true;
    
    // ID로 정렬하여 비교
    originalFlat.sort((a, b) => a.id - b.id);
    currentFlat.sort((a, b) => a.id - b.id);
    
    for (let i = 0; i < originalFlat.length; i++) {
      const original = originalFlat[i];
      const current = currentFlat[i];
      if (original.id !== current.id) return true;
      if (original.parent_id !== current.parent_id) return true;
      if (original.sort_order !== current.sort_order) return true;
    }
    
    // 부모별로 그룹화하여 순서 비교
    const groupByParent = (items: Menu[]): Map<number | undefined, number[]> => {
      const map = new Map<number | undefined, number[]>();
      items.forEach(item => {
        const parentId = item.parent_id;
        if (!map.has(parentId)) {
          map.set(parentId, []);
        }
        map.get(parentId)!.push(item.id);
      });
      return map;
    };
    
    const originalGroups = groupByParent(originalFlat);
    const currentGroups = groupByParent(currentFlat);
    
    for (const [parentId, originalIds] of originalGroups) {
      const currentIds = currentGroups.get(parentId) || [];
      if (originalIds.length !== currentIds.length) return true;
      if (JSON.stringify(originalIds) !== JSON.stringify(currentIds)) return true;
    }
    
    return false;
  }, [menus, originalMenus]);

  // 전역 상태에 변경사항 저장 (다른 컴포넌트에서 접근 가능하도록)
  useEffect(() => {
    (window as any).__hasMenuChanges = hasMenuChanges;
    return () => {
      (window as any).__hasMenuChanges = false;
    };
  }, [hasMenuChanges]);

  // 페이지 이탈 경고 (브라우저 탭/창 닫기)
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasMenuChanges) {
        e.preventDefault();
        e.returnValue = ''; // Chrome requires returnValue to be set
        return ''; // Some browsers require return value
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasMenuChanges]);

  const location = useLocation();
  const prevLocationRef = useRef(location.pathname);

  // React Router 네비게이션 변경 감지
  useEffect(() => {
    if (prevLocationRef.current !== location.pathname && hasMenuChanges) {
      const shouldLeave = window.confirm('저장하지 않은 변경사항이 있습니다. 정말로 페이지를 떠나시겠습니까?');
      if (!shouldLeave) {
        // 페이지 이동 취소 (뒤로 가기)
        window.history.pushState(null, '', prevLocationRef.current);
      } else {
        prevLocationRef.current = location.pathname;
      }
    } else {
      prevLocationRef.current = location.pathname;
    }
  }, [location.pathname, hasMenuChanges]);

  // 트리 순서 저장 (추가, 삭제, 순서 변경 모두 포함)
  const handleSaveOrder = async () => {
    if (!hasMenuChanges) {
      message.info('변경된 내용이 없습니다.');
      return;
    }

    try {
      // 모든 노드의 sort_order를 인덱스로 업데이트
      const updateSortOrders = (items: Menu[], parentId?: number): void => {
        items.forEach((item, index) => {
          (item as Menu).parent_id = parentId;
          (item as Menu).sort_order = index;
          if (item.children) {
            updateSortOrders(item.children as Menu[], item.id);
          }
        });
      };
      
      const data = JSON.parse(JSON.stringify(menus)) as Menu[];
      updateSortOrders(data);

      // 새로 추가된 메뉴와 기존 메뉴를 분리
      const newMenus: Menu[] = [];
      const existingMenus: Menu[] = [];
      const deletedMenuIds: number[] = [];

      const collectMenus = (items: Menu[]) => {
        items.forEach(item => {
          // 자식이 있는 경우 URL을 자동으로 생성
          const itemHasChildren = item.children && item.children.length > 0;
          if (itemHasChildren && item.id > 0) {
            item.key = `/parent-menu-${item.id}`;
          }
          
          if (item.id < 0) {
            // 새로 추가된 메뉴 (음수 ID)
            newMenus.push(item);
          } else {
            // 기존 메뉴
            existingMenus.push(item);
          }
          if (item.children) {
            collectMenus(item.children);
          }
        });
      };
      collectMenus(data);

      // 삭제된 메뉴 ID 찾기
      const originalMenuIds = new Set<number>();
      const traverseOriginal = (items: Menu[]) => {
        items.forEach(item => {
          originalMenuIds.add(item.id);
          if (item.children) {
            traverseOriginal(item.children);
          }
        });
      };
      traverseOriginal(originalMenus);

      const currentMenuIds = new Set<number>();
      const traverseCurrent = (items: Menu[]) => {
        items.forEach(item => {
          if (item.id > 0) {
            currentMenuIds.add(item.id);
          }
          if (item.children) {
            traverseCurrent(item.children);
          }
        });
      };
      traverseCurrent(data);

      originalMenuIds.forEach(id => {
        if (!currentMenuIds.has(id)) {
          deletedMenuIds.push(id);
        }
      });

      // 3. 기존 메뉴의 순서 및 부모 관계 업데이트
      const updateMenus = async (items: Menu[]) => {
        for (const item of items) {
          if (item.id > 0) {
            // 기존 메뉴만 업데이트
            await updateMenu(item.id, {
              parent_id: item.parent_id,
              sort_order: item.sort_order,
            });
          }
          if (item.children) {
            await updateMenus(item.children);
          }
        }
      };

      // 알림창 표시 (상태 기반)
      setAlertMessage({ type: 'success', message: '변경사항이 저장되었습니다.' });
      
      // 즉시 이벤트 발생 (낙관적 업데이트 - 사용자 경험 개선)
      window.dispatchEvent(new CustomEvent('menuUpdated'));
      
      // 저장 작업 실행 (병렬 처리로 최적화)
      (async () => {
        try {
          // 1. 삭제된 메뉴 삭제 (병렬 처리)
          const deletePromises = deletedMenuIds.map(menuId => deleteMenu(menuId));
          await Promise.all(deletePromises);

          // 2. 새로 추가된 메뉴 생성 (순차적으로 처리하여 ID 받기)
          const createdMenuMap = new Map<number, number>(); // 임시 ID -> 실제 ID 매핑
          for (const menu of newMenus) {
            const menuHasChildren = menu.children && menu.children.length > 0;
            const createData: MenuCreateRequest = {
              menu_key: menuHasChildren ? '/parent-menu-temp' : menu.key, // 임시 URL (나중에 업데이트)
              label: menu.label,
              icon_path: menu.icon_path,
              parent_id: menu.parent_id,
              sort_order: menu.sort_order,
              is_active: menu.is_active,
            };
            const createdMenu = await createMenu(createData);
            createdMenuMap.set(menu.id, createdMenu.id);
            
            // 자식이 있는 경우 생성된 ID로 URL 업데이트
            if (menuHasChildren) {
              await updateMenu(createdMenu.id, {
                menu_key: `/parent-menu-${createdMenu.id}`,
              });
            }
          }

          // 3. 기존 메뉴의 순서 및 부모 관계 업데이트 (병렬 처리)
          // 모든 업데이트 작업을 수집
          const updatePromises: Promise<any>[] = [];
          const collectUpdates = (items: Menu[]) => {
            items.forEach(item => {
              if (item.id > 0) {
                // 자식이 있는 경우 URL도 함께 업데이트
                const itemHasChildren = item.children && item.children.length > 0;
                const updateData: any = {
                  parent_id: item.parent_id,
                  sort_order: item.sort_order,
                };
                if (itemHasChildren) {
                  updateData.menu_key = `/parent-menu-${item.id}`;
                }
                updatePromises.push(updateMenu(item.id, updateData));
              }
              if (item.children) {
                collectUpdates(item.children);
              }
            });
          };
          collectUpdates(data);
          await Promise.all(updatePromises);
          
          // 저장 완료 후 이벤트 재발생 (최신 데이터 반영)
          window.dispatchEvent(new CustomEvent('menuUpdated'));
          
          // 백엔드에서 최신 데이터 다시 가져오기 (백그라운드에서 처리)
          fetchMenus().catch((error) => {
            console.error('메뉴 목록 새로고침 실패:', error);
          });
        } catch (error) {
          console.error('[MenuList] 메뉴 저장 실패:', error);
          setAlertMessage({ type: 'error', message: '메뉴 저장에 실패했습니다.' });
          setTimeout(() => {
            setAlertMessage(null);
          }, 3000);
        }
      })();
      
      // 3초 후 알림 자동 닫기
      setTimeout(() => {
        setAlertMessage(null);
      }, 3000);
      
    } catch (error) {
      console.error('메뉴 저장 실패:', error);
      // 알림창 표시 (상태 기반)
      setAlertMessage({ type: 'error', message: '메뉴 저장에 실패했습니다.' });
      
      // 3초 후 알림 자동 닫기
      setTimeout(() => {
        setAlertMessage(null);
      }, 3000);
    }
  };

  // 트리 드래그 앤 드롭 핸들러
  const handleDrop: TreeProps['onDrop'] = (info) => {
    const dropKey = info.node.key;
    const dragKey = info.dragNode.key;
    
    // 같은 위치면 무시
    if (dropKey === dragKey) {
      return;
    }

    const dropPos = info.node.pos.split('-');
    const dropPosition = info.dropPosition - Number(dropPos[dropPos.length - 1]);

    const loop = (data: Menu[], key: React.Key, callback: (node: Menu, i: number, data: Menu[], parent?: Menu[]) => void, parent?: Menu[]) => {
      for (let i = 0; i < data.length; i++) {
        if (data[i].id === Number(key)) {
          return callback(data[i], i, data, parent);
        }
        if (data[i].children) {
          loop(data[i].children!, key, callback, data);
        }
      }
    };

    const data = JSON.parse(JSON.stringify(menus)) as Menu[]; // deep clone
    let dragObj: Menu | undefined = undefined;
    
    // 드래그된 노드 찾기 및 제거
    loop(data, dragKey, (item, index, arr) => {
      arr.splice(index, 1);
      dragObj = item;
    });

    if (!dragObj) {
      message.error('드래그된 메뉴를 찾을 수 없습니다.');
      return;
    }

    const draggedMenu = dragObj as Menu;

    if (!info.dropToGap) {
      // 자식으로 추가
      loop(data, dropKey, (item) => {
        item.children = item.children || [];
        draggedMenu.parent_id = item.id;
        draggedMenu.sort_order = item.children.length;
        item.children.push(draggedMenu);
      });
    } else {
      // 형제로 추가
      let ar: Menu[] = [];
      let i: number = 0;
      let targetParent: Menu[] | undefined = undefined;
      
      loop(data, dropKey, (_item, index, arr, parent) => {
        ar = arr;
        i = index;
        targetParent = parent || arr;
      });
      
      if (dropPosition === -1) {
        // 앞에 추가
        ar.splice(i, 0, draggedMenu);
      } else {
        // 뒤에 추가
        ar.splice(i + 1, 0, draggedMenu);
      }
      
      // 부모 ID 설정
      if (targetParent === data) {
        // 최상위 레벨
        draggedMenu.parent_id = undefined;
      } else {
        // 부모 찾기
        const findParent = (items: Menu[], target: Menu[]): Menu | undefined => {
          for (const item of items) {
            if (item.children === target) {
              return item;
            }
            if (item.children) {
              const found = findParent(item.children, target);
              if (found) return found;
            }
          }
          return undefined;
        };
        const parentMenu = findParent(data, targetParent || []);
        draggedMenu.parent_id = parentMenu?.id;
      }
    }

    // 모든 노드의 sort_order를 인덱스로 업데이트
    const updateSortOrders = (items: Menu[], parentId?: number): void => {
      items.forEach((item, index) => {
        (item as Menu).parent_id = parentId;
        (item as Menu).sort_order = index;
        if (item.children) {
          updateSortOrders(item.children as Menu[], item.id);
        }
      });
    };
    updateSortOrders(data);

    // 즉시 로컬 상태 업데이트 (시각적 반영만, DB 저장은 저장 버튼으로)
    setMenus(data);
    
    // 선택된 메뉴가 자식을 가지게 되었는지 확인하고 URL 업데이트
    if (selectedMenu) {
      const findUpdatedMenu = (items: Menu[], id: number): Menu | null => {
        for (const item of items) {
          if (item.id === id) return item;
          if (item.children) {
            const found = findUpdatedMenu(item.children, id);
            if (found) return found;
          }
        }
        return null;
      };
      const updatedSelectedMenu = findUpdatedMenu(data, selectedMenu.id);
      if (updatedSelectedMenu) {
        setSelectedMenu(updatedSelectedMenu);
        const menuHasChildren = updatedSelectedMenu.children && updatedSelectedMenu.children.length > 0;
        if (menuHasChildren) {
          setEditMenuKey(`/parent-menu-${updatedSelectedMenu.id}`);
        }
      }
    }
  };


  // 검색 필터링된 트리 데이터
  const filteredTreeData = useMemo((): TreeDataNode[] => {
    const filterTree = (items: Menu[]): TreeDataNode[] => {
      return items
        .filter(item => {
          const matchesSearch = !searchText || 
            item.label.toLowerCase().includes(searchText.toLowerCase()) ||
            item.key.toLowerCase().includes(searchText.toLowerCase());
          return matchesSearch;
        })
        .map(item => ({
          key: item.id,
          title: (
            <Flex justify="space-between" align="center" style={{ width: '100%' }}>
              <span>{item.label}</span>
              <Button
                type="text"
                size="small"
                icon={<MinusCircleFilled style={{ color: '#ff4d4f' }} />}
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(item.id);
                }}
                style={{ padding: '0 4px', height: 'auto' }}
              />
            </Flex>
          ),
          children: item.children ? filterTree(item.children) : undefined,
        }));
    };
    return filterTree(menus);
  }, [menus, searchText, handleDelete]);


  return (
    <StyledFlex vertical>
      {/* 알림 표시 */}
      {alertMessage && (
        <Alert
          message={alertMessage.message}
          type={alertMessage.type}
          showIcon
          closable
          onClose={() => setAlertMessage(null)}
          style={{
            position: 'fixed',
            top: 20,
            right: 20,
            zIndex: 9999,
            minWidth: 300,
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
          }}
        />
      )}
      
      {/* 상단 액션 바 */}
      <ActionBarWrapper>
        <Text style={{ fontWeight: '500', fontSize: '16px', whiteSpace: 'nowrap' }}>
          메뉴 관리
        </Text>
      </ActionBarWrapper>

      {/* 메인 컨텐츠 영역 */}
      <TableWrapper>
        <Flex flex={1} style={{ alignItems: 'flex-start', overflow: 'hidden' }} gap={24}>
          {/* 좌측: 메뉴 트리 */}
          <Flex
            style={{
              height: '100%',
              border: '1px solid #D9D9D9',
              width: '340px',
              padding: '8px 12px',
              borderRadius: '8px',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <Input
              placeholder="메뉴명 또는 키로 검색"
              allowClear
              value={searchText}
              onChange={(e) => handleSearch(e.target.value)}
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              style={{ width: '100%', marginBottom: '12px', flexShrink: 0 }}
            />
            <TreeWrapper style={{ flex: 1, overflow: 'auto', minHeight: 0, width: '100%' }}>
              {filteredTreeData.length > 0 ? (
                <Tree
                  style={{ fontSize: '13px', width: '100%', flex: 1 }}
                  autoExpandParent
                  defaultExpandAll
                  blockNode
                  draggable
                  fieldNames={{ title: 'title', key: 'key', children: 'children' }}
                  treeData={filteredTreeData}
                  selectedKeys={selectedMenu ? [selectedMenu.id] : []}
                  expandedKeys={expandedKeys}
                  onSelect={handleSelect}
                  onExpand={(keys) => setExpandedKeys(keys.map((key) => String(key)))}
                  onDrop={handleDrop}
                />
              ) : (
                <Empty description="메뉴가 없습니다." style={{ marginTop: '40px' }} />
              )}
            </TreeWrapper>
            {/* 트리 하단 버튼 - 하단 고정 */}
            <Flex style={{ height: '40px', marginTop: 'auto', borderTop: '1px solid #f0f0f0', flexShrink: 0 }}>
              <Flex flex={1} align="center" justify="center">
                <Button
                  type="text"
                  icon={<PlusOutlined />}
                  onClick={handleAdd}
                >
                  추가
                </Button>
              </Flex>
              <Divider type="vertical" style={{ margin: '0px', height: '100%' }} />
              <Flex flex={1} align="center" justify="center">
                <Button
                  type="text"
                  icon={<SaveOutlined />}
                  onClick={handleSaveOrder}
                  disabled={!hasMenuChanges}
                >
                  저장
                </Button>
              </Flex>
            </Flex>
          </Flex>

          {/* 우측: 상세 정보 */}
          <Flex
            vertical
            flex={1}
            style={{
              minWidth: 0,
              overflow: 'hidden',
              height: '100%',
            }}
          >
            {selectedMenu ? (
              <DetailContainer>
                <Flex align="center" justify="space-between" style={{ marginBottom: '20px' }}>
                  <Text style={{ fontWeight: '500', fontSize: '16px' }}>상세 정보</Text>
                </Flex>
                <DetailItem>
                  <strong>URL</strong>
                  <Input
                    value={editMenuKey}
                    onChange={(e) => setEditMenuKey(e.target.value)}
                    placeholder="/admin/menu"
                    style={{ marginTop: '4px', width: '100%' }}
                    disabled={hasChildren}
                  />
                  {hasChildren && (
                    <Text type="secondary" style={{ fontSize: '12px', marginTop: '4px', display: 'block' }}>
                      * 자식 메뉴가 있는 경우 URL은 자동으로 설정됩니다.
                    </Text>
                  )}
                </DetailItem>
                <DetailItem>
                  <strong>메뉴명</strong>
                  <div style={{ marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div
                      onClick={() => setIsIconModalOpen(true)}
                      style={{
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '32px',
                        height: '32px',
                        border: '1px solid #d9d9d9',
                        borderRadius: '4px',
                        flexShrink: 0,
                      }}
                    >
                      {(() => {
                        if (editIconPath) {
                          const selectedIcon = iconList.find(icon => icon.name === editIconPath);
                          if (selectedIcon) {
                            const IconComponent = selectedIcon.component;
                            return <IconComponent style={{ fontSize: '18px' }} />;
                          }
                        }
                        return <span style={{ fontSize: '12px', color: '#bfbfbf' }}>선택</span>;
                      })()}
                    </div>
                    <Input
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                      style={{ flex: 1 }}
                    />
                  </div>
                </DetailItem>
                <DetailItem>
                  <strong>상태</strong>
                  <Radio.Group
                    value={editIsActive}
                    onChange={(e) => setEditIsActive(e.target.value)}
                    style={{ marginTop: '4px' }}
                  >
                    <Radio value={true}>활성</Radio>
                    <Radio value={false}>비활성</Radio>
                  </Radio.Group>
                </DetailItem>
                <DetailItem>
                  <Flex justify="space-between" align="flex-start" style={{ position: 'relative' }}>
                    <div style={{ flex: 1 }}>
                      <strong>수정자</strong>
                      <div style={{ marginTop: '4px' }}>{selectedMenu.updated_by || '-'}</div>
                    </div>
                    <DividerWrapper />
                    <div style={{ flex: 1 }}>
                      <strong>수정일</strong>
                      <div style={{ marginTop: '4px' }}>{selectedMenu.updated_at ? new Date(selectedMenu.updated_at).toLocaleString('ko-KR') : '-'}</div>
                    </div>
                  </Flex>
                </DetailItem>
                <DetailItem>
                  <Flex justify="space-between" align="flex-start" style={{ position: 'relative' }}>
                    <div style={{ flex: 1 }}>
                      <strong>생성자</strong>
                      <div style={{ marginTop: '4px' }}>{selectedMenu.created_by || '-'}</div>
                    </div>
                    <DividerWrapper />
                    <div style={{ flex: 1 }}>
                      <strong>생성일</strong>
                      <div style={{ marginTop: '4px' }}>{selectedMenu.created_at ? new Date(selectedMenu.created_at).toLocaleString('ko-KR') : '-'}</div>
                    </div>
                  </Flex>
                </DetailItem>
                
                {/* 우측 하단 수정 버튼 */}
                <ActionButtons>
                  <Button
                    icon={<EditOutlined />}
                    onClick={handleDetailUpdate}
                    disabled={!hasChanges}
                    type="primary"
                  >
                    저장
                  </Button>
                </ActionButtons>
              </DetailContainer>
            ) : (
              <Flex flex={1} align="center" justify="center" style={{ color: '#999' }}>
                <Empty description="메뉴를 선택해 주세요." />
              </Flex>
            )}
          </Flex>
        </Flex>
      </TableWrapper>

      {/* 아이콘 선택 모달 */}
      <Modal
        title="아이콘 선택"
        open={isIconModalOpen}
        onCancel={() => setIsIconModalOpen(false)}
        centered
        footer={[
          <Button key="cancel" onClick={() => setIsIconModalOpen(false)}>
            취소
          </Button>,
          <Button
            key="none"
            onClick={() => {
              setEditIconPath('');
              setIsIconModalOpen(false);
            }}
          >
            사용안함
          </Button>,
        ]}
        width={600}
      >
        <div style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(6, 1fr)', 
          gap: '12px',
          maxHeight: '400px',
          overflowY: 'auto',
          padding: '8px',
        }}>
          {iconList.map((icon) => {
            const IconComponent = icon.component;
            const isSelected = editIconPath === icon.name;
            return (
              <Button
                key={icon.name}
                type={isSelected ? 'primary' : 'default'}
                icon={<IconComponent />}
                onClick={() => {
                  setEditIconPath(icon.name);
                  setIsIconModalOpen(false);
                }}
                style={{
                  height: '50px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  border: isSelected ? '2px solid #1890ff' : '1px solid #d9d9d9',
                  backgroundColor: isSelected ? '#e6f7ff' : '#fff',
                }}
                title={icon.name}
              >
                <span style={{ fontSize: '10px', marginTop: '4px' }}>{icon.name.replace('Outlined', '')}</span>
              </Button>
            );
          })}
        </div>
      </Modal>

    </StyledFlex>
  );
};

const StyledFlex = styled(Flex)`
  height: 100%;
  overflow: hidden;
`;

const ActionBarWrapper = styled.div`
  padding: 16px 20px;
  background-color: #fff;
  border-bottom: 1px solid #d9d9d9;
  border-radius: 6px 6px 0 0;
`;

const TableWrapper = styled.div`
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-radius: 0 0 6px 6px;
  background-color: #fff;
  padding: 16px;
  width: 100%;
`;

const DetailContainer = styled.div`
  padding: 20px;
  background: #fff;
  border-radius: 6px;
  border: 1px solid #d9d9d9;
  height: 100%;
  overflow: auto;
  display: flex;
  flex-direction: column;
  position: relative;
`;

const DetailItem = styled.div`
  margin-bottom: 12px;
  padding-bottom: 12px;
  padding-left: 10px;
  border-bottom: 1px solid #f0f0f0;
  
  &:last-child {
    border-bottom: none;
    margin-bottom: 60px;
  }
  
  strong {
    display: block;
    margin-bottom: 4px;
    color: #666;
    font-weight: 500;
  }
`;

const DividerWrapper = styled.div`
  width: 1px;
  margin: 0 16px;
  position: relative;
  align-self: stretch;
  
  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 1px;
    background-color: #d9d9d9;
  }
`;

const ActionButtons = styled.div`
  position: absolute;
  bottom: 20px;
  right: 20px;
  display: flex;
  gap: 8px;
`;

const TreeWrapper = styled(Flex)`
  .ant-tree {
    width: 100%;
  }
  
  .ant-tree-treenode {
    padding-bottom: 1px;
    
    &:last-child {
      padding-bottom: 0;
    }
  }
`;

export default MenuList;
