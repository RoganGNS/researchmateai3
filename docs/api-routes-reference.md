// File: /docs/api-routes-reference.md

# API Routes Reference for Server-Side Operations

This document outlines which operations should be handled server-side with the Supabase Service Role Key for enhanced security.

## Server-Side Only Operations (Service Role Required)

### 1. Document Upload & Processing
**Route:** `/api/documents/upload`
**Operations:**
- Insert into `pdf_documents` table
- Trigger document processing pipeline
- Update document status

### 2. Extraction Data Management
**Route:** `/api/documents/[id]/extract`
**Operations:**
- Insert extracted tables into `extracted_tables`
- Insert extracted figures into `extracted_figures`
- Insert document chunks into `document_chunks`
- Update embeddings for vector search

### 3. Project Creation with Complex Logic
**Route:** `/api/projects/create`
**Operations:**
- Call `create_project()` function
- Set up initial project structure
- Create default canvas state

### 4. Document Processing Status Updates
**Route:** `/api/documents/[id]/status`
**Operations:**
- Update `pdf_documents.status`
- Log processing events
- Handle error states

### 5. Canvas State Bulk Operations
**Route:** `/api/canvas/[projectId]/sync`
**Operations:**
- Call `update_canvas_state()` function
- Perform batch node/edge updates
- Manage version history

### 6. Data Validation & Sanitization
**Route:** `/api/validate/table`
**Operations:**
- Call `validate_table_data()` function
- Sanitize user input
- Validate against schema

## Client-Side Allowed Operations (Authenticated Role)

### Direct Database Access (with RLS):
- **SELECT** on all tables (filtered by RLS)
- **INSERT/UPDATE/DELETE** on `projects` (own projects only)
- **INSERT/UPDATE** on `canvas_states` (own states only)
- **INSERT/UPDATE** on `user_preferences` (own preferences only)

### Function Calls:
- `get_user_projects()` - List user's projects
- `get_extraction_stats(UUID)` - Get document statistics
- `search_documents(vector, INT, UUID)` - Vector similarity search

## Security Implementation Pattern

```typescript
// Example: /pages/api/documents/upload.ts
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import { createClient } from '@supabase/supabase-js';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // 1. Verify user authentication with regular client
  const supabaseClient = createServerSupabaseClient({ req, res });
  const { data: { session } } = await supabaseClient.auth.getSession();
  
  if (!session) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  // 2. Use service role for privileged operations
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );
  
  // 3. Perform operations with service role
  const { data, error } = await supabaseAdmin
    .from('pdf_documents')
    .insert({
      user_id: session.user.id, // Ensure user ownership
      // ... other fields
    });
    
  // 4. Return response
  if (error) {
    return res.status(500).json({ error: error.message });
  }
  
  return res.status(200).json({ data });
}
```

## Rate Limiting Recommendations

For server-side endpoints handling sensitive operations:
- Document uploads: 10 per minute per user
- Project creation: 5 per minute per user
- Canvas sync: 30 per minute per user
- Search queries: 60 per minute per user

## Monitoring & Auditing

All server-side operations should:
1. Log the requesting user ID
2. Record the operation type
3. Track resource consumption
4. Monitor for anomalous patterns
5. Alert on repeated failures

## Migration Path

To implement this security model:
1. Create API routes for all service-role operations
2. Update client code to use API routes instead of direct DB access
3. Remove unnecessary client permissions gradually
4. Monitor for any access issues
5. Document any exceptions or special cases