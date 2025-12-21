-- ============================================================================
-- RPC Function: validate_registry_coverage
-- 
-- Returns counts and lists of all database objects for registry validation.
-- Used by the generate-registry-snapshot edge function.
--
-- Usage: SELECT * FROM validate_registry_coverage();
-- ============================================================================

CREATE OR REPLACE FUNCTION validate_registry_coverage()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSONB;
  rpc_list TEXT[];
  view_list TEXT[];
  table_list TEXT[];
  trigger_list TEXT[];
  cron_list JSONB;
BEGIN
  -- Get all public RPC functions (user-defined, not system)
  SELECT ARRAY_AGG(proname::TEXT ORDER BY proname)
  INTO rpc_list
  FROM pg_proc p
  JOIN pg_namespace n ON p.pronamespace = n.oid
  WHERE n.nspname = 'public'
    AND p.prokind = 'f'
    AND NOT p.proisagg
    AND p.proname NOT LIKE 'pg_%'
    AND p.proname NOT LIKE '_pg_%';

  -- Get all public views
  SELECT ARRAY_AGG(viewname::TEXT ORDER BY viewname)
  INTO view_list
  FROM pg_views
  WHERE schemaname = 'public';

  -- Get all public tables with RLS info
  SELECT ARRAY_AGG(tablename::TEXT ORDER BY tablename)
  INTO table_list
  FROM pg_tables
  WHERE schemaname = 'public'
    AND tablename NOT LIKE 'pg_%'
    AND tablename NOT LIKE '_pg_%';

  -- Get all public triggers
  SELECT ARRAY_AGG(tgname::TEXT ORDER BY tgname)
  INTO trigger_list
  FROM pg_trigger t
  JOIN pg_class c ON t.tgrelid = c.oid
  JOIN pg_namespace n ON c.relnamespace = n.oid
  WHERE n.nspname = 'public'
    AND NOT t.tgisinternal;

  -- Get cron jobs (if pg_cron extension is installed)
  BEGIN
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', jobid,
          'name', jobname,
          'schedule', schedule,
          'active', active
        ) ORDER BY jobname
      ),
      '[]'::JSONB
    )
    INTO cron_list
    FROM cron.job;
  EXCEPTION WHEN OTHERS THEN
    cron_list := '[]'::JSONB;
  END;

  -- Build result
  result := jsonb_build_object(
    'counts', jsonb_build_object(
      'rpc_functions', COALESCE(array_length(rpc_list, 1), 0),
      'views', COALESCE(array_length(view_list, 1), 0),
      'tables', COALESCE(array_length(table_list, 1), 0),
      'triggers', COALESCE(array_length(trigger_list, 1), 0),
      'cron_jobs', jsonb_array_length(cron_list)
    ),
    'lists', jsonb_build_object(
      'rpc_functions', COALESCE(to_jsonb(rpc_list), '[]'::JSONB),
      'views', COALESCE(to_jsonb(view_list), '[]'::JSONB),
      'tables', COALESCE(to_jsonb(table_list), '[]'::JSONB),
      'triggers', COALESCE(to_jsonb(trigger_list), '[]'::JSONB),
      'cron_jobs', cron_list
    )
  );

  RETURN result;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION validate_registry_coverage() TO authenticated;
GRANT EXECUTE ON FUNCTION validate_registry_coverage() TO service_role;

-- ============================================================================
-- Table: registry_counts
-- 
-- Stores filesystem registry counts populated by CI/CD scripts.
-- Read by the generate-registry-snapshot edge function.
-- ============================================================================

CREATE TABLE IF NOT EXISTS registry_counts (
  id TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  items JSONB NOT NULL DEFAULT '[]',
  source TEXT,  -- 'ci_cd' or 'manual'
  session_id TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE registry_counts ENABLE ROW LEVEL SECURITY;

-- Allow service role full access
CREATE POLICY "Service role has full access to registry_counts"
  ON registry_counts
  FOR ALL
  TO "service_role"
  USING (true)
  WITH CHECK (true);

-- Allow authenticated users to read
CREATE POLICY "Authenticated users can read registry_counts"
  ON registry_counts
  FOR SELECT
  TO authenticated
  USING (true);

COMMENT ON TABLE registry_counts IS 'Stores filesystem registry counts populated by CI/CD scripts';
COMMENT ON COLUMN registry_counts.id IS 'Registry type: hooks, edge_functions, rpc_functions, tables, views, cron_jobs';
COMMENT ON COLUMN registry_counts.items IS 'JSON array of item names in this registry';
COMMENT ON COLUMN registry_counts.source IS 'Who populated this: ci_cd or manual';
COMMENT ON COLUMN registry_counts.session_id IS 'GitHub Actions run ID or local session ID';
