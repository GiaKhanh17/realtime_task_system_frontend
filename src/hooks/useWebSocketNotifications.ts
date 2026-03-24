import { useEffect } from 'react';
import { useAppState } from '../state/store';
import { getSocket } from '../websocket/socketClient';

export function useWebSocketNotifications() {
  const { dispatch } = useAppState();

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    // Lắng nghe notification cho toàn bộ workspace
    const handleNotification = (payload: any) => {
      dispatch({ type: 'NOTIFICATION_ADD', payload });
    };

    // Lắng nghe personal notification cho người bị tag
    const handlePersonalNotification = (payload: any) => {
      dispatch({ type: 'PERSONAL_NOTIFICATION_ADD', payload });
    };

    socket.on('notification', handleNotification);
    socket.on('personal_notification', handlePersonalNotification);

    return () => {
      socket.off('notification', handleNotification);
      socket.off('personal_notification', handlePersonalNotification);
    };
  }, [dispatch]);
}
