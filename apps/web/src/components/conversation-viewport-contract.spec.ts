import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('conversation viewport contract', () => {
  it('keeps triage targets visible on touch and its menu outside clipped scroll surfaces', () => {
    const css = readFileSync(resolve(__dirname, '../../app/globals.css'), 'utf8');
    expect(css).toMatch(/\.conversation-status-control \.icon-button\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px/);
    expect(css).toMatch(/\.conversation-status-menu\s*\{[^}]*position:\s*fixed/);
    const source = readFileSync(resolve(__dirname, 'conversation-status-menu.tsx'), 'utf8');
    expect(source).toContain('createPortal(');
    expect(source).toContain('document.body)');
  });
  it('keeps the workspace fixed to the viewport and scrolls only the internal lists', () => {
    const css = readFileSync(resolve(__dirname, '../../app/globals.css'), 'utf8');

    expect(css).toMatch(/html:has\(\.app-shell-content\),\s*body:has\(\.app-shell-content\)\s*\{[^}]*height:\s*100%[^}]*overflow:\s*hidden/s);
    expect(css).toMatch(/\.workspace-route-transition > \.app-shell-content\s*\{[^}]*height:\s*calc\(100dvh - 72px\)[^}]*overflow:\s*hidden/s);
    expect(css).toMatch(/\.thread-scroll\s*\{[^}]*overflow-y:\s*auto/s);
    expect(css).toMatch(/\.conversation-list\s*\{[^}]*overflow-y:\s*auto/s);
  });

  it('contains visually hidden message labels inside each scrollable message bubble', () => {
    const css = readFileSync(resolve(__dirname, '../../app/globals.css'), 'utf8');

    expect(css).toMatch(/\.message-bubble\s*\{[^}]*position:\s*relative/s);
  });

  it('uses the full viewport for a selected mobile thread only', () => {
    const css = readFileSync(resolve(__dirname, '../../app/globals.css'), 'utf8');

    expect(css).toContain('.authenticated-workspace:has(.conversation-panel) > .app-header { display: none; }');
    expect(css).toContain('height: min(100dvh, var(--chat-height, 100dvh));');
    expect(css).not.toContain('.conversation-panel { position: fixed;');
  });

  it('uses the available conversation width for the messages and editor', () => {
    const css = readFileSync(resolve(__dirname, '../../app/globals.css'), 'utf8');
    expect(css).toMatch(/\.message-thread\s*\{[^}]*width:\s*100%;/);
    expect(css).toMatch(/\.reply-editor\s*\{[^}]*width:\s*100%;/);
  });

  it('lets the reply editor grow vertically without forcing document scrolling', () => {
    const css = readFileSync(resolve(__dirname, '../../app/globals.css'), 'utf8');

    expect(css).toMatch(/\.social-reply-composer textarea\s*\{[^}]*min-height:\s*44px[^}]*max-height:\s*min\(22dvh,\s*116px\)[^}]*resize:\s*none/s);
    expect(css).toMatch(/\.reply-area\s*\{[^}]*max-height:\s*min\(45dvh,\s*400px\)[^}]*overflow-y:\s*auto/s);
  });
});
