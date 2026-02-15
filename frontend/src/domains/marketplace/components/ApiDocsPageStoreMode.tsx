/**
 * 스토어별 API 문서 모드 컴포넌트
 * 상단 탭: 카테고리 선택 (1뎁스) + API 선택 (2뎁스)
 * 하단: 선택한 API 문서 및 테스트 영역
 */
import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Flex,
  Empty,
  Tree,
} from 'antd';
import type { DataNode } from 'antd/es/tree';
import { marketplaceSettingApi, type MarketplaceSetting } from '../api/marketplaceSetting';
import ShippingPlaceManagement from './ApiDocsPageStoreMode/ShippingPlaceManagement';
import MetaInformationManagement from './ApiDocsPageStoreMode/MetaInformationManagement';
import CategoryListManagement from './ApiDocsPageStoreMode/CategoryListManagement';
import CategoryRecommendation from './ApiDocsPageStoreMode/CategoryRecommendation';
import ProductInquiry from './ApiDocsPageStoreMode/ProductInquiry';
import GenericApiTest from './ApiDocsPageStoreMode/GenericApiTest';
import InboundShippingPlaceModal from './ApiDocsPageStoreMode/modals/InboundShippingPlaceModal';
import ReturnFeeDetailModal from './ApiDocsPageStoreMode/modals/ReturnFeeDetailModal';
import { 
  getCoupangApiStructure,
  DEFAULT_PLACE_ADDRESS_FIELDS 
} from './ApiDocsPageStoreMode/constants';
import type { StoreDetail, UserInfo, PlaceAddressFields } from './ApiDocsPageStoreMode/types';
import './ApiDocsPage.css';

interface ApiDocsPageStoreModeProps {
  initialSetting?: MarketplaceSetting;
  marketplaceType: string; // 'Coupang', 'Naver', 'Gmarket' 등 (필수)
}

