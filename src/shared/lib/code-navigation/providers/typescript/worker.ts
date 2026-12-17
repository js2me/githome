import type { DefinitionRequest } from '../../core/types';
import { analyze } from './language-service';

self.onmessage = ({ data, ports }: MessageEvent<DefinitionRequest>) => {
  const [port] = ports;
  const read = (path: string) =>
    new Promise<string | null>((resolve, reject) => {
      port.onmessage = (event) =>
        event.data.cancel
          ? reject(new Error('Cancelled'))
          : resolve(event.data.text);
      port.postMessage({ path });
    });
  void analyze(data, read)
    .then(
      (definitions) => port.postMessage({ definitions }),
      () => port.postMessage({ error: true }),
    )
    .finally(() => port.close());
};
