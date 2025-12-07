import picomatch from 'picomatch';

/**
 * Creates a function that tests if a path should be excluded based on patterns
 */
export function createExcludeMatcher(
  patterns: string[] | undefined
): (path: string) => boolean {
  if (!patterns || patterns.length === 0) {
    return () => false;
  }

  const matchers = patterns.map((pattern) => picomatch(pattern));

  return (path: string): boolean => {
    return matchers.some((matcher) => matcher(path));
  };
}

/**
 * Tests if a path should be analyzed (not excluded)
 */
export function shouldAnalyzePath(
  path: string,
  excludePatterns?: string[]
): boolean {
  if (!excludePatterns || excludePatterns.length === 0) {
    return true;
  }

  const isExcluded = createExcludeMatcher(excludePatterns);
  return !isExcluded(path);
}
