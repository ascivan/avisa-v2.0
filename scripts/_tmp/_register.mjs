// Hooks para ejecutar repos TS con Node plano: resuelve imports sin extensión
// (estilo Next/tsc) y transpila .ts con el typescript del proyecto (soporta
// parameter properties y enums, que strip-only no admite).
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (e) {
      if (e.code === 'ERR_MODULE_NOT_FOUND') {
        if (specifier.startsWith('.')) {
          const base = new URL(specifier, context.parentURL);
          for (const ext of ['.ts', '/index.ts']) {
            const u = new URL(base.href + ext);
            if (existsSync(fileURLToPath(u))) return nextResolve(u.href, context);
          }
        }
        try {
          return nextResolve(specifier + '.js', context);
        } catch {
          /* dejar que el error original se propague */
        }
      }
      throw e;
    }
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.ts')) {
      const path = fileURLToPath(url);
      const source = readFileSync(path, 'utf8');
      const out = ts.transpileModule(source, {
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
        },
        fileName: path,
      }).outputText;
      return { format: 'module', source: out, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
