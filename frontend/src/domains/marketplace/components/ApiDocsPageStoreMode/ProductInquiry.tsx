/**
 * 상품조회 컴포넌트
 */
import React, { useState, useEffect, useRef } from 'react';
import { Button, Space, message, Empty, Flex, Typography, Tooltip, Spin } from 'antd';
import { ReloadOutlined, QuestionCircleOutlined, EyeOutlined, EditOutlined } from '@ant-design/icons';
import { PageLayout, TableActionBar, TableWrapper } from '../../../../shared/components/layout';
import DataTable from '../../../../shared/components/base/DataTable';
import ApiDetailModal from '../ApiDetailModal';
import ProductUpdateModal from './modals/ProductUpdateModal';
import { apiClient } from '../../../../shared/api/client';
import { createCoupangRequestHeaders } from '../../../../shared/utils/coupang';
import { getBaseUrl } from './utils';
import type { MarketplaceSetting } from '../../api/marketplaceSetting';
import type { StoreDetail } from './types';

const { Text } = Typography;

interface ProductInquiryProps {
  selectedStore: MarketplaceSetting;
  selectedStoreDetail: StoreDetail;
  breadcrumb?: string;
}

const ProductInquiry: React.FC<ProductInquiryProps> = ({
  selectedStore,
  selectedStoreDetail,
  breadcrumb,
}) => {
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedDetailData, setSelectedDetailData] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [selectedUpdateData, setSelectedUpdateData] = useState<any>(null);
  const [loadingUpdateData, setLoadingUpdateData] = useState(false);
  const [nextToken, setNextToken] = useState<string>('');
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const isFetchingRef = useRef(false);
  const lastFetchKeyRef = useRef<string>('');
  const observerTargetRef = useRef<HTMLDivElement>(null);

  // 상품 목록 조회
  const fetchList = async (token: string = '', maxPerPage: number = 50, append: boolean = false) => {
    if (!selectedStoreDetail?.company_code) {
      message.warning('판매자 ID(vendorId)가 필요합니다.');
      return;
    }

    // 중복 호출 방지
    const fetchKey = `${selectedStore?.id}-${selectedStoreDetail?.company_code || ''}-${token}-${maxPerPage}`;
    if (isFetchingRef.current && lastFetchKeyRef.current === fetchKey) {
      return;
    }
    
    isFetchingRef.current = true;
    lastFetchKeyRef.current = fetchKey;
    
    if (append) {
      setIsLoadingMore(true);
    } else {
      setLoading(true);
    }
    
    try {
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      const apiPath = '/v2/providers/seller_api/apis/api/v1/marketplace/seller-products';
      
      // Query 파라미터 구성
      const params = new URLSearchParams();
      params.append('vendorId', selectedStoreDetail.company_code);
      if (token) {
        params.append('nextToken', token);
      } else {
        params.append('nextToken', '1'); // 첫 페이지는 1
      }
      params.append('maxPerPage', String(maxPerPage));

      const proxyPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
      const proxyUrl = `/api/marketplace/proxy${proxyPath}?${params.toString()}`;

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
      
      let productList: any[] = [];
      let responseNextToken = '';
      
      if (response.data?.code === 'SUCCESS') {
        productList = response.data.data || [];
        responseNextToken = response.data.nextToken || '';
      } else if (response.data?.data && Array.isArray(response.data.data)) {
        productList = response.data.data;
        responseNextToken = response.data.nextToken || '';
      } else if (Array.isArray(response.data)) {
        productList = response.data;
      }

      if (append) {
        // 기존 리스트에 추가
        setList(prev => [...prev, ...productList]);
      } else {
        // 새 리스트로 교체
        setList(productList);
      }
      
      setNextToken(responseNextToken);
      setHasMore(!!responseNextToken && responseNextToken !== '');

      if (!append && productList.length > 0) {
        message.success(`상품 ${productList.length}건을 조회했습니다.`);
      }
    } catch (error: any) {
      console.error('상품 목록 조회 실패:', error);
      let errorMessage = '상품 목록 조회에 실패했습니다.';
      
      if (error?.response) {
        const status = error.response.status;
        const data = error.response.data;
        const responseMessage = 
          data?.message || 
          data?.error?.message || 
          data?.error || 
          data?.detail ||
          (typeof data === 'string' ? data : null);
        
        if (status === 400) {
          errorMessage = responseMessage || '잘못된 요청입니다. 판매자 ID를 확인해주세요.';
        } else if (status === 401 || status === 403) {
          errorMessage = responseMessage || '인증에 실패했습니다. API 키를 확인해주세요.';
        } else if (status >= 500) {
          errorMessage = responseMessage || '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
        } else {
          errorMessage = responseMessage || `상품 목록 조회에 실패했습니다. (상태 코드: ${status})`;
        }
      } else if (error?.message) {
        errorMessage = error.message;
      }
      
      if (!append) {
        message.error(errorMessage);
        setList([]);
      }
    } finally {
      setLoading(false);
      setIsLoadingMore(false);
      isFetchingRef.current = false;
    }
  };

  // 컴포넌트 마운트 시 자동 조회
  useEffect(() => {
    if (!selectedStore || !selectedStoreDetail) return;
    
    const fetchKey = `${selectedStore.id}-${selectedStoreDetail.company_code || ''}`;
    if (lastFetchKeyRef.current === fetchKey && isFetchingRef.current) {
      return;
    }
    
    // 초기화
    setList([]);
    setNextToken('');
    setHasMore(true);
    
    fetchList('', 50, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStore, selectedStoreDetail]);

  // 상품 상세 조회
  const handleViewDetail = async (record: any) => {
    if (!record.sellerProductId) {
      message.warning('상품 ID가 없습니다.');
      return;
    }

    setSelectedDetailData(record);
    setDetailModalVisible(true);
    setLoadingDetail(true);

    try {
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      const apiPath = `/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/${record.sellerProductId}`;
      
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
      
      if (response.data?.code === 'SUCCESS' && response.data?.data) {
        setSelectedDetailData(response.data.data);
        message.success('상품 상세 정보를 불러왔습니다.');
      } else {
        message.error('상품 상세 정보를 불러오는데 실패했습니다.');
      }
    } catch (error: any) {
      console.error('상품 상세 조회 실패:', error);
      let errorMessage = '상품 상세 정보를 불러오는데 실패했습니다.';
      
      if (error?.response) {
        const status = error.response.status;
        const data = error.response.data;
        const responseMessage = 
          data?.message || 
          data?.error?.message || 
          data?.error || 
          data?.detail ||
          (typeof data === 'string' ? data : null);
        
        if (status === 400) {
          errorMessage = responseMessage || '잘못된 요청입니다. 상품 ID를 확인해주세요.';
        } else if (status === 401 || status === 403) {
          errorMessage = responseMessage || '인증에 실패했습니다. API 키를 확인해주세요.';
        } else if (status >= 500) {
          errorMessage = responseMessage || '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
        } else {
          errorMessage = responseMessage || `상품 상세 조회에 실패했습니다. (상태 코드: ${status})`;
        }
      } else if (error?.message) {
        errorMessage = error.message;
      }
      
      message.error(errorMessage);
    } finally {
      setLoadingDetail(false);
    }
  };

  // 상품 수정 모달 열기
  const handleEdit = async (record: any) => {
    if (!record.sellerProductId) {
      message.warning('상품 ID가 없습니다.');
      return;
    }

    setSelectedUpdateData(null);
    setUpdateModalVisible(true);
    setLoadingUpdateData(true);

    try {
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      const apiPath = `/v2/providers/seller_api/apis/api/v1/marketplace/seller-products/${record.sellerProductId}`;
      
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
      
      if (response.data?.code === 'SUCCESS' && response.data?.data) {
        setSelectedUpdateData(response.data.data);
        message.success('상품 정보를 불러왔습니다.');
      } else {
        message.error('상품 정보를 불러오는데 실패했습니다.');
        setUpdateModalVisible(false);
      }
    } catch (error: any) {
      console.error('상품 정보 조회 실패:', error);
      let errorMessage = '상품 정보를 불러오는데 실패했습니다.';
      
      if (error?.response) {
        const status = error.response.status;
        const data = error.response.data;
        const responseMessage = 
          data?.message || 
          data?.error?.message || 
          data?.error || 
          data?.detail ||
          (typeof data === 'string' ? data : null);
        
        if (status === 400) {
          errorMessage = responseMessage || '잘못된 요청입니다. 상품 ID를 확인해주세요.';
        } else if (status === 401 || status === 403) {
          errorMessage = responseMessage || '인증에 실패했습니다. API 키를 확인해주세요.';
        } else if (status >= 500) {
          errorMessage = responseMessage || '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
        } else {
          errorMessage = responseMessage || `상품 정보 조회에 실패했습니다. (상태 코드: ${status})`;
        }
      } else if (error?.message) {
        errorMessage = error.message;
      }
      
      message.error(errorMessage);
      setUpdateModalVisible(false);
    } finally {
      setLoadingUpdateData(false);
    }
  };

  // Intersection Observer로 인피니티 스크롤 구현
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isLoadingMore && !loading && nextToken) {
          // 다음 페이지 로드
          fetchList(nextToken, 50, true);
        }
      },
      {
        threshold: 0.1,
        rootMargin: '100px',
      }
    );

    const currentTarget = observerTargetRef.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
    };
  }, [hasMore, isLoadingMore, loading, nextToken]);


  // 테이블 컬럼 정의
  const getColumns = (): any[] => {
    return [
      {
        key: 'sellerProductId',
        title: '등록상품ID',
        dataIndex: 'sellerProductId',
        width: 150,
        align: 'center' as const,
        render: (value: number | string) => value || '-',
      },
      {
        key: 'sellerProductName',
        title: '등록상품명',
        dataIndex: 'sellerProductName',
        width: 300,
        align: 'left' as const,
        render: (value: string) => value || '-',
      },
      {
        key: 'displayCategoryCode',
        title: '노출카테고리코드',
        dataIndex: 'displayCategoryCode',
        width: 150,
        align: 'center' as const,
        render: (value: number) => value || '-',
      },
      {
        key: 'statusName',
        title: '등록상품상태',
        dataIndex: 'statusName',
        width: 120,
        align: 'center' as const,
        render: (value: string) => value || '-',
      },
      {
        key: 'brand',
        title: '브랜드',
        dataIndex: 'brand',
        width: 150,
        align: 'center' as const,
        render: (value: string) => value || '-',
      },
      {
        key: 'saleStartedAt',
        title: '판매시작일시',
        dataIndex: 'saleStartedAt',
        width: 180,
        align: 'center' as const,
        render: (value: string) => {
          if (!value) return '-';
          try {
            const date = new Date(value);
            return date.toLocaleString('ko-KR', {
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            });
          } catch {
            return value;
          }
        },
      },
      {
        key: 'createdAt',
        title: '판매등록일시',
        dataIndex: 'createdAt',
        width: 180,
        align: 'center' as const,
        render: (value: string) => {
          if (!value) return '-';
          try {
            const date = new Date(value);
            return date.toLocaleString('ko-KR', {
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            });
          } catch {
            return value;
          }
        },
      },
      {
        key: 'action',
        title: '작업',
        width: 150,
        align: 'center' as const,
        fixed: 'right' as const,
        render: (_: any, record: any) => (
          <Space>
            <Button
              type="link"
              icon={<EyeOutlined />}
              onClick={async (e) => {
                e.stopPropagation();
                await handleViewDetail(record);
              }}
              loading={loadingDetail && selectedDetailData?.sellerProductId === record.sellerProductId}
            >
              상세보기
            </Button>
            <Button
              type="link"
              icon={<EditOutlined />}
              onClick={async (e) => {
                e.stopPropagation();
                await handleEdit(record);
              }}
              loading={loadingUpdateData && selectedUpdateData?.sellerProductId === record.sellerProductId}
            >
              수정
            </Button>
          </Space>
        ),
      },
    ];
  };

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
      <PageLayout className="api-docs-product-inquiry-layout" style={{ backgroundColor: '#fff' }}>
        <TableActionBar>
          <Flex justify="space-between" align="center" style={{ width: '100%' }}>
            <Space align="center" size="small">
              <Typography.Text>
                {breadcrumb || `${selectedStore?.marketplace_name || ''} > 상품 > 상품조회`}
              </Typography.Text>
              <Tooltip 
                title="등록상품 목록을 인피니티 스크롤로 조회합니다. 스크롤을 내리면 자동으로 다음 페이지가 로드됩니다."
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
                onClick={() => {
                  // 초기화 후 첫 페이지 조회
                  setList([]);
                  setNextToken('');
                  setHasMore(true);
                  fetchList('', 50, false);
                }}
                loading={loading}
              >
                새로고침
              </Button>
            </Space>
          </Flex>
        </TableActionBar>
        <TableWrapper>
          <div style={{ padding: '25px', backgroundColor: '#fff', height: '100%', overflow: 'auto' }}>
            {/* 상품 목록 */}
            {loading && list.length === 0 ? (
              <div
                style={{
                  minHeight: '400px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Empty description="상품 정보를 불러오는 중..." />
              </div>
            ) : list.length === 0 ? (
              <div
                style={{
                  minHeight: '400px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Empty description="등록된 상품이 없습니다." />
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
                <DataTable
                  columns={getColumns()}
                  dataSource={list}
                  rowKey={(record: any) => String(record.sellerProductId || Math.random())}
                  loading={loading}
                  emptyText={<Empty description="등록된 상품이 없습니다." />}
                  stickyHeader={true}
                />
                {/* 인피니티 스크롤 감지 영역 */}
                <div
                  ref={observerTargetRef}
                  style={{
                    height: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: '16px',
                  }}
                >
                  {isLoadingMore && (
                    <Spin size="small" />
                  )}
                  {!hasMore && list.length > 0 && (
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      모든 상품을 불러왔습니다.
                    </Text>
                  )}
                </div>
              </div>
            )}
          </div>
        </TableWrapper>
      </PageLayout>
      
      {/* 상세보기 모달 */}
      <ApiDetailModal
        visible={detailModalVisible}
        onClose={() => {
          setDetailModalVisible(false);
          setSelectedDetailData(null);
        }}
        data={selectedDetailData}
        type="product"
        loading={loadingDetail}
      />
      
      {/* 상품 수정 모달 */}
      <ProductUpdateModal
        visible={updateModalVisible}
        onCancel={() => {
          setUpdateModalVisible(false);
          setSelectedUpdateData(null);
        }}
        onSuccess={() => {
          // 수정 성공 후 목록 새로고침
          setList([]);
          setNextToken('');
          setHasMore(true);
          fetchList('', 50, false);
        }}
        selectedStore={selectedStore}
        selectedStoreDetail={selectedStoreDetail}
        productData={selectedUpdateData}
      />
    </div>
  );
};

export default ProductInquiry;
