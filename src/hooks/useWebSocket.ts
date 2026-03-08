import { useEffect, useRef } from 'react';
import { createSocket, getSocket, updateSocketAuthToken } from '../websocket/socketClient';
import { useAppState } from '../state/store';
import type { Task } from '../api/tasks';
import type { Workspace, WorkspaceInvitation } from '../api/workspaces';
import { getTokens } from '../utils/tokenManager';

export function useWebSocket(workspaceId: string | null) {
  const { dispatch, state } = useAppState();
  const prevWorkspaceIdRef = useRef<string | null>(null);

  useEffect(() => {
    const tokens = getTokens();
    const existing = getSocket();
    const socket = existing ?? createSocket();

    updateSocketAuthToken(tokens?.accessToken ?? null);

    if (tokens?.accessToken && socket.disconnected) {
      dispatch({ type: 'CONNECTION_SET', payload: { status: 'connecting' } });
      socket.connect();
    }

    const joinWorkspace = (wid: string) => {
      socket.emit('join_workspace', { workspaceId: wid });
    };

    const leaveWorkspace = (wid: string) => {
      socket.emit('leave_workspace', { workspaceId: wid });
      if (state.user?.id) {
        dispatch({ type: 'PRESENCE_LEFT', payload: { workspaceId: wid, userId: state.user.id } });
      }
    };

    const handleConnect = () => {
      dispatch({ type: 'CONNECTION_SET', payload: { status: 'connected' } });
      if (workspaceId) joinWorkspace(workspaceId);
    };

    const handleDisconnect = () => {
      dispatch({
        type: 'CONNECTION_SET',
        payload: { status: 'disconnected', lastError: undefined }
      });
    };

    const handleError = (payload: { message: string }) => {
      dispatch({
        type: 'CONNECTION_SET',
        payload: { status: 'connected', lastError: payload.message }
      });
    };

    const handleTaskCreated = (task: Task) => {
      dispatch({
        type: 'TASK_UPSERT',
        payload: { workspaceId: task.workspaceId, task }
      });
    };

    const handleTaskUpdated = (task: Task) => {
      dispatch({
        type: 'TASK_UPSERT',
        payload: { workspaceId: task.workspaceId, task }
      });
    };

    const handleTaskDeleted = (payload: { taskId: string; workspaceId: string }) => {
      dispatch({
        type: 'TASK_DELETE',
        payload: { workspaceId: payload.workspaceId, taskId: payload.taskId }
      });
    };

    const handleWorkspaceInvitation = (payload: WorkspaceInvitation) => {
      window.dispatchEvent(new CustomEvent('invitation:new', { detail: payload }));
    };

    const handleInvitationRejected = (payload: {
      invitationId: string;
      workspace: { id: string; name: string } | null;
      inviteeEmail: string;
    }) => {
      window.dispatchEvent(
        new CustomEvent('invitation:rejected', {
          detail: {
            ...payload,
            rejectedAt: new Date().toISOString(),
          },
        })
      );
    };

    const handleWorkspaceAdded = (payload: { workspace: Workspace }) => {
      dispatch({ type: 'WORKSPACE_ADD', payload: payload.workspace });
      dispatch({ type: 'WORKSPACE_SET_CURRENT', payload: payload.workspace.id });
    };

    const handleWorkspaceJoined = (payload: {
      workspaceId: string;
      onlineUsers?: { userId: string; email: string }[];
      recentActivities?: import('../websocket/events').TaskActivityPayload[];
    }) => {
      dispatch({
        type: 'PRESENCE_INITIAL',
        payload: {
          workspaceId: payload.workspaceId,
          userIds: payload.onlineUsers?.map((u) => u.userId) ?? []
        }
      });
      if (payload.recentActivities?.length) {
        dispatch({
          type: 'TASK_ACTIVITIES_SET',
          payload: {
            workspaceId: payload.workspaceId,
            activities: payload.recentActivities
          }
        });
      }
    };

    const handlePresenceJoined = (payload: {
      workspaceId: string;
      userId: string;
      email?: string;
    }) => {
      dispatch({
        type: 'PRESENCE_JOINED',
        payload: { workspaceId: payload.workspaceId, userId: payload.userId }
      });
    };

    const handlePresenceLeft = (payload: { workspaceId: string; userId: string }) => {
      dispatch({
        type: 'PRESENCE_LEFT',
        payload: { workspaceId: payload.workspaceId, userId: payload.userId }
      });
    };

    const handleTaskActivity = (payload: import('../websocket/events').TaskActivityPayload) => {
      dispatch({ type: 'TASK_ACTIVITY_ADD', payload });
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('error', handleError);
    socket.on('task_created', handleTaskCreated);
    socket.on('task_updated', handleTaskUpdated);
    socket.on('task_deleted', handleTaskDeleted);
    socket.on('workspace_invitation', handleWorkspaceInvitation);
    socket.on('invitation_rejected', handleInvitationRejected);
    socket.on('workspace_added', handleWorkspaceAdded);
    socket.on('workspace_joined', handleWorkspaceJoined);
    socket.on('presence_joined', handlePresenceJoined);
    socket.on('presence_left', handlePresenceLeft);
    socket.on('task_activity', handleTaskActivity);

    const prev = prevWorkspaceIdRef.current;
    if (prev && prev !== workspaceId) {
      leaveWorkspace(prev);
    }
    prevWorkspaceIdRef.current = workspaceId;

    if (socket.connected && workspaceId) {
      joinWorkspace(workspaceId);
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('error', handleError);
      socket.off('task_created', handleTaskCreated);
      socket.off('task_updated', handleTaskUpdated);
      socket.off('task_deleted', handleTaskDeleted);
      socket.off('workspace_invitation', handleWorkspaceInvitation);
      socket.off('invitation_rejected', handleInvitationRejected);
      socket.off('workspace_added', handleWorkspaceAdded);
      socket.off('workspace_joined', handleWorkspaceJoined);
      socket.off('presence_joined', handlePresenceJoined);
      socket.off('presence_left', handlePresenceLeft);
      socket.off('task_activity', handleTaskActivity);
      if (workspaceId) leaveWorkspace(workspaceId);
    };
  }, [dispatch, workspaceId]);

  useEffect(() => {
    const handleTokensUpdated = () => {
      const tokens = getTokens();
      updateSocketAuthToken(tokens?.accessToken ?? null);
    };

    window.addEventListener('auth:tokens-updated', handleTokensUpdated);

    return () => {
      window.removeEventListener('auth:tokens-updated', handleTokensUpdated);
    };
  }, []);
}

