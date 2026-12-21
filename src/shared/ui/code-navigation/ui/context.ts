import { createContext } from 'react';
import type { CodeNavigationVM } from '../model/vm';

export const CodeNavigationContext = createContext<CodeNavigationVM | null>(
  null,
);
