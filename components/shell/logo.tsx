import { LOGO_PATHS } from "./logo-paths";

/** The eximflow loop: cyan→blue ribbon = import, coral ribbon = export. */
export function LogoMark({ width = 35, height = 23, id = "lg" }: { width?: number; height?: number; id?: string }) {
  return (
    <svg width={width} height={height} viewBox="0 0 130 86" aria-hidden="true" className="block shrink-0">
      <defs>
        <linearGradient id={`${id}B`} gradientUnits="userSpaceOnUse" x1="0" y1="213" x2="850" y2="1065">
          <stop offset="0" stopColor="#0AD8F0" />
          <stop offset=".55" stopColor="#12A9E6" />
          <stop offset="1" stopColor="#1585D3" />
        </linearGradient>
        <linearGradient id={`${id}C`} gradientUnits="userSpaceOnUse" x1="1159" y1="0" x2="695" y2="1065">
          <stop offset="0" stopColor="#FF9A6A" />
          <stop offset="1" stopColor="#F5625E" />
        </linearGradient>
      </defs>
      <g transform="translate(2.62,0.00) scale(0.08075)">
        {LOGO_PATHS.map((p, i) => (
          <path
            key={i}
            fillRule="evenodd"
            d={p.d}
            fill={p.fill === "coral" ? `url(#${id}C)` : p.fill === "cyan" ? `url(#${id}B)` : p.fill}
            fillOpacity={p.opacity}
          />
        ))}
      </g>
    </svg>
  );
}

export function Wordmark({ className = "text-[17px]" }: { className?: string }) {
  return (
    <span className={`font-logo font-semibold leading-none tracking-[-0.01em] ${className}`}>
      <span className="text-navy dark:text-ink">exim</span>
      <span className="bg-gradient-to-r from-[#14d0e4] to-ai-blue bg-clip-text text-transparent">flow</span>
    </span>
  );
}
