import { createContext } from 'solid-js';

// The GitLab MR page owns these actions. Standalone diffs and other forges don't provide them.
export const DiscussionActions =
  createContext<
    (
      discussionId: string,
      rootId: number,
    ) =>
      | {
          href: string;
          disabled: boolean;
          followUp?: () => void;
        }
      | undefined
  >();
