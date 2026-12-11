import type { ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import TokenLogin from './routes/token-login';
import './sigma-theme.css';

export interface SigmaLayoutProps {
  children?: ReactNode;
}

export function SigmaLayout({ children }: SigmaLayoutProps) {
  const location = useLocation();
  const hasLoginToken = new URLSearchParams(location.search).has('tkn_login');

  return (
    <div className="sigma-theme min-h-screen text-foreground">
      {hasLoginToken ? <TokenLogin /> : (children ?? <Outlet />)}
    </div>
  );
}

export default SigmaLayout;
