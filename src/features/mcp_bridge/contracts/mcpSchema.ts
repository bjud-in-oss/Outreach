import { z } from 'zod';

export const ApplyCodePatchSchema = z.object({
  filePath: z.string().trim().min(1),
  searchBlock: z.string().min(1),
  replaceBlock: z.string(),
});

export type ApplyCodePatchArgs = z.infer<typeof ApplyCodePatchSchema>;

export const SaveCodeArgsSchema = z.object({
  filePath: z.string().trim().min(1),
  code: z.string(),
});

export type SaveCodeArgs = z.infer<typeof SaveCodeArgsSchema>;

export const CodeWriteErrorCodeSchema = z.enum([
  'OGILTIGT_ARGUMENT',
  'OGILTIG_VFS_SOKVAG',
  'UTANFOR_OMFANG',
  'UTANFOR_MALFILER',
  'ADR_019_TEST_LOCKED',
  'ADR_019_TEST_ONLY_MODE',
  'ADR_019_ESCALATION_REQUIRED',
  'FILE_ALREADY_EXISTS',
  'NO_OP_PATCH',
  'WRITE_PORT_UNAVAILABLE',
]);

export type CodeWriteErrorCode = z.infer<typeof CodeWriteErrorCodeSchema>;

export const CodeWriteScopePolicySchema = z.object({
  targetDomain: z.string().trim().min(1).optional(),
  allowedExistingFiles: z.array(z.string().trim().min(1)).optional(),
  protectedTestFiles: z.array(z.string().trim().min(1)).optional(),
  allowTestWritesOnly: z.boolean().optional().default(false),
  isMaint: z.boolean().optional().default(false),
  maxAdr019Attempts: z.number().int().min(1).max(10).optional().default(2),
});

export type CodeWriteScopePolicy = z.infer<typeof CodeWriteScopePolicySchema>;
export type CodeWriteScopePolicyInput = z.input<typeof CodeWriteScopePolicySchema>;

export const McpToolDefinitionSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  inputSchema: z.record(z.string(), z.unknown()),
});

export type McpToolDefinition = z.infer<typeof McpToolDefinitionSchema>;

export const McpRequestSchema = z.object({
  jsonrpc: z.literal('2.0').default('2.0'),
  id: z.union([z.string(), z.number()]),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).default({}),
});

export type McpRequest = z.infer<typeof McpRequestSchema>;

export const McpContentItemSchema = z.object({
  type: z.string(),
  text: z.string().optional(),
});

export const McpResponseSchema = z.object({
  jsonrpc: z.literal('2.0').default('2.0'),
  id: z.union([z.string(), z.number()]),
  result: z
    .object({
      tools: z.array(McpToolDefinitionSchema).optional(),
      content: z.array(McpContentItemSchema).optional(),
      isError: z.boolean().optional(),
    })
    .optional(),
  error: z
    .object({
      code: z.number().int(),
      message: z.string(),
      data: z.unknown().optional(),
    })
    .optional(),
});

export type McpResponse = z.infer<typeof McpResponseSchema>;

/**
 * Gemini Live WebSocket Bidi Tool Execution Schemas (TCK-003)
 * Spec: Gemini 3.8 Live API Asynchronous Function Calling
 */
export const BidiFunctionCallSchema = z.object({
  id: z.string(),
  name: z.string(),
  args: z.record(z.string(), z.unknown()),
});

export type BidiFunctionCall = z.infer<typeof BidiFunctionCallSchema>;

export const BidiFunctionResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  response: z.object({
    output: z.union([z.record(z.string(), z.unknown()), z.string(), z.array(z.unknown())]),
  }),
});

export type BidiFunctionResponse = z.infer<typeof BidiFunctionResponseSchema>;

export const BidiGenerateContentToolResponseSchema = z.object({
  functionResponses: z.array(BidiFunctionResponseSchema),
  behavior: z.literal('NON_BLOCKING'),
});

export type BidiGenerateContentToolResponse = z.infer<typeof BidiGenerateContentToolResponseSchema>;
