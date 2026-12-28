// Addresses of the OpenCASCADE files in occt/. Each carries "?v=<hash of its content>", the same address the service
// worker asks for (scripts/sw-plugin.mjs), so a file is downloaded once, by whoever asks first, and a release that
// leaves the kernel alone leaves the browser's copy of it valid (the 50 MB kernel is 13 MB on the wire).
export const occtUrl = (base: string, file: string) => `${base}${file}?v=${__OCCT_MARKS__[file] ?? __APP_VERSION__}`;
