import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function collectProductionTsx(root: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(root)) {
    const path = join(root, entry);
    if (statSync(path).isDirectory()) {
      files.push(...collectProductionTsx(path));
    } else if (path.endsWith('.tsx') && !path.endsWith('.spec.tsx')) {
      files.push(path);
    }
  }
  return files;
}

describe('button style contract', () => {
  it('keeps the photo picker touch-sized and uses shared selection and send actions', () => {
    const css = readFileSync(resolve(__dirname, 'reply-photos.css'), 'utf8');
    const picker = readFileSync(resolve(__dirname, 'reply-photos.tsx'), 'utf8');
    expect(css).toContain('min-width: 44px; min-height: 44px');
    expect(picker).toContain('className="icon-button photo-launch"');
    expect(picker).toContain('className="secondary-button photo-option"');
    expect(picker).toContain('aria-pressed={active}');
    expect(picker).toContain('<LoadingButton');
  });

  it('keeps photo sort controls touch-sized and restricts gesture capture to the grip', () => {
    const css = readFileSync(resolve(__dirname, '../../app/globals.css'), 'utf8');
    expect(css).toMatch(/\.photo-grip\s*\{[^}]*touch-action: none/);
    expect(css).toMatch(/\.photo-order \.icon-button\s*\{[^}]*width: 44px; height: 44px/);
    expect(css).not.toMatch(/\.photo-order(?: li)?\s*\{[^}]*touch-action: none/);
  });

  it('keeps photo thumbnails and gallery navigation on shared, touch-sized icon buttons', () => {
    const css = readFileSync(resolve(__dirname, '../../app/globals.css'), 'utf8');
    const gallery = readFileSync(resolve(__dirname, 'catalogue-gallery.tsx'), 'utf8');
    expect(gallery).toContain('className="icon-button catalogue-cover"');
    expect(css).toMatch(/\.catalogue-identity \.catalogue-cover\s*\{[^}]*width: 48px; height: 48px/);
    expect(css).toContain('.gallery-frame .icon-button { flex: none; width: 44px; height: 44px; }');
  });

  it('scopes the quiet inbox action skins while preserving shared variants and touch targets', () => {
    const css = readFileSync(resolve(__dirname, '../../app/globals.css'), 'utf8');
    expect(css).toContain('.reply-editor .reply-composer-actions :is(.primary-button, .secondary-button, .text-button) { font-size: .75rem; font-weight: 600; }');
    expect(css).toMatch(/\.reply-editor \.reply-composer-actions \.reply-send\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px/);
    expect(css).toMatch(/\.reply-send \.loading-button-idle\s*\{[^}]*width:\s*34px;[^}]*height:\s*34px;[^}]*border-radius:\s*50%/);
    expect(css).toMatch(/\.reply-start-manual\.text-button\s*\{[^}]*border:\s*0;[^}]*background:\s*transparent/);
    expect(css).toMatch(/\.reply-editor-toggle\.text-button\s*\{[^}]*border:\s*0;[^}]*background:\s*transparent;[^}]*min-height:\s*44px/);
    expect(css).toMatch(/\.conversation-status-control \.icon-button\s*\{[^}]*border-color:\s*transparent;[^}]*background:\s*transparent/);
  });

  it('uses contrast-safe public controls on light surfaces without replacing the dark focus ring', () => {
    const read = (file: string) => readFileSync(resolve(__dirname, '../../app/styles', file), 'utf8');
    expect(read('marketing/foundation.css')).toContain('var(--m-focus, var(--m-action))');
    expect(read('marketing/pages.css')).toContain('--m-focus: var(--m-light-focus)');
    expect(read('marketing/pages.css')).toContain('border: 1px solid var(--m-input-border)');
    expect(read('marketing/pages.css')).toContain('.pricing-card .marketing-button:is(.primary-button, .secondary-button)');
    expect(read('auth.css')).toContain('.auth-field input:focus-visible');
    expect(read('auth.css')).toContain('border: 1px solid var(--m-input-border)');
  });

  it('keeps home marketing actions on shared variants with a scoped marketing skin', () => {
    const home = readFileSync(resolve(__dirname, '../marketing/components/home-page.tsx'), 'utf8');
    const css = readFileSync(resolve(__dirname, '../../app/styles/marketing/home.css'), 'utf8');
    expect(home).toContain('primary-button marketing-button');
    expect(home).toContain('secondary-button marketing-button marketing-button--secondary');
    expect(home).not.toContain('className="marketing-button"');
    expect(css).toContain('.marketing-home .marketing-button.primary-button');
    expect(css).toContain('.marketing-home .marketing-button.secondary-button');
    expect(css).toContain('.marketing-home .marketing-final-cta a:focus-visible');
    const art = readFileSync(resolve(__dirname, '../marketing/components/hero-artwork.tsx'), 'utf8');
    expect(art).toContain('className="icon-button hero-art__control"');
    expect(css).toContain('.marketing-home .hero-art__control.icon-button');
    expect(css).toContain('.marketing-home .marketing-hero .primary-button');
    expect(css).toContain('.marketing-home .marketing-hero .secondary-button');
  });
  it('styles the shared icon variant instead of leaving triage actions to browser defaults', () => {
    const css = readFileSync(resolve(__dirname, '../../app/globals.css'), 'utf8');
    const iconBase = css.match(/(?:^|\n)\.icon-button\s*\{([^}]+)\}/)?.[1];
    expect(iconBase).toMatch(/display:\s*inline-grid/);
    expect(iconBase).toMatch(/border:\s*1px solid var\(--border\)/);
    expect(iconBase).toMatch(/border-radius:\s*10px/);
    expect(iconBase).toMatch(/background:\s*#fff/);
    expect(css).toMatch(/\.icon-button:focus-visible\s*\{[^}]*outline:/);
    expect(css).toMatch(/\.icon-button:disabled\s*\{[^}]*cursor:\s*not-allowed/);
    expect(css).toMatch(/\.conversation-status-control \.icon-button\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px/);
    expect(css).toMatch(/\.conversation-status-menu \.text-button\s*\{[^}]*display:\s*flex/);
  });
  it('keeps triage menu mutations and triggers on shared variants', () => {
    const source = readFileSync(resolve(__dirname, 'conversation-status-menu.tsx'), 'utf8');
    expect(source).toContain('className="icon-button"');
    expect(source).toMatch(/<LoadingButton[^>]*className="text-button"/);
  });
  it('does not allow legacy or browser-default action variants in production components', () => {
    const roots = [resolve(__dirname, '../../app'), resolve(__dirname, '.')];
    const legacyVariant = /className\s*=\s*["'](?:button-primary|button-secondary|secondary)["']/;
    const violations = roots
      .flatMap((root) => collectProductionTsx(root))
      .filter((file) => legacyVariant.test(readFileSync(file, 'utf8')));

    expect(violations).toEqual([]);
  });

  it('keeps LoadingButton on the shared primary variant by default', () => {
    const source = readFileSync(resolve(__dirname, 'loading-button.tsx'), 'utf8');
    expect(source).toContain("className = ''");
    expect(source).toContain("|| 'primary-button'");
  });

  it('uses shared variants for platform integration mutations', () => {
    const source = readFileSync(resolve(__dirname, 'admin-integrations.tsx'), 'utf8');
    expect(source).toContain("'danger-button'");
    expect(source).toContain("'primary-button'");
    expect(source).toContain('<LoadingButton');
  });
});
