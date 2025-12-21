/**
 * 출고지 관리 컴포넌트
 */
import React, { useState, useEffect, useRef } from 'react';
import { Button, Space, message, Empty } from 'antd';
import { PlusOutlined, EditOutlined, EyeOutlined } from '@ant-design/icons';
import { Typography, Flex } from 'antd';
import { PageLayout, TableActionBar, TableWrapper } from '../../../../shared/components/layout';
import DataTable from '../../../../shared/components/base/DataTable';
import ApiDetailModal from '../ApiDetailModal';
import OutboundShippingPlaceModal from './modals/OutboundShippingPlaceModal';
import RemoteInfoDetailModal from './modals/RemoteInfoDetailModal';
import { apiClient } from '../../../../shared/api/client';
import { createCoupangRequestHeaders } from '../../../../shared/utils/coupang';
import { getOutboundApis, DEFAULT_PLACE_ADDRESS_FIELDS } from './constants';
import { getBaseUrl } from './utils';
import type { MarketplaceSetting } from '../../api/marketplaceSetting';
import type { StoreDetail, UserInfo, PlaceAddressFields, PaginationState } from './types';

const { Text } = Typography;

interface OutboundShippingManagementProps {
  selectedStore: MarketplaceSetting;
  selectedStoreDetail: StoreDetail;
  userInfo: UserInfo | null;
  placeAddressFields: PlaceAddressFields;
  setPlaceAddressFields: React.Dispatch<React.SetStateAction<PlaceAddressFields>>;
}

const OutboundShippingManagement: React.FC<OutboundShippingManagementProps> = ({
  selectedStore,
  selectedStoreDetail,
  userInfo,
  placeAddressFields,
  setPlaceAddressFields,
}) => {
  const [outboundList, setOutboundList] = useState<any[]>([]);
  const [outboundLoading, setOutboundLoading] = useState(false);
  const [outboundModalVisible, setOutboundModalVisible] = useState(false);
  const [outboundModalMode, setOutboundModalMode] = useState<'create' | 'edit'>('create');
  const [selectedOutboundData, setSelectedOutboundData] = useState<any>(null);
  const [remoteInfoModalVisible, setRemoteInfoModalVisible] = useState(false);
  const [selectedRemoteInfos, setSelectedRemoteInfos] = useState<any[]>([]);
  const [outboundDetailModalVisible, setOutboundDetailModalVisible] = useState(false);
  const [outboundPagination, setOutboundPagination] = useState<PaginationState>({
    current: 1,
    pageSize: 50,
    total: 0,
  });
  const isFetchingRef = useRef(false);
  const lastFetchKeyRef = useRef<string>('');

  // 출고지 목록 조회
  const fetchOutboundList = async (pageNum: number = 1, pageSize: number = 50) => {
    // 중복 호출 방지
    const fetchKey = `${selectedStore?.id}-${selectedStoreDetail?.id}-${pageNum}-${pageSize}`;
    if (isFetchingRef.current && lastFetchKeyRef.current === fetchKey) {
      return;
    }
    
    isFetchingRef.current = true;
    lastFetchKeyRef.current = fetchKey;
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
    
    fetchOutboundList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStore, selectedStoreDetail]);


  return (
    <PageLayout className="api-test-outbound-layout">
      <TableActionBar>
        <Flex justify="space-between" align="center" style={{ width: '100%' }}>
          <Space>
            <Text>{selectedStore?.marketplace_name || ''} ({selectedStore?.marketplace_type || ''})</Text>
          </Space>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setOutboundModalMode('create');
              setSelectedOutboundData(null);
              setPlaceAddressFields(DEFAULT_PLACE_ADDRESS_FIELDS);
              setOutboundModalVisible(true);
            }}
          >
            출고지 추가
          </Button>
        </Flex>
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
                key: 'remoteInfos',
                title: '도서산간 배송비',
                dataIndex: 'remoteInfos',
                width: 120,
                align: 'center',
                render: (remoteInfos: any[]) => {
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
                key: 'action',
                title: '작업',
                width: 150,
                align: 'center',
                fixed: 'right',
                render: (_: any, record: any) => (
                  <Space>
                    <Button
                      type="link"
                      icon={<EyeOutlined />}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedOutboundData(record);
                        setOutboundDetailModalVisible(true);
                      }}
                    >
                      상세보기
                    </Button>
                    <Button
                      type="link"
                      icon={<EditOutlined />}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOutboundModalMode('edit');
                        setSelectedOutboundData(record);
                        setOutboundModalVisible(true);
                      }}
                    >
                      수정
                    </Button>
                  </Space>
                ),
              },
            ]}
            dataSource={outboundList}
            rowKey={(record: any) => String(record.outboundShippingPlaceCode || record.placeCode || Math.random())}
            loading={outboundLoading}
            emptyText={<Empty description="등록된 출고지가 없습니다." />}
            onRow={(record) => ({
              onClick: () => {
                setSelectedOutboundData(record);
                setOutboundDetailModalVisible(true);
              },
              style: { cursor: 'pointer' },
            })}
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
    
      {/* 출고지 추가/수정 모달 */}
      <OutboundShippingPlaceModal
        visible={outboundModalVisible}
        mode={outboundModalMode}
        onCancel={() => {
          setOutboundModalVisible(false);
        }}
        onSuccess={() => {
          fetchOutboundList(outboundPagination.current, outboundPagination.pageSize);
        }}
        selectedStore={selectedStore}
        selectedStoreDetail={selectedStoreDetail}
        userInfo={userInfo}
        initialData={outboundModalMode === 'edit' ? selectedOutboundData : undefined}
        placeAddressFields={placeAddressFields}
        setPlaceAddressFields={setPlaceAddressFields}
      />

      {/* 도서산간 배송비 상세 모달 */}
      <RemoteInfoDetailModal
        visible={remoteInfoModalVisible}
        onClose={() => {
          setRemoteInfoModalVisible(false);
          setSelectedRemoteInfos([]);
        }}
        remoteInfos={selectedRemoteInfos}
      />

      {/* 출고지 상세 모달 */}
      <ApiDetailModal
        visible={outboundDetailModalVisible}
        onClose={() => {
          setOutboundDetailModalVisible(false);
          setSelectedOutboundData(null);
        }}
        data={selectedOutboundData}
        type="outbound"
      />
    </PageLayout>
  );
};

export default OutboundShippingManagement;

