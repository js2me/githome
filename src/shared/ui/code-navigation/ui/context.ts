import { createContext } from 'solid-js';
import type { CodeNavigationVM } from '../model/vm';
export const CodeNavigationContext = createContext<CodeNavigationVM | null>(
  null,
);
