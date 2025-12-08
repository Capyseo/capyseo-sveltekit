# capyseo-sveltekit — SvelteKit Integration

**Deep SvelteKit integration for real-time SEO analysis**

## Package Overview

The SvelteKit adapter provides two integration points:

1. **Hook (`createCapyseoHandle`)** — Server-side analysis during SSR
2. **Vite Plugin (`capyseo`)** — Dev-time analysis and build-time validation

Both provide real-time SEO feedback directly in your development workflow.

## Installation

```bash
bun add -D @capyseo/sveltekit
bun add -D @capyseo/core  # Peer dependency
```

## Hook Integration

### src/hooks.server.ts

```typescript
import { createCapyseoHandle } from '@capyseo/sveltekit';

export const handle = createCapyseoHandle({
  enabled: true,  // Enable in development (default)
  exclude: ['/api/*', '/admin/*'],  // Paths to skip
  geminiApiKey: process.env.GEMINI_API_KEY,  // Optional AI
});
```

**What it does:**
- Analyzes HTML responses during SSR
- Logs SEO issues to terminal
- Does NOT modify responses
- Runs async (doesn't block responses)

### Chaining with Sequence

```typescript
import { sequence } from '@sveltejs/kit/hooks';
import { createCapyseoHandle } from '@capyseo/sveltekit';

const capyseoHandle = createCapyseoHandle({ enabled: true });
const authHandle = async ({ event, resolve }) => { /* ... */ };

export const handle = sequence(authHandle, capyseoHandle);
```

## Vite Plugin Integration

### svelte.config.js

```typescript
import { capyseo } from '@capyseo/sveltekit';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  kit: {
    adapter: adapter(),
    vite: {
      plugins: [
        capyseo({
          enabled: true,  // Auto-detects dev vs build
          exclude: ['/api/*', '/_app/*'],
          minScore: 80,  // Fail build if score < 80
          failOnError: false,  // Don't fail build on errors
          geminiApiKey: process.env.GEMINI_API_KEY,
        }),
      ],
    },
  },
};

export default config;
```

**What it does:**
- **Dev mode**: Analyzes pages as you browse
- **Build mode**: Validates HTML during `vite build`
- **Build validation**: Can fail build on low scores or errors

## API Reference

### createCapyseoHandle Options

```typescript
interface CapyseoHandleOptions {
  /** Enable analysis (default: true in dev) */
  enabled?: boolean;

  /** Glob patterns to exclude */
  exclude?: string[];

  /** Gemini API key for AI suggestions */
  geminiApiKey?: string;
}
```

### capyseo Plugin Options

```typescript
interface CapyseoPluginOptions {
  /** Enable plugin (default: auto-detect) */
  enabled?: boolean;

  /** Paths to exclude from analysis */
  exclude?: string[];

  /** Minimum SEO score required (build mode) */
  minScore?: number;

  /** Fail build on any errors (build mode) */
  failOnError?: boolean;

  /** Gemini API key for AI suggestions */
  geminiApiKey?: string;
}
```

## Development Commands

```bash
bun install      # Install dependencies
bun run build    # Build with tsup
bun run dev      # Watch mode
bun run lint     # Biome linting
bun run format   # Auto-format code
```

## Architecture

```
src/
├── index.ts          # Exports both hook and plugin
├── hooks.ts          # createCapyseoHandle() implementation
├── vite-plugin.ts    # capyseo() Vite plugin
└── utils/
    ├── matcher.ts    # Path exclusion logic
    └── logger.ts     # Terminal output formatting
```

### No Tests
This package is an **integration layer** between Capyseo core and SvelteKit. Testing happens through:
- Manual testing in SvelteKit projects
- Core package tests (243 tests)
- Integration testing in example apps

## Key Implementation Details

### Hook (hooks.ts)

Intercepts SvelteKit's `resolve` function:

```typescript
export const handle: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);

  // Only analyze HTML responses
  if (response.headers.get('content-type')?.includes('text/html')) {
    const html = await response.text();

    // Analyze async (don't block response)
    setImmediate(async () => {
      const report = await analyzer.analyzePage(html, event.url.pathname);
      if (report.issues.length > 0) {
        logReport(report);  // Terminal output
      }
    });

    // Return original response
    return new Response(html, {
      status: response.status,
      headers: response.headers,
    });
  }

  return response;
};
```

**Important:**
- Analysis runs **after** response is sent (async)
- Does NOT modify HTML
- Logs to terminal only
- Zero performance impact on response times

### Vite Plugin (vite-plugin.ts)

Uses Vite's `configureServer` and `transform` hooks:

```typescript
export function capyseo(options): Plugin {
  return {
    name: 'capyseo-vite',

    configureServer(devServer) {
      // Dev mode: Intercept responses
      devServer.middlewares.use((req, res, next) => {
        const originalEnd = res.end;

        res.end = function(...args) {
          // Extract HTML from response
          const html = args[0];

          // Analyze async
          analyzer.analyzePage(html, req.url).then(report => {
            if (report.issues.length > 0) {
              logReport(report);
            }
          });

          return originalEnd.apply(this, args);
        };

        next();
      });
    },

    transform(code, id) {
      // Build mode: Analyze generated HTML
      if (id.endsWith('.html')) {
        analyzer.analyzePage(code, id).then(report => {
          if (options.minScore && report.score < options.minScore) {
            throw new Error(`SEO score ${report.score} below minimum`);
          }
        });
      }
    },
  };
}
```

**Dev Mode:**
- Intercepts `res.end()` to capture HTML
- Analyzes after response sent
- Logs issues to terminal

**Build Mode:**
- Analyzes during `vite build`
- Can fail build based on thresholds
- Validates all generated HTML

### Path Matching (utils/matcher.ts)

```typescript
export function shouldAnalyzePath(
  path: string,
  excludePatterns?: string[]
): boolean {
  if (!excludePatterns) return true;

  for (const pattern of excludePatterns) {
    // Simple glob matching
    if (minimatch(path, pattern)) {
      return false;
    }
  }

  return true;
}
```

**Supported patterns:**
- `/api/*` — Exclude all API routes
- `/_app/*` — Exclude SvelteKit internals
- `/admin/**` — Exclude admin section recursively
- `/blog/*.html` — Exclude specific file types

### Logger (utils/logger.ts)

Terminal-friendly output:

```typescript
export function logReport(report: SEOReport): void {
  console.log(`\n[capyseo] ${report.url} - Score: ${report.score}/100`);

  for (const issue of report.issues) {
    const color = issue.severity === 'error' ? red : yellow;
    const icon = issue.severity === 'error' ? 'x' : '!';

    console.log(`  ${color}${icon} [${issue.ruleId}] ${issue.message}`);

    if (issue.suggestion) {
      console.log(`    ${dim}→ ${issue.suggestion}`);
    }
  }
}
```

## Common Development Tasks

### Testing Locally

Create a SvelteKit test app:

```bash
bun create svelte@latest test-app
cd test-app
bun install
bun add -D @capyseo/core @capyseo/sveltekit

# Link local packages
cd ../capyseo-core && bun link
cd ../capyseo-sveltekit && bun link

cd ../test-app
bun link @capyseo/core
bun link @capyseo/sveltekit
```

Add to `src/hooks.server.ts`:
```typescript
import { createCapyseoHandle } from '@capyseo/sveltekit';

export const handle = createCapyseoHandle({ enabled: true });
```

Test:
```bash
bun run dev
# Browse to http://localhost:5173
# Check terminal for SEO analysis
```

### Adding Features

**Hook modifications** (`src/hooks.ts`):
```typescript
// Add new option
export interface CapyseoHandleOptions {
  newOption?: boolean;
}

// Use in implementation
if (options.newOption) {
  // Feature logic
}
```

**Plugin modifications** (`src/vite-plugin.ts`):
```typescript
// Add new build-time check
if (!isDev) {
  const issues = report.issues.filter(/* custom filter */);
  if (issues.length > 0) {
    throw new Error('Custom validation failed');
  }
}
```

## Dependencies

### Direct Dependencies
- `@capyseo/core` — SEO analysis engine

### Peer Dependencies
- `@sveltejs/kit` — SvelteKit framework (^2.0.0)
- `svelte` — Svelte compiler (^4.0.0 || ^5.0.0)
- `vite` — Build tool (^5.0.0 || ^6.0.0)

### Dev Dependencies
- `@biomejs/biome` — Linting
- `@types/node` — Node.js types
- `typescript` — Type checking
- `tsup` — Build tool

## Build Configuration

### tsup.config.ts
```typescript
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  dts: true,
  clean: true,
  sourcemap: true,
  minify: false,
  external: [
    '@sveltejs/kit',
    'svelte',
    'vite',
  ],
});
```

**Important:** SvelteKit, Svelte, and Vite are **external** (not bundled).

### Package Exports
```json
{
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  }
}
```

## Common Gotchas

### Module Not Found: @capyseo/core
```bash
# Solution: Link core package
cd ../capyseo-core
bun run build
bun link

cd ../capyseo-sveltekit
bun link @capyseo/core
bun run build
```

### Hook Not Running
Check:
1. Hook is exported from `src/hooks.server.ts` (not `hooks.client.ts`)
2. `enabled` option is `true` or `undefined`
3. Path is not in `exclude` patterns
4. Response is `text/html`

Debug:
```typescript
export const handle = createCapyseoHandle({
  enabled: true,
  exclude: [],  // Disable all exclusions
});

// Add console.log in hooks.ts
console.log('[capyseo] Analyzing:', event.url.pathname);
```

### Plugin Not Running
Check:
1. Plugin is in `vite.plugins` array in `svelte.config.js`
2. Running in dev mode (`bun run dev`)
3. Browsing to actual routes (not static assets)

Debug:
```typescript
// In svelte.config.js
capyseo({
  enabled: true,
  exclude: [],  // Disable exclusions
})
```

### No Terminal Output
Check:
1. SEO issues exist (perfect pages show nothing)
2. Logger is using `console.log` (not mocked in tests)
3. Terminal supports colors

Force output:
```typescript
// In utils/logger.ts
export function logReport(report: SEOReport): void {
  console.log(JSON.stringify(report, null, 2));  // Always visible
}
```

### Build Failures
```bash
# Disable build validation during development
capyseo({
  enabled: process.env.NODE_ENV !== 'production',
  minScore: undefined,  // Disable threshold
  failOnError: false,   // Don't fail on errors
})
```

## SvelteKit-Specific Considerations

### Server vs Client
- **Hook**: Server-side only (`hooks.server.ts`)
- **Plugin**: Build-time and dev server

Never import in client code:
```svelte
<!-- ❌ WRONG: Don't import in .svelte files -->
<script>
  import { capyseo } from '@capyseo/sveltekit';
</script>

<!-- ✅ CORRECT: Use only in hooks and config -->
```

### Adapter Compatibility
Works with all SvelteKit adapters:
- `@sveltejs/adapter-auto`
- `@sveltejs/adapter-node`
- `@sveltejs/adapter-vercel`
- `@sveltejs/adapter-cloudflare`
- `@sveltejs/adapter-static`

Static adapter limitation:
- Hook won't run (no SSR)
- Plugin still validates during build

### Prerendering
SEO analysis runs during prerendering:

```typescript
// src/routes/+page.ts
export const prerender = true;
```

Hook intercepts prerendered HTML, plugin validates during build.

## Performance Considerations

### Async Analysis
Both hook and plugin run analysis **async**:
- Hook uses `setImmediate()` — doesn't block response
- Plugin analyzes after HTML sent — doesn't slow dev server

### Exclusion Patterns
Use `exclude` to skip unnecessary analysis:
```typescript
createCapyseoHandle({
  exclude: [
    '/api/*',      // API routes
    '/_app/*',     // Internal routes
    '/admin/*',    // Protected areas
    '/*.json',     // Data endpoints
    '/*.xml',      // Feeds
  ],
})
```

### Development vs Production
```typescript
createCapyseoHandle({
  enabled: process.env.NODE_ENV === 'development',
  // Never runs in production
})
```

## CI/CD Notes

### GitHub Actions
The SvelteKit CI workflow:
1. Clones and builds `@capyseo/core`
2. Links core package
3. Runs `bun run lint`
4. Runs `bun run build`

### Publishing
```bash
# Build before publish
bun run build

# Verify package
npm pack --dry-run

# Publish
npm publish --access public
```

## Related Packages

- **@capyseo/core** — SEO analysis engine (required)
- **@capyseo/cli** — Command-line tool (different use case)

## Support

- **Issues**: https://github.com/Capyseo/capyseo-sveltekit/issues
- **Docs**: https://capyseo.dev/sveltekit
- **NPM**: https://www.npmjs.com/package/@capyseo/sveltekit
