import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

function collectFiles(dir: string, exts: Set<string>): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...collectFiles(full, exts));
    } else if (exts.has(extname(full).toLowerCase())) {
      results.push(full);
    }
  }
  return results;
}

describe('no-external-urls', () => {
  const urlPattern = /https?:\/\/|wss?:\/\//gi;

  it('contains no external URLs in index.html or src/', () => {
    const files = [
      join(process.cwd(), 'index.html'),
      ...collectFiles(join(process.cwd(), 'src'), new Set(['.ts', '.css', '.html'])),
    ];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      const matches = content.match(urlPattern);
      expect(matches, `External URL found in ${file}: ${matches?.join(', ')}`).toBeNull();
    }
  });

  it('contains no external URLs in dist/ when built', () => {
    const distDir = join(process.cwd(), 'dist');
    if (!existsSync(distDir)) {
      return;
    }
    const files = collectFiles(distDir, new Set(['.js', '.css', '.html']));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      const matches = content.match(urlPattern);
      expect(matches, `External URL found in build output ${file}: ${matches?.join(', ')}`).toBeNull();
    }
  });
});
