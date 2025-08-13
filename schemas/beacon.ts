// File: /schemas/beacon.ts
import { z } from 'zod';

/**
 * Position schema for node coordinates
 */
export const PositionSchema = z.object({
  x: z.number().describe('X coordinate'),
  y: z.number().describe('Y coordinate'),
}).strict();

/**
 * Content schema for node data
 */
export const ContentSchema = z.object({
  text: z.string().optional().describe('Node text content'),
  color: z.string().optional().describe('Node color'),
  width: z.number().optional().describe('Node width'),
  height: z.number().optional().describe('Node height'),
}).strict();

/**
 * Node data schema - using snake_case for database consistency
 */
export const NodeDataSchema = z.object({
  id: z.preprocess(
    (val) => (typeof val === 'string' ? val : String(val)),
    z.string().uuid()
  ).describe('Node unique identifier'),
  project_id: z.preprocess(
    (val) => (typeof val === 'string' ? val : String(val)),
    z.string().uuid()
  ).describe('Project identifier'),
  type: z.string().min(1).max(50).describe('Node type'),
  position: PositionSchema,
  content: ContentSchema,
}).strict();

/**
 * Edge data schema - using snake_case for database consistency
 */
export const EdgeDataSchema = z.object({
  id: z.preprocess(
    (val) => (typeof val === 'string' ? val : String(val)),
    z.string().uuid()
  ).describe('Edge unique identifier'),
  project_id: z.preprocess(
    (val) => (typeof val === 'string' ? val : String(val)),
    z.string().uuid()
  ).describe('Project identifier'),
  source_node_id: z.preprocess(
    (val) => (typeof val === 'string' ? val : String(val)),
    z.string().uuid()
  ).describe('Source node ID'),
  target_node_id: z.preprocess(
    (val) => (typeof val === 'string' ? val : String(val)),
    z.string().uuid()
  ).describe('Target node ID'),
  label: z.string().optional().describe('Edge label'),
}).strict();

/**
 * Main beacon payload schema - using snake_case for database consistency
 */
export const BeaconPayloadSchema = z.object({
  project_id: z.preprocess(
    (val) => (typeof val === 'string' ? val : String(val)),
    z.string().uuid()
  ).describe('Project identifier'),
  token: z.string().optional().describe('Authentication token'),
  csrf_token: z.string().optional().describe('CSRF token'),
  updated_nodes: z.array(NodeDataSchema).optional().describe('Nodes to update'),
  created_nodes: z.array(NodeDataSchema).optional().describe('Nodes to create'),
  deleted_node_ids: z.array(
    z.preprocess(
      (val) => (typeof val === 'string' ? val : String(val)),
      z.string().uuid()
    )
  ).optional().describe('Node IDs to delete'),
  created_edges: z.array(EdgeDataSchema).optional().describe('Edges to create'),
  deleted_edge_ids: z.array(
    z.preprocess(
      (val) => (typeof val === 'string' ? val : String(val)),
      z.string().uuid()
    )
  ).optional().describe('Edge IDs to delete'),
}).strict();

// Type exports
export type Position = z.infer<typeof PositionSchema>;
export type Content = z.infer<typeof ContentSchema>;
export type NodeData = z.infer<typeof NodeDataSchema>;
export type EdgeData = z.infer<typeof EdgeDataSchema>;
export type BeaconPayload = z.infer<typeof BeaconPayloadSchema>;