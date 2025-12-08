import { SEOAnalyzer } from '@capyseo/core';
import type { Plugin, ViteDevServer } from 'vite';
import { logReport } from './utils/logger';
import { shouldAnalyzePath } from './utils/matcher';

export interface CapyseoPluginOptions {
  /**
   * Enable SEO analysis during development
   * @default true in dev, false in build
   */
  enabled?: boolean;

  /**
   * Gemini API key for AI-powered suggestions
   * Falls back to GEMINI_API_KEY env variable
   */
  geminiApiKey?: string;

  /**
   * Minimum score to pass (for build mode)
   * @default 0
   */
  minScore?: number;

  /**
   * Fail build on errors
   * @default false
   */
  failOnError?: boolean;

  /**
   * Paths to exclude from analysis
   */
  exclude?: string[];
}

export function capyseo(options: CapyseoPluginOptions = {}): Plugin {
  let analyzer: SEOAnalyzer;
  let isDev = false;
  let server: ViteDevServer | null = null;

  const shouldAnalyze = (path: string): boolean =>
    shouldAnalyzePath(path, options.exclude);

  return {
    name: 'capyseo-sveltekit',

    configResolved(config) {
      isDev = config.command === 'serve';
      analyzer = new SEOAnalyzer({
        geminiApiKey:
          options.geminiApiKey ?? process.env.GEMINI_API_KEY,
        liveChecks: false, // Don't do live checks in build
      });
    },

    configureServer(devServer) {
      server = devServer;

      // Add middleware to analyze pages in dev
      if (options.enabled !== false) {
        devServer.middlewares.use(async (req, res, next) => {
          const originalEnd = res.end;
          let body = '';

          // Intercept HTML responses - use type assertion to avoid complex overload handling
          const wrappedEnd = function (this: typeof res, ...args: unknown[]) {
            const chunk = args[0];
            if (chunk && typeof chunk === 'string') {
              body = chunk;
            } else if (chunk instanceof Buffer) {
              body = chunk.toString();
            }

            const contentType = res.getHeader('content-type');
            if (
              typeof contentType === 'string' &&
              contentType.includes('text/html') &&
              body &&
              shouldAnalyze(req.url || '/')
            ) {
              // Analyze async without blocking response
              setImmediate(async () => {
                try {
                  const report = await analyzer.analyzePage(
                    body,
                    req.url || '/'
                  );
                  if (report.issues.length > 0) {
                    logReport(report);
                  }
                } catch (error) {
                  console.warn('[capyseo] Analysis failed:', error);
                }
              });
            }

            return (originalEnd as (...args: unknown[]) => unknown).apply(this, args);
          };
          res.end = wrappedEnd as typeof res.end;

          next();
        });
      }
    },

    async transformIndexHtml(html, { filename, path }) {
      if (!shouldAnalyze(path)) {
        return html;
      }

      if (options.enabled === false && isDev) {
        return html;
      }

      try {
        const report = await analyzer.analyzePage(html, path);

        if (report.issues.length > 0) {
          logReport(report);

          // In build mode, check thresholds
          if (!isDev) {
            if (
              options.minScore &&
              report.score < options.minScore
            ) {
              throw new Error(
                `SEO score ${report.score} is below minimum ${options.minScore} for ${path}`
              );
            }

            if (options.failOnError) {
              const errors = report.issues.filter(
                (i) => i.severity === 'error'
              );
              if (errors.length > 0) {
                throw new Error(
                  `${errors.length} SEO errors found in ${path}`
                );
              }
            }
          }
        }
      } catch (error) {
        if (!isDev && (options.minScore || options.failOnError)) {
          throw error;
        }
        console.warn('[capyseo] Analysis error:', error);
      }

      return html;
    },
  };
}
