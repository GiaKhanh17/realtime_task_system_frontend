import React, { useEffect, useState } from 'react';
import { LoginPage } from './features/auth/LoginPage';
import { WorkspaceLayout } from './features/workspace/WorkspaceLayout';
import { useAppState } from './state/store';
import { getCurrentUser } from './api/auth';
import { clearTokens, getTokens } from './utils/tokenManager';

export const App: React.FC = () => {
  const { state, dispatch } = useAppState();
  const [bootstrapping, setBootstrapping] = useState(true);
  const isAuthenticated = !!state.user;

  useEffect(() => {
    const bootstrap = async () => {
      const tokens = getTokens();
      if (!tokens?.accessToken) {
        setBootstrapping(false);
        return;
      }

      if (state.user) {
        setBootstrapping(false);
        return;
      }

      try {
        const user = await getCurrentUser();
        dispatch({ type: 'AUTH_SET_USER', payload: user });
      } catch (err: any) {
        // Chỉ xóa token khi 401 (token hết hạn/sai), không xóa khi lỗi mạng (backend chưa chạy)
        if (err?.response?.status === 401) {
          clearTokens();
        }
      } finally {
        setBootstrapping(false);
      }
    };

    bootstrap();
  }, [dispatch, state.user]);

  if (bootstrapping) {
    return (
      <div className="app-shell">
        <div className="app-surface" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="glass" style={{ padding: 20, minWidth: 260, textAlign: 'center' }}>
            <div className="status-dot connecting" style={{ margin: '0 auto 8px' }} />
            <div style={{ fontSize: 14 }}>Đang kiểm tra phiên đăng nhập...</div>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return <WorkspaceLayout />;
};

