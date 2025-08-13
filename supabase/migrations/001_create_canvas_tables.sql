-- File: /supabase/migrations/001_create_canvas_tables.sql

-- Ensure pgcrypto extension is available for UUID generation
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Create projects table
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create project_nodes table
CREATE TABLE IF NOT EXISTS project_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  type TEXT NOT NULL,
  position JSONB NOT NULL,
  content JSONB NOT NULL
);

-- Create project_edges table
CREATE TABLE IF NOT EXISTS project_edges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  source_node_id UUID REFERENCES project_nodes(id) ON DELETE CASCADE NOT NULL,
  target_node_id UUID REFERENCES project_nodes(id) ON DELETE CASCADE NOT NULL
);

-- Create indexes for better query performance
CREATE INDEX idx_projects_user_id ON projects(user_id);
CREATE INDEX idx_project_nodes_project_id ON project_nodes(project_id);
CREATE INDEX idx_project_nodes_user_id ON project_nodes(user_id);
CREATE INDEX idx_project_edges_project_id ON project_edges(project_id);
CREATE INDEX idx_project_edges_user_id ON project_edges(user_id);
CREATE INDEX idx_project_edges_source_node_id ON project_edges(source_node_id);
CREATE INDEX idx_project_edges_target_node_id ON project_edges(target_node_id);

-- Performance-tuning index for faster project listing
CREATE INDEX idx_proj_user_created_at ON projects(user_id, created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects FORCE ROW LEVEL SECURITY;

ALTER TABLE project_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_nodes FORCE ROW LEVEL SECURITY;

ALTER TABLE project_edges ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_edges FORCE ROW LEVEL SECURITY;

-- Create RLS policies for projects table
CREATE POLICY "Users can view their own projects" ON projects
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own projects" ON projects
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own projects" ON projects
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own projects" ON projects
  FOR DELETE USING (auth.uid() = user_id);

-- Create RLS policies for project_nodes table
CREATE POLICY "Users can view their own project nodes" ON project_nodes
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create nodes in their own projects" ON project_nodes
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM projects WHERE id = project_id AND user_id = auth.uid())
  );

CREATE POLICY "Users can update their own project nodes" ON project_nodes
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own project nodes" ON project_nodes
  FOR DELETE USING (auth.uid() = user_id);

-- Create RLS policies for project_edges table
CREATE POLICY "Users can view their own project edges" ON project_edges
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create edges in their own projects" ON project_edges
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = project_id AND p.user_id = auth.uid()
    ) AND
    (SELECT project_id FROM project_nodes WHERE id = source_node_id) = project_id AND
    (SELECT project_id FROM project_nodes WHERE id = target_node_id) = project_id
  );

CREATE POLICY "Users can update their own project edges" ON project_edges
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own project edges" ON project_edges
  FOR DELETE USING (auth.uid() = user_id);