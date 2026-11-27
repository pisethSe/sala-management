'use client';
import { useEffect } from 'react';
import { useAuth } from './AuthProvider';

// Render's free instances sleep after ~15 minutes without a request, which would
// make the first operation after an idle spell take ~50s instead of <1s. While a
// tab is open this pings the public health endpoint to keep the instance warm.
// Silent, best-effort, and never blocks the UI.
const INTERVAL_MS = 10 * 60 * 1000; // well inside Render's 15-minute limit

export default function ApiKeepAlive(){
  const { session } = useAuth() || {};

  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_API_URL;
    if (!base || !session) return;
    const ping = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      fetch(base + '/api/health').catch(() => {}); // best effort
    };
    const t = setInterval(ping, INTERVAL_MS);
    return () => clearInterval(t);
  }, [session]);

  return null;
}