import type { ReactNode } from 'react';
import './Sider.css';

interface SiderProps {
  children: ReactNode;
  collapsed?: boolean;
  className?: string;
}

const Sider = ({ children, collapsed = false, className = '' }: SiderProps) => {
  return (
    <aside className={`layout-sider ${collapsed ? 'collapsed' : ''} ${className}`}>
      {children}
    </aside>
  );
};

export default Sider;

