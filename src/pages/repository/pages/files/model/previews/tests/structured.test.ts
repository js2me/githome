import { describe, expect, it } from 'vitest';
import { parseGeoJson } from '../formats/geojson';
import { parseNotebook } from '../formats/notebook';
import { parseOpenApi } from '../formats/openapi';
import { filePreviewKind } from '../kind';
import { loadStaticPreview } from '../load';

describe('Repository document types', () => {
  it.each([
    ['guide.MKDN', 'markdown'],
    ['notes.rmd', 'markdown'],
    ['posts/test.mdown', 'markdown'],
    ['overview.MKD', 'markdown'],
    ['guide.MD', 'markdown'],
    ['intro.markdown', 'markdown'],
    ['API.openAPI.Yml', 'openapi'],
    ['docs/swagger_demo.json', 'openapi'],
    ['api/swagger.yaml', 'openapi'],
    ['openapi/spec.json', undefined],
    ['config.yml', undefined],
    ['format.md.txt', undefined],
    ['notes.ipynb', 'notebook'],
    ['data.GEOJSON', 'geojson'],
    ['diagram.mermaid', 'mermaid'],
    ['diagram.mmd', undefined],
    ['file.adoc', 'markup'],
    ['doc.rst', 'markup'],
    ['guide.mediawiki', 'markup'],
    ['README.org', 'markup'],
  ])('matches %s by filename', (name, kind) =>
    expect(filePreviewKind(name!)).toBe(kind),
  );
  it('offers source for invalid or oversized documents', async () => {
    await expect(
      loadStaticPreview({ name: 'a.ipynb', kind: 'notebook', text: '{}' }),
    ).resolves.toEqual({ type: 'error', message: 'preview.invalid' });
    await expect(
      loadStaticPreview({
        name: 'a.mermaid',
        kind: 'mermaid',
        text: 'a'.repeat(20001),
      }),
    ).resolves.toEqual({ type: 'error', message: 'preview.tooLarge' });
    await expect(
      loadStaticPreview({ name: 'doc.rst', kind: 'markup', text: 'a' }),
    ).resolves.toEqual({ type: 'error', message: 'preview.server' });
  });
});

describe('Offline OpenAPI summaries', () => {
  it('resolves URL-encoded local parameters and response metadata without external references', async () => {
    const doc = await parseOpenApi(
      `openapi: 3.0.3
info:
  title: Check
paths:
  /notes:
    parameters:
      - $ref: "#/components/parameters/a~1b"
    post:
      summary: Send a note
      tags: [notes]
      requestBody:
        content:
          application/json:
            schema:
              $ref: "#/components/schemas/Note"
      responses:
        "201":
          description: Created
        "400":
          $ref: https://untrusted.invalid/errors.yaml
components:
  parameters:
    a/b:
      name: orderId
      required: true
      in: query
      schema:
        type: integer
`,
      false,
    );
    expect(doc.routes).toEqual([
      expect.objectContaining({
        path: '/notes',
        method: 'POST',
        summary: 'Send a note',
        parameters: [
          expect.objectContaining({
            name: 'orderId',
            required: true,
            type: 'integer',
          }),
        ],
        body: ['application/json · #/components/schemas/Note'],
        responses: [
          { code: '201', description: 'Created', type: '' },
          {
            code: '400',
            description: 'https://untrusted.invalid/errors.yaml',
            type: '',
          },
        ],
      }),
    ]);
  });
  it('supports Swagger 2 and per-operation overrides', async () => {
    const doc = await parseOpenApi(
      JSON.stringify({
        swagger: '2.0',
        host: 'demo.local',
        basePath: '/v2',
        info: { title: 'Sample' },
        paths: {
          '/items': {
            parameters: [{ name: 'key', in: 'query', type: 'string' }],
            get: {
              parameters: [
                { name: 'key', in: 'query', type: 'integer', required: true },
              ],
              responses: {
                '200': {
                  description: 'OK',
                  schema: { type: 'array', items: { type: 'string' } },
                },
              },
            },
          },
        },
      }),
      true,
    );
    expect(doc.host).toBe('demo.local/v2');
    expect(doc.routes[0].parameters).toMatchObject([
      { type: 'integer', required: true },
    ]);
    expect(doc.routes[0].responses[0].type).toBe('string[]');
  });
  it.each([
    'openapi: 3.0.0\ninfo: &a {alias: *a}\npaths: {}',
    'openapi: 3.0.0\ninfo: !!js/function "fn"\npaths: {}',
    '{',
    '---\nopenapi: 3.1.0\ninfo: {}\npaths: {}\n---\n{}',
  ])('blocks invalid or active YAML %s', async (text) => {
    await expect(parseOpenApi(text, false)).rejects.toThrow();
  });
});

