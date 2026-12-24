import { ViewModelsContext } from 'mobx-view-model-react';
import {
  enableObservableTracking,
  ViewModelsProvider,
} from 'mobx-view-model-solid';
import { Component, type ContextType, createRef } from 'react';
import {
  createComponent,
  createSignal,
  type Component as SolidComponent,
} from 'solid-js';
import { render } from 'solid-js/web';

enableObservableTracking();

// One Solid owner per migrated subtree. React commits update the payload
// without replacing the Solid root, focused input or ViewModel.
export class SolidHost<P extends object> extends Component<{
  view: SolidComponent<{ payload: P }>;
  payload: P;
}> {
  static contextType = ViewModelsContext;
  declare context: ContextType<typeof ViewModelsContext>;
  private host = createRef<HTMLDivElement>();
  private dispose?: () => void;
  private update?: (payload: P) => void;

  private store?: ContextType<typeof ViewModelsContext>;

  componentDidMount() {
    this.mountView();
  }

  private mountView() {
    const [payload, setPayload] = createSignal(this.props.payload);
    this.update = (next) => setPayload(() => next);
    const { view } = this.props;
    const store = this.context;
    this.store = store;
    this.dispose = render(
      () =>
        createComponent(ViewModelsProvider, {
          value: store,
          get children() {
            return createComponent(view, {
              get payload() {
                return payload();
              },
            });
          },
        }),
      this.host.current!,
    );
  }

  componentDidUpdate(previous: Readonly<typeof this.props>) {
    if (previous.view !== this.props.view || this.context !== this.store) {
      this.dispose?.();
      this.mountView();
      return;
    }
    this.update?.(this.props.payload);
  }

  componentWillUnmount() {
    this.dispose?.();
  }

  render() {
    return <div className="contents" ref={this.host} />;
  }
}
