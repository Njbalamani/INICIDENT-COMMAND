import { useEffect, useRef, useState } from 'react';
import { API_BASE, getAccessToken, getOrgSlug } from '../lib/api';
import type { LiveEvent } from '../lib/types';

function socketUrl(incidentId?: string | number): string {
  const configured = import.meta.env.VITE_WS_BASE_URL as string | undefined;
  const base = configured || API_BASE || window.location.origin;
  const url = new URL(base, window.location.origin);
  url.protocol = url.protocol === 'https:' || url.protocol === 'wss:' ? 'wss:' : 'ws:';
  const root = url.pathname.replace(/\/$/, '');
  url.pathname = incidentId ? `${root}/ws/incidents/${incidentId}/` : `${root}/ws/incidents/`;
  const token = getAccessToken();
  const slug = getOrgSlug();
  if (token) url.searchParams.set('token', token);
  if (slug) url.searchParams.set('organization', slug);
  return url.toString();
}

export function useLiveEvents(incidentId?: string | number) {
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const mounted = useRef(true);
  const token = getAccessToken();
  const slug = getOrgSlug();

  useEffect(() => {
    mounted.current = true;
    if (!token || !slug) {
      setConnected(false);
      return () => {
        mounted.current = false;
      };
    }
    let socket: WebSocket | null = null;
    let timer: number | undefined;
    let stopped = false;

    const connect = () => {
      try {
        socket = new WebSocket(socketUrl(incidentId));
        socket.onopen = () => {
          if (!stopped && mounted.current) setConnected(true);
        };
        socket.onmessage = (event) => {
          if (stopped || !mounted.current) return;
          try {
            const payload = JSON.parse(event.data) as LiveEvent;
            setEvents((current) => [payload, ...current].slice(0, 60));
          } catch {
            setEvents((current) => [{ message: String(event.data) }, ...current].slice(0, 60));
          }
        };
        socket.onerror = () => {
          if (mounted.current) setConnected(false);
        };
        socket.onclose = () => {
          if (mounted.current) setConnected(false);
          if (!stopped) timer = window.setTimeout(connect, 3000);
        };
      } catch {
        if (!stopped) timer = window.setTimeout(connect, 3000);
      }
    };

    connect();
    return () => {
      stopped = true;
      mounted.current = false;
      if (timer) window.clearTimeout(timer);
      socket?.close();
    };
  }, [token, slug, incidentId]);

  return { events, connected, lastEvent: events[0] || null };
}
