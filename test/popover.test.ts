import assert from "node:assert/strict";
import { register } from "node:module";
import { after, test } from "node:test";
import { Window } from "happy-dom";

// Match Vite's raw SVG import when loading the real UI kit in Node.
register(`data:text/javascript,${encodeURIComponent(`
  import { readFileSync } from 'node:fs';
  export function load(url, context, nextLoad) {
    if (url.endsWith('.svg?raw')) {
      return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(new URL(url), 'utf8')), shortCircuit: true };
    }
    return nextLoad(url, context);
  }
`)}`, import.meta.url);
const win = new Window();
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Document', 'ShadowRoot', 'MutationObserver', 'ResizeObserver', 'CustomEvent', 'Event', 'KeyboardEvent', 'PointerEvent', 'HTMLButtonElement', 'HTMLInputElement', 'HTMLSlotElement']) {
  Object.defineProperty(globalThis, key, { configurable: true, value: key === 'window' ? win : (win as any)[key] });
}
Object.assign(globalThis, {
  getComputedStyle: win.getComputedStyle.bind(win),
  requestAnimationFrame: win.requestAnimationFrame.bind(win),
  cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
  IS_REACT_ACT_ENVIRONMENT: true,
});

const React = await import('react');
Object.assign(globalThis, { React });
const { createElement: h, act } = React;
const { createRoot } = await import('react-dom/client');
const { ChakraProvider, createSystem, defaultBaseConfig } = await import('@chakra-ui/react');
const { Popover } = await import('../web/src/ui/kit');
const pause = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));

test('people hover closes after leaving a focused chip, including on a second visit', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const system = createSystem(defaultBaseConfig, { preflight: false });
  try {
    await act(async () => {
      root.render(h(ChakraProvider, { value: system }, h(Popover, {
        openOnHover: true,
        trigger: h('button', null, 'People'),
        children: () => h('p', null, 'People on this booking'),
      })));
      await pause();
    });
    const chip = host.querySelector('button')!;
    for (let visit = 0; visit < 2; visit++) {
      await act(async () => {
        chip.focus();
        chip.dispatchEvent(new win.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
        await pause();
      });
      assert.equal(chip.getAttribute('aria-expanded'), 'true', 'hover opens');
      await act(async () => {
        chip.dispatchEvent(new win.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body }));
        await pause(220);
      });
      assert.equal(chip.getAttribute('aria-expanded'), 'false', 'mouse leave closes even when chip has focus');
    }
    // Crossing the gap into the panel cancels dismissal; leaving it closes.
    await act(async () => {
      chip.dispatchEvent(new win.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      await pause();
    });
    const panel = document.querySelector('[data-part="content"]')!;
    await act(async () => {
      chip.dispatchEvent(new win.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body }));
      panel.dispatchEvent(new win.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
      await pause(220);
    });
    assert.equal(chip.getAttribute('aria-expanded'), 'true', 'panel remains reachable');
    await act(async () => {
      panel.dispatchEvent(new win.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body }));
      await pause(220);
    });
    assert.equal(chip.getAttribute('aria-expanded'), 'false', 'leaving panel closes');

    // Touch-generated pointer leave must not dismiss a tap-opened panel.
    await act(async () => {
      chip.dispatchEvent(new win.PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' }));
      await pause();
    });
    assert.equal(chip.getAttribute('aria-expanded'), 'false', 'touch does not hover-open');
    await act(async () => { chip.click(); await pause(); });
    assert.equal(chip.getAttribute('aria-expanded'), 'true', 'tap or keyboard activation opens');
    await act(async () => {
      chip.dispatchEvent(new win.PointerEvent('pointerout', { bubbles: true, pointerType: 'touch', relatedTarget: document.body }));
      await pause(220);
    });
    assert.equal(chip.getAttribute('aria-expanded'), 'true', 'touch leave keeps panel open');
    await act(async () => {
      document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await pause();
    });
    assert.equal(chip.getAttribute('aria-expanded'), 'false', 'Escape dismisses');

    // A clicked panel must also close when the mouse leaves, despite autofocus.
    await act(async () => { chip.click(); await pause(); });
    assert.equal(chip.getAttribute('aria-expanded'), 'true');
    await act(async () => {
      chip.dispatchEvent(new win.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body }));
      await pause(220);
    });
    assert.equal(chip.getAttribute('aria-expanded'), 'false', 'click does not pin mouse popovers');
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

after(() => win.happyDOM.close());

