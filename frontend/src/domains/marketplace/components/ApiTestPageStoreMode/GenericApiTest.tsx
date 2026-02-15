/**
 * 범용 API 테스트 컴포넌트
 * 간단한 API 호출 테스트를 위한 범용 컴포넌트
 */
import React, { useState } from 'react';
import { Button, Space, message, Card, Input, Form, Typography, Divider, Spin, Tooltip } from 'antd';
import { PlayCircleOutlined, ClearOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { apiClient } from '../../../../shared/api/client';
import { createCoupangRequestHeaders } from '../../../../shared/utils/coupang';
import { getBaseUrl } from './utils';
import type { MarketplaceSetting } from '../../api/marketplaceSetting';
import type { StoreDetail } from './types';

const { Text } = Typography;
const { TextArea } = Input;

interface GenericApiTestProps {
  selectedStore: MarketplaceSetting;
  selectedStoreDetail: StoreDetail;
  apiId: string;
  apiName: string;
  method: string;
  path: string;
  description?: string;
  requiredParams?: Array<{ key: string; description: string; required?: boolean }>;
  breadcrumb?: string;
}

const GenericApiTest: React.FC<GenericApiTestProps> = ({
  selectedStore,
  selectedStoreDetail,
  apiId,
  apiName,
  method,
  path,
  description,
  requiredParams = [],
  breadcrumb,
}) => {
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<any>(null);
  const [form] = Form.useForm();

  // Path 파라미터 추출 (예: {vendorId}, {sellerProductId})
  const pathParams = path.match(/\{(\w+)\}/g)?.map(p => p.slice(1, -1)) || [];
  
  // Query 파라미터가 필요한지 확인 (GET, DELETE)
  const needsQueryParams = method === 'GET' || method === 'DELETE';
  
  // Body 파라미터가 필요한지 확인 (POST, PUT, PATCH)
  const needsBodyParams = method === 'POST' || method === 'PUT' || method === 'PATCH';

  const handleTest = async () => {
    if (!selectedStoreDetail?.company_code) {
      message.warning('판매자 ID(vendorId)가 필요합니다.');
      return;
    }

    try {
      const values = await form.validateFields();
      setLoading(true);
      setResponse(null);

      // Path 파라미터 치환
      let finalPath = path;
      pathParams.forEach(param => {
        const value = values[param] || (param === 'vendorId' ? selectedStoreDetail.company_code : '');
        finalPath = finalPath.replace(`{${param}}`, value);
      });

      // 백엔드 API 경로로 변환 (쿠팡 API 경로를 백엔드 라우터 경로로 매핑)
      let backendPath = finalPath;
      
      // 쿠팡 API 경로를 백엔드 라우터 경로로 변환
      if (backendPath.startsWith('/v2/providers/openapi/apis/api/v5/vendors/')) {
        // 물류센터 API
        if (backendPath.includes('/outboundShippingCenters')) {
          backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/outboundShippingCenters', '/api/coupang/outbound-shipping-centers');
          if (backendPath.includes('{outboundShippingPlaceCode}')) {
            const code = values.outboundShippingPlaceCode || values.outbound_shipping_place_code;
            backendPath = `/api/coupang/outbound-shipping-centers/${code}`;
          }
        } else if (backendPath.includes('/returnShippingCenters') || backendPath.includes('/returnCenters')) {
          backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/returnShippingCenters', '/api/coupang/return-centers');
          backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/returnCenters', '/api/coupang/return-centers');
          if (backendPath.includes('{returnCenterCode}')) {
            const code = values.returnCenterCode || values.return_center_code;
            backendPath = `/api/coupang/return-centers/${code}`;
          }
        } else if (backendPath.includes('/products')) {
          backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v5/vendors/{vendorId}/products', '/api/coupang/products');
          if (backendPath.includes('{sellerProductId}')) {
            const id = values.sellerProductId || values.seller_product_id;
            backendPath = backendPath.replace('{sellerProductId}', id).replace('{seller_product_id}', id);
            if (backendPath.includes('/approval-request')) {
              backendPath = backendPath.replace('/approval-request', '/approval-request');
            }
          }
        }
      } else if (backendPath.startsWith('/v2/providers/seller_api/apis/api/v1/marketplace/')) {
        // Seller API
        backendPath = backendPath.replace('/v2/providers/seller_api/apis/api/v1/marketplace/', '/api/coupang/');
        if (backendPath.includes('display-categories')) {
          backendPath = backendPath.replace('display-categories', 'categories');
          if (backendPath.includes('{displayCategoryCode}')) {
            const code = values.displayCategoryCode || values.display_category_code;
            backendPath = backendPath.replace('{displayCategoryCode}', code).replace('{display_category_code}', code);
          }
          if (backendPath.includes('/meta')) {
            backendPath = backendPath.replace('/meta', '/meta');
          } else if (backendPath.includes('/status')) {
            backendPath = backendPath.replace('/status', '/status');
          }
        } else if (backendPath.includes('seller-products')) {
          backendPath = backendPath.replace('seller-products', 'products');
          if (backendPath.includes('{sellerProductId}')) {
            const id = values.sellerProductId || values.seller_product_id;
            backendPath = backendPath.replace('{sellerProductId}', id).replace('{seller_product_id}', id);
          }
          if (backendPath.includes('/without-approval')) {
            backendPath = backendPath.replace('/without-approval', '/without-approval');
          } else if (backendPath.includes('/status-history')) {
            backendPath = backendPath.replace('/status-history', '/status-history');
          } else if (backendPath.includes('/inflow-status')) {
            backendPath = backendPath.replace('/inflow-status', '/inflow-status');
          } else if (backendPath.includes('/time-frame')) {
            backendPath = backendPath.replace('/time-frame', '/time-frame');
          } else if (backendPath.includes('external-vendor-sku-codes')) {
            const code = values.externalVendorSkuCode || values.external_vendor_sku_code;
            backendPath = `/api/coupang/products/summary/${code}`;
          }
        } else if (backendPath.includes('vendor-items')) {
          backendPath = backendPath.replace('vendor-items', 'vendor-items');
          if (backendPath.includes('{vendorItemId}')) {
            const id = values.vendorItemId || values.vendor_item_id;
            backendPath = backendPath.replace('{vendorItemId}', id).replace('{vendor_item_id}', id);
          }
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/categorization/')) {
        // 카테고리 추천
        backendPath = '/api/coupang/categories/recommend';
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v3/return/')) {
        // 반품지 단건 조회
        backendPath = '/api/coupang/return-centers/by-code';
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes')) {
        // 배송/환불 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/shipment-boxes', '/api/coupang/shipment-boxes');
        if (backendPath.includes('{shipmentBoxId}')) {
          const id = values.shipmentBoxId || values.shipment_box_id;
          backendPath = backendPath.replace('{shipmentBoxId}', id).replace('{shipment_box_id}', id);
          if (backendPath.includes('/status-history')) {
            backendPath = backendPath.replace('/status-history', '/status-history');
          } else if (backendPath.includes('/preparing-product')) {
            backendPath = backendPath.replace('/preparing-product', '/preparing-product');
          } else if (backendPath.includes('/upload-invoice')) {
            backendPath = backendPath.replace('/upload-invoice', '/upload-invoice');
          } else if (backendPath.includes('/update-invoice')) {
            backendPath = backendPath.replace('/update-invoice', '/update-invoice');
          } else if (backendPath.includes('/stop-outbound')) {
            backendPath = backendPath.replace('/stop-outbound', '/stop-outbound');
          } else if (backendPath.includes('/already-outbound')) {
            backendPath = backendPath.replace('/already-outbound', '/already-outbound');
          } else if (backendPath.includes('/cancel-order-item')) {
            backendPath = backendPath.replace('/cancel-order-item', '/cancel-order-item');
          } else if (backendPath.includes('/long-term-undelivered-completion')) {
            backendPath = backendPath.replace('/long-term-undelivered-completion', '/long-term-undelivered-completion');
          }
        } else if (backendPath.includes('/order-id/')) {
          const orderId = values.orderId || values.order_id;
          backendPath = `/api/coupang/shipment-boxes/order-id/${orderId}`;
        } else if (backendPath.includes('/time-frame')) {
          backendPath = backendPath.replace('/time-frame', '/time-frame');
        } else if (backendPath.includes('/paging')) {
          backendPath = backendPath.replace('/paging', '/paging');
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests')) {
        // 반품 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/return-requests', '/api/coupang/return-requests');
        if (backendPath.includes('{receiptNo}')) {
          const receiptNo = values.receiptNo || values.receipt_no;
          backendPath = backendPath.replace('{receiptNo}', receiptNo).replace('{receipt_no}', receiptNo);
          if (backendPath.includes('/receipt-confirmation')) {
            backendPath = backendPath.replace('/receipt-confirmation', '/receipt-confirmation');
          } else if (backendPath.includes('/approval')) {
            backendPath = backendPath.replace('/approval', '/approval');
          } else if (backendPath.includes('/collection-invoice')) {
            backendPath = backendPath.replace('/collection-invoice', '/collection-invoice');
          }
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/return-withdrawal-history')) {
        // 반품철회 이력 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/return-withdrawal-history', '/api/coupang/return-withdrawal-history');
        if (backendPath.includes('{receiptNo}')) {
          const receiptNo = values.receiptNo || values.receipt_no;
          backendPath = backendPath.replace('{receiptNo}', receiptNo).replace('{receipt_no}', receiptNo);
        } else if (backendPath.includes('/time-frame')) {
          backendPath = backendPath.replace('/time-frame', '/time-frame');
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/exchange-requests')) {
        // 교환 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/exchange-requests', '/api/coupang/exchange-requests');
        if (backendPath.includes('{receiptNo}')) {
          const receiptNo = values.receiptNo || values.receipt_no;
          backendPath = backendPath.replace('{receiptNo}', receiptNo).replace('{receipt_no}', receiptNo);
          if (backendPath.includes('/receipt-confirmation')) {
            backendPath = backendPath.replace('/receipt-confirmation', '/receipt-confirmation');
          } else if (backendPath.includes('/rejection')) {
            backendPath = backendPath.replace('/rejection', '/rejection');
          } else if (backendPath.includes('/exchange-invoice')) {
            backendPath = backendPath.replace('/exchange-invoice', '/exchange-invoice');
          }
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/common/')) {
        // 공통 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/common/', '/api/coupang/common/');
        if (backendPath.includes('{contractId}')) {
          const contractId = values.contractId || values.contract_id;
          backendPath = backendPath.replace('{contractId}', contractId).replace('{contract_id}', contractId);
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons')) {
        // 즉시할인쿠폰 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/instant-discount-coupons', '/api/coupang/instant-discount-coupons');
        if (backendPath.includes('{couponId}')) {
          const couponId = values.couponId || values.coupon_id;
          backendPath = backendPath.replace('{couponId}', couponId).replace('{coupon_id}', couponId);
          if (backendPath.includes('/items')) {
            backendPath = backendPath.replace('/items', '/items');
          } else if (backendPath.includes('/cancel')) {
            backendPath = backendPath.replace('/cancel', '/cancel');
          }
        } else if (backendPath.includes('/items/')) {
          const couponItemId = values.couponItemId || values.coupon_item_id;
          backendPath = `/api/coupang/instant-discount-coupons/items/${couponItemId}`;
        } else if (backendPath.includes('/vendor-items/')) {
          const vendorItemId = values.vendorItemId || values.vendor_item_id;
          backendPath = `/api/coupang/instant-discount-coupons/vendor-items/${vendorItemId}`;
        } else if (backendPath.includes('/request-status/')) {
          const requestId = values.requestId || values.request_id;
          backendPath = `/api/coupang/instant-discount-coupons/request-status/${requestId}`;
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons')) {
        // 다운로드쿠폰 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/download-coupons', '/api/coupang/download-coupons');
        if (backendPath.includes('{couponId}')) {
          const couponId = values.couponId || values.coupon_id;
          backendPath = backendPath.replace('{couponId}', couponId).replace('{coupon_id}', couponId);
          if (backendPath.includes('/items')) {
            backendPath = backendPath.replace('/items', '/items');
          } else if (backendPath.includes('/cancel')) {
            backendPath = backendPath.replace('/cancel', '/cancel');
          }
        } else if (backendPath.includes('/request-status/')) {
          const requestId = values.requestId || values.request_id;
          backendPath = `/api/coupang/download-coupons/request-status/${requestId}`;
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/book-product-cashback')) {
        // 도서 상품 캐시백 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/book-product-cashback', '/api/coupang/book-product-cashback');
        if (backendPath.includes('{vendorItemId}')) {
          const vendorItemId = values.vendorItemId || values.vendor_item_id;
          backendPath = backendPath.replace('{vendorItemId}', vendorItemId).replace('{vendor_item_id}', vendorItemId);
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/product-customer-inquiries')) {
        // 상품별 고객문의 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/product-customer-inquiries', '/api/coupang/product-customer-inquiries');
        if (backendPath.includes('{inquiryId}')) {
          const inquiryId = values.inquiryId || values.inquiry_id;
          backendPath = backendPath.replace('{inquiryId}', inquiryId).replace('{inquiry_id}', inquiryId);
          if (backendPath.includes('/reply')) {
            backendPath = backendPath.replace('/reply', '/reply');
          }
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/coupang-customer-center-inquiries')) {
        // 쿠팡 고객센터 문의 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/coupang-customer-center-inquiries', '/api/coupang/coupang-customer-center-inquiries');
        if (backendPath.includes('{inquiryId}')) {
          const inquiryId = values.inquiryId || values.inquiry_id;
          backendPath = backendPath.replace('{inquiryId}', inquiryId).replace('{inquiry_id}', inquiryId);
          if (backendPath.includes('/reply')) {
            backendPath = backendPath.replace('/reply', '/reply');
          } else if (backendPath.includes('/confirm')) {
            backendPath = backendPath.replace('/confirm', '/confirm');
          }
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/sales-details')) {
        // 매출내역 조회 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/sales-details', '/api/coupang/sales-details');
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/payment-details')) {
        // 지급내역조회 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/payment-details', '/api/coupang/payment-details');
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/')) {
        // 로켓그로스 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/rocketgross/', '/api/coupang/rocketgross/');
        if (backendPath.includes('{orderId}')) {
          const orderId = values.orderId || values.order_id;
          backendPath = backendPath.replace('{orderId}', orderId).replace('{order_id}', orderId);
        } else if (backendPath.includes('{sellerProductId}')) {
          const id = values.sellerProductId || values.seller_product_id;
          backendPath = backendPath.replace('{sellerProductId}', id).replace('{seller_product_id}', id);
        } else if (backendPath.includes('{displayCategoryCode}')) {
          const code = values.displayCategoryCode || values.display_category_code;
          backendPath = backendPath.replace('{displayCategoryCode}', code).replace('{display_category_code}', code);
        }
      } else if (backendPath.startsWith('/v2/providers/openapi/apis/api/v1/marketplace/seller/rocket-warehouse/')) {
        // 로켓창고 API
        backendPath = backendPath.replace('/v2/providers/openapi/apis/api/v1/marketplace/seller/rocket-warehouse/', '/api/coupang/rocket-warehouse/');
      } else if (backendPath.startsWith('/api/coupang/')) {
        // 이미 백엔드 경로인 경우 그대로 사용
      } else {
        // 기본: 쿠팡 API 경로를 백엔드 경로로 변환 시도
        backendPath = `/api/coupang${finalPath}`;
      }

      // 요청 헤더 구성
      const requestHeaders: Record<string, string> = {};
      if (selectedStore.marketplace_type === 'Coupang' && selectedStoreDetail.api_key && selectedStoreDetail.api_secret) {
        requestHeaders['X-Coupang-Access-Key'] = selectedStoreDetail.api_key;
        requestHeaders['X-Coupang-Secret-Key'] = selectedStoreDetail.api_secret;
        if (selectedStoreDetail.company_code) {
          requestHeaders['X-Coupang-Vendor-Id'] = selectedStoreDetail.company_code;
        }
      }

      // Query 파라미터 구성
      let queryParams = new URLSearchParams();
      if (needsQueryParams) {
        requiredParams.forEach(param => {
          if (values[param.key] !== undefined && values[param.key] !== null && values[param.key] !== '') {
            // 특수 케이스 처리
            if (param.key === 'returnCenterCodes' && Array.isArray(values[param.key])) {
              queryParams.append(param.key, values[param.key].join(','));
            } else {
              queryParams.append(param.key, String(values[param.key]));
            }
          }
        });
      }

      // Body 파라미터 구성
      let bodyData: any = null;
      if (needsBodyParams) {
        if (values.bodyJson) {
          try {
            bodyData = JSON.parse(values.bodyJson);
          } catch (e) {
            message.error('JSON 형식이 올바르지 않습니다.');
            setLoading(false);
            return;
          }
        } else {
          bodyData = {};
          requiredParams.forEach(param => {
            if (values[param.key] !== undefined && values[param.key] !== null && values[param.key] !== '') {
              // 배열 필드 처리 (vendorItemIds 등)
              if (param.key.includes('Ids') || param.key.includes('ids')) {
                const value = values[param.key];
                if (typeof value === 'string') {
                  // 쉼표로 구분된 문자열을 배열로 변환
                  bodyData[param.key] = value.split(',').map((v: string) => v.trim()).filter((v: string) => v);
                } else if (Array.isArray(value)) {
                  bodyData[param.key] = value;
                } else {
                  bodyData[param.key] = value;
                }
              } else {
                bodyData[param.key] = values[param.key];
              }
            }
          });
        }
      }

      // API 호출
      const queryString = queryParams.toString();
      const apiUrl = `${backendPath}${queryString ? `?${queryString}` : ''}`;

      let apiResponse;
      if (needsBodyParams && bodyData) {
        apiResponse = await apiClient.request({
          method: method as any,
          url: apiUrl,
          headers: requestHeaders,
          data: bodyData,
        });
      } else {
        apiResponse = await apiClient.request({
          method: method as any,
          url: apiUrl,
          headers: requestHeaders,
        });
      }

      setResponse({
        status: apiResponse.status,
        statusText: apiResponse.statusText,
        data: apiResponse.data,
        headers: apiResponse.headers,
      });

      message.success('API 호출이 완료되었습니다.');
    } catch (error: any) {
      console.error('API 호출 실패:', error);
      if (error.response) {
        setResponse({
          status: error.response.status,
          statusText: error.response.statusText,
          data: error.response.data,
          headers: error.response.headers,
        });
        message.error(`API 호출 실패: ${error.response.status} ${error.response.statusText}`);
      } else {
        message.error(`API 호출 실패: ${error.message || '알 수 없는 오류'}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    form.resetFields();
    setResponse(null);
  };

  return (
    <div style={{ padding: '24px', background: '#fff', borderRadius: '6px', border: '1px solid #d9d9d9' }}>
      {breadcrumb && (
        <div style={{ marginBottom: '16px' }}>
          <Space align="center" size="small">
            <Typography.Text>{breadcrumb}</Typography.Text>
            {description && (
              <Tooltip
                title={description}
                styles={{ 
                  root: { maxWidth: '400px' },
                  body: { padding: '8px 24px', lineHeight: '1.6' }
                }}
              >
                <QuestionCircleOutlined style={{ color: '#999', cursor: 'help' }} />
              </Tooltip>
            )}
          </Space>
        </div>
      )}

      <Divider />

      <Form form={form} layout="vertical">
        {/* Path 파라미터 */}
        {pathParams.map(param => (
          <Form.Item
            key={param}
            name={param}
            label={param === 'vendorId' ? '판매자 ID (vendorId)' : param}
            rules={[{ required: param !== 'vendorId', message: `${param}을(를) 입력해주세요.` }]}
            initialValue={param === 'vendorId' ? selectedStoreDetail.company_code : undefined}
          >
            <Input placeholder={param === 'vendorId' ? '자동으로 채워집니다' : `Enter ${param}`} />
          </Form.Item>
        ))}

        {/* Query/Body 파라미터 */}
        {requiredParams
          .filter(param => !pathParams.includes(param.key))
          .map(param => (
            <Form.Item
              key={param.key}
              name={param.key}
              label={param.key}
              rules={param.required ? [{ required: true, message: `${param.key}을(를) 입력해주세요.` }] : []}
              tooltip={param.description}
            >
              {param.key.includes('Code') || param.key.includes('Id') ? (
                <Input placeholder={param.description} />
              ) : param.key.toLowerCase().includes('date') || param.key.toLowerCase().includes('time') ? (
                <Input placeholder="yyyy-MM-ddTHH:mm:ss 형식" />
              ) : (
                <Input placeholder={param.description} />
              )}
            </Form.Item>
          ))}

        {/* Body JSON 입력 (POST, PUT, PATCH의 경우) */}
        {needsBodyParams && (
          <Form.Item
            name="bodyJson"
            label="Body (JSON 형식, 선택사항)"
            tooltip="JSON 형식을 입력하면 위의 개별 파라미터 대신 사용됩니다."
          >
            <TextArea
              rows={8}
              placeholder='{"key": "value"}'
              style={{ fontFamily: 'monospace' }}
            />
          </Form.Item>
        )}

        <Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Space>
              <Button
                type="primary"
                icon={<PlayCircleOutlined />}
                onClick={handleTest}
                loading={loading}
              >
                API 호출
              </Button>
              <Button icon={<ClearOutlined />} onClick={handleClear}>
                초기화
              </Button>
            </Space>
          </div>
        </Form.Item>
      </Form>

      {response && (
        <Card
          title="응답 결과"
          style={{ marginTop: '24px' }}
          extra={
            <Text type="secondary">
              Status: {response.status} {response.statusText}
            </Text>
          }
        >
          <div style={{ maxHeight: '500px', overflow: 'auto' }}>
            <pre style={{ background: '#f5f5f5', padding: '12px', borderRadius: '4px', fontSize: '12px' }}>
              {JSON.stringify(response.data, null, 2)}
            </pre>
          </div>
        </Card>
      )}
    </div>
  );
};

export default GenericApiTest;
