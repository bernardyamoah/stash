// esbuild loaders (scripts/build.mjs): CSS as text for the toast's shadow root, fonts as base64.
declare module '*.css' {
  const text: string;
  export default text;
}
declare module '*.woff2' {
  const base64: string;
  export default base64;
}
