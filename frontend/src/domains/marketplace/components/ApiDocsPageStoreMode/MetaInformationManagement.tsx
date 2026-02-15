/**
 * 메타정보 관리 컴포넌트
 */
import React, { useState, useEffect } from 'react';
import { Button, Space, message, Input, Empty, Flex, Typography, Tooltip } from 'antd';
import { SearchOutlined, ClockCircleOutlined, DeleteOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { PageLayout, TableActionBar, TableWrapper } from '../../../../shared/components/layout';
import DataTable from '../../../../shared/components/base/DataTable';
import ApiDetailModal from '../ApiDetailModal';
import { apiClient } from '../../../../shared/api/client';
import { createCoupangRequestHeaders } from '../../../../shared/utils/coupang';
import { getCoupangApiStructure } from './constants';
import { getBaseUrl } from './utils';
import { metaSearchHistoryApi, type MetaSearchHistory } from '../../api/metaSearchHistory';
import type { MarketplaceSetting } from '../../api/marketplaceSetting';
import type { StoreDetail } from './types';

const { Text } = Typography;

interface MetaInformationManagementProps {
  selectedStore: MarketplaceSetting;
  selectedStoreDetail: StoreDetail;
  breadcrumb?: string;
  initialCategoryId?: string;
  initialCategoryName?: string;
}

const MetaInformationManagement: React.FC<MetaInformationManagementProps> = ({
  selectedStore,
  selectedStoreDetail,
  breadcrumb,
  initialCategoryId,
  initialCategoryName,
}) => {
  const [categoryId, setCategoryId] = useState<string>(initialCategoryId || '');
  const [searchCategoryId, setSearchCategoryId] = useState<string>(initialCategoryId || '');
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [selectedDetailData, setSelectedDetailData] = useState<any>(null);
  
  // 검색 히스토리 관련 상태
  const [searchHistory, setSearchHistory] = useState<MetaSearchHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // 검색 히스토리 조회
  const fetchSearchHistory = async () => {
    setHistoryLoading(true);
    try {
      const response = await metaSearchHistoryApi.getHistory({ limit: 10 });
      // API 응답 구조: { success: true, data: [...], total_count: ... }
      setSearchHistory(response.data || []);
    } catch (error: any) {
      console.error('검색 히스토리 조회 실패:', error);
      setSearchHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  // 컴포넌트 마운트 시 검색 히스토리 로드 및 초기 카테고리 ID로 메타정보 조회
  useEffect(() => {
    let isMounted = true;
    const loadHistory = async () => {
      setHistoryLoading(true);
      try {
        const response = await metaSearchHistoryApi.getHistory({ limit: 10 });
        // API 응답 구조: { success: true, data: [...], total_count: ... }
        if (isMounted) {
          setSearchHistory(response.data || []);
        }
      } catch (error: any) {
        console.error('검색 히스토리 조회 실패:', error);
        if (isMounted) {
          setSearchHistory([]);
        }
      } finally {
        if (isMounted) {
          setHistoryLoading(false);
        }
      }
    };
    
    loadHistory();
    
    return () => {
      isMounted = false;
    };
  }, []);

  // 초기 카테고리 ID가 변경될 때 메타정보 조회
  useEffect(() => {
    if (initialCategoryId && initialCategoryId.trim()) {
      fetchMetaInformation(initialCategoryId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCategoryId]);

  // 검색 히스토리 저장
  const saveSearchHistory = async (categoryIdValue: string, categoryName?: string) => {
    try {
      await metaSearchHistoryApi.createHistory({
        category_id: categoryIdValue,
        category_name: categoryName,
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
      await metaSearchHistoryApi.deleteHistory(id);
      message.success('검색 히스토리가 삭제되었습니다.');
      fetchSearchHistory();
    } catch (error) {
      console.error('검색 히스토리 삭제 실패:', error);
      message.error('검색 히스토리 삭제에 실패했습니다.');
    }
  };

  // 메타정보 조회
  const fetchMetaInformation = async (categoryIdValue: string) => {
    if (!categoryIdValue.trim()) {
      message.warning('카테고리 ID를 입력해주세요.');
      return;
    }

    setLoading(true);
    try {
      const baseUrl = getBaseUrl(selectedStore.marketplace_type);
      const apiStructure = getCoupangApiStructure();
      
      // 메타정보 API 경로 찾기
      let apiPath = '';
      for (const category of apiStructure) {
        const api = category.apis.find(a => a.id === 'get-category-meta');
        if (api) {
          // displayCategoryCode 파라미터로 교체
          apiPath = api.path.replace('{displayCategoryCode}', categoryIdValue);
          break;
        }
      }

      if (!apiPath) {
        message.error('메타정보 API 경로를 찾을 수 없습니다.');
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
        // 단일 메타정보를 배열로 변환
        const categoryName = metaData.categoryName || metaData.name || '';
        setList([{ ...metaData, categoryId: categoryIdValue }]);
        setSearchCategoryId(categoryIdValue);
        
        // 검색 히스토리 저장
        await saveSearchHistory(categoryIdValue, categoryName);
        
        message.success('메타정보를 조회했습니다.');
      } else {
        setList([]);
        message.warning('메타정보를 찾을 수 없습니다.');
      }
    } catch (error: any) {
      console.error('메타정보 조회 실패:', error);
      const errorMessage = error?.response?.data?.message || error?.message || '메타정보 조회에 실패했습니다.';
      message.error(errorMessage);
      setList([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    fetchMetaInformation(categoryId);
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  // 히스토리 아이템 클릭
  const handleHistoryClick = (history: MetaSearchHistory) => {
    setCategoryId(history.category_id);
    fetchMetaInformation(history.category_id);
  };

  // 테이블 컬럼 정의
  const getColumns = (): any[] => {
    return [
      {
        key: 'categoryId',
        title: '카테고리 ID',
        dataIndex: 'categoryId',
        width: 150,
        align: 'center' as const,
        render: (value: string) => value || '-',
      },
      {
        key: 'categoryName',
        title: '카테고리명',
        dataIndex: 'categoryName',
        width: 200,
        align: 'left' as const,
        render: (value: string) => value || '-',
      },
      {
        key: 'action',
        title: '작업',
        width: 100,
        align: 'center' as const,
        fixed: 'right' as const,
        render: (_: any, record: any) => (
          <Space>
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
          </Space>
        ),
      },
    ];
  };

  const handleRowClick = (record: any) => {
    setSelectedDetailData(record);
    setDetailModalVisible(true);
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
          메타정보 검색 가이드
        </Text>
        <Text type="secondary" style={{ fontSize: '14px' }}>
          카테고리 ID를 입력하여 해당 카테고리의 메타정보를 조회할 수 있습니다.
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
          최근 검색 기록
        </Text>
        <Text type="secondary" style={{ fontSize: '14px' }}>
          최근 검색한 카테고리 ID를 클릭하면 빠르게 다시 조회할 수 있습니다.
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
      <PageLayout className="api-docs-meta-layout" style={{ backgroundColor: '#fff' }}>
        <TableActionBar>
        <Flex justify="space-between" align="center" style={{ width: '100%' }}>
          <Space align="center" size="small">
            <Typography.Text>{breadcrumb || `${selectedStore?.marketplace_name || ''} > 메타정보 검색`}</Typography.Text>
            <Tooltip 
              title="노출 카테고리코드(displayCategoryCode)를 이용하여 해당 카테고리에 속한 고시정보, 옵션, 구비서류, 인증정보 목록 등을 조회할 수 있습니다."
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
            <Input
              placeholder="카테고리 ID를 입력하세요"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              onKeyPress={handleKeyPress}
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              size="large"
              style={{ width: '100%' }}
              allowClear
              suffix={
                <Button
                  type="primary"
                  icon={<SearchOutlined />}
                  onClick={handleSearch}
                  loading={loading}
                >
                  검색
                </Button>
              }
            />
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
                    <Space>
                      <ClockCircleOutlined style={{ color: '#1890ff' }} />
                      <div>
                        <Text strong>{history.category_id}</Text>
                        {history.category_name && (
                          <Text type="secondary" style={{ marginLeft: '8px' }}>
                            ({history.category_name})
                          </Text>
                        )}
                        {history.searched_at && (
                          <div style={{ marginTop: '4px' }}>
                            <Text type="secondary" style={{ fontSize: '12px' }}>
                              {new Date(history.searched_at).toLocaleString('ko-KR')}
                            </Text>
                          </div>
                        )}
                      </div>
                    </Space>
                    <Button
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      size="small"
                      onClick={(e) => handleDeleteHistory(history.id, e)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 검색 결과 */}
          {searchCategoryId && (
            <div style={{ 
              padding: '16px', 
              backgroundColor: '#fff',
              border: '1px solid #d9d9d9',
              borderRadius: '6px'
            }}>
              <div style={{ marginBottom: '16px' }}>
                <Text type="secondary">
                  검색 결과: 카테고리 ID "{searchCategoryId}" ({list.length}개)
                </Text>
              </div>
              <DataTable
                columns={getColumns()}
                dataSource={list}
                rowKey={(record: any) => String(record.categoryId || Math.random())}
                loading={loading}
                emptyText={<Empty description="해당 카테고리의 메타정보를 찾을 수 없습니다." />}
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
      </PageLayout>
    </div>
  );
};

export default MetaInformationManagement;
