import api from './client';
import { TaskStatus } from './types';

export type Task = {
  id: string;
  workspaceId: string;
  title: string;
  description?: string;
  status: TaskStatus;
  position: number;
  deadline?: string;
  taggedUsers?: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
};

export async function fetchTasks(workspaceId: string): Promise<Task[]> {
  const res = await api.get<Task[]>('/tasks', {
    params: { workspaceId }
  });
  return res.data;
}

export async function createTask(payload: {
  workspaceId: string;
  title: string;
  description?: string;
  status?: TaskStatus;
  deadline?: string;
  taggedUsers?: string[];
}): Promise<Task> {
  const res = await api.post<Task>('/tasks', payload, {
    params: { workspaceId: payload.workspaceId }
  });
  return res.data;
}

export async function updateTask(
  id: string,
  workspaceId: string,
  payload: Partial<Pick<Task, 'title' | 'description' | 'status' | 'position' | 'version' | 'deadline' | 'taggedUsers'>>
): Promise<Task> {
  const res = await api.put<Task>(`/tasks/${id}`, payload, {
    params: { workspaceId }
  });
  return res.data;
}

export async function deleteTask(id: string, workspaceId: string): Promise<void> {
  await api.delete(`/tasks/${id}`, {
    params: { workspaceId }
  });
}

