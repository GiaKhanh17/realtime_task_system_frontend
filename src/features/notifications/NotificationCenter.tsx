import React, { useEffect, useRef, useState } from 'react';
import { useWebSocketNotifications } from '../../hooks/useWebSocketNotifications';
import { useAppState } from '../../state/store';

export const NotificationCenter: React.FC = () => {
  const { state, dispatch } = useAppState();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showPersonal, setShowPersonal] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Lắng nghe notifications từ WebSocket
  useWebSocketNotifications();

  // Handle click outside to close dropdowns
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
        setShowPersonal(false);
      }
    };

    if (showNotifications || showPersonal) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [showNotifications, showPersonal]);

  const unreadCount = state.notifications.filter((n) => !n.read).length;
  const unreadPersonalCount = state.personalNotifications.filter((n) => !n.read).length;

  const handleMarkAsRead = (notificationId: string) => {
    dispatch({ type: 'NOTIFICATION_MARK_READ', payload: notificationId });
  };

  const handleClearWorkspace = (workspaceId: string) => {
    dispatch({ type: 'NOTIFICATIONS_CLEAR_WORKSPACE', payload: workspaceId });
  };

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      {/* Notification Bell Icons */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        {/* Workspace Notifications */}
        <div
          style={{
            position: 'relative',
            cursor: 'pointer',
          }}
          onClick={() => setShowNotifications(!showNotifications)}
        >
          <button
            type="button"
            className="btn-ghost"
            style={{
              position: 'relative',
              padding: '8px 12px',
              fontSize: 16,
            }}
          >
            🔔
          </button>
          {unreadCount > 0 && (
            <div
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                background: '#ef4444',
                color: 'white',
                borderRadius: '50%',
                width: 18,
                height: 18,
                fontSize: 10,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {unreadCount}
            </div>
          )}
        </div>

        {/* Personal Notifications */}
        <div
          style={{
            position: 'relative',
            cursor: 'pointer',
          }}
          onClick={() => setShowPersonal(!showPersonal)}
        >
          <button
            type="button"
            className="btn-ghost"
            style={{
              position: 'relative',
              padding: '8px 12px',
              fontSize: 16,
            }}
          >
            ⭐
          </button>
          {unreadPersonalCount > 0 && (
            <div
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                background: '#f59e0b',
                color: 'white',
                borderRadius: '50%',
                width: 18,
                height: 18,
                fontSize: 10,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {unreadPersonalCount}
            </div>
          )}
        </div>
      </div>

      {/* Workspace Notifications Dropdown */}
      {showNotifications && (
        <div
          style={{
            position: 'absolute',
            top: 45,
            right: 100,
            width: 380,
            maxHeight: 500,
            background: 'rgba(15, 23, 42, 0.95)',
            border: '1px solid rgba(148, 163, 184, 0.4)',
            borderRadius: 12,
            zIndex: 1000,
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.5)',
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              padding: 16,
              borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              position: 'sticky',
              top: 0,
              background: 'rgba(15, 23, 42, 0.95)',
              zIndex: 10,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 16 }}>Thông báo Workspace</h3>
            {state.notifications.length > 0 && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  const workspaceIds = new Set(state.notifications.map((n) => n.workspaceId));
                  workspaceIds.forEach((id) => handleClearWorkspace(id));
                }}
                style={{ fontSize: 12 }}
              >
                Xóa tất cả
              </button>
            )}
          </div>

          {state.notifications.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8' }}>
              Không có thông báo
            </div>
          ) : (
            <div>
              {state.notifications.map((notif) => (
                <div
                  key={notif.id}
                  style={{
                    padding: 12,
                    borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
                    background: notif.read ? 'transparent' : 'rgba(59, 130, 246, 0.1)',
                    cursor: 'pointer',
                    transition: 'background 0.2s',
                  }}
                  onClick={() => handleMarkAsRead(notif.id)}
                >
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <div
                      style={{
                        marginTop: 2,
                        minWidth: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: notif.read ? 'transparent' : '#60a5fa',
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: notif.read ? 400 : 600,
                          color: '#e5e7eb',
                        }}
                      >
                        {notif.type === 'task_created'
                          ? `Công việc mới "${notif.taskTitle}" đã được tạo`
                          : `Bạn được tag vào task "${notif.taskTitle}"`}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: '#94a3b8',
                          marginTop: 4,
                        }}
                      >
                        bởi {notif.createdByEmail}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: '#64748b',
                          marginTop: 4,
                        }}
                      >
                        {new Date(notif.timestamp).toLocaleString('vi-VN')}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Personal Notifications Dropdown */}
      {showPersonal && (
        <div
          style={{
            position: 'absolute',
            top: 45,
            right: 50,
            width: 380,
            maxHeight: 500,
            background: 'rgba(15, 23, 42, 0.95)',
            border: '1px solid rgba(245, 158, 11, 0.4)',
            borderRadius: 12,
            zIndex: 1000,
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.5)',
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              padding: 16,
              borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              position: 'sticky',
              top: 0,
              background: 'rgba(15, 23, 42, 0.95)',
              zIndex: 10,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 16 }}>Được Tag Trong Task</h3>
            {state.personalNotifications.length > 0 && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  state.personalNotifications.forEach((n) => handleMarkAsRead(n.id));
                }}
                style={{ fontSize: 12 }}
              >
                Đánh dấu đã đọc
              </button>
            )}
          </div>

          {state.personalNotifications.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8' }}>
              Bạn chưa được tag trong task nào
            </div>
          ) : (
            <div>
              {state.personalNotifications.map((notif) => (
                <div
                  key={notif.id}
                  style={{
                    padding: 12,
                    borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
                    background: notif.read ? 'transparent' : 'rgba(245, 158, 11, 0.1)',
                    cursor: 'pointer',
                    transition: 'background 0.2s',
                  }}
                  onClick={() => handleMarkAsRead(notif.id)}
                >
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <div
                      style={{
                        marginTop: 2,
                        minWidth: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: notif.read ? 'transparent' : '#f59e0b',
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: notif.read ? 400 : 600,
                          color: '#e5e7eb',
                        }}
                      >
                        Bạn được tag trong "{notif.taskTitle}"
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: '#94a3b8',
                          marginTop: 4,
                        }}
                      >
                        từ {notif.createdByEmail}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: '#64748b',
                          marginTop: 4,
                        }}
                      >
                        {new Date(notif.timestamp).toLocaleString('vi-VN')}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
