import { createContext, type JSX, useContext } from 'solid-js';
import type { GitLabConnection } from '../../../lib/gitlab/connection/connection';

const GitLabConnectionContext = createContext<() => GitLabConnection | null>(
  () => null,
);
export const GitLabConnectionProvider = (props: {
  connection: GitLabConnection | null;
  children: JSX.Element;
}) => {
  return (
    <GitLabConnectionContext.Provider value={() => props.connection}>
      {props.children}
    </GitLabConnectionContext.Provider>
  );
};
export const useGitLabConnection = () => useContext(GitLabConnectionContext);
