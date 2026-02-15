/**
 * API 문서 페이지
 * 여러 마켓플레이스의 API 문서를 관리하는 공통 페이지
 * URL 쿼리 파라미터: ?marketplace=coupang (필수)
 */
import { useLocation, useSearchParams } from 'react-router-dom';
import { Empty } from 'antd';
import type { MarketplaceSetting } from '../api/marketplaceSetting';
import ApiDocsPageStoreMode from './ApiDocsPageStoreMode';
import { PageLayout, PageHeader, TableWrapper } from '../../../shared/components/layout';
import './ApiDocsPage.css';

interface LocationState {
  setting?: MarketplaceSetting;
  apiKey?: string;
  apiSecret?: string;
  marketplaceType?: string;
}

const ApiDocsPage = () => {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const state = location.state as LocationState | null;
  
  // URL 쿼리 파라미터에서 marketplace 타입 가져오기 (필수)
  const marketplaceParam = searchParams.get('marketplace');
  
  // 파라미터가 없으면 안내 메시지 표시
  if (!marketplaceParam) {
    return (
      <PageLayout header={<PageHeader title="API Docs" />}>
        <TableWrapper>
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            height: '100%',
            padding: '40px'
          }}>
            <Empty 
              description={
                <div>
                  <p style={{ fontSize: '16px', marginBottom: '8px' }}>
                    마켓플레이스를 선택해주세요
                  </p>
                  <p style={{ fontSize: '14px', color: '#999' }}>
                    URL에 marketplace 파라미터를 추가해주세요.
                    <br />
                    예: <code>/sellers/apidocs?marketplace=coupang</code>
                  </p>
                </div>
              }
            />
          </div>
        </TableWrapper>
      </PageLayout>
    );
  }
  
  // marketplace 타입을 대문자로 변환 (Coupang, Naver 등)
  const normalizedMarketplaceType = marketplaceParam.charAt(0).toUpperCase() + marketplaceParam.slice(1).toLowerCase();
  
  // 마켓플레이스 이름 매핑
  const marketplaceNames: Record<string, string> = {
    'Coupang': '쿠팡',
    'Naver': '네이버',
    'Gmarket': '지마켓',
  };
  
  const marketplaceName = marketplaceNames[normalizedMarketplaceType] || normalizedMarketplaceType;
  const pageTitle = `${marketplaceName} API Docs`;

  return (
    <PageLayout header={<PageHeader title={pageTitle} />}>
      <TableWrapper>
        <ApiDocsPageStoreMode 
          initialSetting={state?.setting || undefined}
          marketplaceType={normalizedMarketplaceType}
        />
      </TableWrapper>
    </PageLayout>
  );
};

export default ApiDocsPage;
