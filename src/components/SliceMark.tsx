interface SliceMarkProps {
  size?: number;
  className?: string;
}

export default function SliceMark({ size = 28, className = '' }: SliceMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Main 270-degree circle body */}
      <path d="M15.2 16.8V4.5A12.3 12.3 0 1 0 27.5 16.8H15.2Z" fill="#0B6E4F" />
      {/* Clean offset top-right slice wedge */}
      <path d="M18.4 13.6V3A10.6 10.6 0 0 1 29 13.6H18.4Z" fill="#0B6E4F" fillOpacity="0.82" />
    </svg>
  );
}
