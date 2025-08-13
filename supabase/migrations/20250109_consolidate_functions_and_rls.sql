-- File: /supabase/migrations/20250109_consolidate_functions_and_rls.sql
-- ============================================================================
-- CONSOLIDATED SUPABASE MIGRATION
-- This migration consolidates all database functions and RLS policies
-- It is idempotent and safe to run multiple times
-- ============================================================================

-- ============================================================================
-- ENABLE REQUIRED EXTENSIONS
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "vector";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ============================================================================
-- TABLES STRUCTURE (Ensure tables exist)
-- ============================================================================

-- Projects table
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'archived', 'deleted')),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- PDF Documents table
CREATE TABLE IF NOT EXISTS pdf_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT,
    page_count INTEGER,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Extracted Tables from PDFs
CREATE TABLE IF NOT EXISTS extracted_tables (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES pdf_documents(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL,
    table_index INTEGER NOT NULL,
    content JSONB NOT NULL,
    headers TEXT[],
    row_count INTEGER,
    column_count INTEGER,
    confidence_score FLOAT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Extracted Figures from PDFs
CREATE TABLE IF NOT EXISTS extracted_figures (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES pdf_documents(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL,
    figure_index INTEGER NOT NULL,
    figure_type TEXT,
    caption TEXT,
    storage_path TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Document Chunks for vector search
CREATE TABLE IF NOT EXISTS document_chunks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES pdf_documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    embedding vector(1536),
    page_numbers INTEGER[],
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Canvas States
CREATE TABLE IF NOT EXISTS canvas_states (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    state_data JSONB NOT NULL,
    is_current BOOLEAN DEFAULT FALSE,
    version INTEGER DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Preferences
CREATE TABLE IF NOT EXISTS user_preferences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    preferences JSONB DEFAULT '{}',
    theme TEXT DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'auto')),
    language TEXT DEFAULT 'en',
    notifications_enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_pdf_documents_project_id ON pdf_documents(project_id);
CREATE INDEX IF NOT EXISTS idx_pdf_documents_user_id ON pdf_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_pdf_documents_status ON pdf_documents(status);
CREATE INDEX IF NOT EXISTS idx_extracted_tables_document_id ON extracted_tables(document_id);
CREATE INDEX IF NOT EXISTS idx_extracted_figures_document_id ON extracted_figures(document_id);
CREATE INDEX IF NOT EXISTS idx_document_chunks_document_id ON document_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding ON document_chunks USING ivfflat (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_canvas_states_project_id ON canvas_states(project_id);
CREATE INDEX IF NOT EXISTS idx_canvas_states_user_id ON canvas_states(user_id);

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$ LANGUAGE plpgsql;

-- ============================================================================
-- BUSINESS LOGIC FUNCTIONS
-- ============================================================================

-- Function to create a new project
CREATE OR REPLACE FUNCTION create_project(
    p_name TEXT,
    p_description TEXT DEFAULT NULL
)
RETURNS UUID AS $
DECLARE
    v_project_id UUID;
BEGIN
    INSERT INTO projects (user_id, name, description)
    VALUES (auth.uid(), p_name, p_description)
    RETURNING id INTO v_project_id;
    
    RETURN v_project_id;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get user's projects
CREATE OR REPLACE FUNCTION get_user_projects()
RETURNS TABLE (
    id UUID,
    name TEXT,
    description TEXT,
    status TEXT,
    document_count BIGINT,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
) AS $
BEGIN
    RETURN QUERY
    SELECT 
        p.id,
        p.name,
        p.description,
        p.status,
        COUNT(DISTINCT pd.id) as document_count,
        p.created_at,
        p.updated_at
    FROM projects p
    LEFT JOIN pdf_documents pd ON pd.project_id = p.id
    WHERE p.user_id = auth.uid()
    GROUP BY p.id
    ORDER BY p.updated_at DESC;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get extraction statistics
CREATE OR REPLACE FUNCTION get_extraction_stats(p_document_id UUID)
RETURNS TABLE (
    table_count BIGINT,
    figure_count BIGINT,
    chunk_count BIGINT,
    total_pages INTEGER,
    processing_status TEXT
) AS $
BEGIN
    RETURN QUERY
    SELECT 
        (SELECT COUNT(*) FROM extracted_tables WHERE document_id = p_document_id) as table_count,
        (SELECT COUNT(*) FROM extracted_figures WHERE document_id = p_document_id) as figure_count,
        (SELECT COUNT(*) FROM document_chunks WHERE document_id = p_document_id) as chunk_count,
        pd.page_count as total_pages,
        pd.status as processing_status
    FROM pdf_documents pd
    WHERE pd.id = p_document_id
    AND pd.user_id = auth.uid();
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to validate table data
CREATE OR REPLACE FUNCTION validate_table_data(p_table_data JSONB)
RETURNS BOOLEAN AS $
DECLARE
    v_is_valid BOOLEAN := TRUE;
BEGIN
    -- Check if required fields exist
    IF p_table_data IS NULL OR 
       p_table_data->>'headers' IS NULL OR 
       p_table_data->>'rows' IS NULL THEN
        RETURN FALSE;
    END IF;
    
    -- Check if headers is an array
    IF jsonb_typeof(p_table_data->'headers') != 'array' THEN
        RETURN FALSE;
    END IF;
    
    -- Check if rows is an array
    IF jsonb_typeof(p_table_data->'rows') != 'array' THEN
        RETURN FALSE;
    END IF;
    
    -- Additional validation logic can be added here
    
    RETURN v_is_valid;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to search documents with vector similarity
CREATE OR REPLACE FUNCTION search_documents(
    query_embedding vector(1536),
    match_count INT DEFAULT 10,
    p_project_id UUID DEFAULT NULL
)
RETURNS TABLE (
    chunk_id UUID,
    document_id UUID,
    document_name TEXT,
    content TEXT,
    page_numbers INTEGER[],
    similarity FLOAT
) AS $
BEGIN
    RETURN QUERY
    SELECT 
        dc.id as chunk_id,
        dc.document_id,
        pd.filename as document_name,
        dc.content,
        dc.page_numbers,
        1 - (dc.embedding <=> query_embedding) as similarity
    FROM document_chunks dc
    JOIN pdf_documents pd ON pd.id = dc.document_id
    WHERE pd.user_id = auth.uid()
        AND (p_project_id IS NULL OR pd.project_id = p_project_id)
        AND dc.embedding IS NOT NULL
    ORDER BY dc.embedding <=> query_embedding
    LIMIT match_count;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update canvas state
CREATE OR REPLACE FUNCTION update_canvas_state(
    p_project_id UUID,
    p_state_data JSONB,
    p_name TEXT DEFAULT 'Autosave'
)
RETURNS UUID AS $
DECLARE
    v_state_id UUID;
    v_version INTEGER;
BEGIN
    -- Get the next version number
    SELECT COALESCE(MAX(version), 0) + 1 INTO v_version
    FROM canvas_states
    WHERE project_id = p_project_id AND user_id = auth.uid();
    
    -- Set all previous states to not current
    UPDATE canvas_states
    SET is_current = FALSE
    WHERE project_id = p_project_id AND user_id = auth.uid();
    
    -- Insert new state
    INSERT INTO canvas_states (project_id, user_id, name, state_data, version, is_current)
    VALUES (p_project_id, auth.uid(), p_name, p_state_data, v_version, TRUE)
    RETURNING id INTO v_state_id;
    
    RETURN v_state_id;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to process uploaded document
CREATE OR REPLACE FUNCTION process_document_upload(
    p_project_id UUID,
    p_filename TEXT,
    p_file_path TEXT,
    p_file_size BIGINT,
    p_page_count INTEGER DEFAULT NULL
)
RETURNS UUID AS $
DECLARE
    v_document_id UUID;
BEGIN
    INSERT INTO pdf_documents (
        project_id, 
        user_id, 
        filename, 
        file_path, 
        file_size, 
        page_count,
        status
    )
    VALUES (
        p_project_id,
        auth.uid(),
        p_filename,
        p_file_path,
        p_file_size,
        p_page_count,
        'processing'
    )
    RETURNING id INTO v_document_id;
    
    RETURN v_document_id;
END;
$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Update triggers for updated_at columns
DROP TRIGGER IF EXISTS update_projects_updated_at ON projects;
CREATE TRIGGER update_projects_updated_at
    BEFORE UPDATE ON projects
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_pdf_documents_updated_at ON pdf_documents;
CREATE TRIGGER update_pdf_documents_updated_at
    BEFORE UPDATE ON pdf_documents
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_canvas_states_updated_at ON canvas_states;
CREATE TRIGGER update_canvas_states_updated_at
    BEFORE UPDATE ON canvas_states
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_user_preferences_updated_at ON user_preferences;
CREATE TRIGGER update_user_preferences_updated_at
    BEFORE UPDATE ON user_preferences
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE pdf_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE extracted_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE extracted_figures ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE canvas_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;

-- Projects policies
DROP POLICY IF EXISTS "Users can view their own projects" ON projects;
CREATE POLICY "Users can view their own projects" ON projects
    FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can create their own projects" ON projects;
CREATE POLICY "Users can create their own projects" ON projects
    FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their own projects" ON projects;
CREATE POLICY "Users can update their own projects" ON projects
    FOR UPDATE USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own projects" ON projects;
CREATE POLICY "Users can delete their own projects" ON projects
    FOR DELETE USING (user_id = auth.uid());

-- PDF Documents policies
DROP POLICY IF EXISTS "Users can view their own documents" ON pdf_documents;
CREATE POLICY "Users can view their own documents" ON pdf_documents
    FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can create their own documents" ON pdf_documents;
CREATE POLICY "Users can create their own documents" ON pdf_documents
    FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their own documents" ON pdf_documents;
CREATE POLICY "Users can update their own documents" ON pdf_documents
    FOR UPDATE USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own documents" ON pdf_documents;
CREATE POLICY "Users can delete their own documents" ON pdf_documents
    FOR DELETE USING (user_id = auth.uid());

-- Extracted Tables policies
DROP POLICY IF EXISTS "Users can view tables from their documents" ON extracted_tables;
CREATE POLICY "Users can view tables from their documents" ON extracted_tables
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = extracted_tables.document_id
            AND pd.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Users can insert tables for their documents" ON extracted_tables;
CREATE POLICY "Users can insert tables for their documents" ON extracted_tables
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = extracted_tables.document_id
            AND pd.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Users can update tables from their documents" ON extracted_tables;
CREATE POLICY "Users can update tables from their documents" ON extracted_tables
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = extracted_tables.document_id
            AND pd.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = extracted_tables.document_id
            AND pd.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Users can delete tables from their documents" ON extracted_tables;
CREATE POLICY "Users can delete tables from their documents" ON extracted_tables
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = extracted_tables.document_id
            AND pd.user_id = auth.uid()
        )
    );

-- Extracted Figures policies
DROP POLICY IF EXISTS "Users can view figures from their documents" ON extracted_figures;
CREATE POLICY "Users can view figures from their documents" ON extracted_figures
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = extracted_figures.document_id
            AND pd.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Users can insert figures for their documents" ON extracted_figures;
CREATE POLICY "Users can insert figures for their documents" ON extracted_figures
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = extracted_figures.document_id
            AND pd.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Users can update figures from their documents" ON extracted_figures;
CREATE POLICY "Users can update figures from their documents" ON extracted_figures
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = extracted_figures.document_id
            AND pd.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = extracted_figures.document_id
            AND pd.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Users can delete figures from their documents" ON extracted_figures;
CREATE POLICY "Users can delete figures from their documents" ON extracted_figures
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = extracted_figures.document_id
            AND pd.user_id = auth.uid()
        )
    );

