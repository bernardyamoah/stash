import Constants from 'expo-constants';
import PostHog from 'posthog-react-native';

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

export const posthog = projectToken && host
  ? new PostHog(projectToken, {
      host,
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
    })
  : null;

type LogAttributes = Record<string, string | number | boolean>;

export const posthogLogger = {
  info: (message: string, attributes: LogAttributes) => posthog?.logger.info(message, attributes),
  warn: (message: string, attributes: LogAttributes) => posthog?.logger.warn(message, attributes),
};