test('moving A to B to A keeps the hovered sibling open after the old panel closes', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(h(ChakraProvider, { value: createSystem(defaultBaseConfig, { preflight: false }) },
        ...['A', 'B'].map(name => h(Popover, {
          key: name, openOnHover: true, trigger: h('button', null, name),
          children: () => h('p', null, `People ${name}`),
        }))));
    });
    const [a, b] = host.querySelectorAll('button');
    const enter = (el: Element) => el.dispatchEvent(new win.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    const leave = (el: Element) => el.dispatchEvent(new win.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body }));
    await act(async () => { enter(a); });
    await act(async () => { await pause(50); });
    for (const [previous, next] of [[a, b], [b, a], [a, b], [b, a]]) {
      await act(async () => { leave(previous); enter(next); });
      await act(async () => { await pause(50); });
      assert.equal(next.getAttribute('aria-expanded'), 'true', 'next chip opens');
      await act(async () => { await pause(220); });
      await act(async () => { await pause(30); });
      assert.equal(previous.getAttribute('aria-expanded'), 'false', 'old chip closes');
      assert.equal(next.getAttribute('aria-expanded'), 'true', 'old layer must not dismiss hovered sibling');
      assert.notEqual(document.activeElement, next, 'hover must not restore focus');
    }
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

test('failed co-booker lookup shows a retry and recovers the roster', async () => {
  const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
  const { api } = await import('../web/src/lib/api');
  const { BookingCard } = await import('../web/src/features/bookings/BookingCard');
  const original = api.bookingCoBookers;
  const priorities: unknown[] = [];
  let resolveRetry!: (names: string[]) => void;
  api.bookingCoBookers = async (_id, priority) => {
    priorities.push(priority);
    if (priorities.length === 1) throw new Error('Offline');
    return new Promise(resolve => { resolveRetry = resolve; });
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(h(ChakraProvider, { value: createSystem(defaultBaseConfig, { preflight: false }) },
        h(QueryClientProvider, { client }, h(BookingCard, { loadCoBookers: true, booking: {
          booking_id: 'test-booking', space_id: 'room', booking_for_id: '', reference: '', facility: 'Test room',
          date: '2026-11-30', start: '10:00', end: '11:00', status: 'Confirmed', purpose: '', use_type: '', fee: '',
          co_bookers: [], co_booker: false, booked_by: 'You',
        } }))));
    });
    await act(async () => { await pause(50); });
    const chip = host.querySelector('button[data-part="trigger"]')! as HTMLButtonElement;
    await act(async () => { chip.click(); });
    await act(async () => { await pause(50); });
    assert.match(document.body.textContent!, /Couldn’t load co-bookers/);
    const retry = [...document.querySelectorAll('button')].find(b => b.textContent === 'Retry')!;
    assert.ok(retry, 'failed lookup offers retry');
    await act(async () => { retry.click(); });
    await act(async () => { await pause(30); });
    assert.match(document.body.textContent!, /Checking co-bookers/);
    await act(async () => { resolveRetry(['Student Two']); await pause(30); });
    await act(async () => { await pause(30); });
    assert.match(document.body.textContent!, /Student Two/);
    assert.doesNotMatch(document.body.textContent!, /Couldn’t load co-bookers/);
    assert.match(chip.textContent!, /1 co-booker/);
    assert.deepEqual(priorities, ['bulk', 'user']);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    client.clear();
    api.bookingCoBookers = original;
  }
});

test('closing a genuinely nested hover popover still dismisses its child', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  let closeParent!: () => void;
  const requests: Event[] = [];
  const record = (event: Event) => { requests.push(event); };
  document.addEventListener('layer:request-dismiss', record, true);
  try {
    await act(async () => {
      root.render(h(ChakraProvider, { value: createSystem(defaultBaseConfig, { preflight: false }) },
        h(Popover, {
          openOnHover: true, trigger: h('button', null, 'Parent'),
          children: (close: () => void) => {
            closeParent = close;
            return h(Popover, {
              openOnHover: true, trigger: h('button', { id: 'nested-chip' }, 'Child'),
              children: () => h('p', null, 'Nested people'),
            });
          },
        })));
    });
    const enter = (el: Element) => el.dispatchEvent(new win.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await act(async () => { enter(host.querySelector('button')!); });
    await act(async () => { await pause(50); });
    await act(async () => { enter(document.getElementById('nested-chip')!); });
    await act(async () => { await pause(50); });
    assert.equal(document.querySelectorAll('[data-part="content"]').length, 2);
    await act(async () => { closeParent(); });
    await act(async () => { await pause(50); });
    assert.equal(document.querySelectorAll('[data-part="content"]').length, 0);
    assert.ok(requests.length > 0, 'parent removal requests child dismissal');
    assert.ok(requests.every(event => !event.defaultPrevented), 'nested dismissals are not suppressed');
  } finally {
    document.removeEventListener('layer:request-dismiss', record, true);
    await act(async () => root.unmount());
    host.remove();
  }
});