-- Document Chunks policies
DROP POLICY IF EXISTS "Users can view chunks from their documents" ON document_chunks;
CREATE POLICY "Users can view chunks from their documents" ON document_chunks
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = document_chunks.document_id
            AND pd.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Users can insert chunks for their documents" ON document_chunks;
CREATE POLICY "Users can insert chunks for their documents" ON document_chunks
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = document_chunks.document_id
            AND pd.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Users can update chunks from their documents" ON document_chunks;
CREATE POLICY "Users can update chunks from their documents" ON document_chunks
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = document_chunks.document_id
            AND pd.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = document_chunks.document_id
            AND pd.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "Users can delete chunks from their documents" ON document_chunks;
CREATE POLICY "Users can delete chunks from their documents" ON document_chunks
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM pdf_documents pd
            WHERE pd.id = document_chunks.document_id
            AND pd.user_id = auth.uid()
        )
    );

-- Canvas States policies
DROP POLICY IF EXISTS "Users can view their own canvas states" ON canvas_states;
CREATE POLICY "Users can view their own canvas states" ON canvas_states
    FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can create their own canvas states" ON canvas_states;
CREATE POLICY "Users can create their own canvas states" ON canvas_states
    FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their own canvas states" ON canvas_states;
CREATE POLICY "Users can update their own canvas states" ON canvas_states
    FOR UPDATE USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own canvas states" ON canvas_states;
