import { useState, useEffect, useCallback, useMemo } from 'react';
import { Button, Input, message, Empty, Flex, Typography, Modal, Form, Switch } from 'antd';
import {
  EditOutlined,
  SearchOutlined,
  PlusOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import {
  getMarketplaceSites,
  getMarketplaceSite,
  createMarketplaceSite,
  updateMarketplaceSite,
  deleteMarketplaceSite,
  type MarketplaceSite,
  type MarketplaceSiteCreateRequest,
  type MarketplaceSiteUpdateRequest,
} from '../api/marketplace';
import styled from 'styled-components';
import './RoleList.css';

const { Text } = Typography;
const { TextArea } = Input;

const MarketplaceList = () => {
  const [marketplaceSites, setMarketplaceSites] = useState<MarketplaceSite[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [selectedSite, setSelectedSite] = useState<MarketplaceSite | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deletingSiteId, setDeletingSiteId] = useState<number | null>(null);
  const [editingSite, setEditingSite] = useState<MarketplaceSite | null>(null);
  const [form] = Form.useForm();

  const fetchMarketplaceSites = useCallback(async () => {
    try {
      setLoading(true);
      const response = await getMarketplaceSites({
        search_text: searchText || undefined,
      });
      setMarketplaceSites(response.items);
    } catch (error) {
      console.error('마켓플레이스 사이트 목록 조회 실패:', error);
      message.error('마켓플레이스 사이트 목록을 불러오는데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  }, [searchText]);

  useEffect(() => {
    fetchMarketplaceSites();
  }, [fetchMarketplaceSites]);

  const handleSearch = (value: string) => {
    setSearchText(value);
  };

  const handleAdd = () => {
    setEditingSite(null);
    form.resetFields();
    form.setFieldsValue({ is_enabled: true });
    setModalVisible(true);
  };

  const handleSiteClick = (site: MarketplaceSite) => {
    setSelectedSite(site);
  };

  const handleEdit = useCallback((site: MarketplaceSite, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setEditingSite(site);
    form.setFieldsValue({
      marketplace_type: site.marketplace_type,
      marketplace_name: site.marketplace_name,
      base_url: site.base_url,
      is_enabled: site.is_enabled,
      configuration: site.configuration || '',
    });
    setModalVisible(true);
  }, [form]);

  const handleDelete = useCallback((siteId: number) => {
    setDeletingSiteId(siteId);
    setDeleteModalVisible(true);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deletingSiteId) return;
    
    try {
      await deleteMarketplaceSite(deletingSiteId);
      message.success('마켓플레이스 사이트가 삭제되었습니다.');
      if (selectedSite?.id === deletingSiteId) {
        setSelectedSite(null);
      }
      setDeleteModalVisible(false);
      setDeletingSiteId(null);
      await fetchMarketplaceSites();
    } catch (error: any) {
      console.error('마켓플레이스 사이트 삭제 실패:', error);
      const errorMessage = error?.response?.data?.detail || error?.message || '마켓플레이스 사이트 삭제에 실패했습니다.';
      message.error(errorMessage);
    }
  }, [deletingSiteId, selectedSite, fetchMarketplaceSites]);

  const handleDeleteCancel = useCallback(() => {
    setDeleteModalVisible(false);
    setDeletingSiteId(null);
  }, []);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      
      if (editingSite) {
        // 수정
        const updateData: MarketplaceSiteUpdateRequest = {
          marketplace_type: values.marketplace_type,
          marketplace_name: values.marketplace_name,
          base_url: values.base_url,
          is_enabled: values.is_enabled,
          configuration: values.configuration || undefined,
        };
        await updateMarketplaceSite(editingSite.id, updateData);
        message.success('마켓플레이스 사이트가 수정되었습니다.');
      } else {
        // 생성
        const createData: MarketplaceSiteCreateRequest = {
          marketplace_type: values.marketplace_type,
          marketplace_name: values.marketplace_name,
          base_url: values.base_url,
          is_enabled: values.is_enabled ?? true,
          configuration: values.configuration || undefined,
        };
        await createMarketplaceSite(createData);
        message.success('마켓플레이스 사이트가 생성되었습니다.');
      }
      
      setModalVisible(false);
      form.resetFields();
      await fetchMarketplaceSites();
      // 수정한 사이트가 선택된 사이트면 업데이트
      if (editingSite && selectedSite?.id === editingSite.id) {
        const updated = await getMarketplaceSite(editingSite.id);
        setSelectedSite(updated);
      }
    } catch (error: any) {
      console.error('마켓플레이스 사이트 저장 실패:', error);
      const errorMessage = error?.response?.data?.detail || error?.message || (editingSite ? '마켓플레이스 사이트 수정에 실패했습니다.' : '마켓플레이스 사이트 생성에 실패했습니다.');
      message.error(errorMessage);
    }
  };

  const filteredSites = useMemo(() => {
    if (!searchText) return marketplaceSites;
    const lowerSearch = searchText.toLowerCase();
    return marketplaceSites.filter(site =>
      site.marketplace_type.toLowerCase().includes(lowerSearch) ||
      site.marketplace_name.toLowerCase().includes(lowerSearch) ||
      site.base_url.toLowerCase().includes(lowerSearch)
    );
  }, [marketplaceSites, searchText]);

  return (
    <StyledFlex vertical>
      {/* 상단 액션 바 */}
      <ActionBarWrapper>
        <Text style={{ fontWeight: '500', fontSize: '16px', whiteSpace: 'nowrap' }}>
          마켓플레이스 관리
        </Text>
      </ActionBarWrapper>

      {/* 메인 컨텐츠 영역 */}
      <TableWrapper>
        <Flex flex={1} style={{ alignItems: 'flex-start', overflow: 'hidden' }} gap={24}>
          {/* 좌측: 마켓플레이스 사이트 리스트 */}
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
            }}
          >
            <Input
              placeholder="마켓플레이스로 검색"
              allowClear
              value={searchText}
              onChange={(e) => handleSearch(e.target.value)}
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              style={{ width: '100%', marginBottom: '12px', flexShrink: 0 }}
            />
            <SiteListWrapper style={{ flex: 1, overflow: 'auto', minHeight: 0, width: '100%' }}>
              {filteredSites.length > 0 ? (
                <SiteList>
                  {filteredSites.map((site) => (
                    <SiteItem
                      key={site.id}
                      onClick={() => handleSiteClick(site)}
                      className={selectedSite?.id === site.id ? 'selected' : ''}
                    >
                      <Flex justify="space-between" align="center" style={{ width: '100%' }}>
                        <Flex vertical style={{ flex: 1, minWidth: 0 }}>
                          <Flex align="center" gap={8}>
                            <Text strong style={{ fontSize: '14px' }}>{site.marketplace_name}</Text>
                            <Text type="secondary" style={{ fontSize: '12px', fontWeight: 500 }}>
                              ({site.marketplace_type})
                            </Text>
                          </Flex>
                          <Text type="secondary" style={{ fontSize: '12px', marginTop: '4px' }}>
                            {site.base_url}
                          </Text>
                          <Flex align="center" gap={8} style={{ marginTop: '4px' }}>
                            <Text 
                              type="secondary" 
                              style={{ 
                                fontSize: '11px', 
                                color: site.is_enabled ? '#52c41a' : '#999' 
                              }}
                            >
                              {site.is_enabled ? '● 활성' : '○ 비활성'}
                            </Text>
                          </Flex>
                        </Flex>
                        <Flex gap={4} onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="text"
                            size="small"
                            icon={<EditOutlined />}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEdit(site, e);
                            }}
                            style={{ padding: '0 4px', height: 'auto' }}
                          />
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(site.id);
                            }}
                            style={{ padding: '0 4px', height: 'auto' }}
                          />
                        </Flex>
                      </Flex>
                    </SiteItem>
                  ))}
                </SiteList>
              ) : (
                <Empty description="마켓플레이스 사이트가 없습니다." style={{ marginTop: '40px' }} />
              )}
            </SiteListWrapper>
            {/* 리스트 하단 버튼 */}
            <Flex style={{ height: '40px', marginTop: 'auto', borderTop: '1px solid #f0f0f0', flexShrink: 0 }}>
              <Flex flex={1} align="center" justify="center">
                <Button
                  type="text"
                  icon={<PlusOutlined />}
                  onClick={handleAdd}
                >
                  추가
                </Button>
              </Flex>
            </Flex>
          </Flex>

          {/* 우측: 상세 정보 */}
          <Flex
            vertical
            flex={1}
            style={{
              minWidth: 0,
              overflow: 'hidden',
              height: '100%',
            }}
          >
            {selectedSite ? (
              <DetailContainer>
                <Flex vertical gap={16}>
                  <Flex justify="space-between" align="center">
                    <Text style={{ fontSize: '18px', fontWeight: 600 }}>
                      {selectedSite.marketplace_name}
                    </Text>
                    <Button
                      type="primary"
                      icon={<EditOutlined />}
                      onClick={() => handleEdit(selectedSite)}
                    >
                      수정
                    </Button>
                  </Flex>
                  
                  <Divider />
                  
                  <DetailSection>
                    <DetailLabel>마켓플레이스 타입</DetailLabel>
                    <DetailValue>{selectedSite.marketplace_type}</DetailValue>
                  </DetailSection>
                  
                  <DetailSection>
                    <DetailLabel>기본 URL</DetailLabel>
                    <DetailValue style={{ wordBreak: 'break-all' }}>{selectedSite.base_url}</DetailValue>
                  </DetailSection>
                  
                  <DetailSection>
                    <DetailLabel>활성화 상태</DetailLabel>
                    <DetailValue>
                      <Text style={{ color: selectedSite.is_enabled ? '#52c41a' : '#999' }}>
                        {selectedSite.is_enabled ? '활성' : '비활성'}
                      </Text>
                    </DetailValue>
                  </DetailSection>
                  
                  {selectedSite.configuration && (
                    <DetailSection>
                      <DetailLabel>설정 (JSON)</DetailLabel>
                      <DetailValue>
                        <pre style={{ 
                          background: '#f5f5f5', 
                          padding: '12px', 
                          borderRadius: '4px',
                          fontSize: '12px',
                          overflow: 'auto',
                          maxHeight: '300px',
                          margin: 0
                        }}>
                          {(() => {
                            try {
                              return JSON.stringify(JSON.parse(selectedSite.configuration || '{}'), null, 2);
                            } catch {
                              return selectedSite.configuration;
                            }
                          })()}
                        </pre>
                      </DetailValue>
                    </DetailSection>
                  )}
                  
                  <DetailSection>
                    <DetailLabel>생성일</DetailLabel>
                    <DetailValue>
                      {selectedSite.created_at 
                        ? new Date(selectedSite.created_at).toLocaleString('ko-KR')
                        : '-'}
                    </DetailValue>
                  </DetailSection>
                  
                  <DetailSection>
                    <DetailLabel>수정일</DetailLabel>
                    <DetailValue>
                      {selectedSite.updated_at 
                        ? new Date(selectedSite.updated_at).toLocaleString('ko-KR')
                        : '-'}
                    </DetailValue>
                  </DetailSection>
                </Flex>
              </DetailContainer>
            ) : (
              <Flex flex={1} align="center" justify="center" style={{ color: '#999' }}>
                <Empty description="마켓플레이스 사이트를 선택해 주세요." />
              </Flex>
            )}
          </Flex>
        </Flex>
      </TableWrapper>

      {/* 마켓플레이스 사이트 추가/수정 모달 */}
      <Modal
        title={editingSite ? '마켓플레이스 사이트 수정' : '마켓플레이스 사이트 추가'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => {
          setModalVisible(false);
          form.resetFields();
        }}
        okText="저장"
        cancelText="취소"
        width={600}
        centered
      >
        <Form
          form={form}
          layout="vertical"
        >
          <Form.Item
            name="marketplace_type"
            label="마켓플레이스 타입"
            rules={[{ required: true, message: '마켓플레이스 타입을 입력해주세요.' }]}
          >
            <Input placeholder="예: Coupang, Naver, Gmarket" disabled={!!editingSite} />
          </Form.Item>
          <Form.Item
            name="marketplace_name"
            label="마켓플레이스명"
            rules={[{ required: true, message: '마켓플레이스명을 입력해주세요.' }]}
          >
            <Input placeholder="예: 쿠팡, 네이버 스마트스토어, 지마켓" />
          </Form.Item>
          <Form.Item
            name="base_url"
            label="기본 URL"
            rules={[
              { required: true, message: '기본 URL을 입력해주세요.' },
              { type: 'url', message: '올바른 URL 형식을 입력해주세요.' }
            ]}
          >
            <Input placeholder="예: https://api-gateway.coupang.com" />
          </Form.Item>
          <Form.Item
            name="is_enabled"
            label="활성화"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
          <Form.Item
            name="configuration"
            label="설정 (JSON)"
          >
            <TextArea 
              rows={4} 
              placeholder='{"apiVersion": "v2", "endpoints": {...}, "authType": "API_KEY"}' 
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 마켓플레이스 사이트 삭제 모달 */}
      <Modal
        title="마켓플레이스 사이트 삭제"
        open={deleteModalVisible}
        onOk={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
        okText="삭제"
        cancelText="취소"
        okType="danger"
        width={400}
        centered
      >
        <p>마켓플레이스 사이트를 삭제하시겠습니까?</p>
        <p style={{ color: '#ff4d4f', marginTop: 8 }}>삭제된 사이트는 복구할 수 없습니다.</p>
      </Modal>
    </StyledFlex>
  );
};

