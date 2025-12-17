/**
 * 스토어별 API 테스트 모드 컴포넌트
 * 좌측 트리: 스토어 목록 + API 목록
 * 우측: 선택한 API 테스트 영역
 */
import { useState, useEffect, useMemo } from 'react';
import {
  Tree,
  Button,
  Input,
  message,
  Typography,
  Space,
  Divider,
  Flex,
  Empty,
  Tooltip,
  Select,
  Modal,
  Form,
} from 'antd';
import {
  SendOutlined,
  CopyOutlined,
  CheckOutlined,
  SearchOutlined,
  QuestionCircleOutlined,
  PlusOutlined,
  EditOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import type { TreeDataNode } from 'antd';
import axios from 'axios';
import { apiClient } from '../api/client';
import { marketplaceSettingApi, type MarketplaceSetting } from '../api/marketplaceSetting';
import { PageLayout, PageHeader, TableActionBar, TableWrapper } from './layout';
import DataTable, { type Column } from './base/DataTable';
import { convertToE164, transformCoupangRequestBody, createCoupangRequestHeaders } from '../utils/coupang';
import './ApiTestPage.css';

const { TextArea } = Input;
const { Text } = Typography;

// API 명세서 기반 API 목록 데이터 구조
interface ApiEndpoint {
  id: string;
  name: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  path: string;
  baseUrl?: string;
  description?: string;
  defaultHeaders?: Record<string, string>;
  defaultBody?: any;
  requiredParams?: Array<{ key: string; description?: string; required?: boolean }>;
}

interface ApiCategory {
  id: string;
  name: string;
  apis: ApiEndpoint[];
}

// 쿠팡 API 명세서 기반 구조
// 출고지 관련 API 정의 (내부 사용)
const getOutboundApis = () => ({
  create: {
    id: 'create-outbound',
    name: '출고지 생성 API',
    method: 'POST',
    path: '/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/outboundShippingCenters',
    description: '상품 출고지를 생성합니다. 판매자는 이 API를 사용하여 하나 이상의 출고지를 만들 수 있으며, 생성된 출고지는 상품 등록시 출고지를 지정할 때 사용됩니다.',
    requiredParams: [
      { key: 'vendorId', description: '판매자 ID (쿠팡에서 업체에게 발급한 고유 코드, 예: A00012345) - Path 및 Body 파라미터', required: true },
      { key: 'userId', description: '사용자 아이디(쿠팡 WING 로그인 계정)', required: true },
      { key: 'shippingPlaceName', description: '출고지 이름, 최대 50 자 (동일한 명칭의 출고지 중복 등록 불가)', required: true },
      { key: 'placeAddresses', description: '출고지 주소 (배열, 필수)', required: true },
      { key: 'usable', description: '사용가능여부 (boolean, 선택) - 기본값: true', required: false },
      { key: 'global', description: '국내/해외 여부 (boolean, 선택) - false: 국내, true: 해외, 기본값: false', required: false },
      { key: 'remoteInfos', description: '도서산간 추가배송비 (배열, 선택)', required: false },
    ],
  },
  get: {
    id: 'get-outbound',
    name: '출고지 조회 API',
    method: 'GET',
    path: '/v2/providers/marketplace_openapi/apis/api/v2/vendor/shipping-place/outbound',
    description: '등록된 출고지 목록을 조회합니다. 전체 목록 조회 시 pageNum과 pageSize를 사용하고, 특정 출고지 조회 시 placeNames 또는 placeCodes를 사용합니다.',
    requiredParams: [
      { key: 'pageNum', description: '조회 페이지 (Min = 1, 전체 목록 조회 시 필수)', required: false },
      { key: 'pageSize', description: '페이지당 최대 호출 수 (Default=10, Max=50, 전체 목록 조회 시 필수)', required: false },
      { key: 'placeNames', description: '출고지명 (특정 출고지 조회 시 사용, shippingPlaceName과 동일)', required: false },
      { key: 'placeCodes', description: '출고지 코드 (특정 출고지 조회 시 사용, outboundShippingPlaceCode와 동일)', required: false },
    ],
  },
  update: {
    id: 'update-outbound',
    name: '출고지 수정 API',
    method: 'PUT',
    path: '/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/outboundShippingCenters/{outboundShippingPlaceCode}',
    description: '등록된 출고지 정보를 수정합니다. 출고지 이름, 주소, 사용 가능 여부 등을 변경할 수 있습니다.',
    requiredParams: [
      { key: 'vendorId', description: '판매자 ID (쿠팡에서 업체에게 발급한 고유 코드, 예: A00012345) - Path 및 Body 파라미터', required: true },
      { key: 'outboundShippingPlaceCode', description: '수정하려는 출고지 코드 (Path 파라미터, Number 타입)', required: true },
      { key: 'userId', description: '사용자 ID(쿠팡 WING ID) - Body 파라미터', required: true },
      { key: 'placeAddresses', description: '출고지 주소 (배열, 필수)', required: true },
      { key: 'shippingPlaceName', description: '출고지 이름, 최대 50 자 (선택, "null"인 경우 출고지 이름은 변하지 않음)', required: false },
      { key: 'usable', description: '사용가능여부 (boolean, 선택) - 기본값: true', required: false },
      { key: 'global', description: '국내/해외 여부 (boolean, 선택) - false: 국내, true: 해외, 기본값: false', required: false },
      { key: 'remoteInfos', description: '도서산간 추가배송비 (배열, 선택)', required: false },
    ],
  },
});

const getCoupangApiStructure = (): ApiCategory[] => {
  return [
    {
      id: 'outbound',
      name: '출고지',
      apis: [], // 출고지는 별도 UI로 처리
    },
    {
      id: 'category',
      name: '카테고리 API',
      apis: [
        {
          id: 'get-categories',
          name: '카테고리 조회 API',
          method: 'GET',
          path: '/v2/providers/affiliate_open_api/apis/openapi/v1/products/categories',
          description: '카테고리 목록을 조회합니다.',
        },
        {
          id: 'get-category-meta',
          name: '카테고리 메타정보 조회 API',
          method: 'GET',
          path: '/v2/providers/affiliate_open_api/apis/openapi/v1/products/categories/{categoryId}/meta',
          description: '특정 카테고리의 메타정보를 조회합니다.',
          requiredParams: [
            { key: 'categoryId', description: '카테고리 ID' },
          ],
        },
        {
          id: 'recommend-category',
          name: '카테고리 추천 API',
          method: 'POST',
          path: '/v2/providers/affiliate_open_api/apis/openapi/v1/products/categories/recommend',
          description: '상품명을 입력하여 카테고리를 추천받습니다.',
        },
      ],
    },
    {
      id: 'product',
      name: '상품 생성 API',
      apis: [
        {
          id: 'create-product',
          name: '상품 생성 API',
          method: 'POST',
          path: '/v2/providers/affiliate_open_api/apis/openapi/v1/products',
          description: '새로운 상품을 생성합니다.',
        },
        {
          id: 'get-product',
          name: '상품 조회 API',
          method: 'GET',
          path: '/v2/providers/affiliate_open_api/apis/openapi/v1/products/{productId}',
          description: '상품 정보를 조회합니다.',
          requiredParams: [
            { key: 'productId', description: '상품 ID' },
          ],
        },
        {
          id: 'update-product',
          name: '상품 수정 API',
          method: 'PUT',
          path: '/v2/providers/affiliate_open_api/apis/openapi/v1/products/{productId}',
          description: '상품 정보를 수정합니다.',
          requiredParams: [
            { key: 'productId', description: '상품 ID' },
          ],
        },
      ],
    },
  ];
};

interface ApiTestPageStoreModeProps {
  initialSetting?: MarketplaceSetting;
}

const ApiTestPageStoreMode = ({ initialSetting }: ApiTestPageStoreModeProps) => {
  const [settings, setSettings] = useState<MarketplaceSetting[]>([]);
  const [selectedStore, setSelectedStore] = useState<MarketplaceSetting | null>(initialSetting || null);
  const [selectedStoreDetail, setSelectedStoreDetail] = useState<{ company_code?: string; api_key?: string; api_secret?: string } | null>(null);
  const [selectedApi, setSelectedApi] = useState<ApiEndpoint | null>(null);
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([]);
  const [searchText, setSearchText] = useState('');
  const [userInfo, setUserInfo] = useState<{ name?: string; email?: string; username?: string } | null>(null);
  
  // 출고지 관리 상태
  const [showOutboundList, setShowOutboundList] = useState(false);
  const [outboundList, setOutboundList] = useState<any[]>([]);
  const [outboundLoading, setOutboundLoading] = useState(false);
  const [outboundModalVisible, setOutboundModalVisible] = useState(false);
  const [outboundModalMode, setOutboundModalMode] = useState<'create' | 'edit'>('create');
  const [editingOutbound, setEditingOutbound] = useState<any>(null);
  const [outboundForm] = Form.useForm();
  const [outboundPagination, setOutboundPagination] = useState({
    current: 1,
    pageSize: 50,
    total: 0,
  });

  // HTTP 메서드
  const [method, setMethod] = useState<'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'>('GET');
  const [url, setUrl] = useState('');
  const [queryParams, setQueryParams] = useState<Array<{ key: string; value: string; enabled: boolean }>>([
    { key: '', value: '', enabled: true },
  ]);
  
  // placeAddresses 개별 필드 상태
  const [placeAddressFields, setPlaceAddressFields] = useState({
    addressType: 'JIBUN',
    countryCode: 'KR',
    companyContactNumber: '02-1577-1234',
    phoneNumber2: '010-1234-5678',
    returnZipCode: '10516',
    returnAddress: '경기도 파주시 탄현면 월롱산로',
    returnAddressDetail: '294-58',
  });

  // placeAddresses를 JSON으로 조합하는 함수
  const buildPlaceAddressesJson = (): any => {
    const address: any = {
      addressType: placeAddressFields.addressType,
      countryCode: placeAddressFields.countryCode,
      companyContactNumber: placeAddressFields.companyContactNumber,
      returnZipCode: placeAddressFields.returnZipCode,
      returnAddress: placeAddressFields.returnAddress,
      returnAddressDetail: placeAddressFields.returnAddressDetail,
    };
    
    if (placeAddressFields.phoneNumber2) {
      address.phoneNumber2 = placeAddressFields.phoneNumber2;
    }
    
    return [address];
  };
  
  const buildPlaceAddressesJsonString = (): string => {
    return JSON.stringify(buildPlaceAddressesJson());
  };

  // placeAddressFields 변경 시 queryParams 업데이트
  useEffect(() => {
    if (selectedApi?.id === 'create-outbound' || selectedApi?.id === 'update-outbound') {
      const jsonValue = buildPlaceAddressesJsonString();
      setQueryParams(prev => {
        const updated = [...prev];
        const placeAddressIndex = updated.findIndex(p => p.key === 'placeAddresses');
        if (placeAddressIndex >= 0) {
          updated[placeAddressIndex] = { ...updated[placeAddressIndex], value: jsonValue };
        }
        return updated;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeAddressFields, selectedApi?.id]);
  const [headers, setHeaders] = useState<Array<{ key: string; value: string; enabled: boolean }>>([
    { key: 'Content-Type', value: 'application/json', enabled: true },
  ]);

  // 응답
  const [response, setResponse] = useState<any>(null);
  const [responseStatus, setResponseStatus] = useState<number | null>(null);
  const [responseTime, setResponseTime] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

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

  // 스토어 목록 로드
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const response = await marketplaceSettingApi.getSettings();
        setSettings(response.data);
        if (response.data.length > 0 && !selectedStore) {
          const firstStore = response.data.find(s => s.has_api_key) || response.data[0];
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

      // 기본 헤더 설정 (쿠팡이 아닌 경우에만 Bearer 토큰 사용)
      const defaultHeaders = [
        { key: 'Content-Type', value: 'application/json', enabled: true },
      ];
      // 쿠팡은 HMAC 인증을 사용하므로 Bearer 토큰을 헤더에 미리 추가하지 않음
      if (selectedStore.api_key && selectedStore.marketplace_type !== 'Coupang') {
        defaultHeaders.push({ key: 'Authorization', value: `Bearer ${selectedStore.api_key}`, enabled: true });
      }
      setHeaders(defaultHeaders);

      // 기본 URL 설정
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      if (baseUrl) {
        setUrl(baseUrl);
      }
    } else {
      setSelectedStoreDetail(null);
    }
  }, [selectedStore]);

  // 출고지 리스트 표시 시 자동 조회
  useEffect(() => {
    if (showOutboundList && selectedStore && selectedStoreDetail) {
      fetchOutboundList();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showOutboundList, selectedStore, selectedStoreDetail]);

  // 경로에서 필수 파라미터 추출 (예: {categoryId}, {productId})
  const extractPathParams = (path: string): string[] => {
    const matches = path.match(/\{([^}]+)\}/g);
    return matches ? matches.map(m => m.replace(/[{}]/g, '')) : [];
  };

  // 선택된 API 변경 시 URL, 메서드, 필수 파라미터 자동 세팅
  useEffect(() => {
    if (selectedApi && selectedStore) {
      setMethod(selectedApi.method);
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      if (baseUrl) {
        // baseUrl만 설정 (path는 buildUrlWithParams에서 결합)
        setUrl(baseUrl);
      } else {
        setUrl('');
      }

      // 필수 파라미터 추출 및 자동 세팅
      // 1. API 정의에 명시된 필수 파라미터 사용
      let requiredParams: Array<{ key: string; value: string; enabled: boolean }> = [];
      
      if (selectedApi.requiredParams && selectedApi.requiredParams.length > 0) {
        requiredParams = selectedApi.requiredParams.map(param => {
          let defaultValue = '';
          
          // userId 파라미터인 경우 로그인 사용자 정보 자동 입력
          if (param.key === 'userId' && userInfo?.username) {
            defaultValue = userInfo.username;
          } else if (param.key === 'userId' && userInfo?.email) {
            defaultValue = userInfo.email;
          }
          // vendorId 파라미터인 경우 selectedStoreDetail에서 company_code 가져오기
          else if (param.key === 'vendorId' && selectedStoreDetail?.company_code) {
            defaultValue = selectedStoreDetail.company_code;
          }
          // 출고지 조회 API 기본값 설정
          else if (selectedApi.id === 'get-outbound') {
            if (param.key === 'pageNum') {
              defaultValue = '1';
            } else if (param.key === 'pageSize') {
              defaultValue = '50';
            }
          }
          
          return {
            key: param.key,
            value: defaultValue,
            enabled: true,
          };
        });
      } else {
        // 2. 없으면 경로에서 파라미터 추출
        const pathParams = extractPathParams(selectedApi.path);
        requiredParams = pathParams.map(param => ({
          key: param,
          value: '',
          enabled: true,
        }));
      }
      
      setQueryParams(requiredParams.length > 0 ? requiredParams : [{ key: '', value: '', enabled: true }]);
      
      // placeAddresses 초기화 (샘플 데이터)
      if (selectedApi.id === 'create-outbound' || selectedApi.id === 'update-outbound') {
        setPlaceAddressFields({
          addressType: 'JIBUN',
          countryCode: 'KR',
          companyContactNumber: '02-1577-1234',
          phoneNumber2: '010-1234-5678',
          returnZipCode: '10516',
          returnAddress: '경기도 파주시 탄현면 월롱산로',
          returnAddressDetail: '294-58',
        });
      }

      // 기본 헤더 설정 (쿠팡이 아닌 경우에만 Bearer 토큰 사용)
      const defaultHeaders = [
        { key: 'Content-Type', value: 'application/json', enabled: true },
      ];
      // 쿠팡은 HMAC 인증을 사용하므로 Bearer 토큰을 헤더에 미리 추가하지 않음
      if (selectedStore.api_key && selectedStore.marketplace_type !== 'Coupang') {
        defaultHeaders.push({ key: 'Authorization', value: `Bearer ${selectedStore.api_key}`, enabled: true });
      }
      setHeaders(defaultHeaders);
    }
  }, [selectedApi, selectedStore, selectedStoreDetail, userInfo]);

  const getBaseUrl = (marketplaceType: string): string => {
    const baseUrls: Record<string, string> = {
      'Coupang': 'https://api-gateway.coupang.com',
      'Naver': 'https://api.commerce.naver.com',
      'Gmarket': 'https://api.gmarket.co.kr',
    };
    return baseUrls[marketplaceType] || '';
  };

  // 트리 데이터 생성 (1뎁스: 스토어, 2뎁스: API 카테고리, 3뎁스: API 엔드포인트)
  const treeData = useMemo((): TreeDataNode[] => {
    return settings.map(setting => {
      const apiStructure = getCoupangApiStructure();
      
      return {
        key: `store-${setting.id}`,
        title: `${setting.marketplace_name} (${setting.marketplace_type})`,
        children: apiStructure.map(category => ({
          key: `store-${setting.id}-category-${category.id}`,
          title: category.name,
          children: category.apis.map(api => ({
            key: `store-${setting.id}-api-${api.id}`,
            title: api.name,
            isLeaf: true,
          })),
        })),
      };
    });
  }, [settings]);

  // 출고지 목록 조회
  const fetchOutboundList = async (pageNum: number = 1, pageSize: number = 50) => {
    if (!selectedStore || !selectedStoreDetail) {
      message.error('스토어를 선택해주세요.');
      return;
    }

    setOutboundLoading(true);
    try {
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      const apiPath = getOutboundApis().get.path;
      const proxyPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
      const proxyUrl = `/api/marketplace/proxy${proxyPath}?pageNum=${pageNum}&pageSize=${pageSize}`;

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
      
      // 응답 구조: { data: { content: [...], pagination: {...} } } 또는 { content: [...], pagination: {...} }
      let content: any[] = [];
      let pagination: any = null;
      
      if (response.data?.data?.content) {
        content = response.data.data.content;
        pagination = response.data.data.pagination;
      } else if (response.data?.content) {
        content = response.data.content;
        pagination = response.data.pagination;
      } else if (response.data?.data && Array.isArray(response.data.data)) {
        content = response.data.data;
      } else if (Array.isArray(response.data)) {
        content = response.data;
      }
      
      setOutboundList(content);
      
      // 페이지네이션 정보 업데이트
      if (pagination) {
        setOutboundPagination({
          current: pagination.currentPage || 1,
          pageSize: pagination.countPerPage || 50,
          total: pagination.totalElements || content.length,
        });
      } else {
        setOutboundPagination({
          current: 1,
          pageSize: 50,
          total: content.length,
        });
      }
    } catch (error: any) {
      console.error('출고지 목록 조회 실패:', error);
      message.error('출고지 목록 조회에 실패했습니다.');
      setOutboundList([]);
    } finally {
      setOutboundLoading(false);
    }
  };

  // 트리 노드 선택
  const handleTreeSelect = (selectedKeys: React.Key[]) => {
    if (selectedKeys.length === 0) {
      setSelectedStore(null);
      setSelectedApi(null);
      setShowOutboundList(false);
      return;
    }

    const key = selectedKeys[0] as string;
    
    // 스토어 선택
    if (key.startsWith('store-') && !key.includes('-category-') && !key.includes('-api-')) {
      const storeId = parseInt(key.replace('store-', ''));
      const store = settings.find(s => s.id === storeId);
      if (store) {
        setSelectedStore(store);
        setSelectedApi(null);
        setShowOutboundList(false);
      }
    }
    // 출고지 카테고리 선택
    else if (key.includes('-category-outbound')) {
      const storeId = parseInt(key.split('-category-')[0].replace('store-', ''));
      const store = settings.find(s => s.id === storeId);
      if (store) {
        setSelectedStore(store);
        setSelectedApi(null);
        setShowOutboundList(true);
        // selectedStoreDetail이 로드되면 자동으로 조회됨 (useEffect에서 처리)
      }
    }
    // API 선택
    else if (key.includes('-api-')) {
      const parts = key.split('-api-');
      const storeId = parseInt(parts[0].replace('store-', ''));
      const apiId = parts[1];
      
      const store = settings.find(s => s.id === storeId);
      if (store) {
        setSelectedStore(store);
        setShowOutboundList(false);
        
        const apiStructure = getCoupangApiStructure();
        for (const category of apiStructure) {
          const api = category.apis.find(a => a.id === apiId);
          if (api) {
            setSelectedApi(api);
            break;
          }
        }
      }
    }
  };


  const updateParam = (
    index: number,
    field: 'key' | 'value' | 'enabled',
    value: string | boolean,
    params: Array<{ key: string; value: string; enabled: boolean }>,
    setParams: React.Dispatch<React.SetStateAction<Array<{ key: string; value: string; enabled: boolean }>>>
  ) => {
    const newParams = [...params];
    newParams[index] = { ...newParams[index], [field]: value };
    setParams(newParams);
  };


  // HMAC Signature 생성 함수 (쿠팡 API용)
  const generateHmacSignature = async (
    method: string,
    path: string,
    query: string,
    accessKey: string,
    secretKey: string
  ): Promise<string> => {
    // datetime 생성 (yyMMddTHHmmssZ 형식, GMT+0 시간대)
    const now = new Date();
    const gmtDate = new Date(now.getTime() + (now.getTimezoneOffset() * 60000));
    const year = gmtDate.getUTCFullYear().toString().slice(-2);
    const month = String(gmtDate.getUTCMonth() + 1).padStart(2, '0');
    const day = String(gmtDate.getUTCDate()).padStart(2, '0');
    const hours = String(gmtDate.getUTCHours()).padStart(2, '0');
    const minutes = String(gmtDate.getUTCMinutes()).padStart(2, '0');
    const seconds = String(gmtDate.getUTCSeconds()).padStart(2, '0');
    const datetime = `${year}${month}${day}T${hours}${minutes}${seconds}Z`;

    // message 생성: datetime + method + path + query
    const message = datetime + method + path + query;

    // HMAC-SHA256으로 signature 생성
    const encoder = new TextEncoder();
    const keyData = encoder.encode(secretKey);
    const messageData = encoder.encode(message);

    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const signatureBuffer = await crypto.subtle.sign('HMAC', cryptoKey, messageData);
    const signatureArray = Array.from(new Uint8Array(signatureBuffer));
    const signature = signatureArray.map(b => b.toString(16).padStart(2, '0')).join('');

    // Authorization 헤더 생성
    const authorization = `CEA algorithm=HmacSHA256, access-key=${accessKey}, signed-date=${datetime}, signature=${signature}`;

    return authorization;
  };

  const buildUrlWithParams = (baseUrl: string, apiPath: string): string => {
    if (!apiPath) {
      return baseUrl;
    }
    
    // baseUrl에서 실제 base URL만 추출 (프로토콜 + 호스트)
    let baseUrlOnly = '';
    try {
      const urlObj = new URL(baseUrl);
      baseUrlOnly = `${urlObj.protocol}//${urlObj.host}`;
    } catch {
      // baseUrl이 이미 base URL만 있는 경우
      baseUrlOnly = baseUrl;
    }
    
    const pathParams = extractPathParams(apiPath);
    let replacedPath = apiPath;
    
    // 경로 파라미터 치환 (예: /products/{productId} -> /products/123)
    pathParams.forEach(param => {
      const paramValue = queryParams.find(p => p.key === param)?.value || '';
      if (paramValue) {
        // outboundShippingPlaceCode는 숫자 타입이므로 숫자로 변환
        let finalValue = paramValue;
        if (param === 'outboundShippingPlaceCode' && !isNaN(Number(paramValue))) {
          finalValue = String(Number(paramValue));
        }
        // 경로 파라미터는 인코딩하지 않고 그대로 사용 (쿠팡 API 요구사항)
        replacedPath = replacedPath.replace(`{${param}}`, finalValue);
      }
    });
    
    // baseUrl과 치환된 path 결합
    const finalPath = replacedPath.startsWith('/') ? replacedPath : `/${replacedPath}`;
    let finalUrl = `${baseUrlOnly}${finalPath}`;
    
    // 쿼리 파라미터 추가 (경로 파라미터가 아닌 것들만)
    const queryParamEntries = queryParams.filter(p => 
      p.key && 
      p.value && 
      !pathParams.includes(p.key)
    );
    
    if (queryParamEntries.length > 0) {
      const queryString = queryParamEntries
        .map(p => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`)
        .join('&');
      finalUrl = `${finalUrl}?${queryString}`;
    }
    
    return finalUrl;
  };

  const handleSend = async () => {
    if (!url.trim()) {
      message.error('URL을 입력해주세요.');
      return;
    }

    // 필수 파라미터 체크
    if (selectedApi?.requiredParams) {
      const requiredParams = selectedApi.requiredParams.filter(p => p.required === true);
      const missingParams: string[] = [];
      
      requiredParams.forEach(param => {
        const paramValue = queryParams.find(p => p.key === param.key);
        if (!paramValue || !paramValue.value || paramValue.value.trim() === '') {
          missingParams.push(param.key);
        }
      });
      
      if (missingParams.length > 0) {
        message.error(`필수 파라미터를 입력해주세요: ${missingParams.join(', ')}`);
        return;
      }
    }

    setLoading(true);
    setResponse(null);
    setResponseStatus(null);
    setResponseTime(null);

    const startTime = Date.now();

    try {
      const apiPath = selectedApi?.path || '';
      const finalUrl = buildUrlWithParams(url, apiPath);

      // URL에서 base URL, path, query 분리
      let baseUrl = '';
      let path = '';
      let query = '';
      try {
        const urlObj = new URL(finalUrl);
        baseUrl = `${urlObj.protocol}//${urlObj.host}`;
        path = urlObj.pathname;
        query = urlObj.search ? urlObj.search.substring(1) : ''; // '?' 제거
      } catch {
        // URL 파싱 실패 시 기본값 사용
        const pathQueryMatch = finalUrl.match(/https?:\/\/[^/]+(\/[^?]*)(\?.*)?/);
        if (pathQueryMatch) {
          const match = finalUrl.match(/^(https?:\/\/[^/]+)(\/.*)?$/);
          if (match) {
            baseUrl = match[1];
            const fullPath = match[2] || '';
            const pathQueryParts = fullPath.split('?');
            path = pathQueryParts[0] || '';
            query = pathQueryParts[1] || '';
          } else {
            baseUrl = url;
            path = '';
            query = '';
          }
        } else {
          baseUrl = url;
          path = '';
          query = '';
        }
      }

      const requestHeaders: Record<string, string> = {};
      headers
        .filter(h => h.enabled && h.key)
        .forEach(h => {
          requestHeaders[h.key] = h.value;
        });

      // 쿠팡 스토어인 경우 access-key와 secret-key를 헤더로 전달 (백엔드에서 HMAC 서명 생성)
      if (selectedStore?.marketplace_type === 'Coupang' && selectedStoreDetail?.api_key && selectedStoreDetail?.api_secret) {
        // 공통 유틸리티를 사용하여 쿠팡 API 헤더 생성
        const coupangHeaders = createCoupangRequestHeaders(
          selectedStoreDetail.api_key,
          selectedStoreDetail.api_secret
        );
        Object.assign(requestHeaders, coupangHeaders);
      }

      // Body 파라미터 생성 (POST, PUT, PATCH 요청의 경우)
      let requestBody: any = undefined;
      const pathParams = apiPath ? extractPathParams(apiPath) : [];
      
      if (['POST', 'PUT', 'PATCH'].includes(method.toUpperCase())) {
        // Body 파라미터: Path 파라미터가 아닌 것들 + Path 파라미터도 포함 (쿠팡 API는 vendorId를 Body에도 요구)
        const bodyParams = queryParams.filter(p => 
          p.key && 
          p.value !== ''
        );
        
        if (bodyParams.length > 0) {
          requestBody = {};
          bodyParams.forEach(param => {
            // JSON 파싱 시도 (객체나 배열인 경우)
            try {
              const parsed = JSON.parse(param.value);
              requestBody[param.key] = parsed;
            } catch {
              // JSON이 아니면 다른 타입 처리
              const trimmedValue = param.value.trim();
              
              // boolean 값 처리
              if (trimmedValue === 'true' || trimmedValue === 'false') {
                requestBody[param.key] = trimmedValue === 'true';
              }
              // null 처리 - 쿠팡 API는 null을 허용하지 않으므로 빈 값은 제외
              else if (trimmedValue === 'null' || trimmedValue === '') {
                // null 값은 Body에 포함하지 않음 (쿠팡 API 요구사항)
                return;
              }
              // outboundShippingPlaceCode는 숫자 타입으로 변환
              else if (param.key === 'outboundShippingPlaceCode' && !isNaN(Number(trimmedValue))) {
                requestBody[param.key] = Number(trimmedValue);
              }
              // 숫자 값 처리 (정수 또는 실수)
              else if (!isNaN(Number(trimmedValue)) && trimmedValue !== '') {
                requestBody[param.key] = Number(trimmedValue);
              }
              // 문자열
              else {
                requestBody[param.key] = param.value;
              }
            }
          });
          
          // 쿠팡 API인 경우 Body 변환 (전화번호 E.164 형식 변환 등)
          if (selectedStore?.marketplace_type === 'Coupang') {
            requestBody = transformCoupangRequestBody(requestBody);
          }
        }
      }

      // 백엔드 프록시를 통해 호출 (CORS 문제 해결)
      // 백엔드 프록시 URL 구성 (path + query)
      // path가 /로 시작하는지 확인하고, query가 있으면 추가
      // GET/DELETE 요청의 경우 queryParams를 쿼리 문자열로 변환
      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      const shouldIncludeQuery = ['GET', 'DELETE'].includes(method.toUpperCase());
      
      // GET/DELETE 요청의 경우 queryParams를 쿼리 문자열로 변환
      let finalQuery = '';
      if (shouldIncludeQuery && queryParams.length > 0) {
        // queryParams에서 쿼리 문자열 생성 (중복 제거를 위해 Map 사용)
        const queryMap = new Map<string, string>();
        
        // URL에서 파싱한 query가 있으면 먼저 추가
        if (query) {
          const urlParams = new URLSearchParams(query);
          urlParams.forEach((value, key) => {
            queryMap.set(key, value);
          });
        }
        
        // queryParams를 추가 (같은 키가 있으면 덮어씀)
        queryParams.forEach(param => {
          if (param.enabled && param.key && param.value !== '') {
            queryMap.set(param.key, param.value);
          }
        });
        
        // Map을 쿼리 문자열로 변환
        if (queryMap.size > 0) {
          finalQuery = Array.from(queryMap.entries())
            .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
            .join('&');
        }
      } else {
        // POST/PUT/PATCH 요청의 경우 URL의 query를 그대로 사용
        finalQuery = query;
      }
      
      const proxyPath = (shouldIncludeQuery && finalQuery) ? `${normalizedPath}?${finalQuery}` : normalizedPath;
      const proxyUrl = `/api/marketplace/proxy${proxyPath}`;
      
      // base URL을 헤더에 추가
      requestHeaders['X-Target-Base-Url'] = baseUrl;
      
      // 디버깅을 위한 로그
      console.log('[API 테스트] 프록시 호출:', {
        method: method.toUpperCase(),
        proxyUrl,
        targetBaseUrl: baseUrl,
        targetPath: normalizedPath,
        query: finalQuery || query,
        queryParams: queryParams.filter(p => p.enabled && p.key && p.value),
        hasBody: !!requestBody,
      });
      
      // 백엔드 프록시를 통해 호출 (apiClient 사용 - baseURL 자동 설정)
      // axios는 소문자 메서드를 요구 ('get', 'post', 'put', 'delete', 'patch')
      const axiosMethod = method.toLowerCase() as 'get' | 'post' | 'put' | 'delete' | 'patch';

      const response = await apiClient.request({
        method: axiosMethod,
        url: proxyUrl,
        headers: requestHeaders,
        data: requestBody,
        validateStatus: () => true,
        timeout: 30000,
      });

      const endTime = Date.now();
      setResponseTime(endTime - startTime);
      setResponseStatus(response.status);
      setResponse(response.data);
    } catch (error: any) {
      const endTime = Date.now();
      setResponseTime(endTime - startTime);
      
      // 네트워크 에러 등 response가 없는 경우
      if (!error.response) {
        setResponseStatus(0);
        setResponse({
          error: error.message || 'Network Error',
          details: error.message || '네트워크 연결에 실패했습니다. 서버에 연결할 수 없거나 요청이 시간 초과되었습니다.',
          code: error.code || 'NETWORK_ERROR',
        });
      } else {
        setResponseStatus(error.response.status);
        setResponse({
          error: error.message,
          details: error.response.data || error.message,
          status: error.response.status,
          statusText: error.response.statusText,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopyResponse = () => {
    if (response) {
      const text = JSON.stringify(response, null, 2);
      navigator.clipboard.writeText(text);
      setCopied(true);
      message.success('응답이 클립보드에 복사되었습니다.');
      setTimeout(() => setCopied(false), 2000);
    }
  };


  const formatJson = (obj: any): string => {
    try {
      return JSON.stringify(obj, null, 2);
    } catch {
      return String(obj);
    }
  };

  const getStatusColor = (status: number | null): string => {
    if (!status) return '#999';
    if (status >= 200 && status < 300) return '#52c41a';
    if (status >= 300 && status < 400) return '#1890ff';
    if (status >= 400 && status < 500) return '#faad14';
    return '#ff4d4f';
  };

  // 필터링된 트리 데이터
  const filteredTreeData = useMemo((): TreeDataNode[] => {
    if (!searchText) return treeData;

    const filterTree = (nodes: TreeDataNode[]): TreeDataNode[] => {
      const result: TreeDataNode[] = [];
      for (const node of nodes) {
        const matchesSearch = node.title?.toString().toLowerCase().includes(searchText.toLowerCase());
        const filteredChildren = node.children ? filterTree(node.children) : undefined;
        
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

    return filterTree(treeData);
  }, [treeData, searchText]);

  // 초기 확장 키 설정 (스토어만 확장)
  useEffect(() => {
    if (settings.length > 0 && expandedKeys.length === 0) {
      const storeKeys = settings.map(s => `store-${s.id}`);
      setExpandedKeys(storeKeys);
    }
  }, [settings]);

  return (
    <Flex flex={1} style={{ alignItems: 'flex-start', overflow: 'hidden', height: '100%' }} gap={24}>
      {/* 좌측: 트리 영역 */}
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
          backgroundColor: '#fff',
        }}
      >
        <Input
          placeholder="스토어 또는 API 검색"
          allowClear
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
          style={{ width: '100%', marginBottom: '12px', flexShrink: 0 }}
        />
        <div style={{ flex: 1, overflow: 'auto', minHeight: 0, width: '100%' }}>
          {settings.length > 0 ? (
            <Tree
              style={{ fontSize: '13px', width: '100%', flex: 1 }}
              treeData={filteredTreeData}
              selectedKeys={
                showOutboundList && selectedStore
                  ? [`store-${selectedStore.id}-category-outbound`]
                  : selectedApi 
                  ? [`store-${selectedStore?.id}-api-${selectedApi.id}`]
                  : selectedStore
                  ? [`store-${selectedStore.id}`]
                  : []
              }
              expandedKeys={expandedKeys}
              onSelect={handleTreeSelect}
              onExpand={setExpandedKeys}
              blockNode
            />
          ) : (
            <Empty description="등록된 스토어가 없습니다" style={{ marginTop: '40px' }} />
          )}
        </div>
      </Flex>

      {/* 우측: API 테스트 영역 */}
      <Flex
        vertical
        flex={1}
        style={{
          minWidth: 0,
          overflow: 'hidden',
          height: '100%'
        }}
      >
        {showOutboundList && selectedStore ? (
          // 출고지 리스트 관리 UI
          <PageLayout>
            <div style={{ border: '1px solid rgb(217, 217, 217)' }}>
              <TableActionBar>
                <Space>
                  <Button
                    icon={<ReloadOutlined />}
                    onClick={() => fetchOutboundList(outboundPagination.current, outboundPagination.pageSize)}
                    loading={outboundLoading}
                  >
                    새로고침
                  </Button>
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => {
                      setOutboundModalMode('create');
                      setEditingOutbound(null);
                      outboundForm.resetFields();
                      setOutboundModalVisible(true);
                    }}
                  >
                    출고지 추가
                  </Button>
                </Space>
              </TableActionBar>
              <TableWrapper>
                <div style={{ padding: '16px', backgroundColor: '#fff' }}>
                  <DataTable
                    columns={[
                      {
                        key: 'outboundShippingPlaceCode',
                        title: '출고지 코드',
                        dataIndex: 'outboundShippingPlaceCode',
                        width: 120,
                        align: 'center',
                        render: (value: number) => value || '-',
                      },
                      {
                        key: 'shippingPlaceName',
                        title: '출고지명',
                        dataIndex: 'shippingPlaceName',
                        width: 200,
                        align: 'left',
                        render: (value: string) => value || '-',
                      },
                      {
                        key: 'createDate',
                        title: '생성일',
                        dataIndex: 'createDate',
                        width: 180,
                        align: 'center',
                        render: (value: string) => {
                          if (!value) return '-';
                          try {
                            const date = new Date(value);
                            return date.toLocaleString('ko-KR', { 
                              year: 'numeric', 
                              month: '2-digit', 
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit'
                            });
                          } catch {
                            return value;
                          }
                        },
                      },
                      {
                        key: 'placeAddresses',
                        title: '주소',
                        dataIndex: 'placeAddresses',
                        align: 'left',
                        render: (addresses: any[]) => {
                          if (!addresses || !Array.isArray(addresses) || addresses.length === 0) return '-';
                          const firstAddress = addresses[0];
                          const address = `${firstAddress.returnAddress || ''} ${firstAddress.returnAddressDetail || ''}`.trim();
                          return address || '-';
                        },
                      },
                      {
                        key: 'phone',
                        title: '전화번호',
                        dataIndex: 'placeAddresses',
                        width: 150,
                        align: 'center',
                        render: (addresses: any[]) => {
                          if (!addresses || !Array.isArray(addresses) || addresses.length === 0) return '-';
                          const firstAddress = addresses[0];
                          return firstAddress.companyContactNumber || '-';
                        },
                      },
                      {
                        key: 'usable',
                        title: '사용 가능',
                        dataIndex: 'usable',
                        width: 100,
                        align: 'center',
                        render: (value: boolean) => (
                          <span style={{ color: value ? '#52c41a' : '#ff4d4f' }}>
                            {value ? '사용 가능' : '사용 불가'}
                          </span>
                        ),
                      },
                      {
                        key: 'remoteInfos',
                        title: '도서산간 배송비',
                        dataIndex: 'remoteInfos',
                        width: 120,
                        align: 'center',
                        render: (remoteInfos: any[]) => {
                          if (!remoteInfos || remoteInfos.length === 0) return '-';
                          return `${remoteInfos.length}개`;
                        },
                      },
                      {
                        key: 'action',
                        title: '작업',
                        width: 100,
                        align: 'center',
                        fixed: 'right',
                        render: (_: any, record: any) => (
                          <Button
                            type="link"
                            icon={<EditOutlined />}
                            onClick={() => {
                              setOutboundModalMode('edit');
                              setEditingOutbound(record);
                              outboundForm.setFieldsValue({
                                outboundShippingPlaceCode: record.outboundShippingPlaceCode,
                                shippingPlaceName: record.shippingPlaceName,
                                usable: record.usable !== false,
                                global: record.global === true,
                              });
                              if (record.placeAddresses && record.placeAddresses.length > 0) {
                                const addr = record.placeAddresses[0];
                                setPlaceAddressFields({
                                  addressType: addr.addressType || 'JIBUN',
                                  countryCode: addr.countryCode || 'KR',
                                  companyContactNumber: addr.companyContactNumber || '',
                                  phoneNumber2: addr.phoneNumber2 || '',
                                  returnZipCode: addr.returnZipCode || '',
                                  returnAddress: addr.returnAddress || '',
                                  returnAddressDetail: addr.returnAddressDetail || '',
                                });
                              }
                              setOutboundModalVisible(true);
                            }}
                          >
                            수정
                          </Button>
                        ),
                      },
                    ]}
                    dataSource={outboundList}
                    rowKey={(record: any) => String(record.outboundShippingPlaceCode || record.placeCode || Math.random())}
                    loading={outboundLoading}
                    emptyText={<Empty description="등록된 출고지가 없습니다." />}
                    pagination={{
                      current: outboundPagination.current,
                      pageSize: outboundPagination.pageSize,
                      total: outboundPagination.total,
                      onChange: (page, pageSize) => {
                        setOutboundPagination(prev => ({ ...prev, current: page, pageSize: pageSize || prev.pageSize }));
                        fetchOutboundList(page, pageSize || outboundPagination.pageSize);
                      },
                      showTotal: (total) => `총 ${total}개`,
                    }}
                    stickyHeader={true}
                  />
                </div>
              </TableWrapper>
            </div>
            
            {/* 출고지 추가/수정 모달 */}
            {showOutboundList && selectedStore && (
              <Modal
              title={outboundModalMode === 'create' ? '출고지 추가' : '출고지 수정'}
              open={outboundModalVisible}
              onCancel={() => {
                setOutboundModalVisible(false);
                outboundForm.resetFields();
                setEditingOutbound(null);
              }}
              okText="저장"
              cancelText="취소"
              centered
              onOk={async () => {
                try {
                  if (!selectedStore || !selectedStoreDetail) {
                    message.error('스토어 정보가 없습니다.');
                    return;
                  }
                  const values = await outboundForm.validateFields();
                  const baseUrl = getBaseUrl(selectedStore.marketplace_type);
                  
                  if (outboundModalMode === 'create') {
                    // 출고지 생성
                    const createApi = getOutboundApis().create;
                    const apiPath = createApi.path.replace('{vendorId}', selectedStoreDetail?.company_code || '');
                    const proxyPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
                    const proxyUrl = `/api/marketplace/proxy${proxyPath}`;
                    
                    const requestHeaders: Record<string, string> = {};
                    if (selectedStore && selectedStore.marketplace_type === 'Coupang' && selectedStoreDetail?.api_key && selectedStoreDetail?.api_secret) {
                      const coupangHeaders = createCoupangRequestHeaders(
                        selectedStoreDetail.api_key,
                        selectedStoreDetail.api_secret
                      );
                      Object.assign(requestHeaders, coupangHeaders);
                    }
                    requestHeaders['X-Target-Base-Url'] = baseUrl;
                    
                    const requestBody: any = {
                      vendorId: selectedStoreDetail?.company_code || '',
                      userId: userInfo?.username || userInfo?.email || '',
                      shippingPlaceName: values.shippingPlaceName,
                      usable: values.usable !== false,
                      global: values.global === true,
                      placeAddresses: [buildPlaceAddressesJson()],
                    };
                    
                    const transformedBody = transformCoupangRequestBody(requestBody);
                    
                    await apiClient.post(proxyUrl, transformedBody, { headers: requestHeaders });
                    message.success('출고지가 생성되었습니다.');
                    setOutboundModalVisible(false);
                    outboundForm.resetFields();
                    fetchOutboundList(outboundPagination.current, outboundPagination.pageSize);
                  } else {
                    // 출고지 수정
                    const updateApi = getOutboundApis().update;
                    const apiPath = updateApi.path
                      .replace('{vendorId}', selectedStoreDetail?.company_code || '')
                      .replace('{outboundShippingPlaceCode}', String(values.outboundShippingPlaceCode));
                    const proxyPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
                    const proxyUrl = `/api/marketplace/proxy${proxyPath}`;
                    
                    const requestHeaders: Record<string, string> = {};
                    if (selectedStore && selectedStore.marketplace_type === 'Coupang' && selectedStoreDetail?.api_key && selectedStoreDetail?.api_secret) {
                      const coupangHeaders = createCoupangRequestHeaders(
                        selectedStoreDetail.api_key,
                        selectedStoreDetail.api_secret
                      );
                      Object.assign(requestHeaders, coupangHeaders);
                    }
                    requestHeaders['X-Target-Base-Url'] = baseUrl;
                    
                    const requestBody: any = {
                      vendorId: selectedStoreDetail?.company_code || '',
                      userId: userInfo?.username || userInfo?.email || '',
                      outboundShippingPlaceCode: Number(values.outboundShippingPlaceCode),
                      shippingPlaceName: values.shippingPlaceName,
                      usable: values.usable !== false,
                      global: values.global === true,
                      placeAddresses: [buildPlaceAddressesJson()],
                    };
                    
                    const transformedBody = transformCoupangRequestBody(requestBody);
                    
                    await apiClient.put(proxyUrl, transformedBody, { headers: requestHeaders });
                    message.success('출고지가 수정되었습니다.');
                    setOutboundModalVisible(false);
                    outboundForm.resetFields();
                    setEditingOutbound(null);
                    fetchOutboundList(outboundPagination.current, outboundPagination.pageSize);
                  }
                } catch (error: any) {
                  console.error('출고지 저장 실패:', error);
                  message.error(error.response?.data?.message || '출고지 저장에 실패했습니다.');
                }
              }}
            >
              <Form form={outboundForm} layout="vertical">
                {outboundModalMode === 'edit' && (
                  <Form.Item
                    name="outboundShippingPlaceCode"
                    label="출고지 코드"
                    rules={[{ required: true, message: '출고지 코드를 입력해주세요.' }]}
                  >
                    <Input disabled />
                  </Form.Item>
                )}
                <Form.Item
                  name="shippingPlaceName"
                  label="출고지 이름"
                  rules={[{ required: true, message: '출고지 이름을 입력해주세요.' }]}
                >
                  <Input placeholder="출고지 이름을 입력하세요" maxLength={50} />
                </Form.Item>
                <Form.Item
                  name="usable"
                  label="사용 가능 여부"
                  initialValue={true}
                >
                  <Select>
                    <Select.Option value={true}>사용 가능</Select.Option>
                    <Select.Option value={false}>사용 불가</Select.Option>
                  </Select>
                </Form.Item>
                <Form.Item
                  name="global"
                  label="국내/해외"
                  initialValue={false}
                >
                  <Select>
                    <Select.Option value={false}>국내</Select.Option>
                    <Select.Option value={true}>해외</Select.Option>
                  </Select>
                </Form.Item>
                <Divider>출고지 주소</Divider>
                <div style={{ padding: '12px', backgroundColor: '#fafafa', borderRadius: '4px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>주소 타입 *</Text>
                      <Select
                        value={placeAddressFields.addressType}
                        onChange={(value) => setPlaceAddressFields(prev => ({ ...prev, addressType: value }))}
                        style={{ width: '100%', marginTop: '4px' }}
                      >
                        <Select.Option value="JIBUN">지번</Select.Option>
                        <Select.Option value="ROADNAME">도로명</Select.Option>
                        <Select.Option value="OVERSEA">해외</Select.Option>
                      </Select>
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>국가 코드 *</Text>
                      <Input
                        value={placeAddressFields.countryCode}
                        onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, countryCode: e.target.value }))}
                        placeholder="KR"
                        style={{ marginTop: '4px' }}
                      />
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>전화번호 *</Text>
                      <Input
                        value={placeAddressFields.companyContactNumber}
                        onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, companyContactNumber: e.target.value }))}
                        placeholder="02-1234-5678"
                        style={{ marginTop: '4px' }}
                      />
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>보조 전화번호</Text>
                      <Input
                        value={placeAddressFields.phoneNumber2}
                        onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, phoneNumber2: e.target.value }))}
                        placeholder="선택사항"
                        style={{ marginTop: '4px' }}
                      />
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>우편번호 *</Text>
                      <Input
                        value={placeAddressFields.returnZipCode}
                        onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnZipCode: e.target.value }))}
                        placeholder="12345"
                        style={{ marginTop: '4px' }}
                      />
                    </div>
                    <div>
                      <Text type="secondary" style={{ fontSize: '12px' }}>주소 *</Text>
                      <Input
                        value={placeAddressFields.returnAddress}
                        onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnAddress: e.target.value }))}
                        placeholder="서울시 강남구"
                        style={{ marginTop: '4px' }}
                      />
                    </div>
                  </div>
                  <div>
                    <Text type="secondary" style={{ fontSize: '12px' }}>상세주소 *</Text>
                    <Input
                      value={placeAddressFields.returnAddressDetail}
                      onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnAddressDetail: e.target.value }))}
                      placeholder="테헤란로 123"
                      style={{ marginTop: '4px' }}
                    />
                  </div>
                </div>
              </Form>
              </Modal>
            )}
          </PageLayout>
        ) : selectedApi && selectedStore ? (
            <div style={{ padding: '20px', background: '#fff', borderRadius: '6px', border: '1px solid #d9d9d9', height: '100%', overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
              <Flex align="center" justify="space-between" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0 }}>
                  <Text style={{ fontWeight: '500', fontSize: '16px', whiteSpace: 'nowrap' }}>{selectedApi?.name || ''}</Text>
                  {selectedApi?.description && (
                    <Tooltip title={selectedApi.description}>
                      <QuestionCircleOutlined style={{ color: '#bfbfbf', cursor: 'help' }} />
                    </Tooltip>
                  )}
                </div>
                {selectedApi?.requiredParams && selectedApi.requiredParams.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center', justifyContent: 'flex-end' }}>
                    {selectedApi.requiredParams.map((param, index) => (
                      <Tooltip key={index} title={param.description || param.key} placement="top">
                        <Text code style={{ fontSize: '12px', fontWeight: '600', cursor: 'help' }}>{param.key}</Text>
                      </Tooltip>
                    ))}
                  </div>
                )}
              </Flex>

              <Divider />

              {/* 요청 섹션 */}
              <div style={{ marginBottom: '24px' }}>
                {/* URL 및 전송방식 (읽기 전용) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                  <Input
                    value={method}
                    disabled
                    style={{ width: 120, backgroundColor: '#f5f5f5', cursor: 'not-allowed' }}
                    size="large"
                  />
                  <Input
                    value={url}
                    disabled
                    style={{ flex: 1, backgroundColor: '#f5f5f5', cursor: 'not-allowed' }}
                    size="large"
                  />
                  <Button
                    type="primary"
                    icon={<SendOutlined />}
                    onClick={handleSend}
                    loading={loading}
                    size="large"
                  >
                    Send
                  </Button>
                </div>

                {/* Params (편집 가능) */}
                <div style={{ marginBottom: '16px' }}>
                  <Text strong style={{ display: 'block', marginBottom: '8px' }}>Params</Text>
                  <div className="params-list">
                    {queryParams.map((param, index) => {
                      // 필수 파라미터 확인 (required === true인 것만)
                      const paramDef = selectedApi?.requiredParams?.find(p => p.key === param.key);
                      const isRequired = paramDef?.required === true;
                      const isPlaceAddresses = param.key === 'placeAddresses' && (selectedApi?.id === 'create-outbound' || selectedApi?.id === 'update-outbound');
                      
                      return (
                        <div key={index} style={{ marginBottom: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: isPlaceAddresses ? '8px' : '0' }}>
                            <Input
                              placeholder="Key"
                              value={param.key}
                              onChange={(e) => updateParam(index, 'key', e.target.value, queryParams, setQueryParams)}
                              style={{ width: '200px' }}
                              disabled={isPlaceAddresses} // placeAddresses는 편집 불가
                            />
                            {!isPlaceAddresses && (
                              <>
                                <Input
                                  placeholder="Value"
                                  value={param.value}
                                  onChange={(e) => updateParam(index, 'value', e.target.value, queryParams, setQueryParams)}
                                  style={{ flex: 1 }}
                                />
                                {isRequired && (
                                  <Text type="danger" style={{ whiteSpace: 'nowrap', marginLeft: '8px' }}>
                                    *
                                  </Text>
                                )}
                              </>
                            )}
                          </div>
                          
                          {/* placeAddresses 개별 필드 입력 */}
                          {isPlaceAddresses && (
                            <div style={{ marginLeft: '32px', padding: '12px', backgroundColor: '#fafafa', borderRadius: '4px', border: '1px solid #d9d9d9' }}>
                              <Text strong style={{ display: 'block', marginBottom: '8px' }}>
                                출고지 주소 <Text type="danger">*</Text>
                              </Text>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                                <div>
                                  <Text type="secondary" style={{ fontSize: '12px' }}>
                                    주소 타입 <Text type="danger">*</Text>
                                  </Text>
                                  <Select
                                    value={placeAddressFields.addressType}
                                    onChange={(value) => setPlaceAddressFields(prev => ({ ...prev, addressType: value }))}
                                    style={{ width: '100%', marginTop: '4px' }}
                                  >
                                    <Select.Option value="JIBUN">지번</Select.Option>
                                    <Select.Option value="ROADNAME">도로명</Select.Option>
                                    <Select.Option value="OVERSEA">해외</Select.Option>
                                  </Select>
                                </div>
                                <div>
                                  <Text type="secondary" style={{ fontSize: '12px' }}>
                                    국가 코드 <Text type="danger">*</Text>
                                  </Text>
                                  <Input
                                    value={placeAddressFields.countryCode}
                                    onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, countryCode: e.target.value }))}
                                    placeholder="KR"
                                    style={{ marginTop: '4px' }}
                                  />
                                </div>
                                <div>
                                  <Text type="secondary" style={{ fontSize: '12px' }}>
                                    전화번호 <Text type="danger">*</Text>
                                  </Text>
                                  <Input
                                    value={placeAddressFields.companyContactNumber}
                                    onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, companyContactNumber: e.target.value }))}
                                    placeholder="02-1234-5678"
                                    style={{ marginTop: '4px' }}
                                  />
                                </div>
                                <div>
                                  <Text type="secondary" style={{ fontSize: '12px' }}>보조 전화번호</Text>
                                  <Input
                                    value={placeAddressFields.phoneNumber2}
                                    onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, phoneNumber2: e.target.value }))}
                                    placeholder="선택사항"
                                    style={{ marginTop: '4px' }}
                                  />
                                </div>
                                <div>
                                  <Text type="secondary" style={{ fontSize: '12px' }}>
                                    우편번호 <Text type="danger">*</Text>
                                  </Text>
                                  <Input
                                    value={placeAddressFields.returnZipCode}
                                    onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnZipCode: e.target.value }))}
                                    placeholder="12345"
                                    style={{ marginTop: '4px' }}
                                  />
                                </div>
                                <div>
                                  <Text type="secondary" style={{ fontSize: '12px' }}>
                                    주소 <Text type="danger">*</Text>
                                  </Text>
                                  <Input
                                    value={placeAddressFields.returnAddress}
                                    onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnAddress: e.target.value }))}
                                    placeholder="서울시 강남구"
                                    style={{ marginTop: '4px' }}
                                  />
                                </div>
                              </div>
                              <div style={{ marginTop: '8px' }}>
                                <Text type="secondary" style={{ fontSize: '12px' }}>
                                  상세주소 <Text type="danger">*</Text>
                                </Text>
                                <Input
                                  value={placeAddressFields.returnAddressDetail}
                                  onChange={(e) => setPlaceAddressFields(prev => ({ ...prev, returnAddressDetail: e.target.value }))}
                                  placeholder="테헤란로 123"
                                  style={{ marginTop: '4px' }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <Divider />

              {/* 응답 섹션 */}
              <div className="response-section">
                <div className="response-header">
                  <Text strong>Response</Text>
                  <Space>
                    {(responseStatus !== null || response) && (
                      <>
                        {responseStatus !== null && (
                          <Text style={{ color: getStatusColor(responseStatus) }}>
                            Status: {responseStatus === 0 ? 'Network Error (0)' : responseStatus}
                          </Text>
                        )}
                        {responseTime !== null && (
                          <Text type="secondary">Time: {responseTime}ms</Text>
                        )}
                      </>
                    )}
                    {response && (
                      <Button
                        type="text"
                        icon={copied ? <CheckOutlined /> : <CopyOutlined />}
                        onClick={handleCopyResponse}
                        size="small"
                      >
                        {copied ? 'Copied' : 'Copy'}
                      </Button>
                    )}
                  </Space>
                </div>

                {response && (
                  <div className="response-content">
                    <TextArea
                      value={formatJson(response)}
                      readOnly
                      rows={15}
                      style={{
                        fontFamily: 'monospace',
                        backgroundColor: '#f5f5f5',
                        border: '1px solid #d9d9d9',
                      }}
                    />
                  </div>
                )}

                {!response && !loading && responseStatus === null && (
                  <div className="response-placeholder">
                    <Text type="secondary">응답이 여기에 표시됩니다.</Text>
                  </div>
                )}

                {loading && (
                  <div className="response-placeholder">
                    <Text type="secondary">요청 중...</Text>
                  </div>
                )}
              </div>
            </div>
        ) : (
          <Flex flex={1} align="center" justify="center" style={{ color: '#999', background: '#fff', borderRadius: '6px', border: '1px solid #d9d9d9' }}>
            <Empty description="좌측 트리에서 API를 선택해주세요" />
          </Flex>
        )}
      </Flex>
    </Flex>
  );
};

export default ApiTestPageStoreMode;

