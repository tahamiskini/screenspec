export interface AvatarProps {
  /** The person's name: shown as initials when there is no picture. */
  name: string;
  /** The avatar's diameter. */
  size?: 'sm' | 'md' | 'lg';
  /** The address of the picture. */
  src?: string;
}

/** A round picture of a person, or their initials. */
export default function Avatar({ name, size = 'md', src }: AvatarProps) {
  const initials = name
    .split(/\s+/)
    .map((word) => word.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <span className={`kite-avatar kite-avatar-${size}`} role="img" aria-label={name}>
      {src ? <img src={src} alt="" /> : initials}
    </span>
  );
}
