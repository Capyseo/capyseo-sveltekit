import type { SEOReport } from '@capyseo/core';

const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  dim: '\x1b[2m',
} as const;

/**
 * Log an SEO report to the console
 */
export function logReport(report: SEOReport): void {
  console.log(
    `\n${colors.dim}[capyseo]${colors.reset} ${report.url} - Score: ${report.score}/100`
  );

  for (const issue of report.issues) {
    const color =
      issue.severity === 'error'
        ? colors.red
        : issue.severity === 'warning'
          ? colors.yellow
          : colors.blue;

    const icon =
      issue.severity === 'error'
        ? 'x'
        : issue.severity === 'warning'
          ? '!'
          : 'i';

    console.log(
      `  ${color}${icon}${colors.reset} [${issue.ruleId}] ${issue.message}`
    );

    if (issue.suggestion) {
      console.log(`    ${colors.dim}${issue.suggestion}${colors.reset}`);
    }
  }
}
