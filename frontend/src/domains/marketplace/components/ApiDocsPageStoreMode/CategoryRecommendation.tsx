/**
 * 카테고리 추천 컴포넌트
 */
import React, { useState, useEffect } from 'react';
import { Button, Space, message, Input, Form, Card, Typography, Tag, Divider, Flex, Tooltip } from 'antd';
import { SearchOutlined, QuestionCircleOutlined, PlusOutlined, MinusCircleOutlined, ClockCircleOutlined, DeleteOutlined, DownOutlined, UpOutlined, CopyOutlined } from '@ant-design/icons';
import { PageLayout, TableActionBar, TableWrapper } from '../../../../shared/components/layout';
import DataTable from '../../../../shared/components/base/DataTable';
import { apiClient } from '../../../../shared/api/client';
import { createCoupangRequestHeaders } from '../../../../shared/utils/coupang';
import { getCoupangApiStructure } from './constants';
import { getBaseUrl } from './utils';
import { categoryRecommendationHistoryApi, type CategoryRecommendationHistory } from '../../api/categoryRecommendationHistory';
import type { MarketplaceSetting } from '../../api/marketplaceSetting';
import type { StoreDetail } from './types';
import { Empty } from 'antd';
import ApiDetailModal from '../ApiDetailModal';
import { toast } from 'react-toastify';
import { Toast } from '../../../../shared/components/base';

const { Text, Title } = Typography;
const { TextArea } = Input;

interface CategoryRecommendationProps {
  selectedStore: MarketplaceSetting;
  selectedStoreDetail: StoreDetail;
  breadcrumb?: string;
}

interface RecommendationResult {
  autoCategorizationPredictionResultType: string;
  predictedCategoryId?: string;
  predictedCategoryName?: string;
  comment?: string;
}

