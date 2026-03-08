import React, { useMemo, useState } from 'react';
import { useAppState } from '../../state/store';
import { TaskStatus } from '../../api/types';
import type { Task } from '../../api/tasks';
import { createTask, deleteTask, updateTask } from '../../api/tasks';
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
};

export const TaskBoard: React.FC = () => {
  const { state, dispatch } = useAppState();
  const workspaceId = state.currentWorkspaceId;
  const [creatingStatus, setCreatingStatus] = useState<TaskStatus | null>(null);
  const [editing, setEditing] = useState<EditingTask | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);

  const tasks = useMemo<Task[]>(() => {
    if (!workspaceId) return [];
    const map = state.tasksByWorkspaceId[workspaceId] ?? {};
    return Object.values(map).sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));
  }, [state.tasksByWorkspaceId, workspaceId]);

  const byStatus = useMemo(
    () =>
      statusColumns.reduce<Record<TaskStatus, Task[]>>((acc, col) => {
        acc[col.key] = tasks.filter((t) => t.status === col.key);
        return acc;
      }, {
        [TaskStatus.TODO]: [],
        [TaskStatus.IN_PROGRESS]: [],
        [TaskStatus.DONE]: []
      }),
    [tasks]
  );

  const handleCreate = async (status: TaskStatus) => {
    if (!workspaceId) return;
    setCreatingStatus(status);
    const title = window.prompt('Tiêu đề task mới');
    setCreatingStatus(null);
    if (!title) return;

    try {
      const socket = getSocket();
      if (socket) {
        socket.emit('create_task', { workspaceId, title, description: '' });
      } else {
        const task = await createTask({ workspaceId, title, description: '' });
        dispatch({ type: 'TASK_UPSERT', payload: { workspaceId, task } });
      }
    } catch (err) {
      console.error('Failed to create task', err);
    }
  };

  const handleOpenEdit = (task: Task) => {
    setEditing({
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status,
      version: task.version
    });
    setConflictMessage(null);
  };

  const handleSaveEdit = async () => {
    if (!editing || !workspaceId) return;
    const { id, title, description, status, version } = editing;
    try {
      const socket = getSocket();
      const payload = { id, workspaceId, title, description, status, version };
      if (socket) {
        socket.emit('update_task', payload);
      } else {
        const updated = await updateTask(id, workspaceId, payload);
        dispatch({ type: 'TASK_UPSERT', payload: { workspaceId, task: updated } });
      }
      setEditing(null);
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
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', height: '100%' }}>
      {statusColumns.map((col) => (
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

      {editing && (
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
                  Chỉnh sửa task
                </div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>v{editing.version}</div>
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setEditing(null)}
              >
                Đóng
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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

            <div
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
                  onClick={() => setEditing(null)}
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

