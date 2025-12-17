import type { ReactNode } from 'react';
import './Content.css';

interface ContentProps {
  children: ReactNode;
  className?: string;
}

const Content = ({ children, className = '' }: ContentProps) => {
  return <main className={`layout-content ${className}`}>{children}</main>;
};

export default Content;

