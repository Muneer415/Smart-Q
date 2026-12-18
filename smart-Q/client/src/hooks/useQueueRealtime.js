import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

const useQueueRealtime = (serviceIds, onQueueUpdate) => {
  const [status, setStatus] = useState('connecting');
  const socketRef = useRef(null);
  const serviceIdsRef = useRef(serviceIds);
  const onQueueUpdateRef = useRef(onQueueUpdate);

  useEffect(() => {
    serviceIdsRef.current = serviceIds;
    if (socketRef.current?.connected) {
      serviceIds.forEach((serviceId) => socketRef.current.emit('join:service', serviceId));
    }
  }, [serviceIds]);

  useEffect(() => {
    onQueueUpdateRef.current = onQueueUpdate;
  }, [onQueueUpdate]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setStatus('disconnected');
      return undefined;
    }

    const socket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000', {
      autoConnect: false,
      auth: { token }
    });
    socketRef.current = socket;
    socket.on('connect', () => {
      setStatus('connected');
      serviceIdsRef.current.forEach((serviceId) => socket.emit('join:service', serviceId));
    });
    socket.on('connect_error', () => setStatus('reconnecting'));
    socket.on('disconnect', () => setStatus('reconnecting'));
    socket.on('queue:update', () => onQueueUpdateRef.current('queue'));
    socket.on('appointment:update', () => onQueueUpdateRef.current('appointment'));
    socket.on('notification:new', () => onQueueUpdateRef.current('notification'));
    socket.connect();

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  return status;
};

export default useQueueRealtime;
