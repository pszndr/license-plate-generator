// Decorative QR-style code for the Brazilian plate. It is not a scannable code:
// it has the finder squares and timing lines of a QR symbol, and seeded
// pseudo-random modules in between, so every plate shows the same pattern.
const SIZE = 25;

function buildModules(): boolean[][] {
  let seed = 20260;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const grid = Array.from({ length: SIZE }, () =>
    Array.from({ length: SIZE }, () => random() < 0.5)
  );

  const finders = [
    [0, 0],
    [0, SIZE - 7],
    [SIZE - 7, 0]
  ];
  for (const [top, left] of finders) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const y = top + r;
        const x = left + c;
        if (y < 0 || x < 0 || y >= SIZE || x >= SIZE) continue;
        const onRing = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        grid[y][x] = inside ? onRing || inCore : false;
      }
    }
  }

  for (let i = 8; i < SIZE - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  return grid;
}

const MODULE_PATH = buildModules()
  .flatMap((row, y) =>
    row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))
  )
  .join("");

export default function DummyQrCode({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect width={SIZE} height={SIZE} fill="#fff" />
      <path d={MODULE_PATH} fill="#111" />
    </svg>
  );
}
