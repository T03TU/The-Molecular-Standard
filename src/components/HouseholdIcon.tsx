import {
  Anchor,
  Compass,
  Crown,
  Flame,
  Heart,
  Home,
  Leaf,
  Mountain,
  Shield,
  Sparkles,
  Star,
  Sun,
} from 'lucide-react';
import type { Household } from '../types';
import { Emblem } from './AuthGate';

export const HOUSEHOLD_ICON_PRESETS = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'crown', label: 'Crown', Icon: Crown },
  { id: 'shield', label: 'Shield', Icon: Shield },
  { id: 'compass', label: 'Compass', Icon: Compass },
  { id: 'flame', label: 'Flame', Icon: Flame },
  { id: 'leaf', label: 'Leaf', Icon: Leaf },
  { id: 'star', label: 'Star', Icon: Star },
  { id: 'heart', label: 'Heart', Icon: Heart },
  { id: 'sparkles', label: 'Sparkles', Icon: Sparkles },
  { id: 'mountain', label: 'Peak', Icon: Mountain },
  { id: 'sun', label: 'Sun', Icon: Sun },
  { id: 'anchor', label: 'Anchor', Icon: Anchor },
] as const;

interface HouseholdIconProps {
  household: Pick<Household, 'name' | 'iconType' | 'iconPreset' | 'iconData'>;
  size?: number;
  className?: string;
}

export function HouseholdIcon({ household, size = 34, className = '' }: HouseholdIconProps) {
  const type = household.iconType || 'default';

  if (type === 'custom' && household.iconData) {
    return (
      <img
        src={household.iconData}
        alt={`${household.name} icon`}
        className={`rounded-full object-cover border border-gold/50 shrink-0 select-none ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  if (type === 'preset' && household.iconPreset) {
    const preset = HOUSEHOLD_ICON_PRESETS.find((p) => p.id === household.iconPreset);
    if (preset) {
      const Icon = preset.Icon;
      return (
        <div
          className={`rounded-full border border-gold/50 bg-gold/12 flex items-center justify-center text-gold-bright shrink-0 ${className}`}
          style={{ width: size, height: size }}
          aria-label={`${household.name} icon`}
        >
          <Icon style={{ width: Math.round(size * 0.52), height: Math.round(size * 0.52) }} />
        </div>
      );
    }
  }

  return <Emblem size={size} className={className} />;
}
