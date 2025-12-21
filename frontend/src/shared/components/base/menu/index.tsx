// https://ant.design/components/menu

import AntdMenu from 'antd/es/menu';
import type { MenuProps as AntdMenuProps } from 'antd';
import styled from 'styled-components';

export type MenuItemType = Required<AntdMenuProps>['items'][number];

interface MenuProps extends AntdMenuProps {}

const Menu = ({ ...props }: MenuProps) => {
  return <StyledAntdMenu {...props} />;
};

const StyledAntdMenu = styled(AntdMenu)<MenuProps>`
  background: transparent !important;
  border-right: none !important;
  padding: 0 10px;
  margin: 0 !important;
  box-sizing: border-box;
  width: 100% !important;

  .ant-menu-title-content,
  .ant-menu-submenu-title,
  .ant-menu-item {
    color: rgba(255, 255, 255, 1) !important ;
    margin: 0;
  }

  .ant-menu-submenu-title {
    opacity: 0.7;
  }

  .ant-menu-submenu-arrow {
    right: 12px;
  }

  &.ant-menu-root {
    & > .ant-menu-submenu {
      margin-bottom: 4px;
      & > .ant-menu-submenu-title {
        width: 100%;
        height: 48px;
        border-radius: 8px;
        padding: 0 12px !important;
        font-size: 15px;
        font-weight: 600;
        & > .ant-menu-title-content {
          margin-left: 12px;
        }
      }
      &.ant-menu-submenu-selected {
        & > .ant-menu-submenu-title {
          background: var(--ant-color-primary) !important;
          opacity: 1 !important;
        }
      }
  
      /* 4depth 로 구성된 경우 */
      &.menu-child-3, &.menu-child-4 {
        .ant-menu-title-content {
          /* opacity: 0.7; */
        }

        /* 선택된 depth1 메뉴의 글자 색상 변경 */
        &.menu-depth-1 {
          &.ant-menu-submenu-selected {
            .menu-depth-2 {
              & > .ant-menu-submenu-title {
                opacity: 1 !important;
                & > .ant-menu-title-content {
                  opacity: 1 !important;
                }
              }
            }
          }

          & > .ant-menu-sub {
            margin-top: 4px;

            /* 2뎁스 메뉴 아이템 (자식이 없는 경우) */
            & > .ant-menu-item.menu-depth-2 {
              width: 100%;
              padding-left: 18px !important;

              & > .ant-menu-title-content {
                opacity: 0.7;
              }

              &:before {
                content: '';
                display: inline-block;
                width: 5px;
                height: 5px;
                margin: 3.5px;
                border-radius: 50%;
                background: rgba(255, 255, 255, 0.3);
                margin-right: 12px;
                vertical-align: middle;
              }

              &:hover {
                text-decoration: underline;
                color: rgba(255, 255, 255, 1);
                background-color: transparent;

                .ant-menu-title-content {
                  opacity: 1;
                  font-weight: 500;
                }
              }

              &.ant-menu-item-selected {
                background-color: transparent !important;
                font-weight: 600;

                &:before {
                  content: '';
                  display: inline-block;
                  width: 5px;
                  height: 5px;
                  border-radius: 50%;
                  background: rgba(255, 255, 255, 1);
                  margin-right: 12px;
                  vertical-align: middle;
                }

                .ant-menu-title-content {
                  opacity: 1;
                  font-weight: 600;
                }
              }
            }
          }
        }

        .menu-depth-2 {
          & > .ant-menu-submenu-title {
            padding-left: 18px !important;
            padding-right: 0 !important;
            margin-bottom: 6px !important;
            height: 38px;
            width: 100%;
  
            & > .ant-menu-submenu-arrow {
              display: none !important;
              width: 0;
            }
  
            &:hover {
              background: transparent;
            }
            & > .ant-menu-title-content {
              height: 100%;
              padding-left: 10px;
              margin: 0 0 0 8px;
              display: flex;
              align-items: center;  
              
              &:hover {
                border-radius: 8px;
                background: #ffffff12;
              }
            }
  
            & > .ant-menu-item-icon {
              justify-content: center;
              font-size: 12px !important;
            }
          }
  
          &.ant-menu-submenu-selected {
            & > .ant-menu-submenu-title {
              opacity: 1 !important;

              .ant-menu-item-icon {
                opacity: 1;
              }
              .ant-menu-title-content {
                border-radius: 8px;
                border: 1px solid #ffffff80;
                background: #ffffff1a;
              }
            }
          }
  
          & > .ant-menu-sub {
            margin-top: 6px;
            margin-left: 24px;
            border-left: 1px solid #ffffff80;

            & > .ant-menu-item {
              height: 36px;
              & > .ant-menu-title-content {
                height: 100%;
                display: flex;
                align-items: center;
                opacity: 0.7;
              }
              &.ant-menu-item-selected {
                & > .ant-menu-title-content {
                  opacity: 1;
                }
              }
            }
          }
        }

        .menu-depth-3 {
          padding-left: 18px !important;
  
          & > .ant-menu-submenu-title {
            height: 36px;
            &:hover {
              background: transparent;
            }
            .ant-menu-item-icon {
              display: none !important;
            }
            padding-left: 0 !important;
            & > .ant-menu-title-content {
              display: flex;
              align-items: center;
              height: 100%;
              padding-left: 0 !important;
              margin-left: 0 !important;
              opacity: 0.7;
            }
          }
          & > .ant-menu-title-content,
          & > .ant-menu-submenu-title > .ant-menu-title-content {
            &:before {
              content: '';
              display: inline-block;
              width: 5px;
              height: 5px;
              margin: 3.5px;
              border-radius: 50%;
              background: rgba(255, 255, 255, 0.3);
              margin-right: 9.5px;
              vertical-align: middle;
            }
            &:hover {
              text-decoration: underline;
              color: rgba(255, 255, 255, 1);
              background-color: transparent;
  
              opacity: 1;
              font-weight: 500;
            }
          }
          &.ant-menu-item-selected {
            background-color: transparent !important;
            font-weight: 600;
  
            .ant-menu-title-content {
              &:before {
                background: rgba(255, 255, 255, 1);
              }
              opacity: 1;
              font-weight: 600;
            }
          }
        }

        .menu-depth-4 {
          padding-left: 18px !important;
          padding-right: 0 !important;
          height: 32px !important;
          align-items: center;
          opacity: 0.7;
          .ant-menu-title-content {
            display: flex;
            align-items: center;
            height: 100%;
            &:hover {
              color: rgba(255, 255, 255, 1);
            }
  
            &:before {
              content: '';
              display: inline-block;
              width: 5px;
              height: 5px;
              margin: 3.5px;
              margin-right: 5.5px;
              vertical-align: middle;
              border-bottom: 1.5px solid #ffffff;
              border-left: 1.5px solid #ffffff;
            }
          }
  
          &:hover,
          &.ant-menu-item-selected {
            background: transparent;
            text-decoration: underline;
            opacity: 1;
          }
        }
      }

      /* only 2depth 인 경우*/
      &.menu-child-2 {
        & > .ant-menu-sub {
          margin-top: 4px;
          & > .ant-menu-item {
            width: 100%;
            padding-left: 18px !important;
  
            & > .ant-menu-title-content {
              opacity: 0.7;
            }
  
            &:before {
              content: '';
              display: inline-block;
              width: 5px;
              height: 5px;
              margin: 3.5px;
              border-radius: 50%;
              background: rgba(255, 255, 255, 0.3);
              margin-right: 12px;
              vertical-align: middle;
            }
  
            &:hover {
              text-decoration: underline;
              color: rgba(255, 255, 255, 1);
              background-color: transparent;
  
              .ant-menu-title-content {
                opacity: 1;
                font-weight: 500;
              }
            }
  
            &.ant-menu-item-selected {
              background-color: transparent !important;
              font-weight: 600;
  
              &:before {
                content: '';
                display: inline-block;
                width: 5px;
                height: 5px;
                border-radius: 50%;
                background: rgba(255, 255, 255, 1);
                margin-right: 12px;
                vertical-align: middle;
              }
  
              .ant-menu-title-content {
                opacity: 1;
                font-weight: 600;
              }
            }
          }
        }
      }
    }
    /* depth menu가 없는 경우 */
    & > .ant-menu-item.menu-depth-1 {
      padding-left: 12px !important;
      height: 48px;
      width: 100%;
      margin-bottom: 4px;
      opacity: 0.7;
      font-size: 15px;
      font-weight: 600;
      &.ant-menu-item-selected {
        background: var(--ant-color-primary) !important;
        opacity: 1 !important;
      }
    }
  }

  /* 화살표 표시 규칙 */
  .ant-menu-submenu .ant-menu-submenu .ant-menu-submenu .ant-menu-submenu-title .ant-menu-submenu-arrow {
    display: none !important;
  }

  /* 아이콘 회전 효과 */
  .ant-menu-submenu .ant-menu-submenu-title .ant-menu-item-icon {
    transition: transform 0.3s ease !important;
  }

  .ant-menu-submenu .ant-menu-submenu.ant-menu-submenu-open > .ant-menu-submenu-title .ant-menu-item-icon {
    transform: rotate(90deg) !important;
  }
`;

export default Menu;

