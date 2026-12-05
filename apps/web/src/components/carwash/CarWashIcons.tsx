import type { SVGProps } from 'react';
import type { VehicleCategory } from '@sudsflow/shared';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function WashTunnelIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M3 20V9a9 9 0 0 1 18 0v11" />
      <path d="M7 20v-7a5 5 0 0 1 10 0v7" />
      <path d="M12 4v3M7.5 6.5l1.5 1.5M16.5 6.5L15 8" />
      <path d="M2 20h20" />
    </svg>
  );
}

export function FoamCannonIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M3 14l7-4 3 3-7 4-3-3z" />
      <path d="M10 10l4-2.5 2 2.5-3 3" />
      <path d="M6 17l-1.5 4" />
      <circle cx="18" cy="6" r="1.5" />
      <circle cx="20.5" cy="9.5" r="1.2" />
      <circle cx="15.5" cy="4" r="1" />
    </svg>
  );
}

export function PressureJetIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 18l7-7M11 11l3-3" />
      <path d="M15 7l5-3M16 9l5 0M14 5l3-3" />
      <path d="M3 19l3-1" />
    </svg>
  );
}

export function RotatingBrushIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
    </svg>
  );
}

export function MicrofibreIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M5 7c0-1.1.9-2 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7z" />
      <path d="M5 11c3 0 4 2 7 2s4-2 7-2" />
      <path d="M9 15h6" />
    </svg>
  );
}

export function WaxBottleIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M10 3h4v3l2.5 2.5A2 2 0 0 1 17 10v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 .5-1.5L10 6V3z" />
      <path d="M9 13h6" />
      <path d="M12 15.5l1 1.5-1 1.5-1-1.5 1-1.5z" />
    </svg>
  );
}

export function TyreShineIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 8.5V4M15.5 12H20M12 15.5V20M8.5 12H4" />
    </svg>
  );
}

export function SqueegeeIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 6h16v3H4z" />
      <path d="M12 9v11" />
      <path d="M10 20h4" />
    </svg>
  );
}

export function SparkleGleamIcon({ size = 24, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
      <path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z" />
    </svg>
  );
}

export function VehicleSilhouette({
  category,
  size = 48,
  ...props
}: IconProps & { category: VehicleCategory }) {
  return (
    <svg width={size} height={Math.round(size * 0.55)} viewBox="0 0 80 44" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" {...props}>
      {category === 'two_wheeler' ? (
        <>
          <circle cx="19" cy="31" r="8" />
          <circle cx="61" cy="31" r="8" />
          <path d="M19 31l12-14h14l7 6 9 8M31 17l-4-6h-5M45 17l4-5h6" />
        </>
      ) : category === 'pickup' ? (
        <>
          <path d="M6 29h6l3-13h22l5 8h28v7h-5M22 29h34" />
          <circle cx="19" cy="31" r="6" />
          <circle cx="61" cy="31" r="6" />
          <path d="M19 18h14v7H17" />
        </>
      ) : category === 'suv' || category === 'muv' ? (
        <>
          <path d="M7 29V20l6-9h35l10 8h11a4 4 0 0 1 4 4v6h-5M24 29h32" />
          <circle cx="19" cy="31" r="6" />
          <circle cx="61" cy="31" r="6" />
          <path d="M18 14h24v6H14" />
        </>
      ) : category === 'hatchback' ? (
        <>
          <path d="M9 29v-7l6-10h27l11 8h13a4 4 0 0 1 4 4v5h-5M25 29h30" />
          <circle cx="20" cy="31" r="5.5" />
          <circle cx="59" cy="31" r="5.5" />
          <path d="M19 14h18v6H15" />
        </>
      ) : (
        <>
          <path d="M7 29v-6l8-11h26l11 8h15a4 4 0 0 1 4 4v5h-5M25 29h30" />
          <circle cx="20" cy="31" r="5.5" />
          <circle cx="60" cy="31" r="5.5" />
          <path d="M20 14h18v6H16" />
        </>
      )}
    </svg>
  );
}
