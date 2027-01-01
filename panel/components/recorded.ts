import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { Page as Answers, Recording } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { useBloodstat } from '@/lib/session.tsx';

/** Which of these visits were recorded, so that there is only something to press where there is something to watch. */
export function useRecorded(visits: (string | null | undefined)[]): Set<string> {
  const ids = [...new Set(visits.filter((x): x is string => !!x))].slice(0, 200);
  const found = useAsk(['recorded', ids], (api, signal) => api.get<Answers<Recording>>('session_recordings/', { session_ids: JSON.stringify(ids), date_from: '-365d', limit: 200 }, signal), { enabled: ids.length > 0 });
  return new Set(ids.length ? found.data?.results.map((r) => r.id) : []);
}

/** Gets a recording as text. It stays for a while, because a heatmap shows the same one behind every kind of heat. */
export function useRecordingText(): (id: string) => Promise<string> {
  const { api } = useBloodstat();
  const queries = useQueryClient();
  return useCallback((id) => queries.fetchQuery({ queryKey: [api.base, api.tenant, 'recording text', id], queryFn: ({ signal }) => api.recording(id, signal), staleTime: 60_000, gcTime: 300_000 }), [api, queries]);
}
