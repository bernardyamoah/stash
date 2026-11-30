// Toasts on ui-sdk's Toast, in web.css's look: bottom right, newest nearest the corner. Callers keep
// toast('Saved'), toast(msg, { error: true }) and toast(msg, { action: { label, onClick } }).
import { Toast, ToastAction, ToastRegion, ToastTitle, createToaster } from '@ui-sdk/react/toast';

const toaster = createToaster({ duration: 4000 });

type Opts = { error?: boolean; duration?: number; action?: { label: string; onClick: () => void } };

export const toast = (message: string, { error, duration, action }: Opts = {}) =>
  toaster(message, { type: error ? 'error' : 'default', duration, action: action && { label: action.label, onAction: action.onClick } });

export const Toaster = () => (
  <ToastRegion toaster={toaster} side="bottom" align="end">
    {() => <Toast><ToastTitle /><ToastAction /></Toast>}
  </ToastRegion>
);
