import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { MotionConfig } from 'framer-motion';
import { StaticRouter } from 'react-router-dom/server';
import { AppRoutes } from './App';
import { TooltipProvider } from './components/ui/Primitives';
import {
  NOT_FOUND_META,
  type RouteSeoMeta,
  buildHomeJsonLdGraph,
  getRouteSeoMeta,
} from './lib/seo';

declare const __APP_VERSION__: string;

export interface PrerenderedRouteOutput {
  routePath: string;
  html: string;
  meta: RouteSeoMeta;
  jsonLd: Record<string, unknown> | null;
}

export function renderPublicRoute(pathname: string): PrerenderedRouteOutput {
  const is404 = pathname === '/404';
  const meta = is404 ? NOT_FOUND_META : getRouteSeoMeta(pathname, false);
  const appVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.0.0';
  const jsonLd = meta.includeJsonLd ? buildHomeJsonLdGraph(appVersion) : null;

  const html = ReactDOMServer.renderToString(
    <React.StrictMode>
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={300}>
          <StaticRouter location={pathname}>
            <AppRoutes forcePublic />
          </StaticRouter>
        </TooltipProvider>
      </MotionConfig>
    </React.StrictMode>
  );

  return {
    routePath: pathname,
    html,
    meta,
    jsonLd,
  };
}
