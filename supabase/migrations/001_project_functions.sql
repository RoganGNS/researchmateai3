-- File: /supabase/migrations/001_project_functions.sql
-- ============================================================================
-- PostgreSQL functions for project nodes and edges management
-- Run this migration in your Supabase SQL editor

-- Function to update a project node
CREATE OR REPLACE FUNCTION update_project_node(
  node_id TEXT,
  node_type TEXT,
  node_position JSONB,
  node_content JSONB,
  p_project_id TEXT,
  p_user_id TEXT
) RETURNS VOID AS $BODY$
BEGIN
  UPDATE project_nodes 
  SET 
    type = node_type,
    position = node_position,
    content = node_content,
    updated_at = NOW()
  WHERE 
    id = node_id 
    AND project_id = p_project_id 
    AND user_id = p_user_id;
    
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Node not found or access denied';
  END IF;
END;
$BODY$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to create a project node
CREATE OR REPLACE FUNCTION create_project_node(
  node_id TEXT,
  node_type TEXT,
  node_position JSONB,
  node_content JSONB,
  p_project_id TEXT,
  p_user_id TEXT
) RETURNS VOID AS $BODY$
BEGIN
  INSERT INTO project_nodes (
    id, type, position, content, project_id, user_id, created_at, updated_at
  ) VALUES (
    node_id, node_type, node_position, node_content, p_project_id, p_user_id, NOW(), NOW()
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Node with ID % already exists', node_id;
END;
$BODY$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to delete a project node
CREATE OR REPLACE FUNCTION delete_project_node(
  node_id TEXT,
  p_project_id TEXT,
  p_user_id TEXT
) RETURNS VOID AS $BODY$
BEGIN
  DELETE FROM project_nodes 
  WHERE 
    id = node_id 
    AND project_id = p_project_id 
    AND user_id = p_user_id;
    
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Node not found or access denied';
  END IF;
END;
$BODY$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to create a project edge
CREATE OR REPLACE FUNCTION create_project_edge(
  edge_id TEXT,
  p_source_node_id TEXT,
  p_target_node_id TEXT,
  p_project_id TEXT,
  p_user_id TEXT
) RETURNS VOID AS $BODY$
BEGIN
  -- Verify both nodes exist and belong to the same project
  IF NOT EXISTS (
    SELECT 1 FROM project_nodes 
    WHERE id = p_source_node_id 
    AND project_id = p_project_id 
    AND user_id = p_user_id
  ) THEN
    RAISE EXCEPTION 'Source node not found or access denied';
  END IF;
  
  IF NOT EXISTS (
    SELECT 1 FROM project_nodes 
    WHERE id = p_target_node_id 
    AND project_id = p_project_id 
    AND user_id = p_user_id
  ) THEN
    RAISE EXCEPTION 'Target node not found or access denied';
  END IF;

  INSERT INTO project_edges (
    id, source_node_id, target_node_id, project_id, user_id, created_at
  ) VALUES (
    edge_id, p_source_node_id, p_target_node_id, p_project_id, p_user_id, NOW()
  );
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Edge with ID % already exists', edge_id;
END;
$BODY$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to delete a project edge
CREATE OR REPLACE FUNCTION delete_project_edge(
  edge_id TEXT,
  p_project_id TEXT,
  p_user_id TEXT
) RETURNS VOID AS $BODY$
BEGIN
  DELETE FROM project_edges 
  WHERE 
    id = edge_id 
    AND project_id = p_project_id 
    AND user_id = p_user_id;
    
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Edge not found or access denied';
  END IF;
END;
$BODY$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update project timestamp
CREATE OR REPLACE FUNCTION update_project_timestamp(
  p_project_id TEXT,
  p_user_id TEXT
) RETURNS VOID AS $BODY$
BEGIN
  UPDATE projects 
  SET updated_at = NOW()
  WHERE 
    id = p_project_id 
    AND user_id = p_user_id;
    
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project not found or access denied';
  END IF;
END;
$BODY$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update a project edge
CREATE OR REPLACE FUNCTION update_project_edge(
  edge_id TEXT,
  edge_type TEXT DEFAULT NULL,
  edge_data JSONB DEFAULT NULL,
  edge_label TEXT DEFAULT NULL,
  p_project_id TEXT,
  p_user_id TEXT
) RETURNS VOID AS $BODY$
BEGIN
  UPDATE project_edges 
  SET 
    type = COALESCE(edge_type, type),
    data = COALESCE(edge_data, data),
    label = COALESCE(edge_label, label),
    updated_at = NOW()
  WHERE 
    id = edge_id 
    AND project_id = p_project_id 
    AND user_id = p_user_id;
    
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Edge not found or access denied';
  END IF;
END;
$BODY$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION update_project_edge TO authenticated;
GRANT EXECUTE ON FUNCTION update_project_node TO authenticated;
GRANT EXECUTE ON FUNCTION create_project_node TO authenticated;
GRANT EXECUTE ON FUNCTION delete_project_node TO authenticated;
GRANT EXECUTE ON FUNCTION create_project_edge TO authenticated;
GRANT EXECUTE ON FUNCTION delete_project_edge TO authenticated;
GRANT EXECUTE ON FUNCTION update_project_timestamp TO authenticated;

-- ============================================================================
-- Additional helper functions for better performance and data integrity

-- Function to batch update multiple nodes
CREATE OR REPLACE FUNCTION batch_update_nodes(
  p_nodes JSONB[],
  p_project_id TEXT,
  p_user_id TEXT
) RETURNS TABLE(
  node_id TEXT,
  success BOOLEAN,
  error_message TEXT
) AS $BODY$
DECLARE
  v_node JSONB;
BEGIN
  FOR v_node IN SELECT unnest(p_nodes)
  LOOP
    BEGIN
      PERFORM update_project_node(
        v_node->>'id',
        v_node->>'type',
        v_node->'position',
        v_node->'content',
        p_project_id,
        p_user_id
      );
      RETURN QUERY SELECT v_node->>'id', true, NULL;
    EXCEPTION WHEN OTHERS THEN
      RETURN QUERY SELECT v_node->>'id', false, SQLERRM;
    END;
  END LOOP;
END;
$BODY$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get project statistics
CREATE OR REPLACE FUNCTION get_project_stats(
  p_project_id TEXT,
  p_user_id TEXT
) RETURNS TABLE(
  node_count INTEGER,
  edge_count INTEGER,
  last_modified TIMESTAMP WITH TIME ZONE
) AS $BODY$
BEGIN
  -- Verify project access
  IF NOT EXISTS (
    SELECT 1 FROM projects 
    WHERE id = p_project_id 
    AND user_id = p_user_id
  ) THEN
    RAISE EXCEPTION 'Project not found or access denied';
  END IF;

  RETURN QUERY
  SELECT 
    (SELECT COUNT(*)::INTEGER FROM project_nodes WHERE project_id = p_project_id),
    (SELECT COUNT(*)::INTEGER FROM project_edges WHERE project_id = p_project_id),
    (SELECT updated_at FROM projects WHERE id = p_project_id);
END;
$BODY$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant permissions for new functions
GRANT EXECUTE ON FUNCTION batch_update_nodes TO authenticated;
GRANT EXECUTE ON FUNCTION get_project_stats TO authenticated;

-- ============================================================================
-- Indexes for better performance
-- Run these if not already created

-- Index on project_nodes for faster queries
CREATE INDEX IF NOT EXISTS idx_project_nodes_project_user 
ON project_nodes(project_id, user_id);

CREATE INDEX IF NOT EXISTS idx_project_nodes_updated 
ON project_nodes(updated_at DESC);

-- Index on project_edges for faster queries
CREATE INDEX IF NOT EXISTS idx_project_edges_project_user 
ON project_edges(project_id, user_id);

CREATE INDEX IF NOT EXISTS idx_project_edges_source_target 
ON project_edges(source_node_id, target_node_id);

-- ============================================================================
-- Row Level Security (RLS) Policies
-- Ensure these are in place for security

-- Enable RLS on tables if not already enabled
ALTER TABLE project_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_edges ENABLE ROW LEVEL SECURITY;

-- Policy for project_nodes
CREATE POLICY project_nodes_policy ON project_nodes
  FOR ALL
  USING (auth.uid()::TEXT = user_id);

-- Policy for project_edges  
CREATE POLICY project_edges_policy ON project_edges
  FOR ALL
  USING (auth.uid()::TEXT = user_id);