declare module '@loadable/component' {
  import { ComponentType } from 'react';

  interface LoadableComponent<P = {}> extends ComponentType<P> {
    load(): Promise<ComponentType<P>>;
    preload(): void;
  }

  interface LoadableOptions {
    fallback?: React.ReactElement | null;
    ssr?: boolean;
    cacheKey?: (props: any) => string;
    resolveComponent?: (component: any, props: any) => ComponentType<any>;
  }

  function loadable<P = {}>(
    loadFn: () => Promise<{ default: ComponentType<P> } | ComponentType<P>>,
    options?: LoadableOptions
  ): LoadableComponent<P>;

  export default loadable;
}
