import {
  actionBound,
  computed,
  observable,
  observableRef,
  reaction,
} from 'mobx';
import { createRef } from 'yummies/mobx';
import { VM } from '@/shared/lib/view-models/vm';
import type { PipelineDetailsDialogVM } from '../details-dialog';
import type { PipelineDependency } from './graph-layout';

type Path = PipelineDependency & { path: string };

export class PipelineGraphVM extends VM<{
  details: PipelineDetailsDialogVM;
  detailsId: string;
}> {
  @observable accessor previous = false;
  @observable accessor next = false;
  @observableRef accessor paths: Path[] = [];
  @observable private accessor hovered: number | undefined;
  @observable private accessor focused: number | undefined;
  private frame = 0;

  readonly viewport = createRef<HTMLDivElement>({
    onSet: this.scheduleMeasure,
  });
  readonly canvas = createRef<HTMLDivElement>({ onSet: this.scheduleMeasure });

  @computed get dependencyView() {
    return this.payload.details.graphView === 'dependencies';
  }

  @computed get highlighted() {
    const active = this.hovered ?? this.focused;
    const visited = new Set<number>();
    if (active == null || !this.dependencyView) return visited;
    const incoming = new Map<number, number[]>();
    for (const { from, to } of this.payload.details.dependencyLayout
      .dependencies) {
      const parents = incoming.get(to);
      if (parents) parents.push(from);
      else incoming.set(to, [from]);
    }
    const pending = [active];
    while (pending.length) {
      const id = pending.pop();
      if (id == null || visited.has(id)) continue;
      visited.add(id);
      pending.push(...(incoming.get(id) ?? []));
    }
    return visited;
  }

  @actionBound hover(target: EventTarget | null) {
    this.hovered = this.jobAt(target);
  }

  @actionBound focus(target: EventTarget | null) {
    this.focused = this.jobAt(target);
  }

  private jobAt(target: EventTarget | null) {
    if (!(target instanceof Element)) return;
    return (
      Number(
        target.closest<HTMLElement>('[data-pipeline-job-id]')?.dataset
          .pipelineJobId,
      ) || undefined
    );
  }

  @actionBound measureScroll() {
    const view = this.viewport.current;
    if (!view) return;
    this.previous = view.scrollLeft > 1;
    this.next = view.scrollLeft + view.clientWidth < view.scrollWidth - 1;
  }

  scrollBy(direction: -1 | 1) {
    const view = this.viewport.current;
    if (view) view.scrollBy({ left: direction * view.clientWidth * 0.8 });
  }

  @actionBound private measure() {
    this.measureScroll();
    const content = this.canvas.current;
    if (!content || !this.dependencyView) {
      if (this.paths.length) this.paths = [];
      return;
    }
    const nodes = new Map<number, HTMLElement>();
    for (const node of content.querySelectorAll<HTMLElement>(
      '[data-pipeline-job-id]',
    )) {
      nodes.set(Number(node.dataset.pipelineJobId), node);
    }
    const box = content.getBoundingClientRect();
    const paths = this.payload.details.dependencyLayout.dependencies.flatMap(
      ({ from, to }) => {
        const start = nodes.get(from)?.getBoundingClientRect();
        const end = nodes.get(to)?.getBoundingClientRect();
        if (!start || !end) return [];
        const x1 = start.right - box.left;
        const y1 = (start.top + start.bottom) / 2 - box.top;
        const x2 = end.left - box.left;
        const y2 = (end.top + end.bottom) / 2 - box.top;
        const middle = (x1 + x2) / 2;
        return [
          {
            from,
            to,
            path: `M ${x1} ${y1} C ${middle} ${y1} ${middle} ${y2} ${x2} ${y2}`,
          },
        ];
      },
    );
    if (
      paths.length !== this.paths.length ||
      paths.some(({ from, to, path }, index) => {
        const previous = this.paths[index];
        return (
          previous.from !== from || previous.to !== to || previous.path !== path
        );
      })
    )
      this.paths = paths;
  }

  @actionBound private scheduleMeasure() {
    if (this.frame || this.unmountSignal.aborted) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.measure();
    });
  }

  willMount() {
    const resize = new ResizeObserver(this.scheduleMeasure);
    const mutation = new MutationObserver(this.scheduleMeasure);
    reaction(
      () => [this.viewport.current, this.canvas.current] as const,
      ([view, content]) => {
        resize.disconnect();
        mutation.disconnect();
        if (view) resize.observe(view);
        if (content) {
          resize.observe(content);
          mutation.observe(content, { childList: true, subtree: true });
        }
        this.scheduleMeasure();
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
    reaction(
      () => this.dependencyView,
      () => {
        this.hover(null);
        this.focus(null);
        this.viewport.current?.scrollTo({ left: 0 });
        this.scheduleMeasure();
      },
      { signal: this.unmountSignal },
    );
    reaction(
      () => this.payload.details.dependencyLayout.dependencies,
      this.scheduleMeasure,
      { signal: this.unmountSignal },
    );
    this.unmountSignal.addEventListener(
      'abort',
      () => {
        resize.disconnect();
        mutation.disconnect();
        cancelAnimationFrame(this.frame);
      },
      { once: true },
    );
  }
}
