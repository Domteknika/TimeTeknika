import { layoutCalendarEntries } from "../../public/calendar-utils.js";
import type { Entry } from "./types";

type CalendarSegment = Entry & { key: string; topHour: number; endHour: number };
type PositionedSegment = CalendarSegment & {
  top: number;
  height: number;
  column: number;
  columns: number;
  span: number;
};

type CalendarBlock = PositionedSegment & {
  compact: boolean;
};

const labelHeight = 22;
const gap = 2;
const bottom = (block: CalendarBlock) => block.top + block.height + gap;

export function layoutCalendarDay(
  entries: CalendarSegment[],
  scale: number,
  min: number,
  max: number,
) {
  const dayHeight = (max - min) * scale;
  const ordered = layoutCalendarEntries(entries, scale, min, max);
  const groups: CalendarBlock[][][] = [];
  let lanes: CalendarBlock[][] = [];
  let groupEnd = 0;

  for (const segment of ordered) {
    const compact = segment.height < labelHeight;
    const block: CalendarBlock = {
      ...segment,
      top: compact ? Math.min(segment.top, dayHeight - labelHeight) : segment.top,
      height: compact ? labelHeight : segment.height,
      compact,
    };
    if (lanes.length && block.top >= groupEnd) {
      groups.push(lanes);
      lanes = [];
      groupEnd = 0;
    }
    const available = lanes.findIndex(lane => bottom(lane[lane.length - 1]) <= block.top);
    const column = available === -1 ? lanes.length : available;
    if (!lanes[column]) lanes.push([]);
    lanes[column].push(block);
    groupEnd = Math.max(groupEnd, bottom(block));
  }
  if (lanes.length) groups.push(lanes);

  return groups.flatMap(group => {
    const activeLane = group.findIndex(lane => lane.some(block => block.end === null));
    if (activeLane > 0) group.unshift(...group.splice(activeLane, 1));
    return group.flatMap((lane, column) => lane.map(block => {
      let span = 1;
      for (const neighbour of group.slice(column + 1)) {
        if (neighbour.some(other => other.top < bottom(block) && block.top < bottom(other))) break;
        span++;
      }
      return { ...block, column, span, columns: group.length };
    }));
  }).sort((a, b) => a.top - b.top || a.column - b.column);
}
