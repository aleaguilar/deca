/**
 * FDM Toolkit - Live Registry Data Hook
 * 
 * INTEGRATION NOTES:
 * 1. Update the Supabase client import to match your project
 * 2. Ensure the 'generate-registry-snapshot' edge function is deployed
 */

import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface LiveRegistrySnapshot {
  timestamp: string;
  session_id: string;
  counts: {
    rpc_functions: number;
    views: number;
    tables: number;
    triggers: number;
    cron_jobs: number;
    hooks: number;
    edge_functions: number;
  };
  lists: {
    rpc_functions: string[];
    views: string[];
    tables: string[];
    triggers: string[];
    cron_jobs: Array<{ id: number; name: string; schedule: string; active: boolean }>;
    hooks: string[];
    edge_functions: string[];
  };
}

interface UseLiveRegistryDataReturn {
  liveData: LiveRegistrySnapshot | null;
  isRefreshing: boolean;
  error: string | null;
  lastRefreshed: Date | null;
  refreshFromDatabase: () => Promise<LiveRegistrySnapshot | null>;
}

export function useLiveRegistryData(): UseLiveRegistryDataReturn {
  const [liveData, setLiveData] = useState<LiveRegistrySnapshot | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  const refreshFromDatabase = useCallback(async (): Promise<LiveRegistrySnapshot | null> => {
    setIsRefreshing(true);
    setError(null);

    try {
      console.log('[useLiveRegistryData] Calling generate-registry-snapshot edge function...');
      
      const { data, error: fnError } = await supabase.functions.invoke('generate-registry-snapshot');

      if (fnError) {
        console.error('[useLiveRegistryData] Edge function error:', fnError);
        throw new Error(fnError.message || 'Failed to fetch registry snapshot');
      }

      if (!data?.success) {
        throw new Error(data?.error || 'Unknown error from edge function');
      }

      const snapshot = data.data as LiveRegistrySnapshot;
      console.log('[useLiveRegistryData] Got snapshot:', {
        rpcs: snapshot.counts.rpc_functions,
        tables: snapshot.counts.tables,
        views: snapshot.counts.views,
        crons: snapshot.counts.cron_jobs,
        triggers: snapshot.counts.triggers
      });

      setLiveData(snapshot);
      setLastRefreshed(new Date());
      setIsRefreshing(false);
      
      return snapshot;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to refresh database data';
      console.error('[useLiveRegistryData] Error:', errorMessage);
      setError(errorMessage);
      setIsRefreshing(false);
      return null;
    }
  }, []);

  return {
    liveData,
    isRefreshing,
    error,
    lastRefreshed,
    refreshFromDatabase
  };
}
