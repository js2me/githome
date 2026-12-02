export type ForgeRequester = (
  input: unknown,
  signal: AbortSignal,
) => Promise<{ success: boolean; message: string }>;

export const forgeRequestTool = {
  type: "function",
  name: "forge_request",
  description:
    "Make an authenticated API request to the current connected forge through GitHome. Do not include credentials or arbitrary headers.",
  inputSchema: {
    type: "object",
    properties: {
      method: { type: "string", enum: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"] },
      path: { type: "string", description: "Origin-relative forge API path starting with /, including query string if needed." },
      body: {
        description: "Optional JSON request body for write methods.",
        anyOf: [
          { type: "object", additionalProperties: true },
          { type: "array", items: {} },
        ],
      },
      accept: {
        type: "string",
        description: "Optional Accept media type requested from the provider.",
        minLength: 1,
        maxLength: 256,
      },
    },
    required: ["method", "path"],
    additionalProperties: false,
  },
} as const;
