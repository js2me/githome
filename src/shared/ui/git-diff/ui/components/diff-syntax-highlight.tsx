import { createContext, type JSX, useContext } from 'solid-js';
import { bindElement } from '@/shared/lib/solid/dom';
import type { FileDiffHighlighting } from '../../model/file-git-diff/content/highlighting';

const DiffSyntaxHighlightContext = createContext<FileDiffHighlighting | null>(
  null,
);
const PreviousDiffSyntaxHighlightContext =
  createContext<FileDiffHighlighting | null>(null);
type DiffSyntaxHighlightProviderProps = {
  highlighting: FileDiffHighlighting;
  children: JSX.Element;
} & (
  | {
      previousHighlighting?: undefined;
      attach?: undefined;
    }
  | {
      previousHighlighting: FileDiffHighlighting;
      attach: (element: HTMLDivElement | null) => void;
    }
);
export const DiffSyntaxHighlightProvider = (
  props: DiffSyntaxHighlightProviderProps,
) => {
  return (
    <DiffSyntaxHighlightContext.Provider value={props.highlighting}>
      <PreviousDiffSyntaxHighlightContext.Provider
        value={props.previousHighlighting ?? null}
      >
        <div
          ref={(element) =>
            bindElement(
              element,
              () => props.attach ?? props.highlighting.attach,
            )
          }
          class="contents"
        >
          {props.children}
        </div>
      </PreviousDiffSyntaxHighlightContext.Provider>
    </DiffSyntaxHighlightContext.Provider>
  );
};
export const useDiffSyntaxHighlight = (side?: 'old' | 'new') => {
  const current = useContext(DiffSyntaxHighlightContext);
  const previous = useContext(PreviousDiffSyntaxHighlightContext);
  return side === 'old' ? (previous ?? current) : current;
};
