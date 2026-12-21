import { test } from "node:test";
import assert from "node:assert/strict";
import { createLoadingLatch, type LoadingClock } from "./loading-latch.ts";

function fixture() {
  let now = 0;
  let counter = 0;
  const timers = new Map<number, { at: number; action: () => void }>();
  const events: boolean[] = [];
  const clock: LoadingClock = {
    now: () => now,
    schedule: (action, delay) => { const id = ++counter; timers.set(id, { at: now + delay, action }); return id as unknown as ReturnType<typeof setTimeout>; },
    cancel: id => { timers.delete(id as unknown as number); },
  };
  const latch = createLoadingLatch(visible => events.push(visible), clock);
  function advance(ms: number) {
    const end = now + ms;
    while (true) {
      const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      now = next[1].at; timers.delete(next[0]); next[1].action();
    }
    now = end;
  }
  return { latch, events, advance };
}

test("fast route and data use one continuous indicator", () => {
  const { latch, events, advance } = fixture();
  latch.update(true); advance(40); latch.update(false); advance(60);
  latch.update(true); advance(90); latch.update(false); advance(99);
  assert.deepEqual(events, [true]); advance(1); assert.deepEqual(events, [true, false]);
});
test("fast load remains visible only for the minimum interval", () => {
  const { latch, events, advance } = fixture();
  latch.update(true); advance(10); latch.update(false); advance(229);
  assert.deepEqual(events, [true]); advance(1); assert.deepEqual(events, [true, false]);
});
test("slow requests are never hidden before ready; repeat mutations do not delay closing", () => {
  const { latch, events, advance } = fixture();
  latch.update(true); advance(5000); assert.deepEqual(events, [true]);
  latch.update(false); advance(60); latch.update(false); advance(40);
  assert.deepEqual(events, [true, false]);
});
test("new transition after completion and cleanup cancel stale timers", () => {
  const { latch, events, advance } = fixture();
  latch.update(false); assert.deepEqual(events, []);
  latch.update(true); latch.update(false); advance(240);
  latch.update(true); latch.update(false); latch.dispose(); advance(500);
  assert.deepEqual(events, [true, false, true, false]);
});
