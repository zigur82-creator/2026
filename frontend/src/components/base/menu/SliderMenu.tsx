// https://ant.design/components/menu

import Sider from 'antd/es/layout/Sider';
import type { MenuProps as AntdMenuProps } from 'antd';
import Menu from './index';
import { MenuOutlined } from '@ant-design/icons';
import styled from 'styled-components';
import { useNavigate } from 'react-router-dom';

export type MenuItemType = Required<AntdMenuProps>['items'][number];

interface MenuProps extends AntdMenuProps {
  width?: number;
  onToggle?: () => void;
}

const SliderMenu = ({ width, onToggle, ...props }: MenuProps) => {
  const isCollapsed = width === 64;
  const navigate = useNavigate();

  return (
    <Sider
      width={width ?? 256}
      style={{flex: 1}}
      className={`slider-menu-sider ${isCollapsed ? 'slider-menu-collapsed' : ''}`}
      trigger={null} // 기본 토글 버튼 숨김
    >
      {/* 슬라이더 메뉴 헤더 영역 - 항상 표시 */}
      <StyledMenuHeader>
        <StyledToggleButton onClick={onToggle} $isCollapsed={isCollapsed}>
          <MenuOutlined />
        </StyledToggleButton>
        {!isCollapsed && (
          <img 
            src="/icons/autoselling-logo.svg" 
            alt="AutoSelling" 
            style={{ cursor: 'pointer', width: '120px', height: '20px' }} 
            onClick={() => navigate('/')} 
          />
        )}
      </StyledMenuHeader>

      {/* 메뉴 리스트 */}
      <Menu mode="inline" className="slider-menu-menu" {...props} />
    </Sider>
  );
};

const StyledMenuHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-start;
  padding: 16px;
  background-color: var(--ant-color-bg-layout, #2D3040);

  span {
    color: #fff;
    font-size: 16px;
    font-weight: 600;
  }
`;

const StyledToggleButton = styled.button<{ $isCollapsed: boolean }>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  background: transparent;
  margin-right: ${({ $isCollapsed }) => ($isCollapsed ? '0' : '10px')};
  border: 0;
  color: #fff;
  cursor: pointer;
  transition: all 0.2s;
`;

export default SliderMenu;

