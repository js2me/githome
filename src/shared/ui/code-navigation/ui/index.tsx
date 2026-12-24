import { useCreateViewModel } from 'mobx-view-model-solid';
import { Portal } from 'solid-js/web';
import { CodeNavigationVM } from '../model/vm';
import { DefinitionPreview } from './components/definition-preview';
import { CodeNavigationContext } from './context';
import './styles.css';
export const CodeNavigation = (props: CodeNavigationVM['payload']) => {
  const model = useCreateViewModel(CodeNavigationVM, () => ({
    scope: props.scope,
    createSources: props.createSources,
    children: null,
  }));
  return (
    <CodeNavigationContext.Provider value={model}>
      <div
        class="contents"
        onMouseMove={model.handle}
        onMouseLeave={model.clear}
        onClick={model.handle}
      >
        {props.children}
        {model.current && (
          <Portal mount={document.body}>
            {
              <DefinitionPreview
                entry={model.current}
                close={model.close}
                back={model.canGoBack ? model.back : undefined}
                select={model.select}
                selectView={model.selectView}
                selectReference={model.selectReference}
                navigation={model}
              />
            }
          </Portal>
        )}
      </div>
    </CodeNavigationContext.Provider>
  );
};
