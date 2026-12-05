/**
 * Master network switch. `OPENSPEC_OFFLINE=1` forces every outbound path off,
 * independent of the individual feature settings.
 *
 * Fail safe: only an explicit off-value re-enables the network. Unset means
 * online (each caller still applies its own gates), and any other value —
 * including a typo or an empty-looking spelling we do not recognize — means
 * offline. Suppressing a request is always the safe direction; silently
 * ignoring the switch is not.
 */
const OFF_VALUES: Record<string, true> = {
  '': true,
  '0': true,
  false: true,
  no: true,
  off: true,
};

/** True when `OPENSPEC_OFFLINE` is set to anything but an explicit off-value. */
export function isOffline(env: NodeJS.ProcessEnv = process.env): boolean {
  const value = env.OPENSPEC_OFFLINE;
  if (value === undefined) return false;
  const normalized = value.trim().toLowerCase();
  return !Object.hasOwn(OFF_VALUES, normalized);
}
