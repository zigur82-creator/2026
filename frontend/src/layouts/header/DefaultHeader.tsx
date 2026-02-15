import HeaderProfile from './HeaderProfile';
import SubscriptionStats from './SubscriptionStats';
import './DefaultHeader.css';

const DefaultHeader = () => {
  return (
    <div className="default-header">
      <div className="header-left">
      </div>
      <div className="header-right">
        <a
          className="header-shortcut"
          href="https://wing.coupang.com/"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className="header-shortcut-logo" aria-hidden="true" />
          바로가기
        </a>
        <span className="header-divider" aria-hidden="true">|</span>
        <SubscriptionStats />
        <HeaderProfile />
      </div>
    </div>
  );
};

export default DefaultHeader;

