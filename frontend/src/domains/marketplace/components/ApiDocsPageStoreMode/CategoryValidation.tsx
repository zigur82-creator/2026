/**
 * 카테고리 유효성 검사 컴포넌트
 */
import React, { useState } from 'react';
import { Button, Space, message, Input, Form, Card, Typography, Tag, Flex, Tooltip } from 'antd';
import { SearchOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { PageLayout, TableActionBar, TableWrapper } from '../../../../shared/components/layout';
import { apiClient } from '../../../../shared/api/client';
import { createCoupangRequestHeaders } from '../../../../shared/utils/coupang';
import { getCoupangApiStructure } from './constants';
import { getBaseUrl } from './utils';
import type { MarketplaceSetting } from '../../api/marketplaceSetting';
import type { StoreDetail } from './types';
import { toast } from 'react-toastify';
import { Toast } from '../../../../shared/components/base';

const { Text, Title } = Typography;

interface CategoryValidationProps {
  selectedStore: MarketplaceSetting;
  selectedStoreDetail: StoreDetail;
  breadcrumb?: string;
}

interface ValidationResult {
  code: string;
  message: string;
  data: boolean;
}

const CategoryValidation: React.FC<CategoryValidationProps> = ({
  selectedStore,
  selectedStoreDetail,
  breadcrumb,
}) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ValidationResult | null>(null);

  // 카테고리 유효성 검사 API 호출
  const validateCategory = async (values: any) => {
    if (!values.displayCategoryCode?.trim()) {
      message.warning('노출 카테고리코드를 입력해주세요.');
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      const apiStructure = getCoupangApiStructure();
      
      // 카테고리 유효성 검사 API 경로 찾기
      let apiPath = '';
      for (const category of apiStructure) {
        const api = category.apis.find(a => a.id === 'validate-category');
        if (api) {
          apiPath = api.path.replace('{displayCategoryCode}', values.displayCategoryCode);
          break;
        }
      }

      if (!apiPath) {
        message.error('카테고리 유효성 검사 API 경로를 찾을 수 없습니다.');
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

      const response = await apiClient.get(proxyUrl, { headers: requestHeaders });
      
      if (response.data) {
        setResult(response.data);
        if (response.data.data === true) {
          message.success('해당 카테고리는 사용 가능합니다.');
        } else {
          message.warning('해당 카테고리는 사용할 수 없습니다.');
        }
      } else {
        message.warning('유효성 검사 결과를 찾을 수 없습니다.');
      }
    } catch (error: any) {
      console.error('카테고리 유효성 검사 실패:', error);
      let errorMessage = '카테고리 유효성 검사에 실패했습니다.';
      
      if (error?.response) {
        const status = error.response.status;
        const data = error.response.data;
        
        // 다양한 응답 구조에서 메시지 추출
        const responseMessage = 
          data?.message || 
          data?.error?.message || 
          data?.error || 
          data?.detail ||
          data?.data?.message ||
          (typeof data === 'string' ? data : null);
        
        if (status === 400) {
          errorMessage = responseMessage || '올바른 노출 카테고리코드를 입력했는지 확인해주세요.';
        } else if (status === 404) {
          errorMessage = responseMessage || '카테고리를 찾을 수 없습니다.';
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
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageLayout className="api-docs-category-validation-layout" style={{ backgroundColor: '#fff' }}>
      <TableActionBar>
        <Flex justify="space-between" align="center" style={{ width: '100%' }}>
          <Space align="center" size="small">
            <Typography.Text>{breadcrumb || `${selectedStore?.marketplace_name || ''} > 카테고리 > 카테고리 유효성 검사`}</Typography.Text>
            <Tooltip 
              title="해당 노출 카테고리가 현재 사용 가능한지 체크합니다. 카테고리 리뉴얼 등으로 인해 사용 중인 카테고리가 사용하지 않는 카테고리로 변경될 수 있습니다. 최하단 카테고리 코드(leaf)만 입력 가능합니다."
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
        <div style={{ padding: '25px', backgroundColor: '#fff', height: '100%', overflow: 'auto' }}>
          <Card>
            <Form
              form={form}
              layout="vertical"
              onFinish={validateCategory}
            >
              <Form.Item
                label="노출 카테고리코드"
                name="displayCategoryCode"
                rules={[
                  { required: true, message: '노출 카테고리코드를 입력해주세요.' },
                  { pattern: /^\d+$/, message: '노출 카테고리코드는 숫자로만 입력 가능합니다.' },
                ]}
                tooltip="최하단 카테고리 코드(leaf)만 입력 가능합니다."
              >
                <Input 
                  placeholder="예: 63950" 
                  style={{ maxWidth: '300px' }}
                />
              </Form.Item>

              <Form.Item>
                <Button
                  type="primary"
                  icon={<SearchOutlined />}
                  htmlType="submit"
                  loading={loading}
                >
                  유효성 검사
                </Button>
              </Form.Item>
            </Form>
          </Card>

          {result && (
            <Card style={{ marginTop: '24px' }}>
              <Title level={5} style={{ marginBottom: '16px' }}>검사 결과</Title>
              
              <div style={{ marginBottom: '12px' }}>
                <Text strong>상태: </Text>
                <Tag color={result.code === 'SUCCESS' ? 'success' : 'error'}>
                  {result.code}
                </Tag>
              </div>

              <div style={{ marginBottom: '12px' }}>
                <Text strong>사용 가능 여부: </Text>
                <Tag color={result.data === true ? 'success' : 'error'}>
                  {result.data === true ? '사용 가능' : '사용 불가'}
                </Tag>
              </div>

              {result.message && (
                <div>
                  <Text strong>메시지: </Text>
                  <Text>{result.message || '-'}</Text>
                </div>
              )}
            </Card>
          )}
        </div>
      </TableWrapper>
      
      {/* Toast 알림 */}
      <Toast position="top-right" autoClose={5000} />
    </PageLayout>
  );
};

export default CategoryValidation;

