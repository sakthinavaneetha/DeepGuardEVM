import { useState, useCallback } from 'react';

export function useLogger() {
  const [logs, setLogs] = useState([]);

  const log = useCallback((msg, type = 'info') => {
    setLogs(prev => [...prev.slice(-80), { msg, type, ts: Date.now() }]);
  }, []);

  const clearLogs = useCallback(() => setLogs([]), []);

  return { logs, log, clearLogs };
}
