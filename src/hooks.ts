import { SEOAnalyzer, type SEOReport } from '@capyseo/core';
import type { Handle } from '@sveltejs/kit';
import { logReport } from './utils/logger';
import { shouldAnalyzePath } from './utils/matcher';

export interface CapyseoHandleOptions {
  /**
   * Enable SEO analysis
   * @default true in development
   */
  enabled?: boolean;

  /**
   * Gemini API key for AI-powered suggestions
   */
  geminiApiKey?: string;

  /**
   * Paths to exclude from analysis
   */
  exclude?: string[];

  /**
   * Log level
   * @default 'issues' - only log pages with issues
   */
  logLevel?: 'none' | 'issues' | 'all';

  /**
   * Custom report handler
   */
  onReport?: (report: SEOReport) => void;
}

export function createCapyseoHandle(
  options: CapyseoHandleOptions = {}
): Handle {
  const analyzer = new SEOAnalyzer({
    geminiApiKey:
      options.geminiApiKey ?? process.env.GEMINI_API_KEY,
    liveChecks: false,
  });

  const isEnabled =
    options.enabled ?? process.env.NODE_ENV === 'development';

  const shouldAnalyze = (path: string): boolean =>
    shouldAnalyzePath(path, options.exclude);

  return async ({ event, resolve }) => {
    const response = await resolve(event);

    if (!isEnabled) return response;

    const contentType = response.headers.get('content-type');
    if (!contentType?.includes('text/html')) return response;

    const pathname = event.url.pathname;
    if (!shouldAnalyze(pathname)) return response;

    // Clone response before reading body to avoid consuming the original stream
    const clonedResponse = response.clone();

    try {
      const html = await clonedResponse.text();
      const report = await analyzer.analyzePage(html, pathname);

      // Custom handler
      if (options.onReport) {
        options.onReport(report);
      }

      // Logging
      const logLevel = options.logLevel ?? 'issues';
      if (logLevel !== 'none') {
        if (logLevel === 'all' || report.issues.length > 0) {
          logReport(report);
        }
      }

      // Return original response - analysis is side-effect only
      return response;
    } catch (error) {
      console.warn('[capyseo] Analysis failed:', error);
      return response;
    }
  };
}
