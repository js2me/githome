import { createContext, type ReactNode, useContext } from 'react';
import type { FileDiffHighlighting } from '../../model/file-git-diff/content/highlighting';

const DiffSyntaxHighlightContext = createContext<FileDiffHighlighting | null>(
  null,
);

export const DiffSyntaxHighlightProvider = ({
  highlighting,
  children,
}: {
  highlighting: FileDiffHighlighting;
  children: ReactNode;
}) => (
  <DiffSyntaxHighlightContext.Provider value={highlighting}>
    <div ref={highlighting.attach} className="contents">
      {children}
    </div>
  </DiffSyntaxHighlightContext.Provider>
);

export const useDiffSyntaxHighlight = () =>
  useContext(DiffSyntaxHighlightContext);
