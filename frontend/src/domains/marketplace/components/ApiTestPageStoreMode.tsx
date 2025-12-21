/**
 * 스토어별 API 테스트 모드 컴포넌트
 * 상단 탭: 카테고리 선택 (1뎁스) + API 선택 (2뎁스)
 * 하단: 선택한 API 테스트 영역
 */
import { useState, useEffect, useMemo } from 'react';
import {
  Flex,
  Empty,
} from 'antd';
import { marketplaceSettingApi, type MarketplaceSetting } from '../api/marketplaceSetting';
import ShippingPlaceManagement from './ApiTestPageStoreMode/ShippingPlaceManagement';
import MetaInformationManagement from './ApiTestPageStoreMode/MetaInformationManagement';
import CategoryListManagement from './ApiTestPageStoreMode/CategoryListManagement';
import CategoryRecommendation from './ApiTestPageStoreMode/CategoryRecommendation';
import CategoryValidation from './ApiTestPageStoreMode/CategoryValidation';
import InboundShippingPlaceModal from './ApiTestPageStoreMode/modals/InboundShippingPlaceModal';
import ReturnFeeDetailModal from './ApiTestPageStoreMode/modals/ReturnFeeDetailModal';
import { 
  getCoupangApiStructure,
  DEFAULT_PLACE_ADDRESS_FIELDS 
} from './ApiTestPageStoreMode/constants';
import type { StoreDetail, UserInfo, PlaceAddressFields } from './ApiTestPageStoreMode/types';
import './ApiTestPage.css';

interface ApiTestPageStoreModeProps {
  initialSetting?: MarketplaceSetting;
}

const ApiTestPageStoreMode = ({ initialSetting }: ApiTestPageStoreModeProps) => {
  const [selectedStore, setSelectedStore] = useState<MarketplaceSetting | null>(initialSetting || null);
  const [selectedStoreDetail, setSelectedStoreDetail] = useState<StoreDetail | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedApiId, setSelectedApiId] = useState<string | null>(null);
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  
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
  // 카테고리 유효성 검사 상태
  const [showCategoryValidation, setShowCategoryValidation] = useState(false);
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
        const filteredSettings = response.data.filter(setting => setting.marketplace_type === 'Coupang');
        if (filteredSettings.length > 0 && !selectedStore) {
          const firstStore = filteredSettings.find(s => s.has_api_key) || filteredSettings[0];
          if (firstStore) {
            setSelectedStore(firstStore);
          }
        }
      } catch (error) {
        console.error('스토어 설정 목록 조회 실패:', error);
      }
    };
    loadSettings();
  }, []);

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


  // 1뎁스 카테고리 선택 핸들러
  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setSelectedApiId(null);
    
    // 상태 초기화
    setShowOutboundList(false);
    setShowInboundList(false);
    setShowMetaList(false);
    setShowCategoryList(false);
  };

  // 2뎁스 API 선택 핸들러
  const handleApiSelect = (apiId: string) => {
    if (!selectedCategory) return;
    
    setSelectedApiId(apiId);
    
    // 상태 초기화
    setShowOutboundList(false);
    setShowInboundList(false);
    setShowMetaList(false);
    setShowCategoryList(false);
    setShowCategoryRecommendation(false);
    setShowCategoryValidation(false);
    
    // 선택된 API에 따라 상태 설정
    if (selectedCategory === 'logistics' && apiId === 'outbound') {
      setShowOutboundList(true);
    } else if (selectedCategory === 'logistics' && apiId === 'inbound') {
      setShowInboundList(true);
    } else if (selectedCategory === 'category' && apiId === 'get-category-list') {
      setShowCategoryList(true);
    } else if (selectedCategory === 'category' && apiId === 'get-category-meta') {
      setShowMetaList(true);
    } else if (selectedCategory === 'category' && apiId === 'predict-category') {
      setShowCategoryRecommendation(true);
    } else if (selectedCategory === 'category' && apiId === 'validate-category') {
      setShowCategoryValidation(true);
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

    // 카테고리 유효성 검사 표시
    if (showCategoryValidation) {
      return (
        <CategoryValidation
          selectedStore={selectedStore}
          selectedStoreDetail={selectedStoreDetail}
          breadcrumb={getBreadcrumb('카테고리', '카테고리 유효성 검사')}
        />
      );
    }

    // 기본: 빈 상태
    return (
      <Flex flex={1} align="center" justify="center" style={{ color: '#999', background: '#fff', borderRadius: '6px', border: '1px solid #d9d9d9' }}>
        <Empty description="좌측 트리에서 API를 선택해주세요" />
      </Flex>
    );
  };

  // API 구조 가져오기
  const apiStructure = useMemo(() => getCoupangApiStructure(), []);

  // 선택된 카테고리의 API 목록 가져오기
  const selectedCategoryApis = useMemo(() => {
    if (!selectedCategory) return [];
    const category = apiStructure.find(cat => cat.id === selectedCategory);
    return category ? category.apis : [];
  }, [selectedCategory, apiStructure]);

  return (
    <Flex vertical flex={1} style={{ height: '100%', overflow: 'hidden' }}>
      {/* 상단: 첫 번째 탭 바 - 카테고리 선택 (1뎁스) */}
      {selectedStore && (
        <div className="api-test-top-tab-bar">
          <div className="api-test-tab-container">
            {apiStructure.map((category) => (
              <button
                key={category.id}
                className={`api-test-tab ${selectedCategory === category.id ? 'active' : ''}`}
                onClick={() => handleCategorySelect(category.id)}
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 상단: 두 번째 탭 바 - API 선택 (2뎁스) */}
      {selectedStore && selectedCategory && (
        <div className="api-test-second-tab-bar">
          <div className="api-test-tab-container">
            {selectedCategoryApis.map((api) => {
              const isActive = selectedApiId === api.id;
              return (
                <button
                  key={api.id}
                  className={`api-test-tab ${isActive ? 'active' : ''}`}
                  onClick={() => handleApiSelect(api.id)}
                >
                  {api.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 하단: API 테스트 영역 */}
      <Flex
        vertical
        flex={1}
        style={{
          minWidth: 0,
          overflow: 'hidden',
          height: '100%',
          marginTop: '16px',
        }}
      >
        {renderRightContent()}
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

export default ApiTestPageStoreMode;
