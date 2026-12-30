# Порядок обновления пропсов в xmob и Solid

При переходе с проекта на новый форк в GitHome возникала ошибка `Cannot read properties of null (reading 'id')` в геттере `projectId`. Путь в стеке проходил через `allPropsAsPayload` и `resolvePayload` в `mobx-view-model-solid`. После привязки дочернего компонента к конкретным объектам проекта и README через `Show keyed` переход проходит без ошибки. Этот сценарий проверяет [браузерный тест форков](../scripts/browser/home/access/forks.mjs).

В `@xmob/solid 0.1.6` каждое уведомление сразу обновляет отдельный сигнал Solid. Эффект дочернего компонента успевает выполниться до того, как xmob уведомит родителя. Иногда родитель получает уведомление только после следующей реакции xmob.

[Исправление в xmob #32](https://github.com/js2me/xmob/pull/32) собирает обновления до опустошения очереди реакций и передаёт их в один синхронный `batch` Solid. В GitHome установлены `@xmob/core 0.1.10`, `@xmob/solid 0.1.7` и `@xmob/vite-plugin 0.1.8`. В Chrome с опубликованными пакетами прошли и пример ниже, и переход в новый форк без локальной защиты. В приложении оставлен `Show keyed`, чтобы связать время жизни компонента с конкретным проектом.

## Как воспроизвести на старых версиях

Проверено в Chrome с `@xmob/core 0.1.9`, `@xmob/solid 0.1.6`, `solid-js 1.9.21` и `vite 7.3.5`. Результат одинаков с `@xmob/vite-plugin 0.1.7` и с одним `vite-plugin-solid`. В обычном клиентском проекте Solid создайте два файла.

В `child.tsx` эффект читает все пропсы при обновлении.

```tsx
import { createEffect, onCleanup } from 'solid-js';

export function Child(props: { id: number }) {
  createEffect(() => console.log('child', { ...props }.id));
  onCleanup(() => console.log('dispose'));
  return <span>README</span>;
}
```

В `index.tsx` условие показа и пропс зависят от разных полей.

```tsx
import { observable, runInAction } from '@xmob/core';
import { enableObservableTracking } from '@xmob/solid';
import { render } from 'solid-js/web';
import { Child } from './child';

enableObservableTracking();
const state = observable({
  project: { id: 77 } as { id: number } | null,
  readme: true,
});

function reset() {
  runInAction(() => {
    state.project = null;
    state.readme = false;
  });
}

render(
  () => <div>{state.readme && <Child id={state.project!.id} />}</div>,
  document.getElementById('root')!,
);

setTimeout(reset, 0);
```

В начале в консоли видно `child 77`. При сбросе эффект успевает прочитать `state.project.id` у уже пустого проекта. Дочерний компонент исчезает, но приложение получает исключение. В таблице каждая строка описывает отдельный запуск с начальным состоянием.

| Изменение в примере | Результат |
|---|---|
| Только `runInAction`, первым сбросить `project` | TypeError |
| Сначала сбросить `readme` | Без ошибки |
| Вызвать `batch(reset)` из `solid-js` | Без ошибки |
| Два сигнала Solid, оба сбросить внутри `batch`, первым сбросить проект | Без ошибки |
| Передавать объект из `Show keyed` | Без ошибки |

## Решение в GitHome

В [обзоре проекта](../src/pages/repository/ui/index.tsx) дочерние компоненты получают данные конкретного проекта и файла. Упрощённый вариант выглядит так.

```tsx
<Show when={state.project} keyed>
  {(project) => state.readme && <Child id={project.id} />}
</Show>
```

При смене объекта Solid размонтирует предыдущий блок. Пропс старого ребёнка по-прежнему обращается к тому проекту, для которого он был создан. Решение не зависит от порядка сброса полей.
