import { useState, useEffect } from 'react';
import { Tabs, Empty } from 'antd';
import RoleMemberDetail from './RoleMemberDetail';
import RoleMenuDetail from './RoleMenuDetail';
import styled from 'styled-components';

interface RoleDetailProps {
  roleCode?: string;
}

const RoleDetail = ({ roleCode }: RoleDetailProps) => {
  const [activeTab, setActiveTab] = useState('1');

  useEffect(() => {
    setActiveTab('1');
  }, [roleCode]);

  if (!roleCode) {
    return (
      <DetailContainer>
        <Empty description="권한을 선택해 주세요." />
      </DetailContainer>
    );
  }

  return (
    <DetailContainer>
      <StyledTabs
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key)}
        tabBarStyle={{ height: '40px', paddingLeft: '16px' }}
        items={[
          { key: '1', label: '사용자 설정' },
          { key: '2', label: '권한설정' },
        ]}
      />
      
      <TabContent>
        {activeTab === '1' && <RoleMemberDetail roleCode={roleCode} />}
        {activeTab === '2' && <RoleMenuDetail roleCode={roleCode} />}
      </TabContent>
    </DetailContainer>
  );
};

const DetailContainer = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
`;

const StyledTabs = styled(Tabs)`
  .ant-tabs-tab {
    padding: 8px 16px;
    height: 40px;
  }
`;

const TabContent = styled.div`
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
`;

export default RoleDetail;

