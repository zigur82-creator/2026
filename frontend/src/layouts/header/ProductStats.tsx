import { useState, useEffect } from 'react';
import { Typography, Spin } from 'antd';
import { ShoppingOutlined } from '@ant-design/icons';
import styled from 'styled-components';
import { productApi } from '../../api/product';

const { Text } = Typography;

const ProductStats = () => {
  const [productCount, setProductCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchProductStats = async () => {
      try {
        setLoading(true);
        const response = await productApi.getProducts({
          page: 1,
          page_size: 1, // 최소한의 데이터만 가져와서 total_count 확인
        });
        
        if (response.success && response.data) {
          setProductCount(response.data.total_count);
        }
      } catch (error) {
        console.error('상품 통계 조회 실패:', error);
        setProductCount(0);
      } finally {
        setLoading(false);
      }
    };

    fetchProductStats();
  }, []);

  if (loading) {
    return (
      <StyledContainer>
        <Spin size="small" />
      </StyledContainer>
    );
  }

  return (
    <StyledContainer>
      <ShoppingOutlined className="product-icon" />
      <StatsContent>
        <Text className="stats-label">내가 사용중인 상품</Text>
        <Text className="stats-count">{productCount.toLocaleString()}개</Text>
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

  .product-icon {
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

  .stats-count {
    color: rgba(255, 255, 255, 0.95);
    font-size: 16px;
    font-weight: 600;
    line-height: 1.2;
    margin: 0;
  }
`;

export default ProductStats;














