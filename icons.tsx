// Crisp SVG icons and category color palette matching BloodMoney's design system.
import type { ReactNode } from "react";
import type { CategoryColor } from "./contract.ts";

export const CATEGORY_COLOR_HEX: Record<CategoryColor, string> = {
	blue: "#6ea8fe",
	teal: "#58c4c0",
	lime: "#a9c76a",
	yellow: "#d9c163",
	orange: "#e79a62",
	pink: "#e58fbe",
	violet: "#a995f5",
	green: "#4cd964",
	gray: "#8e8e98",
};

export function categoryTintBg(color: CategoryColor): string {
	const map: Record<CategoryColor, string> = {
		blue: "rgba(110, 168, 254, 0.14)",
		teal: "rgba(88, 196, 192, 0.14)",
		lime: "rgba(169, 199, 106, 0.14)",
		yellow: "rgba(217, 193, 99, 0.14)",
		orange: "rgba(231, 154, 98, 0.14)",
		pink: "rgba(229, 143, 190, 0.14)",
		violet: "rgba(169, 149, 245, 0.14)",
		green: "rgba(76, 217, 100, 0.14)",
		gray: "rgba(142, 142, 152, 0.16)",
	};
	return map[color] ?? map.gray;
}

function iconBody(name: string, color: string): ReactNode {
	switch (name) {
		case "overview":
			return (
				<>
					<rect x="4" y="13" width="3.5" height="7" rx="1" />
					<rect x="10.25" y="9" width="3.5" height="11" rx="1" />
					<rect x="16.5" y="4" width="3.5" height="16" rx="1" />
				</>
			);
		case "ledger":
			return (
				<>
					<rect x="4" y="4" width="16" height="16" rx="2.5" />
					<line x1="8" y1="9" x2="16" y2="9" />
					<line x1="8" y1="13" x2="16" y2="13" />
					<line x1="8" y1="17" x2="12" y2="17" />
				</>
			);
		case "balances":
		case "building.columns":
			return (
				<>
					<path d="M3 9.5L12 4l9 5.5" />
					<line x1="4" y1="19.5" x2="20" y2="19.5" />
					<line x1="6.5" y1="10" x2="6.5" y2="19" />
					<line x1="12" y1="10" x2="12" y2="19" />
					<line x1="17.5" y1="10" x2="17.5" y2="19" />
				</>
			);
		case "currencies":
			return (
				<>
					<circle cx="12" cy="12" r="8.5" />
					<path d="M14.5 9.2c0-1.2-1.1-2-2.5-2s-2.5.8-2.5 2c0 1.2 1 1.7 2.5 2 1.5.3 2.5.9 2.5 2.1 0 1.2-1.1 2-2.5 2s-2.5-.8-2.5-2" />
					<line x1="12" y1="5.8" x2="12" y2="7.2" />
					<line x1="12" y1="15.3" x2="12" y2="16.8" />
				</>
			);
		case "categories":
		case "tag":
			return (
				<>
					<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
					<circle cx="7" cy="7" r="1.2" fill={color} stroke="none" />
				</>
			);
		case "plus":
			return (
				<>
					<line x1="12" y1="5" x2="12" y2="19" />
					<line x1="5" y1="12" x2="19" y2="12" />
				</>
			);
		case "close":
			return (
				<>
					<line x1="6" y1="6" x2="18" y2="18" />
					<line x1="18" y1="6" x2="6" y2="18" />
				</>
			);
		case "search":
			return (
				<>
					<circle cx="11" cy="11" r="7" />
					<line x1="20" y1="20" x2="16.2" y2="16.2" />
				</>
			);
		case "chevron.right":
			return <polyline points="9 6 15 12 9 18" />;
		case "trash":
			return (
				<>
					<polyline points="3 6 5 6 21 6" />
					<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
					<path d="M10 11v6M14 11v6" />
					<path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
				</>
			);
		case "transfer":
			return (
				<>
					<path d="M7 16l-4-4 4-4" />
					<line x1="3" y1="12" x2="15" y2="12" />
					<path d="M17 8l4 4-4 4" />
					<line x1="21" y1="12" x2="9" y2="12" />
				</>
			);
		case "adjustment":
			return (
				<>
					<line x1="4" y1="7" x2="20" y2="7" />
					<circle cx="9" cy="7" r="2" fill="#1b1b1e" />
					<line x1="4" y1="12" x2="20" y2="12" />
					<circle cx="15" cy="12" r="2" fill="#1b1b1e" />
					<line x1="4" y1="17" x2="20" y2="17" />
					<circle cx="11" cy="17" r="2" fill="#1b1b1e" />
				</>
			);
		case "cart":
			return (
				<>
					<circle cx="9" cy="20" r="1.4" fill={color} stroke="none" />
					<circle cx="18" cy="20" r="1.4" fill={color} stroke="none" />
					<path d="M2.5 4h2.5l2.2 11.2a1.5 1.5 0 0 0 1.5 1.2h9.4a1.5 1.5 0 0 0 1.45-1.1L21 7.5H6" />
				</>
			);
		case "fork.knife":
			return (
				<>
					<path d="M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 3v18" />
					<path d="M17 3v18M17 3c2 1 3 3.5 3 6.5S19 13 17 13" />
				</>
			);
		case "cup.and.saucer":
			return (
				<>
					<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z" />
					<path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2" />
					<line x1="3" y1="21" x2="17" y2="21" />
				</>
			);
		case "house":
			return (
				<>
					<path d="M3 10.5L12 3l9 7.5" />
					<path d="M5.5 9.5V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" />
					<path d="M9.5 21v-6h5v6" />
				</>
			);
		case "bolt":
			return <polygon points="13 2 4 14 11.5 14 10.5 22 20 10 12.5 10 13 2" />;
		case "car":
			return (
				<>
					<path d="M5 12l2-5h10l2 5" />
					<rect x="3" y="12" width="18" height="6" rx="2" />
					<circle cx="7.5" cy="18" r="1.5" />
					<circle cx="16.5" cy="18" r="1.5" />
				</>
			);
		case "bag":
			return (
				<>
					<path d="M6 8h12l1 12H5L6 8z" />
					<path d="M9 8V6a3 3 0 0 1 6 0v2" />
				</>
			);
		case "cross.case":
			return (
				<>
					<rect x="3" y="7" width="18" height="13" rx="2" />
					<path d="M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2" />
					<line x1="12" y1="10.5" x2="12" y2="16.5" />
					<line x1="9" y1="13.5" x2="15" y2="13.5" />
				</>
			);
		case "film":
			return (
				<>
					<rect x="3" y="4" width="18" height="16" rx="2" />
					<line x1="7.5" y1="4" x2="7.5" y2="20" />
					<line x1="16.5" y1="4" x2="16.5" y2="20" />
					<line x1="3" y1="12" x2="21" y2="12" />
				</>
			);
		case "repeat":
			return (
				<>
					<polyline points="17 2 21 6 17 10" />
					<path d="M3 11V9a4 4 0 0 1 4-4h14" />
					<polyline points="7 22 3 18 7 14" />
					<path d="M21 13v2a4 4 0 0 1-4 4H3" />
				</>
			);
		case "airplane":
			return (
				<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
			);
		case "briefcase":
			return (
				<>
					<rect x="3" y="7" width="18" height="13" rx="2" />
					<path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
					<line x1="3" y1="13" x2="21" y2="13" />
				</>
			);
		case "laptopcomputer":
			return (
				<>
					<rect x="4" y="5" width="16" height="11" rx="1.5" />
					<line x1="2" y1="19" x2="22" y2="19" />
				</>
			);
		case "percent":
			return (
				<>
					<line x1="19" y1="5" x2="5" y2="19" />
					<circle cx="7" cy="7" r="2.2" />
					<circle cx="17" cy="17" r="2.2" />
				</>
			);
		case "banknote":
			return (
				<>
					<rect x="2.5" y="6" width="19" height="12" rx="2" />
					<circle cx="12" cy="12" r="2.8" />
				</>
			);
		case "card":
			return (
				<>
					<rect x="2.5" y="5" width="19" height="14" rx="2" />
					<line x1="2.5" y1="10" x2="21.5" y2="10" />
				</>
			);
		case "wallet":
			return (
				<>
					<rect x="3" y="6" width="18" height="13" rx="2" />
					<path d="M16 12.5h5v3h-5a1.5 1.5 0 0 1 0-3z" />
				</>
			);
		case "refresh":
			return (
				<>
					<path d="M20 12a8 8 0 1 1-2.35-5.65L20 8.7" />
					<path d="M20 4v4.7h-4.7" />
				</>
			);
		case "flip":
			return (
				<>
					<path d="M8 7l-4 4 4 4" />
					<line x1="4" y1="11" x2="20" y2="11" />
					<path d="M16 17l4-4-4-4" />
				</>
			);
		default:
			return <circle cx="12" cy="12" r="6" />;
	}
}

export function SvgIcon({ name, size = 15, color = "currentColor" }: { name: string; size?: number; color?: string }) {
	return (
		<svg
			aria-hidden="true"
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke={color}
			strokeWidth={1.85}
			strokeLinecap="round"
			strokeLinejoin="round"
			style={{ flexShrink: 0 }}
		>
			{iconBody(name, color)}
		</svg>
	);
}

export function CategoryTile({ icon, color, size = 32 }: { icon: string; color: CategoryColor; size?: number }) {
	const fg = CATEGORY_COLOR_HEX[color] ?? CATEGORY_COLOR_HEX.gray;
	const bg = categoryTintBg(color);
	return (
		<span
			style={{
				width: size,
				height: size,
				borderRadius: 8,
				background: bg,
				color: fg,
				display: "inline-flex",
				alignItems: "center",
				justifyContent: "center",
				flexShrink: 0,
			}}
		>
			<SvgIcon name={icon} size={Math.round(size * 0.48)} color={fg} />
		</span>
	);
}
