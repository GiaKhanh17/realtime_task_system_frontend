import React, { useEffect, useRef } from 'react';
import { useAppState } from './store';
import type { User } from '../api/auth';

type TabMessage =
  | { type: 'AUTH_USER_UPDATED'; payload: User | null }
  | { type: 'AUTH_LOGOUT' }
  | { type: 'WORKSPACE_SWITCHED'; payload: string | null };

const CHANNEL_NAME = 'rts_v2_tab_sync';

export const TabSyncProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { dispatch } = useAppState();
  const channelRef = useRef<BroadcastChannel | null>(null);
  const tabIdRef = useRef<string>(crypto.randomUUID());

  useEffect(() => {
    if (!('BroadcastChannel' in window)) {
      return;
    }

    const channel = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = channel;

    const handleMessage = (event: MessageEvent<TabMessage & { __sourceId?: string }>) => {
      const msg = event.data;
      if (!msg || msg.__sourceId === tabIdRef.current) return;

      if (msg.type === 'AUTH_USER_UPDATED') {
        dispatch({ type: 'AUTH_SET_USER', payload: msg.payload });
      } else if (msg.type === 'AUTH_LOGOUT') {
        dispatch({ type: 'AUTH_SET_USER', payload: null });
      } else if (msg.type === 'WORKSPACE_SWITCHED') {
        dispatch({ type: 'WORKSPACE_SET_CURRENT', payload: msg.payload });
      }
    };

    channel.addEventListener('message', handleMessage);

    return () => {
      channel.removeEventListener('message', handleMessage);
      channel.close();
    };
  }, [dispatch]);

  useEffect(() => {
    const handleLoggedOut = () => {
      dispatch({ type: 'AUTH_SET_USER', payload: null });
      if (!channelRef.current) return;
      channelRef.current.postMessage({
        type: 'AUTH_LOGOUT',
        __sourceId: tabIdRef.current
      } as TabMessage & { __sourceId: string });
    };

    const handleTokensUpdated = () => {
      // Nothing to do for state, but we might want to tell other tabs user is still valid
    };

    window.addEventListener('auth:logged-out', handleLoggedOut as EventListener);
    window.addEventListener('auth:tokens-updated', handleTokensUpdated as EventListener);

    return () => {
      window.removeEventListener('auth:logged-out', handleLoggedOut as EventListener);
      window.removeEventListener('auth:tokens-updated', handleTokensUpdated as EventListener);
    };
  }, [dispatch]);

  return <>{children}</>;
};

export function broadcastUser(user: User | null) {
  if (!('BroadcastChannel' in window)) return;
  const channel = new BroadcastChannel(CHANNEL_NAME);
  const message: TabMessage & { __sourceId: string } = {
    type: 'AUTH_USER_UPDATED',
    payload: user,
    __sourceId: crypto.randomUUID()
  };
  channel.postMessage(message);
  channel.close();
}

export function broadcastWorkspaceSwitch(workspaceId: string | null) {
  if (!('BroadcastChannel' in window)) return;
  const channel = new BroadcastChannel(CHANNEL_NAME);
  const message: TabMessage & { __sourceId: string } = {
    type: 'WORKSPACE_SWITCHED',
    payload: workspaceId,
    __sourceId: crypto.randomUUID()
  };
  channel.postMessage(message);
  channel.close();
}

export function broadcastLogout() {
  if (!('BroadcastChannel' in window)) return;
  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.postMessage({ type: 'AUTH_LOGOUT', __sourceId: crypto.randomUUID() } as TabMessage & { __sourceId: string });
  channel.close();
}

