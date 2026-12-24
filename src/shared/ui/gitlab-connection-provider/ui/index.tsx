import { createContext, type JSX, useContext } from 'solid-js';
import type { GitLabConnection } from '../../../lib/gitlab/connection/connection';

const GitLabConnectionContext = createContext<() => GitLabConnection | null>(
  () => null,
);
export const GitLabConnectionProvider = (_props: {
  connection: GitLabConnection | null;
  children: JSX.Element;
}) => {
  return (
    <GitLabConnectionContext.Provider value={() => _props.connection}>
      {_props.children}
    </GitLabConnectionContext.Provider>
  );
};
export const useGitLabConnection = () => useContext(GitLabConnectionContext);
