/**
 * Generate Registry Snapshot Edge Function
 * 
 * Queries the database for live counts of RPCs, tables, views, triggers, and cron jobs.
 * Returns a snapshot combining filesystem data (from CI/CD) with live database data.
 * 
 * Deploy: supabase functions deploy generate-registry-snapshot
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface RegistrySnapshot {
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

interface RegistryCountRow {
  id: string;
  count: number;
  items: string[];
  source: string;
  session_id: string | null;
  updated_at: string;
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    
    if (!supabaseUrl) {
      const errorMsg = 'Missing required environment variable: SUPABASE_URL';
      console.error(`[generate-registry-snapshot] ${errorMsg}`);
      throw new Error(errorMsg);
    }
    
    if (!supabaseServiceKey) {
      const errorMsg = 'Missing required environment variable: SUPABASE_SERVICE_ROLE_KEY';
      console.error(`[generate-registry-snapshot] ${errorMsg}`);
      throw new Error(errorMsg);
    }
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    console.log('[generate-registry-snapshot] Starting SSOT snapshot generation...');

    // Query registry_counts table for filesystem data (populated by CI/CD scripts)
    const { data: registryCounts, error: registryError } = await supabase
      .from('registry_counts')
      .select('*');

    if (registryError) {
      console.error('[generate-registry-snapshot] Registry counts error:', registryError.message);
      throw new Error(`Failed to fetch registry counts: ${registryError.message}`);
    }

    // Build lookup from registry_counts
    const registryLookup: Record<string, RegistryCountRow> = {};
    for (const row of (registryCounts || [])) {
      registryLookup[row.id] = row as RegistryCountRow;
    }

    // Get filesystem counts from CI/CD-populated registry_counts table
    const hooksData = registryLookup['hooks'] || { count: 0, items: [], session_id: null };
    const edgeFunctionsData = registryLookup['edge_functions'] || { count: 0, items: [], session_id: null };

    // Get session ID from any registry count row
    const sessionId = hooksData.session_id || edgeFunctionsData.session_id || 'unknown';

    console.log('[generate-registry-snapshot] Registry counts from database:', {
      hooks: hooksData.count,
      edge_functions: edgeFunctionsData.count,
      source: hooksData.source || 'unknown',
      session_id: sessionId,
    });

    // Call the RPC that returns all database counts and lists
    const { data: dbData, error: dbError } = await supabase.rpc('validate_registry_coverage');
    
    if (dbError) {
      console.error('[generate-registry-snapshot] RPC error:', dbError.message);
      throw new Error(`Database query failed: ${dbError.message}`);
    }

    // Build the snapshot
    const snapshot: RegistrySnapshot = {
      timestamp: new Date().toISOString(),
      session_id: sessionId,
      counts: {
        rpc_functions: dbData.counts.rpc_functions,
        views: dbData.counts.views,
        tables: dbData.counts.tables,
        triggers: dbData.counts.triggers,
        cron_jobs: dbData.counts.cron_jobs,
        hooks: hooksData.count,
        edge_functions: edgeFunctionsData.count,
      },
      lists: {
        rpc_functions: dbData.lists.rpc_functions || [],
        views: dbData.lists.views || [],
        tables: dbData.lists.tables || [],
        triggers: dbData.lists.triggers || [],
        cron_jobs: dbData.lists.cron_jobs || [],
        hooks: hooksData.items || [],
        edge_functions: edgeFunctionsData.items || [],
      },
    };

    console.log('[generate-registry-snapshot] SSOT Snapshot:', {
      rpc: snapshot.counts.rpc_functions,
      views: snapshot.counts.views,
      tables: snapshot.counts.tables,
      triggers: snapshot.counts.triggers,
      cron: snapshot.counts.cron_jobs,
      hooks: snapshot.counts.hooks,
      edge: snapshot.counts.edge_functions,
    });

    return new Response(
      JSON.stringify({
        success: true,
        data: snapshot,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('[generate-registry-snapshot] Error:', errorMessage);
    return new Response(
      JSON.stringify({
        success: false,
        error: errorMessage,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
