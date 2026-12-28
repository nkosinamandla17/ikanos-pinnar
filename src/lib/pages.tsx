import { lazy, useState, type ComponentType } from "react";
import { matchPath } from "react-router-dom";

type Load = () => Promise<{ default: ComponentType }>;
const loaders: [pattern: string, load: () => Promise<unknown>][] = [];

/**
 * A page whose code loads when it is opened, which keeps the first visit small on mobile data.
 * Unlike plain `lazy`, one that was loaded beforehand shows straight away, without "Loading…" first.
 */
export const page = (pattern: string, load: Load) => {
  let ready: ComponentType | undefined;
  loaders.push([pattern, () => load().then((m) => { ready = m.default; })]);
  const Later = lazy(load);
  return () => {
    const [View] = useState<ComponentType>(() => ready ?? Later);
    return <View />;
  };
};

export const loadPage = (pathname: string) => Promise.all(loaders.filter(([pattern]) => matchPath(pattern, pathname)).map(([, load]) => load()));
