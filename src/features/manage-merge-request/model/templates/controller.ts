import {
  createEffect,
  createResource,
  createSignal,
  on,
  onCleanup,
} from 'solid-js';
import { previewRefs } from '../compare/preview';
import type { ManageMergeRequestVM } from '../vm';
import type { DescriptionTemplate } from './catalog';
import { editorText } from './description';
import { expandVariables, fillBranches, hasVariables } from './variables';

export interface TemplateOptions {
  projectId: number;
  source: string;
  target: string;
  title: string;
  onPending: (pending: boolean) => void;
  onDraft: () => void;
  onApplied: () => void;
}

interface Proposal {
  id: string;
  name: string;
  text: string;
  previous: string;
}

// One controller per active target. Switching targets discards pending choices
// but retains the user's text and the dialog's cached template responses.
export function createTemplates(
  model: ManageMergeRequestVM,
  props: TemplateOptions,
) {
  const { description, connection, unmountSignal } = model;
  const projectId = props.projectId;
  const [catalog, { refetch }] = createResource(() =>
    model.templates.forProject(projectId, unmountSignal),
  );
  // Avoid subscribing the surrounding route's Suspense boundary to optional
  // requests. While they run, keep the dialog open and allow manual input.
  const options = () =>
    catalog.loading || catalog.error ? undefined : catalog();
  const [automatic, retry] = createResource(
    () => description.untouched && options()?.preferred,
    (item) => item.read(),
  );
  const [pending, setPending] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const [proposal, setProposal] = createSignal<Proposal>();
  let active = true;
  let expansion: AbortController | undefined;
  let retryAction: (() => Promise<void>) | undefined;
  const available = () =>
    active &&
    model.current &&
    !model.writing &&
    (model.request?.project_id ?? model.targetId) === projectId;
  const cancel = () => setProposal(undefined);
  const busy = () => pending() || !!proposal();
  createEffect(() =>
    props.onPending(
      busy() ||
        (description.untouched && (catalog.loading || automatic.loading)),
    ),
  );
  onCleanup(() => {
    active = false;
    expansion?.abort();
    props.onPending(false);
  });
  createEffect(
    on(
      [
        () => props.source,
        () => props.target,
        () => props.title,
        () => description.text,
      ],
      () => {
        expansion?.abort();
      },
    ),
  );
  createEffect(() => {
    if (!description.untouched || !available()) return;
    const value =
      automatic.loading || automatic.error ? undefined : automatic();
    description.prefill(
      fillBranches(value ?? '', props.source, props.target),
      value == null ? undefined : options()?.preferred?.id,
    );
    // A retry may update the baseline while the textarea still contains
    // the old default. Recheck history protection after Solid updates it.
    props.onDraft();
  });
  function apply(next: Proposal) {
    cancel();
    if (!available() || description.text !== next.previous) return;
    description.apply(next.text, next.id);
    props.onApplied();
  }
  async function choose(item: DescriptionTemplate) {
    if (busy() || !available()) return;
    setFailed(false);
    setPending(true);
    const original = description.text;
    try {
      const raw = await item.read();
      if (!available()) return;
      const text = editorText(
        !model.request && item === options()?.preferred
          ? fillBranches(raw, props.source, props.target)
          : raw,
      );
      const previous = description.text;
      const next = { id: item.id, name: item.name, text, previous };
      if ((previous || previous !== original) && previous !== text)
        setProposal(next);
      else apply(next);
    } catch {
      if (active) {
        retryAction = () => choose(item);
        setFailed(true);
      }
    } finally {
      if (active) setPending(false);
    }
  }
  const canExpand = () =>
    !model.request &&
    description.templateId === options()?.preferred?.id &&
    !!description.templateId &&
    hasVariables(description.text) &&
    !!previewRefs(model.project.id, projectId, props.source, props.target);
  async function expand() {
    if (busy() || !available() || !canExpand()) return;
    const previous = description.text;
    const id = description.templateId!;
    const controller = new AbortController();
    expansion = controller;
    const signal = AbortSignal.any([
      controller.signal,
      unmountSignal,
      AbortSignal.timeout(30_000),
    ]);
    setFailed(false);
    setPending(true);
    try {
      const text = await expandVariables(
        previous,
        connection,
        {
          projectId: model.project.id,
          targetId: projectId,
          source: props.source,
          target: props.target,
          title: props.title,
          autoClose: options()?.autoClose,
        },
        signal,
      );
      if (!signal.aborted && available() && description.text === previous)
        apply({ id, text, previous, name: '' });
    } catch {
      if (!controller.signal.aborted && active) {
        retryAction = expand;
        setFailed(true);
      }
    } finally {
      if (active) setPending(false);
    }
  }
  return {
    options,
    choose,
    apply,
    cancel,
    busy,
    proposal,
    expand,
    canExpand,
    loading: () => catalog.loading || automatic.loading || pending(),
    failed: () => !!(catalog.error || automatic.error || failed()),
    retry: () => {
      setFailed(false);
      if (catalog.error) void refetch();
      else if (automatic.error) void retry.refetch();
      else void retryAction?.();
    },
  };
}
