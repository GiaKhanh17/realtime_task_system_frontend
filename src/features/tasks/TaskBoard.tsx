import React, { useMemo, useState } from 'react';
import type { Task } from '../../api/tasks';
import { createTask, deleteTask, updateTask } from '../../api/tasks';
import { TaskStatus } from '../../api/types';
import { useAppState } from '../../state/store';
import { getSocket } from '../../websocket/socketClient';

function formatRelativeTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);
  if (diffSec < 60) return 'vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  if (diffHr < 24) return `${diffHr} giờ trước`;
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

const statusColumns: { key: TaskStatus; label: string }[] = [
  { key: TaskStatus.TODO, label: 'Todo' },
  { key: TaskStatus.IN_PROGRESS, label: 'In progress' },
  { key: TaskStatus.DONE, label: 'Done' }
];

type EditingTask = {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  version: number;
  deadline?: string;
  taggedUsers?: string;
};

export const TaskBoard: React.FC = () => {
  const { state, dispatch } = useAppState();
  const workspaceId = state.currentWorkspaceId;
  const [creatingStatus, setCreatingStatus] = useState<TaskStatus | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDescription, setNewTaskDescription] = useState('');
  const [newTaskDeadline, setNewTaskDeadline] = useState('');
  const [newTaskTaggedUsers, setNewTaskTaggedUsers] = useState<string[]>([]);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditingTask | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [tagError, setTagError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'ALL'>('ALL');
  const [showQuickStats, setShowQuickStats] = useState(false);

  const tasks = useMemo<Task[]>(() => {
    if (!workspaceId) return [];
    const map = state.tasksByWorkspaceId[workspaceId] ?? {};
    return Object.values(map).sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));
  }, [state.tasksByWorkspaceId, workspaceId]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const term = searchText.trim().toLowerCase();
      const matchesText =
        !term ||
        task.title.toLowerCase().includes(term) ||
        (task.description ?? '').toLowerCase().includes(term) ||
        task.status.toLowerCase().includes(term);
      const matchesStatus = statusFilter === 'ALL' || task.status === statusFilter;
      return matchesText && matchesStatus;
    });
  }, [tasks, searchText, statusFilter]);

  const byStatus = useMemo(
    () =>
      statusColumns.reduce<Record<TaskStatus, Task[]>>((acc, col) => {
        acc[col.key] = filteredTasks.filter((t) => t.status === col.key);
        return acc;
      }, {
        [TaskStatus.TODO]: [],
        [TaskStatus.IN_PROGRESS]: [],
        [TaskStatus.DONE]: []
      }),
    [filteredTasks]
  );

  const quickStats = useMemo(() => {
    const total = filteredTasks.length;
    const completed = filteredTasks.filter((t) => t.status === TaskStatus.DONE).length;
    const overdue = filteredTasks.filter((t) => {
      if (!t.deadline) return false;
      const deadline = new Date(t.deadline).getTime();
      return deadline < Date.now() && t.status !== TaskStatus.DONE;
    }).length;
    return { total, completed, overdue };
  }, [filteredTasks]);

  const currentUserRole = useMemo(() => {
    if (!workspaceId || !state.user) return null;
    const members = state.workspaceMembersByWorkspaceId[workspaceId] ?? [];
    const member = members.find((m) => m.userId === state.user!.id);
    return member?.role ?? null;
  }, [workspaceId, state.user, state.workspaceMembersByWorkspaceId]);

  const deadlineAlerts = useMemo(() => {
    try {
      if (!state.user) return [];
      return filteredTasks.filter((t) => {
        if (!t.deadline || t.status === TaskStatus.DONE) return false;
        if (!t.taggedUsers?.includes(state.user!.email)) return false;
        const now = Date.now();
        const deadline = new Date(t.deadline).getTime();
        const diffMs = deadline - now;
        return diffMs > 0 && diffMs < 24 * 60 * 60 * 1000; // Trong 24 giờ tới
      });
    } catch (err) {
      console.error('Error calculating deadlineAlerts:', err);
      return [];
    }
  }, [filteredTasks, state.user]);

  const handleTagUserChange = (memberEmail: string, checked: boolean) => {
    if (checked) {
      setNewTaskTaggedUsers((prev) => [...prev, memberEmail]);
    } else {
      setNewTaskTaggedUsers((prev) => prev.filter((u) => u !== memberEmail));
    }
  };

  const handleEditTagUserChange = (memberEmail: string, checked: boolean) => {
    if (!editing || !state.user) return;

    // Nếu user đang bỏ chính mình ra khỏi tag và không phải admin
    if (!checked && memberEmail === state.user.email && currentUserRole !== 'admin') {
      setTagError('Bạn không thể tự bỏ mình ra khỏi tag. Chỉ admin mới có thể thay đổi tag này.');
      return;
    }

    // Reset error nếu hợp lệ
    setTagError(null);

    const current = (editing.taggedUsers ?? '').split(', ').filter(Boolean);
    const next = checked
      ? [...current, memberEmail]
      : current.filter((u) => u !== memberEmail);
    setEditing({ ...editing, taggedUsers: next.join(', ') });
  };

  const handleCreate = (status: TaskStatus) => {
    setCreatingStatus(status);
    setNewTaskTitle('');
    setNewTaskDescription('');
    setNewTaskDeadline('');
    setNewTaskTaggedUsers([]);
  };

  const handleCreateConfirm = async () => {
    if (!workspaceId || !creatingStatus) return;

    if (!newTaskTitle.trim() || !newTaskDeadline) {
      setCreateError('Vui lòng điền đầy đủ tiêu đề và ngày deadline.');
      return;
    }

    setCreateError(null);

    const payload = {
      workspaceId,
      title: newTaskTitle.trim(),
      description: newTaskDescription.trim(),
      status: creatingStatus,
      deadline: new Date(newTaskDeadline).toISOString(),
      taggedUsers: newTaskTaggedUsers,
    };

    try {
      const socket = getSocket();
      if (socket) {
        socket.emit('create_task', payload);
      } else {
        const task = await createTask(payload);
        dispatch({ type: 'TASK_UPSERT', payload: { workspaceId, task } });
      }
    } catch (err) {
      console.error('Failed to create task', err);
    } finally {
      setCreatingStatus(null);
      setNewTaskTitle('');
      setNewTaskDescription('');
      setNewTaskDeadline('');
      setNewTaskTaggedUsers([]);
      setCreateError(null);
    }
  };

  const cancelCreate = () => {
    setCreatingStatus(null);
    setNewTaskTitle('');
    setNewTaskDescription('');
    setNewTaskDeadline('');
    setNewTaskTaggedUsers([]);
    setCreateError(null);
    setTagError(null);
  };

  const handleOpenEdit = (task: Task) => {
    setEditing({
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status,
      version: task.version,
      deadline: task.deadline ? task.deadline.slice(0, 10) : undefined,
      taggedUsers: (task.taggedUsers ?? []).join(', ')
    });
    setConflictMessage(null);
  };

  const handleSaveEdit = async () => {
    if (!editing || !workspaceId) return;
    const { id, title, description, status, version, deadline, taggedUsers } = editing;
    try {
      const socket = getSocket();
      const payload = {
        id,
        workspaceId,
        title,
        description,
        status,
        version,
        deadline: deadline ? new Date(deadline).toISOString() : undefined,
        taggedUsers: taggedUsers
          ? taggedUsers
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean)
          : []
      };
      if (socket) {
        socket.emit('update_task', payload);
      } else {
        const updated = await updateTask(id, workspaceId, payload);
        dispatch({ type: 'TASK_UPSERT', payload: { workspaceId, task: updated } });
      }
      setEditing(null);
      setConflictMessage(null);
      setTagError(null);
    } catch (err: any) {
      const msg = err?.response?.data?.message ?? String(err);
      if (msg.includes('Task đã được cập nhật')) {
        setConflictMessage(
          'Task đã được cập nhật bởi người khác. Dữ liệu mới sẽ được đồng bộ, vui lòng mở lại form để chỉnh sửa.'
        );
      } else {
        setConflictMessage('Lưu thay đổi thất bại.');
      }
    }
  };

  const handleDelete = async () => {
    if (!editing || !workspaceId) return;
    if (!window.confirm('Bạn chắc chắn muốn xóa task này?')) return;
    const { id } = editing;

    try {
      const socket = getSocket();
      if (socket) {
        socket.emit('delete_task', { id, workspaceId });
      } else {
        await deleteTask(id, workspaceId);
        dispatch({ type: 'TASK_DELETE', payload: { workspaceId, taskId: id } });
      }
      setEditing(null);
      setTagError(null);
    } catch (err) {
      console.error('Failed to delete task', err);
    }
  };

  if (!workspaceId) {
    return (
      <div
        style={{
          padding: 16,
          fontSize: 14,
          color: '#9ca3af'
        }}
      >
        Chọn một workspace để bắt đầu.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%' }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Tìm kiếm theo tiêu đề, mô tả hoặc trạng thái"
          className="input"
          style={{ minWidth: 240 }}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as TaskStatus | 'ALL')}
          className="input"
          style={{ width: 170 }}
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value={TaskStatus.TODO}>TODO</option>
          <option value={TaskStatus.IN_PROGRESS}>IN_PROGRESS</option>
          <option value={TaskStatus.DONE}>DONE</option>
        </select>
        <button type="button" className="btn-ghost" onClick={() => setShowQuickStats((v) => !v)}>
          {showQuickStats ? 'Quay lại bảng' : 'Xem thống kê nhanh'}
        </button>
      </div>

      {(deadlineAlerts && deadlineAlerts.length > 0) && (
        <div style={{ marginTop: 8, padding: 10, borderRadius: 10, border: '1px solid #f59e0b', background: 'rgba(254, 242, 200, 0.3)' }}>
          <strong>Cảnh báo deadline:</strong> Có {deadlineAlerts.length} task sắp đến hạn (trong 24h) bạn được tag.
          <ul style={{ marginTop: 6 }}>
            {deadlineAlerts.map((t) => (
              <li key={t.id}>
                {t.title} - hạn {t.deadline ? new Date(t.deadline).toLocaleString('vi-VN') : 'không có'}
              </li>
            ))}
          </ul>
        </div>
      )}

      {creatingStatus && (
        <div className="modal-backdrop" onClick={cancelCreate}>
          <div className="modal-panel fade-in-up" onClick={(e) => e.stopPropagation()}>
            <h4 style={{ margin: '0 0 8px 0' }}>Tạo task mới ({creatingStatus})</h4>
            <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <input
                className="input"
                placeholder="Tiêu đề"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
              />
              <input
                className="input"
                placeholder="Deadline"
                type="date"
                value={newTaskDeadline}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setNewTaskDeadline(e.target.value)}
              />
              <textarea
                className="input"
                placeholder="Mô tả"
                style={{ resize: 'vertical', gridColumn: '1 / -1' }}
                value={newTaskDescription}
                onChange={(e) => setNewTaskDescription(e.target.value)}
              />
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', marginBottom: 4, fontSize: 12, color: '#9ca3af' }}>
                  Tag users (chọn nhiều):
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, background: 'rgba(15, 23, 42, 0.75)', padding: 8, borderRadius: 10, border: '1px solid rgba(148, 163, 184, 0.3)', maxHeight: 160, overflowY: 'auto' }}>
                  {(state.workspaceMembersByWorkspaceId[workspaceId || ''] ?? []).map((member) => {
                    const checked = newTaskTaggedUsers.includes(member.email);
                    return (
                      <label
                        key={member.userId}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '4px 8px',
                          borderRadius: 999,
                          border: `1px solid ${checked ? '#60a5fa' : 'rgba(148, 163, 184, 0.4)'}`,
                          background: checked ? '#1e3a8a' : 'rgba(15, 23, 42, 0.6)',
                          color: checked ? '#bfdbfe' : '#9ca3af',
                          cursor: 'pointer',
                          userSelect: 'none'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => handleTagUserChange(member.email, e.target.checked)}
                          style={{ accentColor: '#60a5fa' }}
                        />
                        <span style={{ fontSize: 12 }}>{member.email}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            {createError && (
              <div
                style={{
                  marginTop: 6,
                  padding: '8px 10px',
                  borderRadius: 10,
                  border: '1px solid #f87171',
                  background: 'rgba(248, 113, 113, 0.15)',
                  color: '#fee2e2',
                  fontSize: 12
                }}
              >
                {createError}
              </div>
            )}

            {tagError && (
              <div
                style={{
                  marginTop: 6,
                  padding: '8px 10px',
                  borderRadius: 10,
                  border: '1px solid #f87171',
                  background: 'rgba(248, 113, 113, 0.15)',
                  color: '#fee2e2',
                  fontSize: 12
                }}
              >
                {tagError}
              </div>
            )}
            <div className="modal-footer" style={{ marginTop: 8 }}>
              <button type="button" className="btn-primary" onClick={handleCreateConfirm}>
                Xác nhận tạo
              </button>
              <button type="button" className="btn-ghost" onClick={cancelCreate}>
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}

      {showQuickStats ? (
        <div style={{ marginTop: 12, padding: 20, border: '1px solid rgba(148, 163, 184, 0.4)', borderRadius: 12, background: 'rgba(15, 23, 42, 0.6)' }}>
          <h3 style={{ marginTop: 0, marginBottom: 20, fontSize: 18 }}>Thống kê nhanh</h3>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 16 }}>
            {/* Tổng task */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 14 }}>
                <span style={{ color: '#94a3b8' }}>Tổng task</span>
                <span style={{ fontWeight: 600, color: '#60a5fa' }}>{quickStats.total}</span>
              </div>
              <div style={{ background: 'rgba(15, 23, 42, 0.5)', height: 8, borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ 
                  background: 'linear-gradient(90deg, #60a5fa, #3b82f6)',
                  height: '100%',
                  width: `${Math.min((quickStats.total / Math.max(quickStats.total, 10)) * 100, 100)}%`,
                  borderRadius: 4,
                  transition: 'width 0.3s ease'
                }} />
              </div>
            </div>

            {/* Hoàn thành */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 14 }}>
                <span style={{ color: '#94a3b8' }}>Hoàn thành</span>
                <span style={{ fontWeight: 600, color: '#22c55e' }}>{quickStats.completed}</span>
              </div>
              <div style={{ background: 'rgba(15, 23, 42, 0.5)', height: 8, borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ 
                  background: 'linear-gradient(90deg, #22c55e, #16a34a)',
                  height: '100%',
                  width: `${quickStats.total > 0 ? (quickStats.completed / quickStats.total) * 100 : 0}%`,
                  borderRadius: 4,
                  transition: 'width 0.3s ease'
                }} />
              </div>
            </div>

            {/* Quá hạn */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 14 }}>
                <span style={{ color: '#94a3b8' }}>Quá hạn</span>
                <span style={{ fontWeight: 600, color: '#f87171' }}>{quickStats.overdue}</span>
              </div>
              <div style={{ background: 'rgba(15, 23, 42, 0.5)', height: 8, borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ 
                  background: 'linear-gradient(90deg, #f87171, #dc2626)',
                  height: '100%',
                  width: `${quickStats.total > 0 ? (quickStats.overdue / quickStats.total) * 100 : 0}%`,
                  borderRadius: 4,
                  transition: 'width 0.3s ease'
                }} />
              </div>
            </div>
          </div>

          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid rgba(148, 163, 184, 0.2)', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, textAlign: 'center' }}>
            <div>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#60a5fa' }}>{quickStats.total}</div>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>Tổng</div>
            </div>
            <div>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#22c55e' }}>{quickStats.completed}</div>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>Hoàn thành</div>
            </div>
            <div>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#f87171' }}>{quickStats.overdue}</div>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>Quá hạn</div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', height: '100%' }}>
          {(statusFilter === 'ALL' ? statusColumns : statusColumns.filter((col) => col.key === statusFilter)).map((col) => (
            <section key={col.key} className="kanban-column">
              <div className="kanban-column-header">
            <div className="kanban-column-title">{col.label}</div>
            <div className="kanban-column-count">{byStatus[col.key].length} task</div>
          </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' }}>
                  {byStatus[col.key].map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      className="task-card"
                      onClick={() => handleOpenEdit(task)}
                    >
                      <div className="task-title">{task.title}</div>
                      {task.description && (
                        <div className="task-description">
                          {task.description.length > 120
                            ? `${task.description.slice(0, 120)}…`
                            : task.description}
                        </div>
                      )}
                      {task.deadline && (
                        <div style={{ fontSize: 12, color: task.status !== TaskStatus.DONE && new Date(task.deadline).getTime() < Date.now() ? '#fca5a5' : '#a3e635' }}>
                          Hạn: {new Date(task.deadline).toLocaleDateString('vi-VN')} {task.status !== TaskStatus.DONE && new Date(task.deadline).getTime() < Date.now() ? '(Quá hạn)' : ''}
                        </div>
                      )}
                      {task.taggedUsers?.length ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                          {task.taggedUsers.map((u) => (
                            <span
                              key={u}
                              style={{
                                fontSize: 11,
                                color: '#0f172a',
                                background: '#a5b4fc',
                                padding: '2px 8px',
                                borderRadius: 999,
                                border: '1px solid rgba(148, 163, 184, 0.8)',
                                height: 20,
                                lineHeight: '16px',
                                display: 'inline-flex',
                                alignItems: 'center'
                              }}
                            >
                              {u}
                            </span>
                          ))}
                        </div>
                      ) : null}
                      <div className="task-meta-row">
                        <span className="chip">v{task.version}</span>
                      </div>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => handleCreate(col.key)}
                  disabled={creatingStatus === col.key}
                  style={{ marginTop: 6, alignSelf: 'flex-start' }}
                >
                  {creatingStatus === col.key ? 'Đang tạo...' : 'Thêm task'}
                </button>
              </section>
            ))}
        </div>
      )}

      {editing && (
        <div className="modal-backdrop" onClick={() => { setEditing(null); setTagError(null); }}>
          <div className="modal-panel fade-in-up" onClick={(e) => e.stopPropagation()}>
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
                  Chỉnh sửa task
                </div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>v{editing.version}</div>
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => { setEditing(null); setTagError(null); }}
              >
                Đóng
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 12, color: '#9ca3af' }}>Tiêu đề</label>
                <input
                  className="input"
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 12, color: '#9ca3af' }}>Mô tả</label>
                <textarea
                  style={{
                    borderRadius: 18,
                    border: '1px solid rgba(148, 163, 184, 0.55)',
                    background:
                      'radial-gradient(circle at 0% 0%, rgba(56, 189, 248, 0.09), transparent 50%), rgba(15, 23, 42, 0.9)',
                    padding: '8px 10px',
                    fontSize: 13,
                    color: '#e5e7eb',
                    outline: 'none',
                    minHeight: 80,
                    resize: 'vertical'
                  }}
                  value={editing.description ?? ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 12, color: '#9ca3af' }}>Hoạt động gần đây</label>
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: 12,
                    border: '1px solid rgba(148, 163, 184, 0.25)',
                    background: 'rgba(15, 23, 42, 0.5)',
                    maxHeight: 100,
                    overflowY: 'auto',
                    fontSize: 12
                  }}
                >
                  {(() => {
                    const activities = (state.activityByWorkspaceId[workspaceId ?? ''] ?? []).filter(
                      (a) => a.taskId === editing.id
                    );
                    if (activities.length === 0) {
                      return (
                        <div style={{ color: '#64748b', fontStyle: 'italic' }}>
                          Chưa có hoạt động nào với task này
                        </div>
                      );
                    }
                    return activities.map((a) => {
                      const actionLabel =
                        a.action === 'created'
                          ? 'đã thêm'
                          : a.action === 'updated'
                          ? 'đã cập nhật'
                          : 'đã xóa';
                      const actionColor =
                        a.action === 'created'
                          ? '#22c55e'
                          : a.action === 'updated'
                          ? '#38bdf8'
                          : '#f87171';
                      const timeStr = formatRelativeTime(a.timestamp);
                      return (
                        <div
                          key={a.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '4px 0',
                            flexWrap: 'wrap'
                          }}
                        >
                          <span style={{ color: actionColor, fontWeight: 600 }}>{actionLabel}</span>
                          <span style={{ color: '#94a3b8' }}>– {a.userEmail}</span>
                          <span style={{ color: '#64748b', fontSize: 10 }}>{timeStr}</span>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 12, color: '#9ca3af' }}>Deadline</label>
                <input
                  className="input"
                  type="date"
                  value={editing.deadline ?? ''}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setEditing({ ...editing, deadline: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 12, color: '#9ca3af' }}>Tag users (chọn nhiều)</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, background: 'rgba(15, 23, 42, 0.75)', padding: 8, borderRadius: 10, border: '1px solid rgba(148, 163, 184, 0.3)', maxHeight: 160, overflowY: 'auto' }}>
                  {(state.workspaceMembersByWorkspaceId[workspaceId || ''] ?? []).map((member) => {
                    const selected = (editing.taggedUsers ?? '').split(', ').filter(Boolean).includes(member.email);
                    return (
                      <label
                        key={member.userId}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '4px 8px',
                          borderRadius: 999,
                          border: `1px solid ${selected ? '#60a5fa' : 'rgba(148, 163, 184, 0.4)'}`,
                          background: selected ? '#1e3a8a' : 'rgba(15, 23, 42, 0.6)',
                          color: selected ? '#bfdbfe' : '#9ca3af',
                          cursor: 'pointer',
                          userSelect: 'none'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={(e) => handleEditTagUserChange(member.email, e.target.checked)}
                          style={{ accentColor: '#60a5fa' }}
                        />
                        <span style={{ fontSize: 12 }}>{member.email}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 12, color: '#9ca3af' }}>Trạng thái</label>
                <select
                  value={editing.status}
                  onChange={(e) =>
                    setEditing({ ...editing, status: e.target.value as TaskStatus })
                  }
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
                  <option value={TaskStatus.TODO}>TODO</option>
                  <option value={TaskStatus.IN_PROGRESS}>IN_PROGRESS</option>
                  <option value={TaskStatus.DONE}>DONE</option>
                </select>
              </div>
            </div>

            {conflictMessage && (
              <div
                style={{
                  marginTop: 8,
                  fontSize: 12,
                  padding: '6px 8px',
                  borderRadius: 12,
                  border: '1px solid rgba(250, 204, 21, 0.7)',
                  background: 'rgba(113, 63, 18, 0.7)',
                  color: '#fef3c7'
                }}
              >
                {conflictMessage}
              </div>
            )}

            {tagError && (
              <div
                style={{
                  marginTop: 8,
                  padding: '8px 10px',
                  borderRadius: 10,
                  border: '1px solid #f87171',
                  background: 'rgba(248, 113, 113, 0.15)',
                  color: '#fee2e2',
                  fontSize: 12
                }}
              >
                {tagError}
              </div>
            )}

            <div
              className="modal-footer"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                marginTop: 12
              }}
            >
              <button
                type="button"
                className="btn-ghost"
                style={{ color: '#fecaca', borderColor: 'rgba(248, 113, 113, 0.7)' }}
                onClick={handleDelete}
              >
                Xóa task
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => { setEditing(null); setTagError(null); }}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleSaveEdit}
                >
                  Lưu thay đổi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

