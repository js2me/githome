export type ApprovalKind = "command" | "file" | "permissions";

export type ApprovalPrompt = (
  kind: ApprovalKind,
  detail: string,
  signal: AbortSignal,
) => Promise<boolean>;

const methods = {
  "item/commandExecution/requestApproval": "command",
  "item/fileChange/requestApproval": "file",
  "item/permissions/requestApproval": "permissions",
} as const;

const asRecord = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;

const text = (value: unknown) => typeof value === "string" ? value : undefined;
const structured = (value: unknown) => asRecord(value) ? JSON.stringify(value, null, 2) : undefined;

export function bindApproval(
  threadId: string,
  cwd: string,
  turnReady: Promise<string | undefined>,
  signal: AbortSignal,
  prompt: ApprovalPrompt,
) {
  return (method: string, value: unknown) => {
    if (!Object.hasOwn(methods, method)) return;
    const kind = methods[method as keyof typeof methods];
    const params = asRecord(value);
    if (params?.threadId !== threadId || typeof params.turnId !== "string") return;

    return (async () => {
      const deny = kind === "permissions"
        ? { permissions: {}, scope: "turn" }
        : { decision: "decline" };
      if (await turnReady !== params.turnId || signal.aborted) return deny;
      if (kind === "command" && Array.isArray(params.availableDecisions) &&
        !params.availableDecisions.includes("accept")) return deny;

      const permissions = asRecord(params.permissions);
      const action = kind === "command"
        ? [text(params.command), structured(params.networkApprovalContext), structured(params.additionalPermissions)]
        : kind === "file"
          ? [text(params.grantRoot)]
          : [structured(permissions)];
      if (kind !== "file" && !action.some(Boolean)) return deny;
      const detail = [text(params.cwd) ?? cwd, ...action, text(params.reason)].filter(Boolean).join("\n\n");
      try {
        if (!await prompt(kind, detail, signal) || signal.aborted) return deny;
      } catch {
        return deny;
      }
      if (kind !== "permissions") return { decision: "accept" };
      const network = asRecord(permissions?.network);
      const fileSystem = asRecord(permissions?.fileSystem);
      return {
        permissions: { ...(network && { network }), ...(fileSystem && { fileSystem }) },
        scope: "turn",
      };
    })();
  };
}
