import { expect, it } from 'vitest';
import { getLineSyntax } from './language';

it.each([
  [
    'handler.pyi',
    'async def handle(request: Request): # stub',
    'FunctionDefinition',
    'handle',
  ],
  ['model.py', 'class Model(Base):', 'ClassDefinition', 'Model'],
  [
    'handler.go',
    'func (h *Handler) Handle(req Request) error { // note',
    'MethodDecl',
    'Handle',
  ],
  ['model.go', 'type Model[T any] struct {', 'TypeDecl', 'Model'],
])('recognizes a declaration header in %s', (path, line, kind, name) => {
  expect(getLineSyntax(path)?.describe(line)).toEqual({ kind, name });
});

it.each(['handler.py', 'handler.go'])(
  'does not classify an incomplete call in %s',
  (path) => {
    expect(getLineSyntax(path)?.describe('  validate(value,')).toBeUndefined();
  },
);

it.each([
  ['view.html', '<SECTION class="layout">', 'OpenTag', 'section'],
  ['view.htm', '</section>', 'CloseTag', 'section'],
  ['view.html', 'aria-label="Preview"', 'Attribute', 'aria-label'],
  ['badge.svg', '<linearGradient id="badge">', 'OpenTag', 'linearGradient'],
  ['badge.svg', '<use xlink:href="#badge"/>', 'OpenTag', 'use'],
  ['badge.svg', '</linearGradient>', 'CloseTag', 'linearGradient'],
  ['view.css', '.layout:hover, .box {', 'RuleSet', '.layout:hover, .box'],
  ['view.css', '--accent: #fff;', 'Declaration', '--accent'],
  ['view.css', 'COLOR: var(--accent);', 'Declaration', 'color'],
  ['settings.json', '"features": [', 'Property', '"features"'],
  ['settings.json', '"settings": {', 'Property', '"settings"'],
  ['settings.json', '"theme": "system",', 'Property', '"theme"'],
  ['settings.yaml', 'steps: # note', 'BlockMapping', 'steps'],
  ['settings.yml', '- name: build', 'SequenceMapping', 'name'],
  ['settings.yml', 'config: [', 'BlockMapping', 'config'],
])('recognizes the structural role in %s for %s', (path, line, kind, name) => {
  expect(getLineSyntax(path)?.describe(line)).toEqual({ kind, name });
});
