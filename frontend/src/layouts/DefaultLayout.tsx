import { useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import { Layout } from './base/Layout';
import Header from './base/Header';
import Sider from './base/Sider';
import Content from './base/Content';
import DefaultHeader from './header/DefaultHeader';
import DefaultSideMenu from './menu/DefaultSideMenu';
import './DefaultLayout.css';

interface DefaultLayoutProps {
  children: ReactNode;
}

const DefaultLayout = ({ children }: DefaultLayoutProps) => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (isSidebarCollapsed) {
      root.style.setProperty('--sidebar-width', '64px');
    } else {
      root.style.setProperty('--sidebar-width', '256px');
    }
  }, [isSidebarCollapsed]);

  // 스크롤바 너비 계산 및 적용
  useEffect(() => {
    const calculateScrollbarWidth = () => {
      // body의 스크롤바 너비 계산
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      document.documentElement.style.setProperty('--scrollbar-width', `${scrollbarWidth}px`);
      
      // Content 영역의 스크롤바 너비도 계산
      const contentElement = document.querySelector('.layout-content');
      if (contentElement) {
        const contentScrollbarWidth = contentElement.clientWidth - contentElement.scrollWidth;
        // Content 영역에 스크롤바가 있을 경우를 대비
        const finalScrollbarWidth = contentScrollbarWidth > 0 ? contentScrollbarWidth : scrollbarWidth;
        document.documentElement.style.setProperty('--content-scrollbar-width', `${finalScrollbarWidth}px`);
      }
    };

    // 초기 계산 (약간의 지연을 두어 DOM이 완전히 렌더링된 후 계산)
    const timer = setTimeout(calculateScrollbarWidth, 0);

    // 리사이즈 시 재계산
    window.addEventListener('resize', calculateScrollbarWidth);
    
    // MutationObserver로 Content 영역의 스크롤 상태 변경 감지
    const observer = new MutationObserver(calculateScrollbarWidth);
    const contentElement = document.querySelector('.layout-content');
    if (contentElement) {
      observer.observe(contentElement, {
        childList: true,
        subtree: true,
        attributes: true,
      });
    }
    
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', calculateScrollbarWidth);
      observer.disconnect();
    };
  }, []);

  return (
    <Layout>
      <Sider collapsed={isSidebarCollapsed}>
        <DefaultSideMenu
          collapsed={isSidebarCollapsed}
          onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        />
      </Sider>
      <Header className="with-sidebar">
        <DefaultHeader />
      </Header>
      <Content className="with-sidebar">
        {children}
      </Content>
    </Layout>
  );
};

export default DefaultLayout;

