import { describe, expect, it } from 'vitest';
import { inferAiTask } from './infer-task';

describe('inferAiTask', () => {
  it.each([
    'Where is this code used?',
    'Could you please find the tests for clearSessionOnSignOut()?',
    'Show me the call sites for find()',
    '  А где вызывается clearSessionOnSignOut()? ',
    'В каком файле объявляется find()?',
    'Покажи все вызовы этой функции.',
    'И кто импортирует этот модуль?',
    'Où se trouve la définition de clearSessionOnSignOut ?',
    'Peux-tu chercher les appels à cette méthode ?',
    'Dans quels fichiers utilise-t-on ce composant ?',
    '这个方法在哪里定义？',
    '帮我查找这个函数的测试。',
  ])('routes a code lookup to search: %s', (question) => {
    expect(inferAiTask(question)).toBe('search');
  });

  it.each([
    '',
    'What does this change do?',
    'Could you find why this test is now failing?',
    'Show me how this code works.',
    'Зачем понадобилось это изменение?',
    'Как работает clearSessionOnSignOut()?',
    'Найди причину сбоя.',
    'Проверь, где возможна гонка.',
    'Qu’est-ce qui a changé ici ?',
    'Cherche pourquoi ça échoue.',
    '这个改动为什么要放在这里？',
    '帮我找出为什么这个分支不生效。',
  ])(
    'keeps explanation, investigation and default intent in discuss: %s',
    (question) => {
      expect(inferAiTask(question)).toBe('discuss');
    },
  );
});
