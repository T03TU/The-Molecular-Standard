import { getMemberColor } from '../lib/economy';
import type { HouseholdMember } from '../types';

interface MemberAvatarProps {
  member: Pick<HouseholdMember, 'displayName' | 'photoURL' | 'colorIndex' | 'avatarData' | 'avatarStyle'>;
  size?: number;
  className?: string;
}

export function MemberAvatar({ member, size = 32, className = '' }: MemberAvatarProps) {
  const accent = getMemberColor(member.colorIndex ?? 0);
  const style = member.avatarStyle || (member.avatarData ? 'custom' : member.photoURL ? 'photo' : 'initials');
  const imgSrc =
    style === 'custom' && member.avatarData
      ? member.avatarData
      : style === 'photo' && member.photoURL
      ? member.photoURL
      : '';

  const initials = (member.displayName || 'M')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  if (imgSrc) {
    return (
      <img
        src={imgSrc}
        alt={member.displayName}
        referrerPolicy="no-referrer"
        className={`rounded-full object-cover shrink-0 border ${className}`}
        style={{
          width: size,
          height: size,
          borderColor: accent,
        }}
      />
    );
  }

  return (
    <div
      className={`rounded-full flex items-center justify-center font-semibold shrink-0 border text-ivory select-none ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.36)),
        backgroundColor: `${accent}26`,
        borderColor: accent,
        color: 'var(--color-ivory)',
      }}
      aria-label={member.displayName}
    >
      {initials || 'M'}
    </div>
  );
}
