-- File: /supabase/migrations/20240101000000_sync_beacon_functions.sql

-- Create function for atomic version increment with optimistic locking
CREATE OR REPLACE FUNCTION increment_project_version(
  p_project_id UUID,
  p_user_id UUID,
  p_expected_version INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_new_version INTEGER;
BEGIN
  -- Attempt to update with optimistic locking
  UPDATE projects
  SET 
    version = version + 1,
    updated_at = NOW(),
    last_sync_at = NOW()
  WHERE 
    id = p_project_id 
    AND user_id = p_user_id 
    AND version = p_expected_version
    AND locked = FALSE
  RETURNING version INTO v_new_version;
  
  -- Check if update was successful
  IF v_new_version IS NULL THEN
    RAISE EXCEPTION 'Version conflict or project locked' USING ERRCODE = '40001';
  END IF;
  
  RETURN v_new_version;
END;
$$;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION increment_project_version(UUID, UUID, INTEGER) TO authenticated;

-- Create index for rate limiting queries (if using database-based rate limiting)
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created 
ON audit_logs(user_id, created_at DESC) 
WHERE action LIKE 'SYNC_BEACON_%';

-- Create composite indexes for better performance
CREATE INDEX IF NOT EXISTS idx_nodes_project_id_updated 
ON nodes(project_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_edges_project_nodes 
ON edges(project_id, source_node_id, target_node_id);

-- Add check constraint to ensure version is never negative
ALTER TABLE projects 
ADD CONSTRAINT check_version_positive 
CHECK (version >= 0);

-- Create function to validate CSRF tokens (if storing in database)
CREATE TABLE IF NOT EXISTS csrf_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token UUID NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '1 hour',
  used BOOLEAN NOT NULL DEFAULT FALSE
);

-- Index for CSRF token lookups
CREATE INDEX idx_csrf_tokens_lookup 
ON csrf_tokens(token, user_id) 
WHERE used = FALSE AND expires_at > NOW();

-- Function to validate and consume CSRF token
CREATE OR REPLACE FUNCTION validate_csrf_token(
  p_user_id UUID,
  p_token UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_valid BOOLEAN;
BEGIN
  -- Mark token as used and check if it was valid
  UPDATE csrf_tokens
  SET used = TRUE
  WHERE 
    user_id = p_user_id 
    AND token = p_token 
    AND used = FALSE 
    AND expires_at > NOW()
  RETURNING TRUE INTO v_valid;
  
  RETURN COALESCE(v_valid, FALSE);
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION validate_csrf_token(UUID, UUID) TO authenticated;

-- Create cleanup function for expired CSRF tokens
CREATE OR REPLACE FUNCTION cleanup_expired_csrf_tokens()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM csrf_tokens 
  WHERE expires_at < NOW() - INTERVAL '1 day';
END;
$$;

-- Schedule cleanup (if using pg_cron)
-- SELECT cron.schedule('cleanup-csrf-tokens', '0 * * * *', 'SELECT cleanup_expired_csrf_tokens();');

-- Create function for batch node validation
CREATE OR REPLACE FUNCTION validate_node_ownership(
  p_node_ids UUID[],
  p_project_id UUID
)
RETURNS UUID[]
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
BEGIN
  RETURN ARRAY(
    SELECT id 
    FROM nodes 
    WHERE 
      id = ANY(p_node_ids) 
      AND project_id = p_project_id
  );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION validate_node_ownership(UUID[], UUID) TO authenticated;