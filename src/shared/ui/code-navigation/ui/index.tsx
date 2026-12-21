import { withPropsViewModel } from 'mobx-view-model-react';
import { createPortal } from 'react-dom';
import { CodeNavigationVM } from '../model/vm';
import { DefinitionPreview } from './components/definition-preview';
import { CodeNavigationContext } from './context';
import './styles.css';

export const CodeNavigation = withPropsViewModel(
  CodeNavigationVM,
  ({ model }) => (
    <CodeNavigationContext.Provider value={model}>
      <div
        className="contents"
        onMouseMove={model.handle}
        onMouseLeave={model.clear}
        onClick={model.handle}
      >
        {model.payload.children}
        {model.current &&
          createPortal(
            <DefinitionPreview
              entry={model.current}
              close={model.close}
              back={model.canGoBack ? model.back : undefined}
              select={model.select}
              selectView={model.selectView}
              selectReference={model.selectReference}
              navigation={model}
            />,
            document.body,
          )}
      </div>
    </CodeNavigationContext.Provider>
  ),
);