const ApiDocsPageStoreMode = ({ initialSetting, marketplaceType }: ApiDocsPageStoreModeProps) => {
  const [selectedStore, setSelectedStore] = useState<MarketplaceSetting | null>(initialSetting || null);
  const [selectedStoreDetail, setSelectedStoreDetail] = useState<StoreDetail | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedApiId, setSelectedApiId] = useState<string | null>(null);
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([]);
  const treePanelRef = useRef<HTMLDivElement>(null);
  const treeContainerRef = useRef<HTMLDivElement>(null);
  
  // 출고지 관리 상태
  const [showOutboundList, setShowOutboundList] = useState(false);
  const [returnFeeModalVisible, setReturnFeeModalVisible] = useState(false);
  const [selectedReturnFeeData, setSelectedReturnFeeData] = useState<any>(null);

  // 반품지 관리 상태
  const [showInboundList, setShowInboundList] = useState(false);
  
  // 메타정보 관리 상태
  const [showMetaList, setShowMetaList] = useState(false);
  // 카테고리 목록 관리 상태
  const [showCategoryList, setShowCategoryList] = useState(false);
  // 카테고리 추천 상태
  const [showCategoryRecommendation, setShowCategoryRecommendation] = useState(false);
  // 상품 조회 상태
  const [showProductInquiry, setShowProductInquiry] = useState(false);
  const [inboundModalVisible, setInboundModalVisible] = useState(false);
  const [inboundModalMode, setInboundModalMode] = useState<'create' | 'edit'>('create');
  const [selectedInboundData, setSelectedInboundData] = useState<any>(null);
  
  // placeAddresses 개별 필드 상태
  const [placeAddressFields, setPlaceAddressFields] = useState<PlaceAddressFields>(DEFAULT_PLACE_ADDRESS_FIELDS);

  // 로그인 사용자 정보 로드
  useEffect(() => {
    const userInfoStr = localStorage.getItem('user_info') || sessionStorage.getItem('user_info');
    if (userInfoStr) {
      try {
        const user = JSON.parse(userInfoStr);
        setUserInfo({
          name: user.name,
          email: user.email,
          username: user.username || user.email,
        });
      } catch (e) {
        console.error('사용자 정보 파싱 실패:', e);
      }
    }
  }, []);

  // 스토어 목록 로드 (첫 번째 스토어 자동 선택)
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const response = await marketplaceSettingApi.getSettings();
        // URL 파라미터로 받은 marketplaceType에 맞는 스토어 필터링
        const filteredSettings = response.data.filter(setting => setting.marketplace_type === marketplaceType);
        if (filteredSettings.length > 0 && !selectedStore) {
          const firstStore = filteredSettings.find(s => s.has_api_key) || filteredSettings[0];
          if (firstStore) {
            setSelectedStore(firstStore);
          }
        } else if (filteredSettings.length === 0) {
          // 해당 마켓플레이스 타입의 스토어가 없으면 초기화
          setSelectedStore(null);
          setSelectedStoreDetail(null);
        }
      } catch (error) {
        console.error('스토어 설정 목록 조회 실패:', error);
      }
    };
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketplaceType]);

  // 선택된 스토어 변경 시 상세 정보 로드 및 기본 설정 업데이트
  useEffect(() => {
    if (selectedStore) {
      // 스토어 상세 정보 로드 (user_configuration에서 company_code 가져오기)
      marketplaceSettingApi.getSetting(selectedStore.id)
        .then((response) => {
          const detail = response.data;
          let companyCode = '';
          if (detail.user_configuration) {
            try {
              const config = JSON.parse(detail.user_configuration);
              companyCode = config.company_code || '';
            } catch (e) {
              // JSON 파싱 실패 시 무시
            }
          }
          setSelectedStoreDetail({ 
            company_code: companyCode,
            api_key: detail.api_key || undefined,
            api_secret: detail.api_secret || undefined,
          });
        })
        .catch((error) => {
          console.error('스토어 상세 정보 로드 실패:', error);
          setSelectedStoreDetail(null);
        });
    } else {
      setSelectedStoreDetail(null);
    }
  }, [selectedStore]);



  // API 구조 가져오기 (마켓플레이스 타입에 따라)
  const apiStructure = useMemo(() => {
    // 현재는 쿠팡만 지원, 추후 다른 마켓플레이스 추가 가능
    if (marketplaceType === 'Coupang') {
      return getCoupangApiStructure();
    }
    // 기본값으로 쿠팡 API 구조 반환
    return getCoupangApiStructure();
  }, [marketplaceType]);

  // 트리 데이터 생성
  const treeData = useMemo<DataNode[]>(() => {
    return apiStructure.map((category) => ({
      title: (
        <span>
          {category.name}
          <span style={{ marginLeft: '8px', color: '#8c8c8c', fontSize: '12px' }}>
            ({category.apis.length})
          </span>
        </span>
      ),
      key: `category-${category.id}`,
      children: category.apis.map((api) => ({
        title: api.name,
        key: `api-${category.id}-${api.id}`,
        isLeaf: true,
      })),
    }));
  }, [apiStructure]);

  // 트리 확장/축소 핸들러
  const handleTreeExpand = (expandedKeys: React.Key[]) => {
    setExpandedKeys(expandedKeys);
  };

  // 트리 선택 핸들러
  const handleTreeSelect = (selectedKeys: React.Key[]) => {
    if (selectedKeys.length === 0) {
      setSelectedApiId(null);
      return;
    }

    const selectedKey = selectedKeys[0] as string;
    
    // 카테고리 노드 클릭 시 확장/축소 처리
    if (selectedKey.startsWith('category-')) {
      const categoryKey = selectedKey;
      const isExpanded = expandedKeys.includes(categoryKey);
      
      if (isExpanded) {
        // 확장되어 있으면 축소
        setExpandedKeys(expandedKeys.filter(key => key !== categoryKey));
      } else {
        // 축소되어 있으면 확장
        setExpandedKeys([...expandedKeys, categoryKey]);
      }
      // 카테고리 노드는 선택하지 않음
      return;
    }
    
    // API 노드 선택 처리
    if (selectedKey.startsWith('api-')) {
      const parts = selectedKey.replace('api-', '').split('-');
      const categoryId = parts[0];
      const apiId = parts.slice(1).join('-');
      setSelectedCategory(categoryId);
      setSelectedApiId(apiId);
      
      // 상태 초기화
      setShowOutboundList(false);
      setShowInboundList(false);
      setShowCategoryList(false);
      setShowCategoryRecommendation(false);
      setShowProductInquiry(false);
      setShowMetaList(false);
      
      // 선택된 API에 따라 상태 설정
      if (categoryId === 'logistics' && apiId === 'outbound') {
        setShowOutboundList(true);
      } else if (categoryId === 'logistics' && apiId === 'inbound') {
        setShowInboundList(true);
      } else if (categoryId === 'category' && apiId === 'get-category-list') {
        setShowCategoryList(true);
      } else if (categoryId === 'category' && apiId === 'get-category-meta') {
        setShowMetaList(true);
      } else if (categoryId === 'category' && apiId === 'predict-category') {
        setShowCategoryRecommendation(true);
      } else if (categoryId === 'product' && apiId === 'get-product') {
        setShowProductInquiry(true);
      }
    }
  };

  // 우측 콘텐츠 렌더링 함수
  const renderRightContent = () => {
    // 기본 조건 체크: 스토어와 상세 정보가 없으면 빈 상태 표시
    if (!selectedStore || !selectedStoreDetail) {
      return (
        <Flex flex={1} align="center" justify="center" style={{ color: '#999', background: '#fff', borderRadius: '6px', border: '1px solid #d9d9d9' }}>
          <Empty description="좌측 트리에서 API를 선택해주세요" />
        </Flex>
      );
    }

    // 노드 경로 생성 헬퍼 함수
    const getBreadcrumb = (categoryName: string, apiName: string) => {
      return `${selectedStore.marketplace_name || selectedStore.marketplace_type || '스토어'} > ${categoryName} > ${apiName}`;
    };

    // 출고지 목록 표시
    if (showOutboundList) {
      return (
        <ShippingPlaceManagement
          type="outbound"
          selectedStore={selectedStore}
          selectedStoreDetail={selectedStoreDetail}
          userInfo={userInfo}
          placeAddressFields={placeAddressFields}
          setPlaceAddressFields={setPlaceAddressFields}
          breadcrumb={getBreadcrumb('물류센터', '출고지')}
        />
      );
    }

    // 반품지 목록 표시
    if (showInboundList) {
      return (
        <>
          <ShippingPlaceManagement
            type="inbound"
            selectedStore={selectedStore}
            selectedStoreDetail={selectedStoreDetail}
            userInfo={userInfo}
            placeAddressFields={placeAddressFields}
            setPlaceAddressFields={setPlaceAddressFields}
            breadcrumb={getBreadcrumb('물류센터', '반품지')}
            onAddClick={() => {
              setInboundModalMode('create');
              setPlaceAddressFields(DEFAULT_PLACE_ADDRESS_FIELDS);
              setSelectedInboundData(null);
              setInboundModalVisible(true);
            }}
            onEditClick={(record) => {
              setInboundModalMode('edit');
              setSelectedInboundData(record);
              setInboundModalVisible(true);
            }}
          />
          <InboundShippingPlaceModal
            visible={inboundModalVisible}
            mode={inboundModalMode}
            onCancel={() => {
              setInboundModalVisible(false);
              setSelectedInboundData(null);
            }}
            onSuccess={() => {
              // ShippingPlaceManagement에서 자동으로 목록을 다시 불러옴
            }}
            selectedStore={selectedStore}
            selectedStoreDetail={selectedStoreDetail}
            userInfo={userInfo}
            initialData={selectedInboundData}
            placeAddressFields={placeAddressFields}
            setPlaceAddressFields={setPlaceAddressFields}
          />
        </>
      );
    }

    // 카테고리 목록 표시
    if (showCategoryList) {
      return (
        <CategoryListManagement
          selectedStore={selectedStore}
          selectedStoreDetail={selectedStoreDetail}
          breadcrumb={getBreadcrumb('카테고리', '카테고리 목록')}
        />
      );
    }

    // 메타정보 목록 표시
    if (showMetaList) {
      return (
        <MetaInformationManagement
          selectedStore={selectedStore}
          selectedStoreDetail={selectedStoreDetail}
          breadcrumb={getBreadcrumb('카테고리', '메타정보 검색')}
        />
      );
    }

    // 카테고리 추천 표시
    if (showCategoryRecommendation) {
      return (
        <CategoryRecommendation
          selectedStore={selectedStore}
          selectedStoreDetail={selectedStoreDetail}
          breadcrumb={getBreadcrumb('카테고리', '카테고리 추천')}
        />
      );
    }

    // 상품 조회 표시
    if (showProductInquiry) {
      return (
        <ProductInquiry
          selectedStore={selectedStore}
          selectedStoreDetail={selectedStoreDetail}
          breadcrumb={getBreadcrumb('상품', '상품조회')}
        />
      );
    }

    // 선택된 API가 있으면 GenericApiTest 컴포넌트 사용
    if (selectedCategory && selectedApiId) {
      const category = apiStructure.find(cat => cat.id === selectedCategory);
      if (category) {
        const api = category.apis.find(a => a.id === selectedApiId);
        if (api) {
          // 특별한 컴포넌트가 필요한 API가 아닌 경우 GenericApiTest 사용
          const needsSpecialComponent = [
            'outbound', 'inbound', 'get-category-list', 'get-category-meta', 
            'predict-category', 'get-product'
          ].includes(selectedApiId);
          
          if (!needsSpecialComponent) {
            return (
              <GenericApiTest
                selectedStore={selectedStore}
                selectedStoreDetail={selectedStoreDetail}
                method={api.method}
                path={api.path}
                description={api.description}
                requiredParams={api.requiredParams}
                breadcrumb={getBreadcrumb(category.name, api.name)}
              />
            );
          }
        }
      }
    }

    // 기본: 빈 상태
    return (
      <Flex flex={1} align="center" justify="center" style={{ color: '#999', background: '#fff', borderRadius: '6px', border: '1px solid #d9d9d9' }}>
        <Empty description="좌측 트리에서 API를 선택해주세요" />
      </Flex>
    );
  };


  // 선택된 트리 키 계산 (API 노드만)
  const selectedTreeKeys = useMemo(() => {
    const keys: string[] = [];
    if (selectedCategory && selectedApiId) {
      keys.push(`api-${selectedCategory}-${selectedApiId}`);
    }
    return keys;
  }, [selectedCategory, selectedApiId]);

  return (
    <Flex flex={1} style={{ height: '100%', overflow: 'hidden', gap: '16px' }}>
      {/* 왼쪽: 트리 패널 */}
      {selectedStore && (
        <div 
          ref={treePanelRef}
          className="api-docs-tree-panel"
          style={{ 
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div className="tree-header">
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 600 }}>API 목록</h3>
          </div>
          <div 
            ref={treeContainerRef}
            style={{ 
              flex: 1, 
              minHeight: 0, 
              overflow: 'auto',
              position: 'relative',
            }}
            onWheel={(e) => {
              // 트리 노드 위에서도 스크롤이 작동하도록 처리
              const container = treeContainerRef.current;
              if (container) {
                const { scrollTop, scrollHeight, clientHeight } = container;
                const isAtTop = scrollTop === 0;
                const isAtBottom = scrollTop + clientHeight >= scrollHeight - 1;
                const deltaY = e.deltaY;

                // 위로 스크롤하려고 할 때 맨 위에 있으면 이벤트 전파 중지
                if (deltaY < 0 && isAtTop) {
                  e.stopPropagation();
                  return;
                }
                // 아래로 스크롤하려고 할 때 맨 아래에 있으면 이벤트 전파 중지
                if (deltaY > 0 && isAtBottom) {
                  e.stopPropagation();
                  return;
                }
              }
            }}
          >
            <Tree
              treeData={treeData}
              selectedKeys={selectedTreeKeys}
              expandedKeys={expandedKeys}
              onSelect={handleTreeSelect}
              onExpand={handleTreeExpand}
              defaultExpandAll={false}
              showLine={{ showLeafIcon: false }}
              style={{
                padding: '8px 0',
              }}
            />
          </div>
        </div>
      )}

      {/* 오른쪽: API 테스트 영역 */}
      <Flex
        vertical
        flex={1}
        style={{
          minWidth: 0,
          overflow: 'hidden',
          height: '100%',
        }}
      >
        <div className="api-docs-content-panel">
          {renderRightContent()}
        </div>
        {/* 반품비 상세 모달 */}
        {showInboundList && selectedStore && (
          <ReturnFeeDetailModal
            visible={returnFeeModalVisible}
            onClose={() => {
              setReturnFeeModalVisible(false);
              setSelectedReturnFeeData(null);
            }}
            data={selectedReturnFeeData}
          />
        )}
      </Flex>
    </Flex>
  );
};

export default ApiDocsPageStoreMode;
