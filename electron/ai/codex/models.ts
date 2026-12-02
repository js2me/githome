import {
  type CodexModel,
  type CodexModelSelection,
  isCodexOption,
} from "../../../src/shared/lib/ai/types";
import type { CodexRpc } from "./rpc";

export interface CodexConfig {
  mcp_servers?: Record<string, unknown>;
  model?: string | null;
  model_provider?: string | null;
  model_reasoning_effort?: string | null;
}

interface ModelEntry {
  id?: unknown;
  model?: unknown;
  displayName?: unknown;
  description?: unknown;
  hidden?: unknown;
  supportedReasoningEfforts?: unknown;
  defaultReasoningEffort?: unknown;
  isDefault?: unknown;
}

interface ModelPage {
  data?: ModelEntry[];
  nextCursor?: string | null;
}

export interface SavedModelOptions {
  model?: string | null;
  reasoningEffort?: string | null;
}

function cleanText(value: unknown, limit: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text.length && text.length <= limit &&
    ![...text].some((char) => char.charCodeAt(0) < 32 || char === "\u007f")
    ? text
    : undefined;
}

const option = (value: unknown) =>
  isCodexOption(value) ? value : undefined;

function normalizeModel(
  row: ModelEntry,
  configuredModel?: string,
): CodexModel | undefined {
  if (!row || row.hidden === true) return undefined;
  const id = option(row.model) ?? option(row.id);
  if (!id) return undefined;
  const reasoningEfforts = Array.isArray(row.supportedReasoningEfforts)
    ? [...new Set(row.supportedReasoningEfforts.flatMap((item) => {
        const effort = option(item?.reasoningEffort);
        return effort ? [effort] : [];
      }))]
    : [];
  const description = cleanText(row.description, 1024);
  const defaultReasoningEffort = option(row.defaultReasoningEffort);
  const isDefault = configuredModel ? configuredModel === id : row.isDefault === true;

  return {
    id,
    label: cleanText(row.displayName, 160) ?? id,
    reasoningEfforts,
    ...(description ? { description } : {}),
    ...(defaultReasoningEffort ? { defaultReasoningEffort } : {}),
    ...(isDefault ? { isDefault } : {}),
  };
}

export async function readCodexConfig(rpc: CodexRpc, cwd?: string) {
  const { config } = await rpc.request<{ config?: CodexConfig }>(
    "config/read",
    cwd ? { cwd } : {},
  );
  return config ?? {};
}

export async function listCodexModels(
  rpc: CodexRpc,
  config: CodexConfig,
): Promise<CodexModel[]> {
  const seen = new Set<string>();
  const models = new Map<string, CodexModel>();
  const configuredModel = option(config.model);
  const modelProvider = option(config.model_provider);
  let cursor: string | undefined;

  // The provider can paginate or list aliases. Return only unique selectable models.
  for (let pages = 0; pages < 32; pages += 1) {
    const page = await rpc.request<ModelPage>("model/list", {
      limit: 100,
      includeHidden: false,
      ...(modelProvider ? { modelProvider } : {}),
      ...(cursor ? { cursor } : {}),
    });
    if (!Array.isArray(page.data)) throw new Error("Codex did not return a model list.");
    for (const row of page.data) {
      const model = normalizeModel(row, configuredModel);
      if (model && !models.has(model.id)) models.set(model.id, model);
    }
    cursor = cleanText(page.nextCursor, 4096);
    if (!cursor || seen.has(cursor)) break;
    seen.add(cursor);
  }
  return [...models.values()];
}

export async function resolveTurnModel(
  rpc: CodexRpc,
  config: CodexConfig,
  selection: CodexModelSelection,
  previous?: SavedModelOptions,
): Promise<CodexModelSelection> {
  const configuredModel = option(config.model);
  const configuredEffort = option(config.model_reasoning_effort);
  const previousModel = option(previous?.model);
  const previousEffort = option(previous?.reasoningEffort);
  if (
    !selection.model && !selection.effort &&
    ((!previousModel && !previousEffort) ||
      (previousModel === configuredModel && previousEffort === configuredEffort))
  ) return {};

  // A prior turn's explicit overrides persist. Resolve the effective default before
  // restoring it. A fresh all-default conversation can leave both fields unset.
  const catalog = await listCodexModels(rpc, config);
  const defaultModel = configuredModel ?? catalog.find((model) => model.isDefault)?.id;
  const requestedModel = selection.model ?? defaultModel;
  const model = catalog.find((candidate) => candidate.id === requestedModel);
  if (selection.model && !model) throw new Error("The selected Codex model is not available.");
  if (selection.effort && !model?.reasoningEfforts.includes(selection.effort)) {
    throw new Error("The selected Codex model does not support this reasoning effort.");
  }

  const useConfiguredEffort = requestedModel === defaultModel &&
    configuredEffort && (!model?.reasoningEfforts.length || model.reasoningEfforts.includes(configuredEffort));
  const defaultEffort = useConfiguredEffort ? configuredEffort : model?.defaultReasoningEffort;
  const nextModel = selection.model ??
    (previousModel && previousModel !== defaultModel ? defaultModel : undefined);
  const nextEffort = selection.effort ??
    ((selection.model || (previousEffort && previousEffort !== defaultEffort))
      ? defaultEffort : undefined);

  return {
    ...(nextModel ? { model: nextModel } : {}),
    ...(nextEffort ? { effort: nextEffort } : {}),
  };
}
