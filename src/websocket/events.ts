import type { Task } from '../api/tasks';
import type { Workspace, WorkspaceInvitation } from '../api/workspaces';

export type NotificationPayload = {
  id: string;
  type: 'task_created' | 'task_tagged';
  workspaceId: string;
  taskId: string;
  taskTitle: string;
  createdBy: string;
  createdByEmail: string;
  taggedUsers?: string[];
  timestamp: string;
};

export type ServerToClientEvents = {
  task_created: (task: Task) => void;
  task_updated: (task: Task) => void;
  task_deleted: (payload: { taskId: string; workspaceId: string }) => void;
  workspace_joined: (payload: {
    workspaceId: string;
    onlineUsers?: { userId: string; email: string }[];
    recentActivities?: TaskActivityPayload[];
  }) => void;
  workspace_invitation: (payload: WorkspaceInvitation) => void;
  workspace_added: (payload: { workspace: Workspace }) => void;
  presence_joined: (payload: { workspaceId: string; userId: string; email?: string }) => void;
  presence_left: (payload: { workspaceId: string; userId: string }) => void;
  task_activity: (payload: TaskActivityPayload) => void;
  notification: (payload: NotificationPayload) => void;
  personal_notification: (payload: NotificationPayload) => void;
  invitation_rejected: (payload: {
    invitationId: string;
    workspace: { id: string; name: string } | null;
    inviteeEmail: string;
  }) => void;
  error: (payload: { message: string }) => void;
};

export type TaskActivityPayload = {
  action: 'created' | 'updated' | 'deleted';
  workspaceId: string;
  taskId: string;
  taskTitle: string;
  userId: string;
  userEmail: string;
  timestamp: string;
};

export type ClientToServerEvents = {
  join_workspace: (payload: { workspaceId: string }) => void;
  leave_workspace: (payload: { workspaceId: string }) => void;
  create_task: (payload: {
    workspaceId: string;
    title: string;
    description?: string;
  }) => void;
  update_task: (payload: {
    id: string;
    workspaceId: string;
    title?: string;
    description?: string;
    status?: string;
    position?: number;
    version?: number;
  }) => void;
  delete_task: (payload: { id: string; workspaceId: string }) => void;
};

