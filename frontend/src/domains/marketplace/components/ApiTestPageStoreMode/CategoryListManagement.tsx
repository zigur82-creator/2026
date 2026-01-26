/**
 * 카테고리 목록 관리 컴포넌트
 */
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Button, Space, message, Empty, Flex, Typography, Tree, Input, Spin, Modal, Tooltip } from 'antd';
import { SearchOutlined, ReloadOutlined, QuestionCircleOutlined, CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined } from '@ant-design/icons';
import { PageLayout, TableActionBar, TableWrapper } from '../../../../shared/components/layout';
import { categoryApi, type CategoryNode } from '../../api/category';
import type { MarketplaceSetting } from '../../api/marketplaceSetting';
import type { StoreDetail } from './types';
import type { TreeDataNode } from 'antd';
import ApiDetailModal from '../ApiDetailModal';
import { apiClient } from '../../../../shared/api/client';
import { createCoupangRequestHeaders } from '../../../../shared/utils/coupang';
import { getCoupangApiStructure } from './constants';
import '../ApiTestPage.css';
import { getBaseUrl } from './utils';
import { metaSearchHistoryApi } from '../../api/metaSearchHistory';
import { toast } from 'react-toastify';
import { Toast } from '../../../../shared/components/base';

const { Text } = Typography;


interface CategoryListManagementProps {
  selectedStore: MarketplaceSetting;
  selectedStoreDetail: StoreDetail;
  breadcrumb?: string;
}

