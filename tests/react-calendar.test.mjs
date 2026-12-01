import test from "node:test";
import assert from "node:assert/strict";
import { layoutCalendarDay } from "../src/lib/calendar-layout.ts";

function entry(key, topHour, endHour, running = false) {
  return { key, topHour, endHour, start: topHour * 3600000, end: running ? null : endHour * 3600000 };
}

test("React calendar keeps every label and places the running entry in the leftmost lane", () => {
  const blocks = layoutCalendarDay([
    entry("running", 8.4, 8.4, true),
    entry("follow-up", 8.26, 8.261),
    entry("plans", 8, 9.5),
    entry("call", 8.25, 8.251),
  ], 50, 7, 18);

  assert.deepEqual(blocks.map(block => block.key), ["plans", "call", "follow-up", "running"]);
  assert.equal(blocks[0].key, "plans");
  assert.equal(blocks[0].top, 50);
  assert.equal(blocks[0].height, 72);
  assert.ok(blocks.every(block => block.columns === 4));
  assert.equal(blocks[1].top, 62.5);
  assert.ok(blocks.slice(1).every(block => block.compact && block.height === 22));
  assert.deepEqual(blocks.map(block => block.column), [1, 2, 3, 0]);
});

test("React calendar preserves the scale near the end of the displayed range", () => {
  const blocks = layoutCalendarDay([
    entry("last", 17.999, 18),
    entry("out of range", 18.5, 19),
  ], 50, 7, 18);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].start, 17.999 * 3600000);
  assert.equal(blocks[0].end, 18 * 3600000);
  assert.equal(blocks[0].height, 22);
  assert.equal(blocks[0].top + blocks[0].height, 550);
});