CREATE POLICY "Users can delete their own canvas states" ON canvas_states
    FOR DELETE USING (user_id = auth.uid());

-- User Preferences policies
DROP POLICY IF EXISTS "Users can view their own preferences" ON user_preferences;
CREATE POLICY "Users can view their own preferences" ON user_preferences
    FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert their own preferences" ON user_preferences;
CREATE POLICY "Users can insert their own preferences" ON user_preferences
    FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their own preferences" ON user_preferences;
CREATE POLICY "Users can update their own preferences" ON user_preferences
    FOR UPDATE USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own preferences" ON user_preferences;
CREATE POLICY "Users can delete their own preferences" ON user_preferences
    FOR DELETE USING (user_id = auth.uid());

-- ============================================================================
-- GRANT MINIMAL REQUIRED PERMISSIONS
-- ============================================================================
-- Revoke all existing permissions first for clean slate
REVOKE ALL ON SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;

-- Grant schema usage
GRANT USAGE ON SCHEMA public TO authenticated;
-- anon should have no schema access for this application

-- Grant table permissions based on actual client access patterns
-- Core tables accessed from client
GRANT SELECT ON projects TO authenticated;
GRANT INSERT ON projects TO authenticated; -- Users can create projects
GRANT UPDATE ON projects TO authenticated; -- Users can update their projects
GRANT DELETE ON projects TO authenticated; -- Users can delete their projects

