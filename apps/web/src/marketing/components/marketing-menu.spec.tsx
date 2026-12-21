import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MarketingMenu } from './marketing-menu';

afterEach(cleanup);

describe('MarketingMenu', () => {
  it('closes on navigation, outside interaction, or Escape and restores keyboard focus', () => {
    render(<><MarketingMenu label="Menu"><a href="#demo">Demo</a></MarketingMenu><a href="#home">Home</a></>);
    const toggle = screen.getByText('Menu');
    const menu = toggle.closest('details')!;
    fireEvent.click(toggle);
    expect(menu.open).toBe(true);
    fireEvent.click(screen.getByText('Demo'));
    expect(menu.open).toBe(false);
    fireEvent.click(toggle);
    fireEvent.pointerDown(document.body);
    expect(menu.open).toBe(false);
    fireEvent.click(toggle);
    screen.getByText('Home').focus();
    expect(menu.open).toBe(false);
    fireEvent.click(toggle);
    screen.getByText('Demo').focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(menu.open).toBe(false);
    expect(toggle).toHaveFocus();
  });
});
