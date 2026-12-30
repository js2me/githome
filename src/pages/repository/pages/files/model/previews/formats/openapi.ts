import {
  bounded,
  checkTree,
  invalid,
  type ObjectValue,
  object,
  string,
} from './common';

const methods = new Set([
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
]);
const record = (value: unknown) => object(value) ?? {};
const values = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

function reference(data: ObjectValue, entry: unknown) {
  const node = record(entry);
  const ref = string(node.$ref);
  if (!ref.startsWith('#/')) return node;
  let item: unknown = data;
  for (const part of ref.slice(2).split('/')) {
    const key = part.replaceAll('~1', '/').replaceAll('~0', '~');
    const scope = object(item);
    if (!scope || !Object.hasOwn(scope, key)) return node;
    item = scope[key];
  }
  return object(item) ?? node;
}

function describeSchema(item: ObjectValue) {
  const schema = object(item.schema) ?? item;
  const type = string(schema.type);
  const format = string(schema.format);
  if (schema.$ref) return string(schema.$ref);
  if (type === 'array') {
    const child = record(schema.items);
    return `${string(child.$ref) || string(child.type) || '…'}[]`;
  }
  return [type, format].filter(Boolean).join(' · ');
}

export interface ApiRoute {
  method: string;
  path: string;
  summary: string;
  description: string;
  operationId: string;
  deprecated: boolean;
  parameters: {
    name: string;
    location: string;
    type: string;
    description: string;
    required: boolean;
  }[];
  body: string[];
  responses: { code: string; description: string; type: string }[];
}

export async function parseOpenApi(text: string, json: boolean) {
  bounded(text.length, 2 * 1024 * 1024);
  let parsed: unknown;
  if (json) parsed = JSON.parse(text);
  else {
    const yaml = await import('js-yaml');
    parsed = yaml.load(text, { schema: yaml.JSON_SCHEMA, maxDepth: 64 });
  }
  checkTree(parsed);
  const data = record(parsed);
  const version = string(data.openapi) || string(data.swagger);
  if (
    !/^(?:3\.\d+|2\.0)(?:\.\d+)?(?:-.+)?$/.test(version) ||
    !object(data.info) ||
    !object(data.paths)
  )
    invalid();
  const info = record(data.info);
  const routes: ApiRoute[] = [];
  let rendered = 0;
  let rows = 0;
  const count = (...fields: string[]) => {
    bounded(++rows, 12000);
    for (const field of fields) rendered += field.length;
    bounded(rendered, 4 * 1024 * 1024);
  };
  const formats = (content: unknown) =>
    Object.entries(record(content)).map(([mime, field]) => {
      const type = describeSchema(record(field));
      count(mime, type);
      return [mime, type].filter(Boolean).join(' · ');
    });
  for (const [path, definition] of Object.entries(record(data.paths))) {
    if (!path.startsWith('/')) continue;
    const item = reference(data, definition);
    for (const [key, operation] of Object.entries(item)) {
      if (!methods.has(key) || !object(operation)) continue;
      bounded(routes.length + 1, 500);
      const op = record(operation);
      const raw = [...values(item.parameters), ...values(op.parameters)];
      const parameters = new Map<string, ApiRoute['parameters'][number]>();
      for (const param of raw) {
        const field = reference(data, param);
        const name = string(field.name) || string(field.$ref);
        const location = string(field.in);
        const type = field.$ref ? '' : describeSchema(field);
        const description = string(field.description);
        count(name, location, type, description);
        parameters.set(JSON.stringify([name, location]), {
          name,
          location,
          type,
          description,
          required: field.required === true,
        });
      }
      const request = reference(data, op.requestBody);
      const body = formats(request.content);
      const responses = Object.entries(record(op.responses)).map(
        ([code, value]) => {
          const response = reference(data, value);
          const type =
            formats(response.content).join(', ') ||
            (object(response.schema) ? describeSchema(response) : '');
          const description =
            string(response.description) || string(response.$ref);
          count(code, description, type);
          return { code, description, type };
        },
      );
      const route = {
        method: key.toUpperCase(),
        path,
        summary: string(op.summary),
        description: string(op.description),
        operationId: string(op.operationId),
        deprecated: op.deprecated === true,
        parameters: [...parameters.values()],
        body,
        responses,
      };
      count(path, route.summary, route.description, route.operationId);
      routes.push(route);
    }
  }
  return {
    type: 'openapi' as const,
    version,
    title: string(info.title),
    release: string(info.version),
    description: string(info.description),
    servers: values(data.servers)
      .map((item) => string(object(item)?.url))
      .filter(Boolean),
    host: string(data.host) + string(data.basePath),
    routes,
  };
}

export type OpenApiDocument = Awaited<ReturnType<typeof parseOpenApi>>;
