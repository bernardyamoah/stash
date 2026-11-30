// The Worker's entry. workerd treats every named export of the main module as an entrypoint, so index.ts's
// helper exports (shared.ts imports them) must not be the main module's own.
export { default } from './index';