describe('Notebook previews', () => {
  it('takes text alternatives, inert errors and raster data only', () => {
    const file = parseNotebook(
      JSON.stringify({
        nbformat: 4,
        cells: [
          {
            cell_type: 'code',
            source: ['a', 'b'],
            execution_count: 2,
            outputs: [
              {
                output_type: 'display_data',
                data: { 'text/html': '<script>', 'text/plain': ['fallback'] },
              },
              {
                output_type: 'display_data',
                data: { 'application/javascript': 'alert(1)' },
              },
              {
                output_type: 'display_data',
                data: { 'image/png': 'https://untrusted.invalid/image.png' },
              },
              {
                output_type: 'display_data',
                data: { 'image/svg+xml': '<svg onload="..."/>' },
              },
              {
                output_type: 'display_data',
                data: { 'image/png': 'iVBORw0KGgo=' },
              },
              {
                output_type: 'error',
                traceback: ['\x1b[31mError\x1b[0m', 'here'],
              },
            ],
          },
        ],
      }),
    );
    expect(file.cells[0]).toMatchObject({
      source: 'ab',
      count: '2',
      outputs: [
        { type: 'text', content: 'fallback' },
        { type: 'unsupported' },
        { type: 'unsupported' },
        { type: 'unsupported' },
        { type: 'image', content: 'data:image/png;base64,iVBORw0KGgo=' },
        { type: 'error', content: 'Error\nhere' },
      ],
    });
  });
  it('reads legacy worksheets and headings', () => {
    const file = parseNotebook(
      JSON.stringify({
        nbformat: 3,
        worksheets: [
          {
            cells: [
              { cell_type: 'heading', level: 3, source: 'Title' },
              { cell_type: 'code', prompt_number: 4, input: 'x' },
            ],
          },
        ],
      }),
    );
    expect(file.cells).toMatchObject([
      { kind: 'markdown', source: '### Title' },
      { kind: 'code', count: '4', source: 'x' },
    ]);
  });
});

describe('GeoJSON geometry', () => {
  it('fits date-line crossings, polygon holes and mixed geometry', () => {
    const outline = [
      [178, 1],
      [-178, 1],
      [-178, -1],
      [178, -1],
      [178, 1],
    ];
    const hole = [
      [179, 0.5],
      [-179, 0.5],
      [-179, -0.5],
      [179, -0.5],
      [179, 0.5],
    ];
    const map = parseGeoJson(
      JSON.stringify({
        type: 'GeometryCollection',
        geometries: [
          { type: 'MultiPolygon', coordinates: [[outline, hole]] },
          { type: 'MultiLineString', coordinates: [outline] },
          {
            type: 'MultiPoint',
            coordinates: [
              [179, 0],
              [-179, 0],
            ],
          },
        ],
      }),
    );
    expect(map.west).toBe(178);
    expect(map.east).toBe(-178);
    expect(map.features[0].paths.map(({ type }) => type)).toEqual([
      'area',
      'line',
      'point',
    ]);
    expect(map.features[0].paths[0].d).toContain('ZM');
  });
  it.each([
    { type: 'Point', coordinates: [999, 0] },
    { type: 'Point', coordinates: [0, 'y'] },
    {
      type: 'Polygon',
      coordinates: [
        [
          [1, 2],
          [2, 3],
          [3, 4],
          [5, 6],
        ],
      ],
    },
    { type: 'Point', crs: 'custom', coordinates: [0, 0] },
    { type: 'FeatureCollection', features: [] },
  ])('rejects ambiguous geography %o', (geometry) => {
    expect(() => parseGeoJson(JSON.stringify(geometry))).toThrow();
  });
});
