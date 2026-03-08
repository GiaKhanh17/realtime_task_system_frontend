import api from './client';

export type Workspace = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  memberCount?: number;
};

export type WorkspaceMemberInfo = {
  id: string;
  userId: string;
  email: string;
  role: string;
};

export type WorkspaceMember = {
  id: string;
  workspaceId: string;
  userId: string;
  role: string;
  createdAt: string;
  updatedAt: string;
};

export async function fetchWorkspaces(): Promise<Workspace[]> {
  const res = await api.get<Workspace[]>('/workspaces');
  return res.data;
}

export async function createWorkspace(name: string): Promise<Workspace> {
  const res = await api.post<Workspace>('/workspaces', { name });
  return res.data;
}

export async function inviteMember(
  workspaceId: string,
  payload: { email: string; role: string }
): Promise<{ id: string }> {
  const res = await api.post<{ id: string }>(`/workspaces/${workspaceId}/members`, payload);
  return res.data;
}

export type WorkspaceInvitation = {
  id: string;
  workspace: { id: string; name: string };
  inviter: { id: string; email: string };
  role: string;
  createdAt: string;
};

export async function fetchMyInvitations(): Promise<WorkspaceInvitation[]> {
  const res = await api.get<WorkspaceInvitation[]>('/workspaces/invitations/me');
  return res.data;
}

export type RejectionNotification = {
  id: string;
  workspace: { id: string; name: string } | null;
  inviteeEmail: string;
  rejectedAt: string;
};

export async function fetchRejectedInvitations(): Promise<RejectionNotification[]> {
  const res = await api.get<RejectionNotification[]>('/workspaces/invitations/rejected');
  return res.data;
}

export async function acceptInvitation(invitationId: string): Promise<Workspace> {
  const res = await api.post<Workspace>(`/workspaces/invitations/${invitationId}/accept`);
  return res.data;
}

export async function rejectInvitation(invitationId: string): Promise<void> {
  await api.post(`/workspaces/invitations/${invitationId}/reject`);
}

export async function fetchWorkspaceMembers(
  workspaceId: string
): Promise<WorkspaceMemberInfo[]> {
  const res = await api.get<WorkspaceMemberInfo[]>(`/workspaces/${workspaceId}/members`);
  return res.data;
}