const StyledFlex = styled(Flex)`
  height: 100%;
  overflow: hidden;
`;

const ActionBarWrapper = styled.div`
  padding: 16px 20px;
  background-color: #fff;
  border-bottom: 1px solid #d9d9d9;
  border-radius: 6px 6px 0 0;
`;

const TableWrapper = styled.div`
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-radius: 0 0 6px 6px;
  background-color: #fff;
  padding: 16px;
  width: 100%;
`;

const DetailContainer = styled.div`
  padding: 20px;
  background: #fff;
  border-radius: 6px;
  border: 1px solid #d9d9d9;
  height: 100%;
  overflow: auto;
  display: flex;
  flex-direction: column;
`;

const SiteListWrapper = styled(Flex)`
  width: 100%;
`;

const SiteList = styled.div`
  width: 100%;
`;

const SiteItem = styled.div`
  padding: 12px;
  margin-bottom: 8px;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s;
  
  &:hover {
    background-color: #f5f5f5;
    border-color: #d9d9d9;
  }
  
  &.selected {
    background-color: #e6f7ff;
    border-color: #1890ff;
  }
`;

const Divider = styled.div`
  height: 1px;
  background: #f0f0f0;
  margin: 8px 0;
`;

const DetailSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const DetailLabel = styled(Text)`
  font-size: 12px;
  font-weight: 500;
  color: #666;
`;

const DetailValue = styled(Text)`
  font-size: 14px;
  color: #000;
`;

export default MarketplaceList;

