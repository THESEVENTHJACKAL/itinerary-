import * as Sentry from '@sentry/nextjs';

const environment = process.env.VERCEL_ENV ?? process.env.NODE_ENV;
const isDev = environment === 'development';

Sentry.init({
  dsn: process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment,
  release: process.env.VERCEL_GIT_COMMIT_SHA || undefined,

  // Tracing: 100% in development, 10% in production
  tracesSampleRate: isDev ? 1.0 : 0.1,

  integrations: [
    Sentry.consoleLoggingIntegration({
      levels: isDev ? ['log', 'info', 'warn', 'error'] : ['warn', 'error'],
    }),
  ],
});
