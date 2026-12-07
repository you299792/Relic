/** Crash reporting with Sentry. Off in development, and off until `SENTRY_DSN` is filled in. */
import * as Sentry from '@sentry/react-native';
import { SENTRY_DSN } from '../constants/config';

export const crashReporting = !__DEV__ && !!SENTRY_DSN;

/** These record log lines and web addresses, which can contain item titles and file names. */
const PRIVATE_BREADCRUMBS = new Set(['console', 'fetch', 'xhr', 'http']);

if (crashReporting) {
  Sentry.init({
    dsn: SENTRY_DSN,
    sendDefaultPii: false,
    beforeBreadcrumb: (breadcrumb) => (PRIVATE_BREADCRUMBS.has(breadcrumb.category ?? '') ? null : breadcrumb),
  });
}
