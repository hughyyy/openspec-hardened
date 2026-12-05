// Resolve the repo's `.js` specifiers to their `.ts` sources and stub chalk,
// so the changed modules can be exercised without installing dependencies.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CHALK_STUB =
  'data:text/javascript,' +
  encodeURIComponent(
    'const c = () => ""; const chalk = new Proxy({}, { get: () => c }); export default chalk; export { chalk };'
  );

export async function resolve(specifier, context, next) {
  if (specifier === 'chalk') {
    return { url: CHALK_STUB, shortCircuit: true, format: 'module' };
  }
  if (specifier.startsWith('.') && specifier.endsWith('.js') && context.parentURL) {
    const url = new URL(specifier, context.parentURL);
    const ts = new URL(url.href.replace(/\.js$/, '.ts'));
    if (existsSync(fileURLToPath(ts))) {
      return { url: ts.href, shortCircuit: true, format: 'module-typescript' };
    }
  }
  return next(specifier, context);
}
