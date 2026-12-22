const scopedFetch: typeof fetch = (input, init) => fetch(input, init);
export function useWorkspace() { return { scopedFetch, readOnly: false }; }