GRANT SELECT ON pdf_documents TO authenticated;
-- Document uploads handled via API routes with service role
-- No direct INSERT permission needed from client

GRANT SELECT ON canvas_states TO authenticated;
GRANT INSERT ON canvas_states TO authenticated; -- Save canvas states
GRANT UPDATE ON canvas_states TO authenticated; -- Update canvas states

GRANT SELECT ON user_preferences TO authenticated;
GRANT INSERT ON user_preferences TO authenticated;
GRANT UPDATE ON user_preferences TO authenticated;

-- Read-only access for extracted data (populated by backend services)
GRANT SELECT ON extracted_tables TO authenticated;
GRANT SELECT ON extracted_figures TO authenticated;
GRANT SELECT ON document_chunks TO authenticated;

-- Grant sequence permissions only for tables with client INSERT access
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Grant execute permissions on specific client-callable functions only
GRANT EXECUTE ON FUNCTION update_updated_at_column() TO authenticated;
GRANT EXECUTE ON FUNCTION get_user_projects() TO authenticated;
GRANT EXECUTE ON FUNCTION get_extraction_stats(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION search_documents(vector, INT, UUID) TO authenticated;

-- Functions that should only be called from server-side with service role:
-- create_project() - handled via API
-- validate_table_data() - backend validation
-- update_canvas_state() - handled via API
-- process_document_upload() - handled via API

-- ============================================================================
-- ADDITIONAL SECURITY NOTES
-- ============================================================================
-- The following operations should be performed server-side with service role:
-- 1. Document uploads and processing (pdf_documents INSERT/UPDATE)
-- 2. Extraction data insertion (extracted_tables, extracted_figures, document_chunks)
-- 3. Complex project operations (via Edge Functions or API routes)
-- 4. Any operations requiring bypass of RLS for admin/system tasks
-- ============================================================================

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================