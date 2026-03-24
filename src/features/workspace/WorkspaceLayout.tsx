import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Task } from '../../api/tasks';
import { fetchTasks } from '../../api/tasks';
import { TaskStatus } from '../../api/types';
import {
  acceptInvitation,
  createWorkspace,
  fetchMyInvitations,
  fetchRejectedInvitations,
  fetchWorkspaceMembers,
  fetchWorkspaces,
  inviteMember,
  rejectInvitation,
  type RejectionNotification,
  type WorkspaceInvitation
} from '../../api/workspaces';
import { useWebSocket } from '../../hooks/useWebSocket';
import { useAppState } from '../../state/store';
import { broadcastLogout, broadcastWorkspaceSwitch } from '../../state/TabSyncProvider';
import { clearTokens } from '../../utils/tokenManager';
import { NotificationCenter } from '../notifications/NotificationCenter';
import { TaskBoard } from '../tasks/TaskBoard';

export const WorkspaceLayout: React.FC = () => {
  const { state, dispatch } = useAppState();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creatingWorkspaceName, setCreatingWorkspaceName] = useState('');
  const [creatingWorkspace, setCreatingWorkspace] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [createWorkspaceError, setCreateWorkspaceError] = useState<string | null>(null);
  const [invitationsOpen, setInvitationsOpen] = useState(false);
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [rejections, setRejections] = useState<RejectionNotification[]>([]);
  const [invitationsLoading, setInvitationsLoading] = useState(false);
  const [inboxLastReadAt, setInboxLastReadAt] = useState<string | null>(() => {
    try {
      return localStorage.getItem('inbox_last_read_at');
    } catch {
      return null;
    }
  });
  const currentWorkspaceId = state.currentWorkspaceId;

  useWebSocket(currentWorkspaceId);

  const unreadCount = useMemo(() => {
    const readAt = inboxLastReadAt ? new Date(inboxLastReadAt).getTime() : 0;
    const invCount = invitations.filter((i) => !readAt || new Date(i.createdAt).getTime() > readAt).length;
    const rejCount = rejections.filter((r) => !readAt || new Date(r.rejectedAt).getTime() > readAt).length;
    return invCount + rejCount;
  }, [invitations, rejections, inboxLastReadAt]);

  const handleMarkInboxAsRead = useCallback(() => {
    const now = new Date().toISOString();
    setInboxLastReadAt(now);
    try {
      localStorage.setItem('inbox_last_read_at', now);
    } catch {
      /* ignore */
    }
  }, []);

  const handleCloseInbox = useCallback(() => {
    setInvitationsOpen(false);
    handleMarkInboxAsRead();
  }, [handleMarkInboxAsRead]);

  const loadInvitations = useCallback(async () => {
    try {
      const list = await fetchMyInvitations();
      setInvitations(list);
    } catch {
      setInvitations([]);
    } finally {
      setInvitationsLoading(false);
    }
  }, []);

  const loadRejections = useCallback(async () => {
    try {
      const list = await fetchRejectedInvitations();
      setRejections(list);
    } catch {
      setRejections([]);
    }
  }, []);

  useEffect(() => {
    if (invitationsOpen) {
      setInvitationsLoading(true);
      loadInvitations();
      loadRejections();
    }
  }, [invitationsOpen, loadInvitations, loadRejections]);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  useEffect(() => {
    loadRejections();
  }, [loadRejections]);

  useEffect(() => {
    const handler = () => loadInvitations();
    window.addEventListener('invitation:new', handler);
    return () => window.removeEventListener('invitation:new', handler);
  }, [loadInvitations]);

  useEffect(() => {
    const handler = (e: CustomEvent<{ invitationId: string; workspace: { id: string; name: string } | null; inviteeEmail: string; rejectedAt?: string }>) => {
      const d = e.detail;
      setRejections((prev) => [
        { id: d.invitationId, workspace: d.workspace, inviteeEmail: d.inviteeEmail, rejectedAt: d.rejectedAt ?? new Date().toISOString() },
        ...prev,
      ]);
    };
    window.addEventListener('invitation:rejected', handler as EventListener);
    return () => window.removeEventListener('invitation:rejected', handler as EventListener);
  }, []);

  useEffect(() => {
    const load = async () => {
      try {
        const ws = await fetchWorkspaces();
        dispatch({ type: 'WORKSPACES_SET', payload: ws });
        if (!state.currentWorkspaceId && ws.length > 0) {
          dispatch({ type: 'WORKSPACE_SET_CURRENT', payload: ws[0].id });
          broadcastWorkspaceSwitch(ws[0].id);
        }
      } catch (err: any) {
        setError(err?.response?.data?.message ?? 'Không tải được danh sách workspace');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [dispatch, state.currentWorkspaceId]);

  useEffect(() => {
    const loadTasks = async () => {
      if (!currentWorkspaceId) return;
      try {
        const tasks = await fetchTasks(currentWorkspaceId);
        dispatch({
          type: 'TASKS_SET_FOR_WORKSPACE',
          payload: { workspaceId: currentWorkspaceId, tasks }
        });
      } catch (err) {
        console.error('Failed to load tasks', err);
      }
    };
    loadTasks();
  }, [currentWorkspaceId, dispatch]);

  useEffect(() => {
    const loadMembers = async () => {
      if (!currentWorkspaceId) return;
      try {
        const members = await fetchWorkspaceMembers(currentWorkspaceId);
        dispatch({
          type: 'WORKSPACE_MEMBERS_SET',
          payload: { workspaceId: currentWorkspaceId, members }
        });
      } catch (err) {
        console.error('Failed to load members', err);
      }
    };
    loadMembers();
  }, [currentWorkspaceId, dispatch]);

  const currentWorkspace = useMemo(
    () => state.workspaces.find((w) => w.id === currentWorkspaceId) ?? null,
    [state.workspaces, currentWorkspaceId]
  );

  const deadlineAlertCount = useMemo(() => {
    if (!state.user || !currentWorkspaceId) return 0;
    const tasks = Object.values(state.tasksByWorkspaceId[currentWorkspaceId] ?? {}) as Task[];
    const now = Date.now();
    const soon = now + 24 * 60 * 60 * 1000;
    return tasks.filter((t) => {
      if (!t.deadline || t.status === TaskStatus.DONE) return false;
      const d = new Date(t.deadline).getTime();
      const tagged = (t.taggedUsers ?? []).map((x) => x.toLowerCase());
      return d >= now && d <= soon && tagged.includes(state.user!.email.toLowerCase());
    }).length;
  }, [state.tasksByWorkspaceId, currentWorkspaceId, state.user]);

  const connection = state.connection;

  const handleWorkspaceChange = (id: string) => {
    dispatch({ type: 'WORKSPACE_SET_CURRENT', payload: id });
    broadcastWorkspaceSwitch(id);
  };

  const handleCreateWorkspace = async () => {
    if (!creatingWorkspaceName.trim()) {
      setCreateWorkspaceError('Hãy đặt tên trước khi tạo workspace');
      return;
    }
    if (creatingWorkspaceName.trim().length < 3) {
      setCreateWorkspaceError('Tên workspace tối thiểu 3 ký tự');
      return;
    }
    setCreatingWorkspace(true);
    setCreateWorkspaceError(null);
    try {
      const created = await createWorkspace(creatingWorkspaceName.trim());
      const next = [...state.workspaces, created];
      dispatch({ type: 'WORKSPACES_SET', payload: next });
      dispatch({ type: 'WORKSPACE_SET_CURRENT', payload: created.id });
      broadcastWorkspaceSwitch(created.id);
      setCreatingWorkspaceName('');
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      const text = Array.isArray(msg) ? msg.join(', ') : msg ?? 'Không tạo được workspace';
      setCreateWorkspaceError(text);
    } finally {
      setCreatingWorkspace(false);
    }
  };

  const handleLogout = () => {
    clearTokens();
    dispatch({ type: 'AUTH_SET_USER', payload: null });
    broadcastLogout();
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWorkspaceId) return;
    setInviteError(null);
    try {
      await inviteMember(currentWorkspaceId, { email: inviteEmail, role: inviteRole });
      dispatch({ type: 'WORKSPACE_MEMBER_COUNT_INC', payload: currentWorkspaceId });
      const members = await fetchWorkspaceMembers(currentWorkspaceId);
      dispatch({ type: 'WORKSPACE_MEMBERS_SET', payload: { workspaceId: currentWorkspaceId, members } });
      setInviteOpen(false);
      setInviteEmail('');
      setInviteRole('member');
    } catch (err: any) {
      setInviteError(err?.response?.data?.message ?? 'Mời thành viên thất bại');
    }
  };

  const handleAcceptInvitation = async (inv: WorkspaceInvitation) => {
    try {
      await acceptInvitation(inv.id);
      setInvitations((prev) => prev.filter((x) => x.id !== inv.id));
      const ws = await fetchWorkspaces();
      dispatch({ type: 'WORKSPACES_SET', payload: ws });
      broadcastWorkspaceSwitch(inv.workspace.id);
    } catch (err: any) {
      console.error('Accept invitation failed', err);
    }
  };

  const handleRejectInvitation = async (inv: WorkspaceInvitation) => {
    try {
      await rejectInvitation(inv.id);
      setInvitations((prev) => prev.filter((x) => x.id !== inv.id));
    } catch (err: any) {
      console.error('Reject invitation failed', err);
    }
  };

  if (loading) {
    return (
      <div className="app-shell">
        <div className="app-surface" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="glass" style={{ padding: 20, minWidth: 260, textAlign: 'center' }}>
            <div className="status-dot connecting" style={{ margin: '0 auto 8px' }} />
            <div style={{ fontSize: 14 }}>Đang tải workspace của bạn...</div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="app-shell">
        <div className="app-surface" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="glass" style={{ padding: 24, minWidth: 280, textAlign: 'center' }}>
            <div style={{ fontSize: 14, color: '#fecaca', marginBottom: 12 }}>{error}</div>
            <button type="button" className="btn-primary" onClick={handleLogout}>
              Đăng nhập lại
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="app-surface">
        <header
          style={{
            padding: '14px 18px 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(148, 163, 184, 0.4)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 26,
                height: 26,
                borderRadius: 999,
                background:
                  'conic-gradient(from 180deg at 50% 50%, #38bdf8, #a855f7, #f97316, #22c55e, #38bdf8)',
                padding: 2
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: 999,
                  background: '#020617'
                }}
              />
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>Realtime Task v2</div>
              <div style={{ fontSize: 11, color: '#9ca3af' }}>Workspace realtime trên NestJS</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <NotificationCenter />
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setInvitationsOpen(true)}
              style={{
                position: 'relative',
                padding: '6px 10px',
                fontSize: 18
              }}
              title="Lời mời tham gia workspace"
            >
              📬
              {unreadCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: 2,
                    right: 2,
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    background: '#ef4444',
                    color: '#fff',
                    fontSize: 12,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => /* no-op */ null}
              style={{
                position: 'relative',
                padding: '6px 10px',
                fontSize: 18
              }}
              title="Cảnh báo deadline"
            >
              ⏰
              {deadlineAlertCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: 2,
                    right: 2,
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    background: '#f59e0b',
                    color: '#000',
                    fontSize: 12,
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {deadlineAlertCount}
                </span>
              )}
            </button>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 11,
                color: '#9ca3af'
              }}
            >
              <div className={`status-dot ${connection.status}`} />
              <span>
                {connection.status === 'connected'
                  ? 'Live'
                  : connection.status === 'connecting'
                  ? 'Đang kết nối...'
                  : 'Mất kết nối'}
              </span>
            </div>
            {state.user && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '4px 8px 4px 12px',
                  borderRadius: 999,
                  border: '1px solid rgba(148, 163, 184, 0.4)',
                  background: 'rgba(15, 23, 42, 0.8)'
                }}
              >
                <span style={{ fontSize: 12, color: '#e5e7eb' }}>{state.user.email}</span>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={handleLogout}
                  style={{ padding: '4px 10px', fontSize: 11 }}
                >
                  Đăng xuất
                </button>
              </div>
            )}
            {currentWorkspace && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setInviteOpen(true)}
              >
                Mời thành viên
              </button>
            )}
          </div>
        </header>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '220px minmax(0, 1fr)',
            gap: 14,
            padding: '14px 16px 16px',
            height: 'calc(100% - 52px)'
          }}
        >
          <aside className="glass" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 4 }}>Workspaces</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="input"
                  placeholder="Tên workspace mới (tối thiểu 3 ký tự)"
                  value={creatingWorkspaceName}
                  onChange={(e) => {
                    setCreatingWorkspaceName(e.target.value);
                    setCreateWorkspaceError(null);
                  }}
                  style={{ fontSize: 11 }}
                />
                <button
                  type="button"
                  className="btn-primary"
                  style={{ paddingInline: 10, fontSize: 11, whiteSpace: 'nowrap' }}
                  onClick={handleCreateWorkspace}
                  disabled={creatingWorkspace}
                >
                  {creatingWorkspace ? 'Đang tạo' : 'Tạo'}
                </button>
              </div>
              {createWorkspaceError && (
                <div
                  style={{
                    fontSize: 11,
                    color: '#fecaca',
                    padding: '4px 8px',
                    borderRadius: 8,
                    background: 'rgba(127, 29, 29, 0.5)',
                    border: '1px solid rgba(248, 113, 113, 0.5)'
                  }}
                >
                  {createWorkspaceError}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {state.workspaces.map((w) => {
                const active = w.id === currentWorkspaceId;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => handleWorkspaceChange(w.id)}
                    style={{
                      borderRadius: 999,
                      border: '1px solid rgba(148, 163, 184, 0.4)',
                      background: active
                        ? 'linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(56, 189, 248, 0.06))'
                        : 'rgba(15, 23, 42, 0.8)',
                      padding: '6px 10px',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontSize: 12,
                      color: active ? '#e5e7eb' : '#9ca3af',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, minWidth: 0 }}>
                      {w.name}
                    </span>
                    <span
                      style={{
                        flexShrink: 0,
                        fontSize: 10,
                        color: active ? '#94a3b8' : '#64748b',
                        background: active ? 'rgba(148, 163, 184, 0.2)' : 'rgba(100, 116, 139, 0.2)',
                        padding: '2px 6px',
                        borderRadius: 999
                      }}
                      title={`${w.memberCount ?? 0} thành viên`}
                    >
                      {w.memberCount ?? 0}
                    </span>
                    {active && (
                      <span
                        style={{
                          flexShrink: 0,
                          borderRadius: 999,
                          padding: '2px 6px',
                          fontSize: 10,
                          background: 'rgba(56, 189, 248, 0.16)',
                          color: '#bae6fd'
                        }}
                      >
                        Active
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          <main
            style={{
              borderRadius: 22,
              border: '1px solid rgba(148, 163, 184, 0.4)',
              background:
                'radial-gradient(circle at 0% 0%, rgba(56, 189, 248, 0.16), transparent 60%), rgba(15, 23, 42, 0.95)',
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
              <div>
                <div style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.12em', color: '#9ca3af' }}>
                  Workspace hiện tại
                </div>
                <div style={{ fontSize: 16, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                  {currentWorkspace ? currentWorkspace.name : 'Chưa chọn workspace'}
                  {currentWorkspace && (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 500,
                        color: '#94a3b8',
                        background: 'rgba(148, 163, 184, 0.15)',
                        padding: '2px 8px',
                        borderRadius: 999
                      }}
                    >
                      {currentWorkspace.memberCount ?? 0} thành viên
                    </span>
                  )}
                </div>
              </div>
              {currentWorkspaceId && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    alignItems: 'flex-end'
                  }}
                >
                  <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    Thành viên
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      alignItems: 'center',
                      maxWidth: 400,
                      justifyContent: 'flex-end'
                    }}
                  >
                  {(state.workspaceMembersByWorkspaceId[currentWorkspaceId] ?? []).map((m) => {
                    const isOnline = (state.onlineUserIdsByWorkspaceId[currentWorkspaceId] ?? new Set()).has(m.userId);
                    return (
                      <div
                        key={m.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '4px 10px',
                          borderRadius: 999,
                          border: '1px solid rgba(148, 163, 184, 0.3)',
                          background: isOnline
                            ? 'rgba(34, 197, 94, 0.12)'
                            : 'rgba(15, 23, 42, 0.6)',
                          fontSize: 12
                        }}
                        title={isOnline ? 'Đang online' : 'Offline'}
                      >
                        <div
                          className={`status-dot ${isOnline ? 'connected' : 'disconnected'}`}
                          style={{ width: 8, height: 8, flexShrink: 0 }}
                        />
                        <span style={{ color: '#e5e7eb', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 140 }}>
                          {m.email}
                        </span>
                        <span style={{ fontSize: 10, color: '#64748b' }}>({m.role})</span>
                      </div>
                    );
                  })}
                  </div>
                </div>
              )}
            </div>

            <TaskBoard />
          </main>
        </div>

        {inviteOpen && currentWorkspace && (
          <div className="modal-backdrop">
            <div className="modal-panel fade-in-up">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 10
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 12,
                      textTransform: 'uppercase',
                      letterSpacing: '0.12em',
                      color: '#9ca3af'
                    }}
                  >
                    Mời thành viên
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{currentWorkspace.name}</div>
                </div>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setInviteOpen(false)}
                >
                  Đóng
                </button>
              </div>

              <form
                onSubmit={handleInviteSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 12, color: '#9ca3af' }}>Email thành viên</label>
                  <input
                    className="input"
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="member@company.com"
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 12, color: '#9ca3af' }}>Vai trò</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    style={{
                      borderRadius: 999,
                      border: '1px solid rgba(148, 163, 184, 0.55)',
                      background:
                        'radial-gradient(circle at 0% 0%, rgba(56, 189, 248, 0.09), transparent 50%), rgba(15, 23, 42, 0.9)',
                      padding: '8px 12px',
                      fontSize: 13,
                      color: '#e5e7eb',
                      outline: 'none'
                    }}
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                {inviteError && (
                  <div
                    style={{
                      marginTop: 4,
                      fontSize: 12,
                      padding: '6px 8px',
                      borderRadius: 12,
                      border: '1px solid rgba(248, 113, 113, 0.6)',
                      background: 'rgba(127, 29, 29, 0.7)',
                      color: '#fee2e2'
                    }}
                  >
                    {inviteError}
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    gap: 8,
                    marginTop: 10
                  }}
                >
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setInviteOpen(false)}
                  >
                    Hủy
                  </button>
                  <button type="submit" className="btn-primary">
                    Gửi lời mời
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {invitationsOpen && (
          <div className="modal-backdrop" onClick={handleCloseInbox}>
            <div className="modal-panel fade-in-up" onClick={(e) => e.stopPropagation()}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 12
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 12,
                      textTransform: 'uppercase',
                      letterSpacing: '0.12em',
                      color: '#9ca3af'
                    }}
                  >
                    Hộp thư thông báo
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>
                    {invitations.length} lời mời · {rejections.length} từ chối
                    {unreadCount > 0 && (
                      <span style={{ fontSize: 12, color: '#ef4444', marginLeft: 6 }}>
                        ({unreadCount} chưa đọc)
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ fontSize: 12, padding: '6px 10px' }}
                      onClick={handleMarkInboxAsRead}
                    >
                      Đánh dấu đã đọc
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={handleCloseInbox}
                  >
                    Đóng
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 400, overflowY: 'auto' }}>
                {invitationsLoading ? (
                  <div style={{ padding: 20, textAlign: 'center', color: '#9ca3af' }}>
                    Đang tải...
                  </div>
                ) : (
                  <>
                    {invitations.length > 0 && (
                      <div>
                        <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                          Lời mời tham gia
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {invitations.map((inv) => (
                            <div
                              key={inv.id}
                              style={{
                                padding: 12,
                                borderRadius: 12,
                                border: '1px solid rgba(148, 163, 184, 0.3)',
                                background: 'rgba(15, 23, 42, 0.6)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 6
                              }}
                            >
                              <div style={{ fontSize: 14, fontWeight: 600 }}>{inv.workspace.name}</div>
                              <div style={{ fontSize: 12, color: '#9ca3af' }}>
                                {inv.inviter.email} mời bạn tham gia với vai trò {inv.role}
                              </div>
                              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                                <button
                                  type="button"
                                  className="btn-primary"
                                  style={{ padding: '6px 12px', fontSize: 12 }}
                                  onClick={() => handleAcceptInvitation(inv)}
                                >
                                  Đồng ý
                                </button>
                                <button
                                  type="button"
                                  className="btn-ghost"
                                  style={{ padding: '6px 12px', fontSize: 12 }}
                                  onClick={() => handleRejectInvitation(inv)}
                                >
                                  Từ chối
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {rejections.length > 0 && (
                      <div>
                        <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                          Đã từ chối lời mời của bạn
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {rejections.map((r) => (
                            <div
                              key={r.id}
                              style={{
                                padding: 12,
                                borderRadius: 12,
                                border: '1px solid rgba(248, 113, 113, 0.3)',
                                background: 'rgba(127, 29, 29, 0.2)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 4
                              }}
                            >
                              <div style={{ fontSize: 13, fontWeight: 600, color: '#fecaca' }}>
                                {r.workspace?.name ?? 'Workspace'} – {r.inviteeEmail} đã từ chối tham gia
                              </div>
                              <div style={{ fontSize: 11, color: '#94a3b8' }}>
                                {new Date(r.rejectedAt).toLocaleString('vi-VN')}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {invitations.length === 0 && rejections.length === 0 && (
                      <div style={{ padding: 20, textAlign: 'center', color: '#9ca3af', fontSize: 13 }}>
                        Không có thông báo nào
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

