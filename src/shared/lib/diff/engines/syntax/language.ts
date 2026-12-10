import { describeCssSyntax } from './formats/css';
import { describeJsonSyntax } from './formats/json';
import { describeMarkupSyntax } from './formats/markup';
import { describeYamlSyntax } from './formats/yaml';
import { describeGoSyntax } from './go';
import { describeJavaScriptSyntax } from './javascript';
import { describePythonSyntax } from './python';

export type DescribeLineSyntax = (
  text: string,
) => { kind: string; name?: string | null } | undefined;

const languages: {
  id: string;
  path: RegExp;
  describe: DescribeLineSyntax;
}[] = [
  { id: 'html', path: /\.html?$/i, describe: describeMarkupSyntax },
  {
    id: 'svg',
    path: /\.svg$/i,
    describe: (line) => describeMarkupSyntax(line, true),
  },
  { id: 'css', path: /\.css$/i, describe: describeCssSyntax },
  { id: 'json', path: /\.json$/i, describe: describeJsonSyntax },
  { id: 'yaml', path: /\.ya?ml$/i, describe: describeYamlSyntax },
  { id: 'python', path: /\.(?:py|pyi|pyw)$/i, describe: describePythonSyntax },
  { id: 'go', path: /\.go$/i, describe: describeGoSyntax },
  {
    id: 'javascript',
    path: /\.[cm]?[jt]s$/i,
    describe: describeJavaScriptSyntax,
  },
  {
    id: 'jsx',
    path: /\.[jt]sx$/i,
    describe: (line) => describeJavaScriptSyntax(line, true),
  },
];

export const getLineSyntax = (path: string) =>
  languages.find((language) => language.path.test(path));
