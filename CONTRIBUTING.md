# Contributing to @capyseo/sveltekit

Thank you for your interest in contributing! This document provides guidelines for contributors.

## Getting Started

```bash
# Clone the repository
git clone https://github.com/capyseo/adapter-sveltekit.git
cd adapter-sveltekit

# Install dependencies
bun install

# Build
bun run build
```

## Development

### Testing with a SvelteKit Project

1. Build the package: `bun run build`
2. Link locally: `bun link`
3. In a SvelteKit project: `bun link @capyseo/sveltekit`

### Project Structure

```
src/
├── index.ts        # Main exports
├── vite-plugin.ts  # Vite plugin for build-time analysis
└── hooks.ts        # SvelteKit hooks for dev-time analysis
```

### Code Style

We use [Biome](https://biomejs.dev/) for formatting and linting:

```bash
bun run lint      # Check
bun run format    # Fix
```

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(hooks): add custom report handler option
fix(vite): handle prerendered pages correctly
docs: update integration examples
```

## Pull Requests

1. Fork and create a branch from `main`
2. Make your changes
3. Test with an actual SvelteKit project
4. Run `bun run lint`
5. Submit a PR with a clear description

## Questions?

Open an issue or start a discussion.
