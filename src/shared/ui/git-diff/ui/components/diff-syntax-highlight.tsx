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
  _props: DiffSyntaxHighlightProviderProps,
) => {
  return (
    <DiffSyntaxHighlightContext.Provider value={_props.highlighting}>
      <PreviousDiffSyntaxHighlightContext.Provider
        value={_props.previousHighlighting ?? null}
      >
        <div
          ref={(element) =>
            bindElement(
              element,
              () => _props.attach ?? _props.highlighting.attach,
            )
          }
          class="contents"
        >
          {_props.children}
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
