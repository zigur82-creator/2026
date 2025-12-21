import { useState, useEffect } from 'react';
import { Typography, Spin, Tag } from 'antd';
import { CrownOutlined } from '@ant-design/icons';
import styled from 'styled-components';
import { apiClient } from '../../shared/api/client';

const { Text } = Typography;

interface SubscriptionData {
  subscription: {
    id: number;
    status: string;
    start_date: string;
    end_date: string | null;
    auto_renewal: boolean;
  };
  plan: {
    id: number;
    plan_name: string;
    plan_code: string;
    description: string;
    price: number;
    billing_cycle: string;
    max_users: number | null;
    max_products: number | null;
    max_crawling_jobs: number | null;
    max_marketplaces: number | null;
    features: string;
  };
}

const SubscriptionStats = () => {
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchSubscription = async () => {
      try {
        setLoading(true);
        const response = await apiClient.get('/api/my-subscription');
        
        if (response.data.success && response.data.data) {
          setSubscription(response.data.data);
        }
      } catch (error) {
        console.error('구독 정보 조회 실패:', error);
        setSubscription(null);
      } finally {
        setLoading(false);
      }
    };

    fetchSubscription();
  }, []);

  if (loading) {
    return (
      <StyledContainer>
        <Spin size="small" />
      </StyledContainer>
    );
  }

  if (!subscription) {
    return (
      <StyledContainer>
        <CrownOutlined className="subscription-icon" />
        <StatsContent>
          <Text className="stats-label">요금제</Text>
          <Text className="stats-value">미가입</Text>
        </StatsContent>
      </StyledContainer>
    );
  }

  const getPlanColor = (planCode: string) => {
    switch (planCode.toLowerCase()) {
      case 'basic':
        return '#52c41a';
      case 'standard':
        return '#1890ff';
      case 'premium':
        return '#722ed1';
      case 'enterprise':
        return '#faad14';
      default:
        return '#8c8c8c';
    }
  };

  const formatBillingCycle = (cycle: string) => {
    const cycleMap: Record<string, string> = {
      'monthly': '월간',
      'yearly': '연간',
      'quarterly': '분기',
      'custom': '맞춤형',
    };
    return cycleMap[cycle] || cycle;
  };

  return (
    <StyledContainer>
      <CrownOutlined 
        className="subscription-icon" 
        style={{ color: getPlanColor(subscription.plan.plan_code) }}
      />
      <StatsContent>
        <Text className="stats-label">내 요금제</Text>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Text className="stats-value">{subscription.plan.plan_name}</Text>
          <Tag 
            color={getPlanColor(subscription.plan.plan_code)}
            style={{ 
              fontSize: '10px', 
              padding: '0 4px', 
              margin: 0,
              lineHeight: '16px',
            }}
          >
            {formatBillingCycle(subscription.plan.billing_cycle)}
          </Tag>
        </div>
      </StatsContent>
    </StyledContainer>
  );
};

const StyledContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
  background-color: rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  transition: all 0.3s ease;

  &:hover {
    background-color: rgba(255, 255, 255, 0.15);
    border-color: rgba(255, 255, 255, 0.3);
  }

  .subscription-icon {
    font-size: 24px;
    color: rgba(255, 255, 255, 0.9);
  }
`;

const StatsContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;

  .stats-label {
    color: rgba(255, 255, 255, 0.7);
    font-size: 11px;
    font-weight: 400;
    line-height: 1.2;
    margin: 0;
  }

  .stats-value {
    color: rgba(255, 255, 255, 0.95);
    font-size: 16px;
    font-weight: 600;
    line-height: 1.2;
    margin: 0;
  }
`;

export default SubscriptionStats;








