import * as Sentry from '@sentry/nextjs';

const environment = process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV;
const isDev = environment === 'development';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment,
  release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA || undefined,

  // Tracing: 100% in development, 10% in production
  tracesSampleRate: isDev ? 1.0 : 0.1,

  integrations: [
    // Session Replay: 10% of all sessions, 100% of sessions with an error
    Sentry.replayIntegration(),
    // Structured console logs linked to traces and errors
    Sentry.consoleLoggingIntegration({
      levels: isDev ? ['log', 'info', 'warn', 'error'] : ['warn', 'error'],
    }),
  ],

  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
