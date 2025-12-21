/**
 * API 테스트 페이지
 * 마켓플레이스 API 테스트 및 디버깅
 */
import { useLocation } from 'react-router-dom';
import type { MarketplaceSetting } from '../api/marketplaceSetting';
import ApiTestPageStoreMode from './ApiTestPageStoreMode';
import { PageLayout, PageHeader, TableWrapper } from '../../../shared/components/layout';
import './ApiTestPage.css';

interface LocationState {
  setting?: MarketplaceSetting;
  apiKey?: string;
  apiSecret?: string;
  marketplaceType?: string;
}

const ApiTestPage = () => {
  const location = useLocation();
  const state = location.state as LocationState | null;

  return (
    <PageLayout>
      <PageHeader />
      <TableWrapper>
        <ApiTestPageStoreMode initialSetting={state?.setting || undefined} />
      </TableWrapper>
    </PageLayout>
  );
};

export default ApiTestPage;
