// An engraved scale for each milestone on the timeline.
const hours = Array.from({ length: 12 }, (_, i) => i * 30);

export function CelestialDial() {
  return (
    <svg
      viewBox="-250 -250 500 500"
      className="celestial-dial"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
    >
      <circle r="221" strokeWidth=".65" />
      <circle r="216" strokeWidth=".45" />
      <circle r="207" strokeWidth="6" strokeDasharray="0.75 10.0885" />
      <circle r="193" strokeWidth=".6" />
      <circle r="166" strokeWidth=".5" opacity=".55" />
      {hours.map((angle) => (
        <g key={angle} transform={`rotate(${angle})`}>
          <path d="M0-230V-193M-4-221L0-229L4-221L0-213Z" strokeWidth=".9" />
          <path
            d="M0-193Q51.7-193 96.5-167.15Q49.7-185.5 0-193Z"
            strokeWidth=".55"
          />
          <circle cx="57.2" cy="-213.5" r="2.5" fill="currentColor" />
          {angle % 90 === 0 && (
            <path
              d="M0-250Q1-224 14-221Q1-220 0-195Q-1-219-14-221Q-1-224 0-250"
              fill="currentColor"
              stroke="none"
            />
          )}
        </g>
      ))}
    </svg>
  );
}
