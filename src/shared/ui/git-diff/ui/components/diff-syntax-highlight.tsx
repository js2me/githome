import { createContext, type ReactNode, useContext } from 'react';
import type { FileDiffHighlighting } from '../../model/file-git-diff/content/highlighting';

const DiffSyntaxHighlightContext = createContext<FileDiffHighlighting | null>(
  null,
);
const PreviousDiffSyntaxHighlightContext =
  createContext<FileDiffHighlighting | null>(null);

type DiffSyntaxHighlightProviderProps = {
  highlighting: FileDiffHighlighting;
  children: ReactNode;
} & (
  | { previousHighlighting?: undefined; attach?: undefined }
  | {
      previousHighlighting: FileDiffHighlighting;
      attach: (element: HTMLDivElement | null) => void;
    }
);

export const DiffSyntaxHighlightProvider = ({
  highlighting,
  previousHighlighting,
  attach,
  children,
}: DiffSyntaxHighlightProviderProps) => (
  <DiffSyntaxHighlightContext.Provider value={highlighting}>
    <PreviousDiffSyntaxHighlightContext.Provider
      value={previousHighlighting ?? null}
    >
      <div ref={attach ?? highlighting.attach} className="contents">
        {children}
      </div>
    </PreviousDiffSyntaxHighlightContext.Provider>
  </DiffSyntaxHighlightContext.Provider>
);

export const useDiffSyntaxHighlight = (side?: 'old' | 'new') => {
  const current = useContext(DiffSyntaxHighlightContext);
  const previous = useContext(PreviousDiffSyntaxHighlightContext);
  return side === 'old' ? (previous ?? current) : current;
};
