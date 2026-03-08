import React, { useState } from 'react';
import { login, register } from '../../api/auth';
import { useAppState } from '../../state/store';
import { setTokens } from '../../utils/tokenManager';
import { broadcastUser } from '../../state/TabSyncProvider';

export const LoginPage: React.FC = () => {
  const { dispatch } = useAppState();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const fn = mode === 'login' ? login : register;
      const res = await fn({ email, password });
      setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
      dispatch({ type: 'AUTH_SET_USER', payload: res.user });
      broadcastUser(res.user);
      setSuccess(mode === 'login' ? 'Đăng nhập thành công! Đang chuyển hướng...' : 'Đăng ký thành công! Đang chuyển hướng...');
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell">
      <div className="app-surface">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 0.9fr)',
            height: '100%'
          }}
        >
          <div
            style={{
              padding: '26px 26px 22px',
              display: 'flex',
              flexDirection: 'column',
              gap: 18
            }}
          >
            <header
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 12
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 999,
                    background:
                      'conic-gradient(from 180deg at 50% 50%, #38bdf8, #a855f7, #f97316, #22c55e, #38bdf8)',
                    padding: 2,
                    boxShadow: '0 0 26px rgba(56, 189, 248, 0.65)'
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: '999px',
                      background: 'radial-gradient(circle at 0 0, #0f172a, #020617)'
                    }}
                  />
                </div>
                <div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      color: '#9ca3af'
                    }}
                  >
                    Realtime Task
                  </div>
                  <div style={{ fontSize: 13, color: '#6b7280' }}>Collaborative workspaces</div>
                </div>
              </div>
              <span className="pill-badge">v2 · Live Collaboration</span>
            </header>

            <div style={{ marginTop: 30, maxWidth: 420 }}>
              <h1
                style={{
                  fontSize: 32,
                  lineHeight: 1.1,
                  margin: 0,
                  marginBottom: 10,
                  background:
                    'linear-gradient(120deg, #e5e7eb 0%, #38bdf8 35%, #a855f7 75%, #f97316 100%)',
                  WebkitBackgroundClip: 'text',
                  color: 'transparent'
                }}
              >
                Bảng task realtime, siêu mượt.
              </h1>
              <p style={{ margin: 0, marginBottom: 22, fontSize: 14, color: '#9ca3af' }}>
                Chỉnh sửa đồng thời, xử lý mất kết nối, multi-tab và workspace độc lập — được tối ưu
                cho backend NestJS hiện tại.
              </p>
              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  fontSize: 11,
                  color: '#9ca3af'
                }}
              >
                <div className="status-dot connected" />
                <span>Realtime WebSocket</span>
                <span style={{ opacity: 0.5 }}>•</span>
                <span>Optimistic locking</span>
                <span style={{ opacity: 0.5 }}>•</span>
                <span>Multi‑workspace isolation</span>
              </div>
            </div>
          </div>

          <div
            style={{
              padding: '26px 26px 22px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <div className="glass fade-in-up" style={{ width: '100%', maxWidth: 360, padding: 18 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 16
                }}
              >
                <h2 style={{ margin: 0, fontSize: 18 }}>Chào mừng trở lại</h2>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
                >
                  {mode === 'login' ? 'Đăng ký mới' : 'Đã có tài khoản'}
                </button>
              </div>

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <label style={{ fontSize: 12, color: '#9ca3af' }}>Email</label>
                  <input
                    className="input"
                    type="email"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <label style={{ fontSize: 12, color: '#9ca3af' }}>Mật khẩu</label>
                  <input
                    className="input"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>

                {error && (
                  <div
                    style={{
                      fontSize: 12,
                      padding: '6px 10px',
                      borderRadius: 12,
                      border: '1px solid rgba(248, 113, 113, 0.6)',
                      background: 'rgba(127, 29, 29, 0.7)',
                      color: '#fee2e2'
                    }}
                  >
                    {error}
                  </div>
                )}

                {success && (
                  <div
                    style={{
                      fontSize: 12,
                      padding: '6px 10px',
                      borderRadius: 12,
                      border: '1px solid rgba(52, 211, 153, 0.6)',
                      background: 'rgba(6, 78, 59, 0.7)',
                      color: '#a7f3d0'
                    }}
                  >
                    {success}
                  </div>
                )}

                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? 'Đang xử lý...' : mode === 'login' ? 'Đăng nhập' : 'Đăng ký & vào workspace'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

