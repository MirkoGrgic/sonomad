// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useMenu } from './useMenu.ts';

function Example() {
  const { phase, button, open, close } = useMenu(false);
  return (
    <>
      <button ref={button} hidden={phase !== 'closed'} onClick={open}>
        Filters
      </button>
      {phase !== 'closed' && <button onClick={close}>Close {phase}</button>}
    </>
  );
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('the menu stays while it closes, and then the button gets the focus', () => {
  render(<Example />);
  expect(document.activeElement).toBe(document.body);
  fireEvent.click(screen.getByText('Filters'));
  fireEvent.click(screen.getByText('Close open'));
  act(() => void vi.advanceTimersByTime(249));
  expect(screen.getByText('Close closing')).toBeTruthy();
  act(() => void vi.advanceTimersByTime(1));
  expect(screen.queryByText(/Close/)).toBeNull();
  expect(document.activeElement).toBe(screen.getByText('Filters'));
});
