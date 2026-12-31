type MercosulLogoProps = {
  spelling: "Mercosul" | "Mercosur";
};

const STARS: [number, number, number][] = [
  [53, 12, 5],
  [44.5, 21, 4.5],
  [63, 19, 4.5],
  [56, 38, 4.5]
];

// Four-point star: concave sides drawn with quadratic curves through the center.
function starPath(cx: number, cy: number, r: number) {
  return `M${cx},${cy - r}Q${cx},${cy} ${cx + r},${cy}Q${cx},${cy} ${cx},${cy + r}Q${cx},${cy} ${cx - r},${cy}Q${cx},${cy} ${cx},${cy - r}Z`;
}

export default function MercosulLogo({ spelling }: MercosulLogoProps) {
  return (
    <svg
      className="plate-logo"
      viewBox="0 0 100 70"
      role="img"
      aria-label={spelling}
    >
      <path
        d={STARS.map(([x, y, r]) => starPath(x, y, r)).join("")}
        fill="#fff"
      />
      <path
        d="M20 50Q57 37 97 44"
        fill="none"
        stroke="#0a0"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <text
        x="58"
        y="67"
        textAnchor="middle"
        fill="#fff"
        fontFamily="Arial, Helvetica, sans-serif"
        fontSize="15"
        textLength="73"
        lengthAdjust="spacing"
      >
        {spelling.toUpperCase()}
      </text>
    </svg>
  );
}
