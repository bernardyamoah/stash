import { type ReactNode } from 'react';
import { PostHogProvider } from 'posthog-react-native';
import { posthog } from './posthog';

type PostHogRootProps = {
  children: ReactNode;
};

export function PostHogRoot({ children }: PostHogRootProps) {
  if (!posthog) return children;

  return <PostHogProvider client={posthog}>{children}</PostHogProvider>;
}
