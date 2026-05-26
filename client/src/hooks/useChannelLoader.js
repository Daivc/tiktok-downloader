import { useState, useRef, useCallback } from 'react';
import { api } from '../lib/api';

/**
 * Hook quản lý việc load toàn bộ posts của channel qua SSE
 */
export function useChannelLoader() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const esRef = useRef(null);

  const loadAll = useCallback(async (username, max = 500) => {
    setItems([]);
    setProgress(0);
    setError(null);
    setLoading(true);

    // Đóng stream cũ nếu có
    if (esRef.current) esRef.current.close();

    const url = `/api/channel/all?username=${encodeURIComponent(username)}&max=${max}`;
    const es = new EventSource(url);
    esRef.current = es;

    es.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === 'progress') {
        setProgress(msg.count);
      } else if (msg.type === 'done') {
        setItems(msg.items);
        setLoading(false);
        es.close();
      } else if (msg.type === 'error') {
        setError(msg.message);
        setLoading(false);
        es.close();
      }
    };

    es.onerror = () => {
      setError('Connection error');
      setLoading(false);
      es.close();
    };
  }, []);

  const cancel = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      setLoading(false);
    }
  }, []);

  return { items, loading, progress, error, loadAll, cancel };
}
