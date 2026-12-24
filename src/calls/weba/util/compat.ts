// x32gram does not log raw call information, SDP, ICE or signaling content.
export const DEBUG_CALLS=false;
export function logDebugMessage(..._args: unknown[]) {}
export function unique<T>(array: T[]): T[] { return Array.from(new Set(array)); }
export function isLiteralObject(value: unknown): value is Record<string, unknown> {
 return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
}