const CategoryListManagement: React.FC<CategoryListManagementProps> = ({
  selectedStore,
  selectedStoreDetail,
  breadcrumb,
}) => {
  const [loading, setLoading] = useState(false);
  const [categoryData, setCategoryData] = useState<CategoryNode | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([]);
  const [searchText, setSearchText] = useState('');
  const [debouncedSearchText, setDebouncedSearchText] = useState('');
  const [autoExpandParent, setAutoExpandParent] = useState(true);
  
  // breadcrumb 상태 관리
  const [currentBreadcrumb, setCurrentBreadcrumb] = useState<string>(
    breadcrumb || `${selectedStore?.marketplace_name || ''} > 카테고리 > 카테고리 목록`
  );
  
  // breadcrumb prop 변경 시 업데이트
  useEffect(() => {
    if (breadcrumb) {
      setCurrentBreadcrumb(breadcrumb);
    }
  }, [breadcrumb]);
  
  // 메타정보 상세보기 모달 상태
  const [metaDetailVisible, setMetaDetailVisible] = useState(false);
  const [metaDetailData, setMetaDetailData] = useState<any>(null);
  const [metaLoading, setMetaLoading] = useState(false);
  const [errorModalVisible, setErrorModalVisible] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  
  // 카테고리 유효성 검사 상태 관리 (categoryId -> 'loading' | 'success' | 'error')
  const [validationStatus, setValidationStatus] = useState<Record<string, 'loading' | 'success' | 'error'>>({});
  
  // 툴팁 표시 상태 관리 (categoryId -> boolean)
  const [tooltipVisible, setTooltipVisible] = useState<Record<string, boolean>>({});
  
  // 툴팁 타이머 관리 (categoryId -> NodeJS.Timeout)
  const tooltipTimersRef = useRef<Record<string, NodeJS.Timeout>>({});

  // 카테고리 유효성 검사 함수 (convertToTreeNodes보다 먼저 정의)
  const handleValidateCategory = useCallback(async (categoryId: string) => {
    if (!categoryId.trim()) {
      message.warning('카테고리 ID를 입력해주세요.');
      return;
    }

    // 로딩 상태 설정
    setValidationStatus((prev) => ({
      ...prev,
      [categoryId]: 'loading',
    }));

    try {
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      const apiStructure = getCoupangApiStructure();
      
      // 카테고리 유효성 검사 API 경로 찾기
      let apiPath = '';
      for (const category of apiStructure) {
        const api = category.apis.find(a => a.id === 'validate-category');
        if (api) {
          apiPath = api.path.replace('{displayCategoryCode}', categoryId);
          break;
        }
      }

      if (!apiPath) {
        message.error('카테고리 유효성 검사 API 경로를 찾을 수 없습니다.');
        setValidationStatus((prev) => ({
          ...prev,
          [categoryId]: 'error',
        }));
        return;
      }

      const proxyPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
      const proxyUrl = `/api/marketplace/proxy${proxyPath}`;

      const requestHeaders: Record<string, string> = {};
      if (selectedStore.marketplace_type === 'Coupang' && selectedStoreDetail.api_key && selectedStoreDetail.api_secret) {
        const coupangHeaders = createCoupangRequestHeaders(
          selectedStoreDetail.api_key,
          selectedStoreDetail.api_secret
        );
        Object.assign(requestHeaders, coupangHeaders);
      }
      requestHeaders['X-Target-Base-Url'] = baseUrl;

      const response = await apiClient.get(proxyUrl, { headers: requestHeaders });
      
      // 응답이 성공적으로 왔으면 성공으로 표시
      if (response.status === 200) {
        setValidationStatus((prev) => ({
          ...prev,
          [categoryId]: 'success',
        }));
        toast.success('카테고리 유효성 검사가 완료되었습니다.', {
          position: 'top-right',
          autoClose: 3000,
        });
      } else {
        setValidationStatus((prev) => ({
          ...prev,
          [categoryId]: 'error',
        }));
        toast.error('카테고리 유효성 검사에 실패했습니다.', {
          position: 'top-right',
          autoClose: 5000,
        });
      }
    } catch (error: any) {
      console.error('카테고리 유효성 검사 실패:', error);
      
      // 에러 상태로 표시
      setValidationStatus((prev) => ({
        ...prev,
        [categoryId]: 'error',
      }));
      
      let errorMessage = '카테고리 유효성 검사에 실패했습니다.';
      
      if (error?.response) {
        const status = error.response.status;
        const data = error.response.data;
        const responseMessage = 
          data?.message || 
          data?.error?.message || 
          data?.error || 
          data?.detail ||
          (typeof data === 'string' ? data : null);
        
        if (status === 404) {
          errorMessage = responseMessage || `카테고리 코드(${categoryId})를 찾을 수 없습니다.`;
        } else if (status === 400) {
          errorMessage = responseMessage || `잘못된 요청입니다. 카테고리 코드(${categoryId})를 확인해주세요.`;
        } else if (status === 401 || status === 403) {
          errorMessage = responseMessage || '인증에 실패했습니다. API 키를 확인해주세요.';
        } else if (status >= 500) {
          errorMessage = responseMessage || '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
        } else {
          errorMessage = responseMessage || `카테고리 유효성 검사에 실패했습니다. (상태 코드: ${status})`;
        }
      } else if (error?.message) {
        errorMessage = error.message;
      }
      
      // 토스트로 에러 메시지 표시 (우측 상단)
      toast.error(errorMessage, {
        position: 'top-right',
        autoClose: 5000,
      });
    }
  }, [selectedStore, selectedStoreDetail]);

  // 카테고리 데이터를 트리 노드로 변환 (validationStatus에 의존)
  const convertToTreeNodes = useCallback((category: CategoryNode | null): TreeDataNode[] => {
    if (!category) return [];

    const convertNode = (node: CategoryNode): TreeDataNode & { searchText?: string; originalNode?: CategoryNode } => {
      const categoryCode = node.displayCategoryCode || node.displayItemCategoryCode || 0;
      // 검색을 위한 텍스트 생성 (이름, 코드, 상태 포함)
      const searchText = `${node.name} ${categoryCode} ${node.status}`.toLowerCase();
      
      // 최하위 노드인지 확인 (자식이 없으면 최하위 노드)
      const isLeaf = !node.child || node.child.length === 0;
      
      const categoryId = String(categoryCode);
      const validationState = validationStatus[categoryId];
      
      const title = (
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Text>{node.name}</Text>
          <Text type="secondary" style={{ fontSize: '12px' }}>
            ({categoryCode})
          </Text>
          {/* 최하위 노드이고 ACTIVE 상태일 때만 메타정보 버튼 및 유효성 검사 아이콘 표시 */}
          {isLeaf && node.status === 'ACTIVE' && (
            <>
              {/* 메타정보 버튼 */}
              <Button
                type="link"
                size="small"
                className="meta-info-button"
                style={{ 
                  padding: '0 4px',
                  height: 'auto',
                  fontSize: '12px',
                  color: '#3F72F0',
                  transition: 'all 0.2s ease',
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  const categoryName = node.name;
                  fetchMetaInformation(categoryId, categoryName);
                }}
              >
                메타정보
              </Button>
              {/* 유효성 검사 아이콘 (맨 마지막) */}
              <Tooltip 
                title="카테고리 유효성 검사"
                open={tooltipVisible[categoryId]}
                onOpenChange={(visible) => {
                  if (visible) {
                    // 마우스 오버 시 툴팁 표시 및 3초 후 자동 닫기
                    setTooltipVisible((prev) => ({
                      ...prev,
                      [categoryId]: true,
                    }));
                    
                    // 기존 타이머가 있으면 클리어
                    if (tooltipTimersRef.current[categoryId]) {
                      clearTimeout(tooltipTimersRef.current[categoryId]);
                    }
                    
                    // 3초 후 툴팁 닫기
                    tooltipTimersRef.current[categoryId] = setTimeout(() => {
                      setTooltipVisible((prev) => ({
                        ...prev,
                        [categoryId]: false,
                      }));
                      delete tooltipTimersRef.current[categoryId];
                    }, 3000);
                  } else {
                    // 마우스 아웃 시 즉시 닫기
                    setTooltipVisible((prev) => ({
                      ...prev,
                      [categoryId]: false,
                    }));
                    
                    // 타이머 클리어
                    if (tooltipTimersRef.current[categoryId]) {
                      clearTimeout(tooltipTimersRef.current[categoryId]);
                      delete tooltipTimersRef.current[categoryId];
                    }
                  }
                }}
              >
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    handleValidateCategory(categoryId);
                  }}
                  style={{
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    fontSize: '16px',
                    transition: 'all 0.2s ease',
                  }}
                >
                  {validationState === 'loading' ? (
                    <LoadingOutlined style={{ color: '#1890ff' }} />
                  ) : validationState === 'success' ? (
                    <CheckCircleOutlined style={{ color: '#52c41a' }} />
                  ) : validationState === 'error' ? (
                    <CloseCircleOutlined style={{ color: '#ff4d4f' }} />
                  ) : (
                    <CheckCircleOutlined style={{ color: '#999', opacity: 0.5 }} />
                  )}
                </span>
              </Tooltip>
            </>
          )}
        </span>
      );

      // 모든 자식 노드 로드 (ACTIVE 상태인 것만 필터링)
      const children =
        node.child && node.child.length > 0
          ? node.child
              .filter((child) => child.status === 'ACTIVE')
              .map((child) => convertNode(child))
          : undefined;

      return {
        title,
        key: String(categoryCode),
        children,
        isLeaf: !node.child || node.child.length === 0,
        searchText, // 검색을 위한 텍스트 저장
        originalNode: node, // 원본 노드 저장
      };
    };

    // ROOT 노드는 제외하고 자식 노드만 반환 (ACTIVE 상태인 것만 필터링)
    if (category.child && category.child.length > 0) {
      return category.child
        .filter((child) => child.status === 'ACTIVE')
        .map((child) => convertNode(child));
    }

    return [];
  }, [validationStatus]);

  // categoryData와 validationStatus가 변경될 때마다 트리 데이터 재생성
  const treeDataMemo = useMemo(() => {
    if (!categoryData) return [];
    return convertToTreeNodes(categoryData);
  }, [categoryData, convertToTreeNodes]);

  // 카테고리 목록 조회 (DB에서만)
  const fetchCategoryList = useCallback(async () => {
    setLoading(true);
    try {
      const response = await categoryApi.getCategories(selectedStore.marketplace_type);
      
      if (response.success && response.data && response.data.child && response.data.child.length > 0) {
        // DB에 데이터가 있으면 표시 (전체 트리 구조)
        setCategoryData(response.data as CategoryNode);
        // 기본값: 모든 노드 축소 상태로 시작
        setExpandedKeys([]);
        setAutoExpandParent(false);
        message.success('카테고리 목록을 조회했습니다.');
      } else {
        setCategoryData(null);
        message.warning('DB에 카테고리 데이터가 없습니다.');
      }
    } catch (error: any) {
      console.error('DB에서 카테고리 목록 조회 실패:', error);
      const errorMessage =
        error?.response?.data?.message || error?.message || '카테고리 목록 조회에 실패했습니다.';
      message.error(errorMessage);
      setCategoryData(null);
    } finally {
      setLoading(false);
    }
  }, [selectedStore.marketplace_type]);

  // 컴포넌트 마운트 시 자동 조회
  useEffect(() => {
    if (selectedStore && selectedStoreDetail) {
      fetchCategoryList();
    }
  }, [selectedStore, selectedStoreDetail, fetchCategoryList]);

  // 컴포넌트 언마운트 시 타이머 정리
  useEffect(() => {
    return () => {
      Object.values(tooltipTimersRef.current).forEach((timer) => {
        if (timer) {
          clearTimeout(timer);
        }
      });
      tooltipTimersRef.current = {};
    };
  }, []);

  // 검색어 디바운싱 (150ms 지연으로 딜레이 감소)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchText(searchText);
    }, 150);

    return () => clearTimeout(timer);
  }, [searchText]);

  // 검색 필터링 (useMemo로 최적화, 성능 개선)
  const filteredTreeData = useMemo(() => {
    if (!debouncedSearchText.trim()) return treeDataMemo;

    const searchLower = debouncedSearchText.toLowerCase().trim();
    
    // 빈 검색어는 전체 반환
    if (!searchLower) return treeDataMemo;
    
    const filterTree = (nodes: TreeDataNode[]): TreeDataNode[] => {
      const result: TreeDataNode[] = [];
      const resultLength = nodes.length;
      
      // 배열 크기를 미리 할당하여 성능 개선
      for (let i = 0; i < resultLength; i++) {
        const node = nodes[i];
        // searchText 속성을 사용하여 검색 (없으면 fallback)
        const nodeSearchText = (node as any).searchText || '';
        const matchesSearch = nodeSearchText.includes(searchLower);
        
        // 자식 노드 필터링 (재귀 호출 최소화)
        let filteredChildren: TreeDataNode[] | undefined;
        if (node.children && node.children.length > 0) {
          filteredChildren = filterTree(node.children);
        }

        // 자식 노드 중 매칭되는 것이 있으면 부모도 표시
        const hasMatchingChildren = filteredChildren && filteredChildren.length > 0;

        if (matchesSearch || hasMatchingChildren) {
          result.push({
            ...node,
            children: filteredChildren,
          } as TreeDataNode);
        }
      }
      return result;
    };

    return filterTree(treeDataMemo);
  }, [treeDataMemo, debouncedSearchText]);

  // 검색 시 자동 확장
  useEffect(() => {
    if (debouncedSearchText) {
      const keys: React.Key[] = [];
      const collectKeys = (nodes: TreeDataNode[]) => {
        nodes.forEach((node) => {
          if (node.children && node.children.length > 0) {
            keys.push(node.key);
            collectKeys(node.children);
          }
        });
      };
      collectKeys(filteredTreeData);
      setExpandedKeys(keys);
      setAutoExpandParent(true);
    } else {
      // 검색이 없을 때는 자동 확장 비활성화
      setAutoExpandParent(false);
    }
  }, [debouncedSearchText, filteredTreeData]);

  // 메타정보 조회 함수
  const fetchMetaInformation = useCallback(async (categoryId: string, categoryName: string) => {
    if (!categoryId.trim()) {
      message.warning('카테고리 ID를 입력해주세요.');
      return;
    }

    // breadcrumb 업데이트
    setCurrentBreadcrumb(
      `${selectedStore?.marketplace_name || ''} > 카테고리 > 메타정보 검색`
    );

    setMetaLoading(true);
    setMetaDetailVisible(false);
    setMetaDetailData(null);
    try {
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      const apiStructure = getCoupangApiStructure();
      
      // 메타정보 API 경로 찾기
      let apiPath = '';
      for (const category of apiStructure) {
        const api = category.apis.find(a => a.id === 'get-category-meta');
        if (api) {
          apiPath = api.path.replace('{displayCategoryCode}', categoryId);
          break;
        }
      }

      if (!apiPath) {
        message.error('메타정보 API 경로를 찾을 수 없습니다.');
        setMetaLoading(false);
        return;
      }

      const proxyPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
      const proxyUrl = `/api/marketplace/proxy${proxyPath}`;

      const requestHeaders: Record<string, string> = {};
      if (selectedStore.marketplace_type === 'Coupang' && selectedStoreDetail.api_key && selectedStoreDetail.api_secret) {
        const coupangHeaders = createCoupangRequestHeaders(
          selectedStoreDetail.api_key,
          selectedStoreDetail.api_secret
        );
        Object.assign(requestHeaders, coupangHeaders);
      }
      requestHeaders['X-Target-Base-Url'] = baseUrl;

      const response = await apiClient.get(proxyUrl, { headers: requestHeaders });
      
      // 응답 데이터 처리
      let metaData: any = null;
      if (response.data?.data) {
        metaData = response.data.data;
      } else if (response.data) {
        metaData = response.data;
      }

      if (metaData) {
        // 메타정보 데이터 설정 및 모달 표시
        setMetaDetailData(metaData);
        setMetaDetailVisible(true);
        
        // 검색 히스토리 저장
        try {
          await metaSearchHistoryApi.createHistory({
            category_id: categoryId,
            category_name: categoryName,
          });
        } catch (error) {
          console.error('검색 히스토리 저장 실패:', error);
          // 히스토리 저장 실패는 무시 (메타정보 조회는 성공)
        }
        
        message.success('메타정보를 조회했습니다.');
        setMetaLoading(false);
      } else {
        // 응답은 성공했지만 데이터가 없는 경우
        const responseMessage = response.data?.message || '메타정보를 찾을 수 없습니다.';
        message.warning(responseMessage);
        setMetaLoading(false);
      }
    } catch (error: any) {
      console.error('메타정보 조회 실패:', error);
      
      // 로딩 상태 먼저 해제 (모달이 가려지지 않도록)
      setMetaLoading(false);
      
      // 에러 메시지 추출
      let errorMessage = '메타정보 조회에 실패했습니다.';
      
      if (error?.response) {
        // HTTP 응답이 있는 경우
        const status = error.response.status;
        const data = error.response.data;
        
        console.log('에러 응답 데이터:', data);
        
        // 다양한 응답 구조 확인
        const responseMessage = 
          data?.message || 
          data?.error?.message || 
          data?.error || 
          data?.detail ||
          (typeof data === 'string' ? data : null);
        
        if (status === 404) {
          errorMessage = responseMessage || `카테고리 코드(${categoryId})에 대한 메타정보를 찾을 수 없습니다.`;
        } else if (status === 400) {
          errorMessage = responseMessage || `잘못된 요청입니다. 카테고리 코드(${categoryId})를 확인해주세요.`;
        } else if (status === 401 || status === 403) {
          errorMessage = responseMessage || '인증에 실패했습니다. API 키를 확인해주세요.';
        } else if (status >= 500) {
          errorMessage = responseMessage || '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
        } else {
          errorMessage = responseMessage || `메타정보 조회에 실패했습니다. (상태 코드: ${status})`;
        }
      } else if (error?.message) {
        // 네트워크 오류 등
        errorMessage = error.message;
      }
      
      console.log('표시할 에러 메시지:', errorMessage);
      
      // 에러 상태 설정하여 모달 표시
      setErrorMessage(errorMessage);
      setErrorModalVisible(true);
      
      // message도 함께 표시 (백업)
      message.error(errorMessage, 5);
    } finally {
      // 모든 경우에 로딩 상태 해제 (성공/실패 모두 처리됨)
      setMetaLoading(false);
    }
  }, [selectedStore, selectedStoreDetail]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: '#fff',
        borderRadius: '6px',
        border: '1px solid #d9d9d9',
        overflow: 'hidden',
      }}
    >
      <PageLayout className="api-test-category-list-layout" style={{ backgroundColor: '#fff' }}>
        <TableActionBar>
          <Flex justify="space-between" align="center" style={{ width: '100%' }}>
            <Space>
              <Text>
                {currentBreadcrumb}
              </Text>
              <Tooltip 
                title="카테고리 목록을 조회하고 검색할 수 있습니다. 카테고리 트리 구조를 확인하고 최하위 노드에서 메타정보를 조회할 수 있습니다."
                styles={{ 
                  root: { maxWidth: '400px' },
                  body: { padding: '8px 24px', lineHeight: '1.6' }
                }}
              >
                <QuestionCircleOutlined style={{ color: '#999', cursor: 'help' }} />
              </Tooltip>
            </Space>
            <Space>
              <Button
                type="primary"
                icon={<ReloadOutlined />}
                onClick={fetchCategoryList}
                loading={loading}
              >
                새로고침
              </Button>
            </Space>
          </Flex>
        </TableActionBar>
        <TableWrapper>
          <div style={{ padding: '25px', backgroundColor: '#fff', height: '100%', overflow: 'auto' }}>
            {/* 검색창 */}
            <div style={{ marginBottom: '24px' }}>
              <Input
                placeholder="카테고리명 또는 코드로 검색"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                size="large"
                allowClear
              />
            </div>

            {/* 카테고리 트리 */}
            {loading && treeDataMemo.length === 0 ? (
              <div
                style={{
                  minHeight: '400px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Empty description="카테고리 목록을 불러오는 중..." />
              </div>
            ) : treeDataMemo.length === 0 ? (
              <div
                style={{
                  minHeight: '400px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Empty description="카테고리 목록이 없습니다." />
              </div>
            ) : filteredTreeData.length === 0 ? (
              <div
                style={{
                  minHeight: '400px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Empty description="검색 결과가 없습니다." />
              </div>
            ) : (
              <div
                style={{
                  padding: '16px',
                  backgroundColor: '#fff',
                  border: '1px solid #d9d9d9',
                  borderRadius: '6px',
                }}
              >
                <Tree
                  treeData={filteredTreeData}
                  expandedKeys={expandedKeys}
                  onExpand={(keys) => {
                    setExpandedKeys(keys);
                    // 사용자가 수동으로 확장/축소할 때는 자동 확장 비활성화
                    setAutoExpandParent(false);
                  }}
                  onSelect={(_selectedKeys, _info) => {
                    // 노드 선택은 메타정보 버튼 클릭으로 처리하므로 여기서는 아무것도 하지 않음
                  }}
                  autoExpandParent={autoExpandParent}
                  blockNode
                  style={{ fontSize: '14px' }}
                  height={600} // 고정 높이로 가상 스크롤링 활성화
                  virtual
                />
              </div>
            )}
          </div>
        </TableWrapper>
      </PageLayout>
      
      {/* 메타정보 조회 로딩 오버레이 */}
      {metaLoading && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.3)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
          }}
        >
          <Spin size="large" />
          <div style={{ marginTop: '16px', color: '#fff', fontSize: '14px' }}>
            메타정보를 조회하는 중...
          </div>
        </div>
      )}
      
      {/* 메타정보 상세보기 모달 */}
      <ApiDetailModal
        visible={metaDetailVisible}
        onClose={() => {
          setMetaDetailVisible(false);
          setMetaDetailData(null);
        }}
        data={metaDetailData}
        type="meta"
      />
      
      {/* 에러 모달 */}
      <Modal
        open={errorModalVisible}
        title="메타정보 조회 실패"
        onOk={() => setErrorModalVisible(false)}
        onCancel={() => setErrorModalVisible(false)}
        okText="확인"
        cancelButtonProps={{ style: { display: 'none' } }}
        width={500}
        zIndex={10000}
        maskClosable={true}
        centered={true}
        styles={{
          content: {
            top: '50%',
            transform: 'translateY(-50%)',
            margin: '0 auto',
          },
          body: {
            textAlign: 'left',
          },
        }}
      >
        <p style={{ margin: 0, fontSize: '14px', lineHeight: '1.6', textAlign: 'left' }}>{errorMessage}</p>
      </Modal>
      
      {/* Toast 알림 */}
      <Toast position="top-right" autoClose={5000} />
    </div>
  );
};

export default CategoryListManagement;

