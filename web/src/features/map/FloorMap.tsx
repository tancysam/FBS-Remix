import { type CSSProperties, useMemo } from "react";
import { type Floor, KINDS, type Space, spaceName } from "./floors";
import { extent, outline, type Point, unitOf } from "./geometry";
import { GAP, layOut, LETTERS, type Placed, roomBlocks, type Size } from "./labels";

const COLOURS = {
  "--map-slab": "color-mix(in srgb, var(--brand) 7%, var(--surface))",
  "--map-room": "color-mix(in srgb, var(--brand) 22%, var(--surface))",
  "--map-room-hover": "color-mix(in srgb, var(--brand) 36%, var(--surface))",
  "--map-other": "color-mix(in srgb, var(--brand) 3%, var(--surface))",
  "--map-wall": "color-mix(in srgb, var(--brand) 55%, var(--surface))",
  "--map-shade": "color-mix(in srgb, var(--brand) 60%, var(--ink))",
} as CSSProperties;

/** Wall thickness, for a floor 940 units across. See `unitOf`. */
const WALL = 5;
/** The largest and smallest a room's number is drawn, and the smallest any other writing is, for a floor 940 units across. */
const TYPE = { most: 15, least: 9, faint: 8 };

/** About how wide a line of writing is, in em: the SVG cannot be measured before it is drawn. */
const guess = (text: string, size = 1, wide = 0.6): Size => [text.length * wide * size, size];

/**
 * One floor seen from above: every room with its walls, the bookable ones as buttons.
 * The chosen room is dark with a heavier outline, so it does not rest on colour alone.
 * Without `onSelect` it is only a picture, hidden from screen readers; whatever holds it says where the room is.
 */
export function FloorMap({ floor, selected, onSelect, className }: { floor: Floor; selected?: string; onSelect?: (space: Space) => void; className?: string }) {
  const rooms = floor.spaces.filter((s) => s.kind !== "other");
  const others = floor.spaces.filter((s) => s.kind === "other");
  const chosen = rooms.find((s) => s.id === selected);
  const { viewBox, unit } = useMemo(() => {
    const box = extent(outline(floor.slab));
    const unit = unitOf(box);
    const pad = 14 * unit;
    return { viewBox: [box.minX - pad, box.minY - pad, box.maxX - box.minX + pad * 2, box.maxY - box.minY + pad * 2].join(" "), unit };
  }, [floor]);
  /** How each label is written, and where its middle goes. */
  const placed = useMemo(
    () =>
      layOut(
        floor,
        (s) => (s.kind === "other" ? { text: guess(s.label, 1, 0.55) } : { letters: guess(KINDS[s.kind].short, LETTERS, 0.72), number: guess(s.label) }),
        1,
        { most: TYPE.most * unit, least: TYPE.least * unit, faint: TYPE.faint * unit },
      ),
    [floor, unit],
  );
  const wall = WALL * unit;
  return (
    <svg viewBox={viewBox} {...(onSelect ? { role: "group", "aria-label": `Plan of ${floor.title}` } : { "aria-hidden": true })} className={className} style={COLOURS}>
      <path d={[floor.slab, ...(floor.voids ?? [])].join(" ")} fillRule="evenodd" fill="var(--map-slab)" stroke="var(--map-wall)" strokeWidth={2 * unit} strokeLinejoin="round" />
      {/* The walls' shadow, drawn once under everything so the rooms look raised from the floor. */}
      <g transform={`translate(${3 * unit} ${5 * unit})`} fill="none" stroke="var(--map-shade)" strokeOpacity={0.22} strokeWidth={wall} strokeLinejoin="round" aria-hidden>
        {floor.spaces.map((s) => (
          <path key={s.id} d={s.d} />
        ))}
      </g>
      <g aria-hidden>
        {others.map((s) => (
          <g key={s.id}>
            <path d={s.d} fill="var(--map-other)" stroke="var(--map-wall)" strokeWidth={wall} strokeLinejoin="round" />
            <Writing at={placed.get(s.id)!} className="fill-ink-3">
              {s.label}
            </Writing>
          </g>
        ))}
      </g>
      {rooms.map((s) => {
        const on = s.id === selected;
        const label = <RoomLabel space={s} at={placed.get(s.id)!} on={on} unit={unit} />;
        if (!onSelect) {
          return (
            <g key={s.id}>
              <path d={s.d} stroke="var(--map-wall)" strokeWidth={wall} strokeLinejoin="round" className={on ? "fill-brand" : "fill-(--map-room)"} />
              {label}
            </g>
          );
        }
        return (
          <g
            key={s.id}
            role="button"
            tabIndex={0}
            aria-pressed={on}
            aria-label={spaceName(floor, s)}
            className="group cursor-pointer"
            onClick={() => onSelect(s)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              onSelect(s);
            }}
          >
            <path
              d={s.d}
              stroke="var(--map-wall)"
              strokeWidth={wall}
              strokeLinejoin="round"
              className={on ? "fill-brand" : "fill-(--map-room) group-hover:fill-(--map-room-hover) group-active:fill-(--map-wall)"}
            />
            {label}
          </g>
        );
      })}
      {chosen && <path d={chosen.d} fill="none" stroke="var(--brand)" strokeWidth={wall + 2 * unit} strokeLinejoin="round" pointerEvents="none" aria-hidden />}
    </svg>
  );
}

type Spot = Placed & { at: Point };

/** One line of writing, across or up the side. */
function Writing({ at: { at, size, layout, hidden }, className, children }: { at: Spot; className: string; children: React.ReactNode }) {
  if (hidden) return null;
  return (
    <text x={at[0]} y={at[1]} textAnchor="middle" dominantBaseline="central" fontSize={size} className={className} transform={layout === "turn" ? `rotate(-90 ${at[0]} ${at[1]})` : undefined}>
      {children}
    </text>
  );
}

/** A bookable room's letters and number, over each other, on one line or up the side, as `arrange` placed them. */
function RoomLabel({ space, at: spot, on, unit }: { space: Space; at: Spot; on: boolean; unit: number }) {
  if (space.kind === "other") return null;
  const { layout, size, tag, at } = spot;
  const [x, y] = at;
  const letters = KINDS[space.kind].short;
  const ink = on ? "fill-brand-ink" : "fill-ink";
  const weight = 600;
  if (layout === "stack") {
    return (
      <g pointerEvents="none">
        <text x={x} y={y - size * 0.5} textAnchor="middle" dominantBaseline="central" fontSize={size * LETTERS} fontWeight={500} letterSpacing="0.03em" className={on ? ink : "fill-ink-2"}>
          {letters}
        </text>
        <text x={x} y={y + size * 0.375} textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight={weight} className={ink}>
          {space.label}
        </text>
      </g>
    );
  }
  const [w] = roomBlocks(guess(letters, LETTERS, 0.72), guess(space.label)).line;
  return (
    <g pointerEvents="none" transform={layout === "turn" ? `rotate(-90 ${x} ${y})` : undefined}>
      {tag && <rect x={x - (w * size) / 2 - 3 * unit} y={y - size * 0.7} width={w * size + 6 * unit} height={size * 1.4} rx={3 * unit} className={on ? "fill-brand" : "fill-surface"} />}
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight={weight} className={ink}>
        <tspan fontSize={size * LETTERS} fontWeight={500} className={on ? ink : "fill-ink-2"}>
          {letters}
        </tspan>
        <tspan dx={size * GAP}>{space.label}</tspan>
      </text>
    </g>
  );
}
