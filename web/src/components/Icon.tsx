interface IconProps {
  /** MDI name, e.g. `mdi-sleep`. */
  name: string;
  /** Accessible label. Without one the icon is decorative. */
  label?: string;
  className?: string;
}

export function Icon({ name, label, className }: IconProps) {
  const safe = /^mdi-[a-z0-9-]+$/.test(name) ? name : 'mdi-help-circle-outline';
  return (
    <span
      className={`mdi ${safe} icon${className ? ` ${className}` : ''}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
