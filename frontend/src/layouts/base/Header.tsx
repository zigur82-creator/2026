import type { ReactNode } from 'react';
import './Header.css';

interface HeaderProps {
  children: ReactNode;
  className?: string;
}

const Header = ({ children, className = '' }: HeaderProps) => {
  return <header className={`layout-header ${className}`}>{children}</header>;
};

export default Header;

