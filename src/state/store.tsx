import React, { createContext, useContext, useMemo, useReducer } from 'react';
import type { User } from '../api/auth';
import type { Task } from '../api/tasks';
import type { Workspace, WorkspaceMemberInfo } from '../api/workspaces';
import type { NotificationPayload, TaskActivityPayload } from '../websocket/events';

export type ConnectionState = {
  status: 'connected' | 'connecting' | 'disconnected';
  lastError?: string;
};

export type TaskActivity = TaskActivityPayload & { id: string };

export type Notification = NotificationPayload & { read: boolean };

type AppState = {
  user: User | null;
  workspaces: Workspace[];
  currentWorkspaceId: string | null;
  tasksByWorkspaceId: Record<string, Record<string, Task>>;
  connection: ConnectionState;
  workspaceMembersByWorkspaceId: Record<string, WorkspaceMemberInfo[]>;
  onlineUserIdsByWorkspaceId: Record<string, Set<string>>;
  activityByWorkspaceId: Record<string, TaskActivity[]>;
  notifications: Notification[];
  personalNotifications: Notification[];
};

type Action =
  | { type: 'AUTH_SET_USER'; payload: User | null }
  | { type: 'WORKSPACES_SET'; payload: Workspace[] }
  | { type: 'WORKSPACE_ADD'; payload: Workspace }
  | { type: 'WORKSPACE_SET_CURRENT'; payload: string | null }
  | { type: 'TASKS_SET_FOR_WORKSPACE'; payload: { workspaceId: string; tasks: Task[] } }
  | { type: 'TASK_UPSERT'; payload: { workspaceId: string; task: Task } }
  | { type: 'TASK_DELETE'; payload: { workspaceId: string; taskId: string } }
  | {
      type: 'CONNECTION_SET';
      payload: ConnectionState;
    }
  | {
      type: 'WORKSPACE_MEMBERS_SET';
      payload: { workspaceId: string; members: WorkspaceMemberInfo[] };
    }
  | {
      type: 'PRESENCE_JOINED';
      payload: { workspaceId: string; userId: string };
    }
  | {
      type: 'PRESENCE_LEFT';
      payload: { workspaceId: string; userId: string };
    }
  | {
      type: 'PRESENCE_INITIAL';
      payload: { workspaceId: string; userIds: string[] };
    }
  | {
      type: 'WORKSPACE_MEMBER_COUNT_INC';
      payload: string;
    }
  | {
      type: 'TASK_ACTIVITY_ADD';
      payload: TaskActivityPayload;
    }
  | {
      type: 'TASK_ACTIVITIES_SET';
      payload: { workspaceId: string; activities: TaskActivityPayload[] };
    }
  | {
      type: 'NOTIFICATION_ADD';
      payload: NotificationPayload;
    }
  | {
      type: 'PERSONAL_NOTIFICATION_ADD';
      payload: NotificationPayload;
    }
  | {
      type: 'NOTIFICATION_MARK_READ';
      payload: string;
    }
  | {
      type: 'NOTIFICATIONS_CLEAR_WORKSPACE';
      payload: string;
    };

