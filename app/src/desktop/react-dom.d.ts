// react-dom ships no types here (no @types/react-dom); App.tsx needs only this.
declare module 'react-dom' { export function flushSync<R>(fn: () => R): R; }
