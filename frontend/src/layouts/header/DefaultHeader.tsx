import HeaderProfile from './HeaderProfile';
import SubscriptionStats from './SubscriptionStats';
import './DefaultHeader.css';

const DefaultHeader = () => {
  return (
    <div className="default-header">
      <div className="header-left">
      </div>
      <div className="header-right">
        <SubscriptionStats />
        <HeaderProfile />
      </div>
    </div>
  );
};

export default DefaultHeader;

