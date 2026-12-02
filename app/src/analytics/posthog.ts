import Constants from 'expo-constants';
import PostHog from 'posthog-react-native';
import { Platform } from 'react-native';

type PostHogExtra = {
  posthogProjectToken?: string;
  posthogHost?: string;
};

const extra = Constants.expoConfig?.extra as PostHogExtra | undefined;
const projectToken = extra?.posthogProjectToken;
const host = extra?.posthogHost;

export const isPostHogConfigured = Boolean(projectToken && host);
const missingConfigVariable = !projectToken ? 'POSTHOG_PROJECT_TOKEN' : !host ? 'POSTHOG_HOST' : null;

if (missingConfigVariable && __DEV__) {
  console.error(
    new Error(
      `${missingConfigVariable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missingConfigVariable} is configured`,
    ),
  );
}

// On the web (and so in the Mac and Windows apps, which are the web build) PostHog finds no file or async storage
// and throws while it starts, which blanks the page. localStorage stands in. Analytics must never stop the app from
// opening, so a failure to start leaves it off.
const webStorage = typeof localStorage === 'undefined' ? undefined : {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
};

function start() {
  if (!projectToken || !host) return null;
  try {
    return new PostHog(projectToken, {
      host,
      ...(Platform.OS === 'web' && webStorage ? { customStorage: webStorage } : {}),
      captureAppLifecycleEvents: true,
      logs: {
        serviceName: 'stash',
        serviceVersion: Constants.expoConfig?.version,
      },
      errorTracking: {
        autocapture: {
          uncaughtExceptions: true,
          unhandledRejections: true,
          console: [],
        },
      },
    });
  } catch (e) {
    console.warn('PostHog could not start; analytics are off', e);
    return null;
  }
}

export const posthog = start();

type LogAttributes = Record<string, string | number | boolean>;

export const posthogLogger = {
  info: (message: string, attributes: LogAttributes) => posthog?.logger.info(message, attributes),
  warn: (message: string, attributes: LogAttributes) => posthog?.logger.warn(message, attributes),
};