const initialState: AppState = {
  user: null,
  workspaces: [],
  currentWorkspaceId: null,
  tasksByWorkspaceId: {},
  connection: { status: 'disconnected' },
  workspaceMembersByWorkspaceId: {},
  onlineUserIdsByWorkspaceId: {},
  activityByWorkspaceId: {},
  notifications: [],
  personalNotifications: [],
};

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'AUTH_SET_USER':
      return { ...state, user: action.payload };
    case 'WORKSPACES_SET':
      return { ...state, workspaces: action.payload };
    case 'WORKSPACE_ADD': {
      const w = action.payload;
      if (state.workspaces.some((x) => x.id === w.id)) return state;
      return { ...state, workspaces: [...state.workspaces, w] };
    }
    case 'WORKSPACE_SET_CURRENT':
      return { ...state, currentWorkspaceId: action.payload };
    case 'TASKS_SET_FOR_WORKSPACE': {
      const { workspaceId, tasks } = action.payload;
      const existing = state.tasksByWorkspaceId[workspaceId] ?? {};
      const next: Record<string, Task> = { ...existing };
      for (const t of tasks) {
        next[t.id] = t;
      }
      return {
        ...state,
        tasksByWorkspaceId: {
          ...state.tasksByWorkspaceId,
          [workspaceId]: next
        }
      };
    }
    case 'TASK_UPSERT': {
      const { workspaceId, task } = action.payload;
      const existingTasks = state.tasksByWorkspaceId[workspaceId] ?? {};
      const current = existingTasks[task.id];
      if (current && current.version >= task.version) {
        return state;
      }
      return {
        ...state,
        tasksByWorkspaceId: {
          ...state.tasksByWorkspaceId,
          [workspaceId]: {
            ...existingTasks,
            [task.id]: task
          }
        }
      };
    }
    case 'TASK_DELETE': {
      const { workspaceId, taskId } = action.payload;
      const existing = state.tasksByWorkspaceId[workspaceId];
      if (!existing) return state;
      const next = { ...existing };
      delete next[taskId];
      return {
        ...state,
        tasksByWorkspaceId: {
          ...state.tasksByWorkspaceId,
          [workspaceId]: next
        }
      };
    }
    case 'CONNECTION_SET':
      return {
        ...state,
        connection: action.payload
      };
    case 'WORKSPACE_MEMBERS_SET': {
      const { workspaceId, members } = action.payload;
      return {
        ...state,
        workspaceMembersByWorkspaceId: {
          ...state.workspaceMembersByWorkspaceId,
          [workspaceId]: members
        }
      };
    }
    case 'PRESENCE_JOINED': {
      const { workspaceId, userId } = action.payload;
      const current = state.onlineUserIdsByWorkspaceId[workspaceId] ?? new Set();
      if (current.has(userId)) return state;
      const next = new Set(current);
      next.add(userId);
      return {
        ...state,
        onlineUserIdsByWorkspaceId: {
          ...state.onlineUserIdsByWorkspaceId,
          [workspaceId]: next
        }
      };
    }
    case 'PRESENCE_LEFT': {
      const { workspaceId, userId } = action.payload;
      const current = state.onlineUserIdsByWorkspaceId[workspaceId];
      if (!current?.has(userId)) return state;
      const next = new Set(current);
      next.delete(userId);
      return {
        ...state,
        onlineUserIdsByWorkspaceId: {
          ...state.onlineUserIdsByWorkspaceId,
          [workspaceId]: next
        }
      };
    }
    case 'PRESENCE_INITIAL': {
      const { workspaceId, userIds } = action.payload;
      return {
        ...state,
        onlineUserIdsByWorkspaceId: {
          ...state.onlineUserIdsByWorkspaceId,
          [workspaceId]: new Set(userIds)
        }
      };
    }
    case 'WORKSPACE_MEMBER_COUNT_INC': {
      const workspaceId = action.payload;
      const workspaces = state.workspaces.map((w) =>
        w.id === workspaceId
          ? { ...w, memberCount: (w.memberCount ?? 0) + 1 }
          : w
      );
      return { ...state, workspaces };
    }
    case 'TASK_ACTIVITY_ADD': {
      const { workspaceId } = action.payload;
      const existing = state.activityByWorkspaceId[workspaceId] ?? [];
      const activity: TaskActivity = {
        ...action.payload,
        id: `${action.payload.taskId}-${action.payload.timestamp}`,
      };
      const next = [activity, ...existing].slice(0, 50);
      return {
        ...state,
        activityByWorkspaceId: {
          ...state.activityByWorkspaceId,
          [workspaceId]: next,
        },
      };
    }
    case 'TASK_ACTIVITIES_SET': {
      const { workspaceId, activities } = action.payload;
      const existing = state.activityByWorkspaceId[workspaceId] ?? [];
      const existingIds = new Set(existing.map((a) => a.id));
      const merged: TaskActivity[] = [...existing];
      for (const a of activities) {
        const id = `${a.taskId}-${a.timestamp}`;
        if (!existingIds.has(id)) {
          existingIds.add(id);
          merged.push({ ...a, id });
        }
      }
      const next = merged
        .sort((x, y) => new Date(y.timestamp).getTime() - new Date(x.timestamp).getTime())
        .slice(0, 50);
      return {
        ...state,
        activityByWorkspaceId: {
          ...state.activityByWorkspaceId,
          [workspaceId]: next,
        },
      };
    }
    case 'NOTIFICATION_ADD': {
      const notification: Notification = {
        ...action.payload,
        read: false,
      };
      const next = [notification, ...state.notifications].slice(0, 100);
      return {
        ...state,
        notifications: next,
      };
    }
    case 'PERSONAL_NOTIFICATION_ADD': {
      const notification: Notification = {
        ...action.payload,
        read: false,
      };
      const next = [notification, ...state.personalNotifications].slice(0, 100);
      return {
        ...state,
        personalNotifications: next,
      };
    }
    case 'NOTIFICATION_MARK_READ': {
      const notificationId = action.payload;
      return {
        ...state,
        notifications: state.notifications.map((n) =>
          n.id === notificationId ? { ...n, read: true } : n
        ),
        personalNotifications: state.personalNotifications.map((n) =>
          n.id === notificationId ? { ...n, read: true } : n
        ),
      };
    }
    case 'NOTIFICATIONS_CLEAR_WORKSPACE': {
      const workspaceId = action.payload;
      return {
        ...state,
        notifications: state.notifications.filter((n) => n.workspaceId !== workspaceId),
      };
    }
    default:
      return state;
  }
}

const AppStateContext = createContext<{
  state: AppState;
  dispatch: React.Dispatch<Action>;
} | null>(null);

export const AppStateProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [state, dispatch] = useReducer(reducer, initialState);
  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
};

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}

