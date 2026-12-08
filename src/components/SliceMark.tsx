interface SliceMarkProps {
  size?: number;
  className?: string;
}

export default function SliceMark({ size = 28, className = '' }: SliceMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <polygon points="44,8 92,8 80,28 32,28" fill="#0A0B0D" />
      <polygon points="24,40 88,40 76,60 12,60" fill="#0052FF" />
      <polygon points="20,72 68,72 56,92 8,92" fill="#0A0B0D" />
    </svg>
  );
}
