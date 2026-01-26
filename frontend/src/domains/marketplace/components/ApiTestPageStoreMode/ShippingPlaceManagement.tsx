/**
 * 출고지/반품지 공통 관리 컴포넌트
 */
import React, { useState, useEffect, useRef } from 'react';
import { Button, Space, Modal, message, Tag, Descriptions, Empty, Tooltip } from 'antd';
import { PlusOutlined, EditOutlined, EyeOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { Typography, Flex } from 'antd';
import { PageLayout, TableActionBar, TableWrapper } from '../../../../shared/components/layout';
import DataTable from '../../../../shared/components/base/DataTable';
import ApiDetailModal from '../ApiDetailModal';
import { apiClient } from '../../../../shared/api/client';
import { createCoupangRequestHeaders } from '../../../../shared/utils/coupang';
import { getDeliveryCompanyName } from '../../../../shared/utils/deliveryCompany';
import { getOutboundApis, getInboundApis, DEFAULT_PLACE_ADDRESS_FIELDS } from './constants';
import { getBaseUrl } from './utils';
import type { MarketplaceSetting } from '../../api/marketplaceSetting';
import type { StoreDetail, UserInfo, PlaceAddressFields, PaginationState } from './types';

const { Text } = Typography;

export type ShippingPlaceType = 'outbound' | 'inbound';

interface ShippingPlaceManagementProps {
  type: ShippingPlaceType;
  selectedStore: MarketplaceSetting;
  selectedStoreDetail: StoreDetail;
  userInfo: UserInfo | null;
  placeAddressFields: PlaceAddressFields;
  setPlaceAddressFields: React.Dispatch<React.SetStateAction<PlaceAddressFields>>;
  onAddClick?: () => void;
  onEditClick?: (record: any) => void;
  breadcrumb?: string;
}

const ShippingPlaceManagement: React.FC<ShippingPlaceManagementProps> = ({
  type,
  selectedStore,
  selectedStoreDetail,
  placeAddressFields,
  setPlaceAddressFields,
  onAddClick,
  onEditClick,
  breadcrumb,
}) => {
  const isOutbound = type === 'outbound';
  const typeLabel = isOutbound ? '출고지' : '반품지';
  
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [remoteInfoModalVisible, setRemoteInfoModalVisible] = useState(false);
  const [selectedRemoteInfos, setSelectedRemoteInfos] = useState<any[]>([]);
  const [returnFeeModalVisible, setReturnFeeModalVisible] = useState(false);
  const [selectedReturnFeeData, setSelectedReturnFeeData] = useState<any>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedDetailData, setSelectedDetailData] = useState<any>(null);
  const [pagination, setPagination] = useState<PaginationState>({
    current: 1,
    pageSize: 50,
    total: 0,
  });
  const isFetchingRef = useRef(false);
  const lastFetchKeyRef = useRef<string>('');

  // 목록 조회
  const fetchList = async (pageNum: number = 1, pageSize: number = 50) => {
    // 중복 호출 방지
    const fetchKey = `${selectedStore?.id}-${selectedStoreDetail?.id}-${pageNum}-${pageSize}`;
    if (isFetchingRef.current && lastFetchKeyRef.current === fetchKey) {
      return;
    }
    
    isFetchingRef.current = true;
    lastFetchKeyRef.current = fetchKey;
    setLoading(true);
    try {
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      const apis = isOutbound ? getOutboundApis() : getInboundApis();
      let apiPath = apis.get.path;
      
      // 반품지의 경우 vendorId를 경로에 치환
      if (!isOutbound) {
        apiPath = apiPath.replace('{vendorId}', selectedStoreDetail?.company_code || '');
      }
      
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
      
      let content: any[] = [];
      let paginationData: any = null;
      
      if (response.data?.data?.content) {
        content = response.data.data.content;
        paginationData = response.data.data.pagination;
      } else if (response.data?.content) {
        content = response.data.content;
        paginationData = response.data.pagination;
      } else if (response.data?.data && Array.isArray(response.data.data)) {
        content = response.data.data;
      } else if (Array.isArray(response.data)) {
        content = response.data;
      }
      
      setList(content);
      
      if (paginationData) {
        setPagination({
          current: paginationData.currentPage || 1,
          pageSize: paginationData.countPerPage || 50,
          total: paginationData.totalElements || content.length,
        });
      } else {
        setPagination({
          current: 1,
          pageSize: 50,
          total: content.length,
        });
      }
    } catch (error: any) {
      console.error(`${typeLabel} 목록 조회 실패:`, error);
      message.error(`${typeLabel} 목록 조회에 실패했습니다.`);
      setList([]);
    } finally {
      setLoading(false);
      isFetchingRef.current = false;
    }
  };

  // 컴포넌트 마운트 시 자동 조회 (중복 호출 방지)
  useEffect(() => {
    if (!selectedStore || !selectedStoreDetail) return;
    
    const fetchKey = `${selectedStore.id}-${selectedStoreDetail.id}`;
    if (lastFetchKeyRef.current === fetchKey && isFetchingRef.current) {
      return;
    }
    
    fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStore, selectedStoreDetail]);

  // 배송비 객체를 숫자로 변환하는 함수
  const formatDeliveryFee = (fee: any): string => {
    if (fee === null || fee === undefined) return '-';
    
    if (typeof fee === 'number') {
      return `${fee.toLocaleString()}원`;
    }
    
    if (typeof fee === 'object' && fee !== null) {
      if (fee.units !== undefined && fee.nanos !== undefined) {
        const total = fee.units + (fee.nanos / 1000000000);
        return `${Math.round(total).toLocaleString()}원`;
      }
      if (fee.units !== undefined) {
        const amount = typeof fee.units === 'number' ? fee.units : parseInt(fee.units) || 0;
        return `${amount.toLocaleString()}원`;
      }
      const numericValue = Object.values(fee).find(v => typeof v === 'number') as number | undefined;
      if (numericValue !== undefined) {
        return `${numericValue.toLocaleString()}원`;
      }
      return '-';
    }
    
    if (typeof fee === 'string') {
      const numValue = parseFloat(fee);
      if (!isNaN(numValue)) {
        return `${Math.round(numValue).toLocaleString()}원`;
      }
    }
    
    return '-';
  };

  // 테이블 컬럼 정의
  const getColumns = (): any[] => {
    const baseColumns: any[] = [
      {
        key: isOutbound ? 'outboundShippingPlaceCode' : 'returnCenterCode',
        title: `${typeLabel} 코드`,
        dataIndex: isOutbound ? 'outboundShippingPlaceCode' : 'returnCenterCode',
        width: 120,
        align: 'center' as const,
        render: (value: number | string) => value || '-',
      },
      {
        key: 'shippingPlaceName',
        title: `${typeLabel}명`,
        dataIndex: 'shippingPlaceName',
        width: 200,
        align: 'left' as const,
        render: (value: string) => value || '-',
      },
      {
        key: 'placeAddresses',
        title: '주소',
        dataIndex: 'placeAddresses',
        align: 'left' as const,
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
        align: 'center' as const,
        render: (addresses: any[]) => {
          if (!addresses || !Array.isArray(addresses) || addresses.length === 0) return '-';
          const firstAddress = addresses[0];
          return firstAddress.companyContactNumber || '-';
        },
      },
    ];

    // 출고지 전용 컬럼
    if (isOutbound) {
      baseColumns.push({
        key: 'remoteInfos',
        title: '도서산간 배송비',
        dataIndex: 'remoteInfos',
        width: 120,
        align: 'center' as const,
        render: (remoteInfos: any) => {
          if (!remoteInfos || remoteInfos.length === 0) return '-';
          return (
            <span
              style={{ 
                cursor: 'pointer', 
                color: '#1890ff',
                textDecoration: 'underline'
              }}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedRemoteInfos(remoteInfos);
                setRemoteInfoModalVisible(true);
              }}
            >
              {remoteInfos.length}개
            </span>
          );
        },
      });
    }

    // 반품지 전용 컬럼
    if (!isOutbound) {
      baseColumns.splice(2, 0, {
        key: 'deliverCode',
        title: '택배사',
        dataIndex: 'deliverCode',
        width: 150,
        align: 'center' as const,
        render: (code: any, record: any) => {
          const name = record.deliverName || getDeliveryCompanyName(code);
          return (
            <div>
              <Text strong>{name}</Text>
              {code && (
                <Text type="secondary" style={{ fontSize: '11px', marginLeft: '4px' }}>
                  ({code})
                </Text>
              )}
            </div>
          );
        },
      } as any);
      baseColumns.push({
        key: 'goodsflowStatus',
        title: '굿스플로 상태',
        dataIndex: 'goodsflowStatus',
        width: 120,
        align: 'center' as const,
        render: (value: any) => value || '-',
      });
      baseColumns.push({
        key: 'returnFee',
        title: '반품비',
        dataIndex: 'returnFee02kg',
        width: 100,
        align: 'center' as const,
        render: (_: any, record: any) => {
          const hasReturnFee = record.returnFee02kg !== null && record.returnFee02kg !== undefined ||
                             record.returnFee05kg !== null && record.returnFee05kg !== undefined ||
                             record.returnFee10kg !== null && record.returnFee10kg !== undefined ||
                             record.returnFee20kg !== null && record.returnFee20kg !== undefined;
          if (!hasReturnFee) return '-';
          return (
            <span
              style={{ 
                cursor: 'pointer', 
                color: '#1890ff',
                textDecoration: 'underline'
              }}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedReturnFeeData(record);
                setReturnFeeModalVisible(true);
              }}
            >
              상세보기
            </span>
          );
        },
      });
    }

    // 공통 컬럼 추가
    baseColumns.push({
      key: 'usable',
      title: '사용 가능',
      dataIndex: 'usable',
      width: 100,
      align: 'center' as const,
      render: (value: any) => (
        <span style={{ color: value ? '#52c41a' : '#ff4d4f' }}>
          {value ? '사용 가능' : '사용 불가'}
        </span>
      ),
    });
    baseColumns.push({
      key: isOutbound ? 'createDate' : 'createdAt',
      title: '생성일',
      dataIndex: isOutbound ? 'createDate' : 'createdAt',
      width: 180,
      align: 'center' as const,
      render: (value: any) => {
        if (!value) return '-';
        try {
          const date = typeof value === 'number' ? new Date(value) : new Date(value);
          return date.toLocaleString('ko-KR', { 
            year: 'numeric', 
            month: '2-digit', 
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
          });
        } catch {
          return String(value);
        }
      },
    });
    baseColumns.push({
      key: 'action',
      title: '작업',
      width: isOutbound ? 150 : 100,
      align: 'center' as const,
      fixed: 'right' as const,
      render: (_: any, record: any) => (
        <Space>
          {isOutbound && (
            <Button
              type="link"
              icon={<EyeOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedDetailData(record);
                setDetailModalVisible(true);
              }}
            >
              상세보기
            </Button>
          )}
                 <Button
                   type="link"
                   icon={<EditOutlined />}
                   onClick={(e) => {
                     e.stopPropagation();
                     if (onEditClick) {
                       onEditClick(record);
                     } else {
                       console.log('수정 버튼 클릭됨', record);
                     }
                   }}
                 >
                   수정
                 </Button>
        </Space>
      ),
    });

    return baseColumns;
  };

  const handleRowClick = (record: any) => {
    if (isOutbound) {
      setSelectedDetailData(record);
      setDetailModalVisible(true);
    } else {
      setSelectedReturnFeeData(record);
      setReturnFeeModalVisible(true);
    }
  };

  return (
    <PageLayout className="api-test-outbound-layout">
      <TableActionBar>
        <Flex justify="space-between" align="center" style={{ width: '100%' }}>
          <Space>
            <Text>{breadcrumb || `${selectedStore?.marketplace_name || ''} > ${typeLabel}`}</Text>
            <Tooltip
              title={
                isOutbound
                  ? '출고지 정보를 조회하고 관리할 수 있습니다. 출고지는 상품을 배송하는 물류센터의 정보를 포함합니다.'
                  : '반품지 정보를 조회하고 관리할 수 있습니다. 반품지는 고객이 반품한 상품을 받는 물류센터의 정보를 포함합니다.'
              }
              styles={{ 
                root: { maxWidth: '400px' },
                body: { padding: '8px 24px', lineHeight: '1.6' }
              }}
            >
              <QuestionCircleOutlined style={{ color: '#999', cursor: 'help' }} />
            </Tooltip>
          </Space>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              if (onAddClick) {
                onAddClick();
              } else {
                setPlaceAddressFields(DEFAULT_PLACE_ADDRESS_FIELDS);
                console.log(`${typeLabel} 추가 버튼 클릭됨`);
              }
            }}
          >
            {typeLabel} 추가
          </Button>
        </Flex>
      </TableActionBar>
      <TableWrapper>
        <div style={{ padding: '16px', backgroundColor: '#fff' }}>
          <DataTable
            columns={getColumns()}
            dataSource={list}
            rowKey={(record: any) => String(
              isOutbound 
                ? record.outboundShippingPlaceCode || record.placeCode || Math.random()
                : record.returnCenterCode || record.placeCode || Math.random()
            )}
            loading={loading}
            emptyText={<Empty description={`등록된 ${typeLabel}가 없습니다.`} />}
            onRow={(record) => ({
              onClick: () => handleRowClick(record),
              style: { cursor: 'pointer' },
            })}
            pagination={{
              current: pagination.current,
              pageSize: pagination.pageSize,
              total: pagination.total,
              onChange: (page, pageSize) => {
                setPagination(prev => ({ ...prev, current: page, pageSize: pageSize || prev.pageSize }));
                fetchList(page, pageSize || pagination.pageSize);
              },
              showTotal: (total) => `총 ${total}개`,
            }}
            stickyHeader={true}
          />
        </div>
      </TableWrapper>

      {/* TODO: 모달 부분은 별도 컴포넌트로 분리 필요 (출고지/반품지 차이가 큼) */}
      
      {/* 상세 모달 */}
      {isOutbound && (
        <ApiDetailModal
          visible={detailModalVisible}
          onClose={() => {
            setDetailModalVisible(false);
            setSelectedDetailData(null);
          }}
          data={selectedDetailData}
          type="outbound"
        />
      )}

      {/* 도서산간 배송비 상세 모달 (출고지 전용) */}
      {isOutbound && (
        <Modal
          title={
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>도서산간 배송비 상세</span>
              <Tag color="blue">{selectedRemoteInfos.length}개</Tag>
            </div>
          }
          open={remoteInfoModalVisible}
          onCancel={() => {
            setRemoteInfoModalVisible(false);
            setSelectedRemoteInfos([]);
          }}
          footer={[
            <Button key="close" type="primary" onClick={() => {
              setRemoteInfoModalVisible(false);
              setSelectedRemoteInfos([]);
            }}>
              닫기
            </Button>
          ]}
          centered
          width={700}
        >
          {selectedRemoteInfos.length > 0 ? (
            <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
              {selectedRemoteInfos.map((remoteInfo: any, index: number) => (
                <div
                  key={remoteInfo.remoteInfoId || index}
                  style={{
                    marginBottom: index < selectedRemoteInfos.length - 1 ? '24px' : 0,
                    padding: '16px',
                    backgroundColor: '#fafafa',
                    borderRadius: '8px',
                    border: '1px solid #d9d9d9'
                  }}
                >
                  <div style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between',
                    marginBottom: '16px',
                    paddingBottom: '12px',
                    borderBottom: '2px solid #e8e8e8'
                  }}>
                    <Text strong style={{ fontSize: '16px' }}>
                      배송정보 {index + 1}
                      {remoteInfo.remoteInfoId && (
                        <Text type="secondary" style={{ fontSize: '12px', marginLeft: '8px' }}>
                          (ID: {remoteInfo.remoteInfoId})
                        </Text>
                      )}
                    </Text>
                  </div>
                  
                  <Descriptions
                    bordered
                    column={2}
                    size="small"
                    labelStyle={{ 
                      backgroundColor: '#f5f5f5',
                      fontWeight: 600,
                      width: '160px'
                    }}
                  >
                    {remoteInfo.remoteInfoId !== undefined && (
                      <Descriptions.Item label="배송정보 ID">
                        <Text code>{remoteInfo.remoteInfoId}</Text>
                      </Descriptions.Item>
                    )}
                    {remoteInfo.deliveryCode && (
                      <Descriptions.Item label="택배사">
                        <div>
                          <Text strong>{getDeliveryCompanyName(remoteInfo.deliveryCode)}</Text>
                          <Text type="secondary" style={{ marginLeft: '8px', fontSize: '12px' }}>
                            ({remoteInfo.deliveryCode})
                          </Text>
                        </div>
                      </Descriptions.Item>
                    )}
                    {remoteInfo.jeju !== undefined && (
                      <Descriptions.Item label="제주 지역 배송비">
                        <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
                          {formatDeliveryFee(remoteInfo.jeju)}
                        </Text>
                      </Descriptions.Item>
                    )}
                    {remoteInfo.notJeju !== undefined && (
                      <Descriptions.Item label="제주외 지역 배송비">
                        <Text style={{ color: '#ff4d4f', fontWeight: 600, fontSize: '14px' }}>
                          {formatDeliveryFee(remoteInfo.notJeju)}
                        </Text>
                      </Descriptions.Item>
                    )}
                    {remoteInfo.usable !== undefined && (
                      <Descriptions.Item label="유효 여부">
                        <Tag color={remoteInfo.usable ? 'green' : 'red'}>
                          {remoteInfo.usable ? '유효' : '무효'}
                        </Tag>
                      </Descriptions.Item>
                    )}
                    {Object.keys(remoteInfo).map((key) => {
                      const excludedKeys = ['remoteInfoId', 'deliveryCode', 'jeju', 'notJeju', 'usable'];
                      if (excludedKeys.includes(key)) return null;
                      
                      const value = remoteInfo[key];
                      if (value === null || value === undefined || value === '') return null;
                      
                      return (
                        <Descriptions.Item 
                          key={key} 
                          label={key}
                          span={typeof value === 'object' ? 2 : 1}
                        >
                          {typeof value === 'object' ? (
                            <pre style={{ 
                              margin: 0,
                              fontSize: '12px',
                              whiteSpace: 'pre-wrap',
                              wordBreak: 'break-word'
                            }}>
                              {JSON.stringify(value, null, 2)}
                            </pre>
                          ) : typeof value === 'boolean' ? (
                            <Tag color={value ? 'green' : 'red'}>
                              {value ? 'true' : 'false'}
                            </Tag>
                          ) : (
                            String(value)
                          )}
                        </Descriptions.Item>
                      );
                    })}
                  </Descriptions>
                </div>
              ))}
            </div>
          ) : (
            <Empty description="도서산간 배송비 정보가 없습니다." />
          )}
        </Modal>
      )}

      {/* 반품비 상세 모달 (반품지 전용) */}
      {!isOutbound && (
        <ApiDetailModal
          visible={returnFeeModalVisible}
          onClose={() => {
            setReturnFeeModalVisible(false);
            setSelectedReturnFeeData(null);
          }}
          data={selectedReturnFeeData}
          type="inbound"
        />
      )}
    </PageLayout>
  );
};

export default ShippingPlaceManagement;