const CategoryRecommendation: React.FC<CategoryRecommendationProps> = ({
  selectedStore,
  selectedStoreDetail,
  breadcrumb,
}) => {
  const [form] = Form.useForm();
  const [productName, setProductName] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState<any[]>([]);
  const [searchProductName, setSearchProductName] = useState<string>('');
  
  // 검색 히스토리 관련 상태
  const [searchHistory, setSearchHistory] = useState<CategoryRecommendationHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [optionsExpanded, setOptionsExpanded] = useState(false);
  
  // 상세보기 모달 관련 상태
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedDetailData, setSelectedDetailData] = useState<any>(null);

  // 검색 히스토리 조회
  const fetchSearchHistory = async () => {
    setHistoryLoading(true);
    try {
      const response = await categoryRecommendationHistoryApi.getHistory({ limit: 100 });
      const allHistory = response.data || [];
      
      // 같은 조건의 검색 중 가장 최근 것만 남기기
      const uniqueHistory: CategoryRecommendationHistory[] = [];
      const seenConditions = new Set<string>();
      
      // 시간순으로 정렬 (최신순)
      const sortedHistory = [...allHistory].sort((a, b) => {
        const timeA = new Date(a.searched_at || a.created_at || 0).getTime();
        const timeB = new Date(b.searched_at || b.created_at || 0).getTime();
        return timeB - timeA; // 내림차순
      });
      
      for (const history of sortedHistory) {
        // 조건을 문자열로 변환하여 키 생성
        const conditionKey = JSON.stringify({
          product_name: history.product_name,
          product_description: history.product_description || '',
          brand: history.brand || '',
          seller_sku_code: history.seller_sku_code || '',
          attributes: history.attributes || {},
        });
        
        // 이미 본 조건이 아니면 추가
        if (!seenConditions.has(conditionKey)) {
          seenConditions.add(conditionKey);
          uniqueHistory.push(history);
        }
      }
      
      // 최대 10개만 표시
      setSearchHistory(uniqueHistory.slice(0, 10));
    } catch (error: any) {
      console.error('검색 히스토리 조회 실패:', error);
      setSearchHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  // 컴포넌트 마운트 시 검색 히스토리 로드
  useEffect(() => {
    fetchSearchHistory();
  }, []);

  // 검색 히스토리 저장
  const saveSearchHistory = async (result: RecommendationResult, formValues: any) => {
    try {
      await categoryRecommendationHistoryApi.createHistory({
        product_name: formValues.productName,
        product_description: formValues.productDescription,
        brand: formValues.brand,
        seller_sku_code: formValues.sellerSkuCode,
        attributes: formValues.attributes && formValues.attributes.length > 0
          ? formValues.attributes.reduce((acc: Record<string, string>, attr: { key?: string; value?: string }) => {
              if (attr.key?.trim() && attr.value?.trim()) {
                acc[attr.key.trim()] = attr.value.trim();
              }
              return acc;
            }, {})
          : undefined,
        predicted_category_id: result.predictedCategoryId,
        predicted_category_name: result.predictedCategoryName,
        result_type: result.autoCategorizationPredictionResultType,
        comment: result.comment,
      });
      fetchSearchHistory();
    } catch (error) {
      console.error('검색 히스토리 저장 실패:', error);
    }
  };

  // 검색 히스토리 삭제
  const handleDeleteHistory = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await categoryRecommendationHistoryApi.deleteHistory(id);
      message.success('검색 히스토리가 삭제되었습니다.');
      fetchSearchHistory();
    } catch (error) {
      console.error('검색 히스토리 삭제 실패:', error);
      message.error('검색 히스토리 삭제에 실패했습니다.');
    }
  };

  // 카테고리 추천 API 호출
  const fetchCategoryRecommendation = async (values: any) => {
    if (!values.productName?.trim()) {
      message.warning('상품명을 입력해주세요.');
      return;
    }

    setLoading(true);
    setList([]);
    setSearchProductName('');

    try {
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      const apiStructure = getCoupangApiStructure();
      
      // 카테고리 추천 API 경로 찾기
      let apiPath = '';
      for (const category of apiStructure) {
        const api = category.apis.find(a => a.id === 'predict-category');
        if (api) {
          apiPath = api.path;
          break;
        }
      }

      if (!apiPath) {
        message.error('카테고리 추천 API 경로를 찾을 수 없습니다.');
        setLoading(false);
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
      requestHeaders['Content-Type'] = 'application/json';

      // 요청 본문 구성
      const requestBody: any = {
        productName: values.productName,
      };
      
      if (values.productDescription?.trim()) {
        requestBody.productDescription = values.productDescription;
      }
      
      if (values.brand?.trim()) {
        requestBody.brand = values.brand;
      }
      
      if (values.sellerSkuCode?.trim()) {
        requestBody.sellerSkuCode = values.sellerSkuCode;
      }
      
      // 속성 정보 처리 (키-값 쌍 배열을 객체로 변환)
      if (values.attributes && Array.isArray(values.attributes) && values.attributes.length > 0) {
        const attributesObj: Record<string, string> = {};
        values.attributes.forEach((attr: { key?: string; value?: string }) => {
          if (attr.key?.trim() && attr.value?.trim()) {
            attributesObj[attr.key.trim()] = attr.value.trim();
          }
        });
        if (Object.keys(attributesObj).length > 0) {
          requestBody.attributes = attributesObj;
        }
      }

      const response = await apiClient.post(proxyUrl, requestBody, { headers: requestHeaders });
      
      if (response.data?.data) {
        const result: RecommendationResult = response.data.data;
        setList([{
          productName: values.productName,
          productDescription: values.productDescription,
          brand: values.brand,
          sellerSkuCode: values.sellerSkuCode,
          attributes: values.attributes,
          ...result,
        }]);
        setSearchProductName(values.productName);
        
        // 검색 히스토리 저장
        await saveSearchHistory(result, values);
        
        message.success('카테고리 추천을 조회했습니다.');
      } else {
        message.warning('카테고리 추천 결과를 찾을 수 없습니다.');
      }
    } catch (error: any) {
      console.error('카테고리 추천 조회 실패:', error);
      let errorMessage = '카테고리 추천 조회에 실패했습니다.';
      
      if (error?.response) {
        const status = error.response.status;
        const data = error.response.data;
        const responseMessage = data?.message || data?.error?.message || data?.error;
        
        if (status === 400) {
          errorMessage = responseMessage || '요청 파라미터를 확인해주세요.';
        } else if (status === 500) {
          errorMessage = responseMessage || '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
        } else {
          errorMessage = responseMessage || `카테고리 추천 조회에 실패했습니다. (상태 코드: ${status})`;
        }
      } else if (error?.message) {
        errorMessage = error.message;
      }
      
      // 토스트로 에러 메시지 표시 (우측 상단)
      toast.error(errorMessage, {
        position: 'top-right',
        autoClose: 5000,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    form.validateFields().then((values) => {
      fetchCategoryRecommendation(values);
    }).catch(() => {
      message.warning('상품명을 입력해주세요.');
    });
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  // 히스토리 아이템 클릭
  const handleHistoryClick = (history: CategoryRecommendationHistory) => {
    setProductName(history.product_name);
    form.setFieldsValue({
      productName: history.product_name,
      productDescription: history.product_description,
      brand: history.brand,
      sellerSkuCode: history.seller_sku_code,
      attributes: history.attributes ? Object.entries(history.attributes).map(([key, value]) => ({ key, value })) : [],
    });
    // 히스토리에서 결과를 바로 표시
    if (history.predicted_category_id) {
      setList([{
        productName: history.product_name,
        productDescription: history.product_description,
        brand: history.brand,
        sellerSkuCode: history.seller_sku_code,
        attributes: history.attributes ? Object.entries(history.attributes).map(([key, value]) => ({ key, value })) : [],
        autoCategorizationPredictionResultType: history.result_type || 'SUCCESS',
        predictedCategoryId: history.predicted_category_id,
        predictedCategoryName: history.predicted_category_name,
        comment: history.comment,
      }]);
      setSearchProductName(history.product_name);
    }
  };

  // 테이블 컬럼 정의
  const getColumns = (): any[] => {
    return [
      {
        key: 'productName',
        title: '상품명',
        dataIndex: 'productName',
        width: 250,
        align: 'center' as const,
        render: (value: string) => value || '-',
      },
      {
        key: 'predictedCategoryId',
        title: '추천 카테고리 ID',
        dataIndex: 'predictedCategoryId',
        width: 200,
        align: 'center' as const,
        render: (value: string) => {
          if (!value) return '-';
          return (
            <Space>
              <Text code>{value}</Text>
              <Button
                type="text"
                size="small"
                icon={<CopyOutlined />}
                onClick={(e) => handleCopy(value, '카테고리 ID', e)}
                style={{ padding: '0 4px' }}
              />
            </Space>
          );
        },
      },
      {
        key: 'predictedCategoryName',
        title: '추천 카테고리명',
        dataIndex: 'predictedCategoryName',
        width: 350,
        align: 'center' as const,
        render: (value: string) => {
          if (!value) return '-';
          return (
            <Space>
              <Text>{value}</Text>
              <Button
                type="text"
                size="small"
                icon={<CopyOutlined />}
                onClick={(e) => handleCopy(value, '카테고리명', e)}
                style={{ padding: '0 4px' }}
              />
            </Space>
          );
        },
      },
      {
        key: 'resultType',
        title: '결과 타입',
        dataIndex: 'autoCategorizationPredictionResultType',
        width: 120,
        align: 'center' as const,
        render: (value: string) => (
          <Tag color={value === 'SUCCESS' ? 'success' : 'warning'}>
            {value || '-'}
          </Tag>
        ),
      },
      {
        key: 'action',
        title: '작업',
        width: 100,
        align: 'center' as const,
        fixed: 'right' as const,
        render: (_: any, record: any) => (
          <Button
            type="link"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedDetailData(record);
              setDetailModalVisible(true);
            }}
          >
            상세보기
          </Button>
        ),
      },
    ];
  };

  const handleRowClick = (record: any) => {
    // 행 클릭 시 처리 (필요시 추가)
  };

  // 복사 기능
  const handleCopy = async (text: string, type: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    try {
      // 클립보드 API 사용 시도
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        toast.success(`${type}이(가) 클립보드에 복사되었습니다.`);
      } else {
        // 폴백: 텍스트 영역을 사용한 복사
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
          document.execCommand('copy');
          toast.success(`${type}이(가) 클립보드에 복사되었습니다.`);
        } catch (err) {
          toast.error('복사에 실패했습니다.');
        }
        document.body.removeChild(textArea);
      }
    } catch (err) {
      toast.error('복사에 실패했습니다.');
    }
  };

  // 배너 컴포넌트
  const BannerSection = () => (
    <div style={{ 
      marginBottom: '50px',
      display: 'flex',
      gap: '16px',
      flexWrap: 'wrap'
    }}>
      <div style={{
        flex: 1,
        minWidth: '280px',
        padding: '24px',
        backgroundColor: '#e6f7ff',
        borderRadius: '8px',
        border: '1px solid #91d5ff'
      }}>
        <Text strong style={{ fontSize: '16px', display: 'block', marginBottom: '8px' }}>
          카테고리 추천 가이드
        </Text>
        <Text type="secondary" style={{ fontSize: '14px' }}>
          상품명을 입력하여 해당 상품에 가장 적합한 카테고리를 추천받을 수 있습니다.
        </Text>
      </div>
      <div style={{
        flex: 1,
        minWidth: '280px',
        padding: '24px',
        backgroundColor: '#f6ffed',
        borderRadius: '8px',
        border: '1px solid #b7eb8f'
      }}>
        <Text strong style={{ fontSize: '16px', display: 'block', marginBottom: '8px' }}>
          정확한 추천을 위한 팁
        </Text>
        <Text type="secondary" style={{ fontSize: '14px' }}>
          상품 특성이 잘 나타나도록 상세한 상품명 입력이 중요합니다.
        </Text>
      </div>
    </div>
  );

  return (
    <div style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      height: '100%', 
      backgroundColor: '#fff', 
      borderRadius: '6px', 
      border: '1px solid #d9d9d9',
      overflow: 'hidden'
    }}>
      <PageLayout className="api-docs-category-recommendation-layout" style={{ backgroundColor: '#fff' }}>
        <TableActionBar>
          <Flex justify="space-between" align="center" style={{ width: '100%' }}>
            <Space align="center" size="small">
              <Typography.Text>{breadcrumb || `${selectedStore?.marketplace_name || ''} > 카테고리 > 카테고리 추천`}</Typography.Text>
              <Tooltip 
                title="상품정보(상품명, 브랜드, 속성 등)를 입력하면 해당 정보와 가장 일치하는 쿠팡 카테고리(displayCategoryCode)를 찾아서 제안해주는 서비스입니다. 최대한 상품 특성이 잘 나타날 수 있도록 상품명에 상품 정보를 상세하게 입력해주세요."
                styles={{ 
                  root: { maxWidth: '400px' },
                  body: { padding: '8px 24px', lineHeight: '1.6' }
                }}
              >
                <QuestionCircleOutlined style={{ color: '#999', cursor: 'help' }} />
              </Tooltip>
            </Space>
          </Flex>
        </TableActionBar>
        <TableWrapper>
          <div style={{ padding: '25px', backgroundColor: '#fff' }}>
            {/* 검색창 */}
            <div style={{ marginBottom: '24px' }}>
              <Form form={form} onFinish={fetchCategoryRecommendation}>
                <Flex gap={12} align="flex-start">
                  <Button
                    type={optionsExpanded ? 'primary' : 'default'}
                    onClick={() => setOptionsExpanded(!optionsExpanded)}
                    size="large"
                    style={{ 
                      minWidth: '150px',
                      width: '150px',
                      height: '48px',
                      padding: '23px 15px',
                      fontSize: '14px',
                      lineHeight: '22px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxSizing: 'border-box'
                    }}
                  >
                    상세검색 {optionsExpanded ? <UpOutlined /> : <DownOutlined />}
                  </Button>
                  <Form.Item name="productName" style={{ marginBottom: 0, flex: 1 }}>
                    <Input
                      placeholder="상품명을 입력하세요"
                      value={productName}
                      onChange={(e) => {
                        setProductName(e.target.value);
                      }}
                      onKeyPress={handleKeyPress}
                      prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                      size="large"
                      style={{ width: '100%', height: '48px' }}
                      allowClear
                    />
                  </Form.Item>
                  <Button
                    type="primary"
                    icon={<SearchOutlined />}
                    onClick={handleSearch}
                    loading={loading}
                    size="large"
                    style={{ height: '48px', width: '120px' }}
                  >
                    검색
                  </Button>
                </Flex>
                
                {/* 옵션 상세 확장 영역 */}
                {optionsExpanded && (
                  <div style={{ margin: '30px 0 40px 0' }}>
                    {/* 상품 상세설명 */}
                    <Flex gap={12} align="flex-start" style={{ marginBottom: '16px' }}>
                      <div style={{ width: '150px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', height: '40px' }}>
                        <Text style={{ fontSize: '14px' }}>상품 상세설명</Text>
                      </div>
                      <Form.Item name="productDescription" style={{ marginBottom: 0, flex: 1 }}>
                        <TextArea 
                          rows={4} 
                          placeholder="상품에 대한 상세설명을 입력해주세요."
                          style={{ height: '120px', resize: 'none' }}
                        />
                      </Form.Item>
                    </Flex>

                    {/* 브랜드 */}
                    <Flex gap={12} align="flex-start" style={{ marginBottom: '16px' }}>
                      <div style={{ width: '150px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', height: '40px' }}>
                        <Text style={{ fontSize: '14px' }}>브랜드</Text>
                      </div>
                      <Form.Item name="brand" style={{ marginBottom: 0, flex: 1 }}>
                        <Input placeholder="브랜드명을 입력해주세요." size="large" />
                      </Form.Item>
                    </Flex>

                    {/* 판매자 상품코드 */}
                    <Flex gap={12} align="flex-start" style={{ marginBottom: '16px' }}>
                      <div style={{ width: '150px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', height: '40px' }}>
                        <Text style={{ fontSize: '14px' }}>판매자 상품코드</Text>
                      </div>
                      <Form.Item name="sellerSkuCode" style={{ marginBottom: 0, flex: 1 }}>
                        <Input placeholder="판매자상품코드(업체상품코드)를 입력해주세요." size="large" />
                      </Form.Item>
                    </Flex>

                    {/* 상품속성정보 */}
                    <Flex gap={12} align="flex-start">
                      <div style={{ width: '150px', flexShrink: 0, display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-end', paddingTop: '8px' }}>
                        <Text style={{ fontSize: '14px' }}>상품속성정보</Text>
                      </div>
                      <Form.Item style={{ marginBottom: 0, flex: 1 }}>
                        <Form.List name="attributes">
                          {(fields, { add, remove }) => (
                            <>
                              {fields.map(({ key, name, ...restField }) => (
                                <Space key={key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                                  <Form.Item
                                    {...restField}
                                    name={[name, 'key']}
                                    rules={[{ required: false, message: '속성명을 입력해주세요.' }]}
                                    style={{ marginBottom: 0 }}
                                  >
                                    <Input placeholder="속성명 (예: 색상)" style={{ width: '150px' }} />
                                  </Form.Item>
                                  <Form.Item
                                    {...restField}
                                    name={[name, 'value']}
                                    rules={[{ required: false, message: '속성값을 입력해주세요.' }]}
                                    style={{ marginBottom: 0 }}
                                  >
                                    <Input placeholder="속성값 (예: 빨강)" style={{ width: '150px' }} />
                                  </Form.Item>
                                  <MinusCircleOutlined onClick={() => remove(name)} style={{ color: '#ff4d4f', cursor: 'pointer' }} />
                                </Space>
                              ))}
                              <Form.Item style={{ marginBottom: 0 }}>
                                <Button type="dashed" onClick={() => add()} block icon={<PlusOutlined />}>
                                  속성 추가
                                </Button>
                              </Form.Item>
                            </>
                          )}
                        </Form.List>
                      </Form.Item>
                    </Flex>
                  </div>
                )}
              </Form>
            </div>

            {/* 배너 */}
            <BannerSection />

            {/* 최근 검색 */}
            <div style={{ marginBottom: '24px' }}>
              <Text strong style={{ fontSize: '16px', display: 'block', marginBottom: '16px' }}>
                최근 검색
              </Text>
              {historyLoading ? (
                <div style={{ minHeight: '300px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Empty description="로딩 중..." />
                </div>
              ) : searchHistory.length === 0 ? (
                <div style={{ minHeight: '300px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Empty description="검색 히스토리가 없습니다." />
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {searchHistory.map((history) => (
                    <div
                      key={history.id}
                      onClick={() => handleHistoryClick(history)}
                      style={{
                        padding: '16px',
                        border: '1px solid #d9d9d9',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        backgroundColor: '#fff'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = '#f5f5f5';
                        e.currentTarget.style.borderColor = '#1890ff';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = '#fff';
                        e.currentTarget.style.borderColor = '#d9d9d9';
                      }}
                    >
                      {/* 좌측: 아이콘, 타이틀-설명 */}
                      <Space align="center">
                        <ClockCircleOutlined style={{ color: '#1890ff' }} />
                        <div style={{ textAlign: 'left' }}>
                          <Text strong>{history.product_name}</Text>
                          {history.predicted_category_name && (
                            <Text type="secondary" style={{ marginLeft: '8px' }}>
                              → {history.predicted_category_name}
                            </Text>
                          )}
                        </div>
                      </Space>
                      
                      {/* 우측: 시간, 삭제 버튼 */}
                      <Space align="center">
                        {history.searched_at && (
                          <Text type="secondary" style={{ fontSize: '12px' }}>
                            {new Date(history.searched_at).toLocaleString('ko-KR')}
                          </Text>
                        )}
                        <Button
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          size="small"
                          onClick={(e) => handleDeleteHistory(history.id, e)}
                        />
                      </Space>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 검색 결과 */}
            {searchProductName && (
              <div style={{ 
                padding: '16px', 
                backgroundColor: '#fff',
                border: '1px solid #d9d9d9',
                borderRadius: '6px'
              }}>
                <div style={{ marginBottom: '16px' }}>
                  <Text type="secondary">
                    검색 결과: 상품명 "{searchProductName}" ({list.length}개)
                  </Text>
                </div>
                <DataTable
                  columns={getColumns()}
                  dataSource={list}
                  rowKey={(record: any) => String(record.predictedCategoryId || Math.random())}
                  loading={loading}
                  emptyText={<Empty description="카테고리 추천 결과를 찾을 수 없습니다." />}
                  onRow={(record) => ({
                    onClick: () => handleRowClick(record),
                    style: { cursor: 'pointer' },
                  })}
                  stickyHeader={true}
                />
              </div>
            )}
          </div>
        </TableWrapper>
      </PageLayout>

      {/* 상세 모달 */}
      <ApiDetailModal
        visible={detailModalVisible}
        onClose={() => {
          setDetailModalVisible(false);
          setSelectedDetailData(null);
        }}
        data={selectedDetailData}
        type="meta"
      />
      
      {/* Toast 알림 */}
      <Toast position="top-right" autoClose={3000} />
    </div>
  );
};

export default CategoryRecommendation;
