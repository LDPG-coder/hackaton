import * as React from "react";

interface VenPayLogoProps {
  className?: string;
}

export function VenPayLogo({ className = "h-10 w-10 shrink-0" }: VenPayLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      aria-hidden="true"
      className={className}
      fill="none"
    >
      <defs>
        <linearGradient id="coco-vp-ring" x1="16" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00AF71" />
          <stop offset="55%" stopColor="#14F195" />
          <stop offset="100%" stopColor="#9945FF" />
        </linearGradient>
        <linearGradient id="coco-vp-bg" x1="16" y1="12" x2="112" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#181818" />
          <stop offset="100%" stopColor="#0B0E11" />
        </linearGradient>
      </defs>
      <rect
        x="10"
        y="10"
        width="108"
        height="108"
        rx="26"
        fill="url(#coco-vp-bg)"
        stroke="url(#coco-vp-ring)"
        strokeWidth="4"
      />
      <path
        d="M34 40L52.5 88H61L71.5 62.5H63.5L56.8 79.2L44.2 40H34Z"
        fill="#00AF71"
      />
      <path
        d="M66 40H82.5C91.613 40 98 46.2 98 55C98 63.8 91.613 70 82.5 70H74.5V88H66V40ZM74.5 48.2V61.8H81.8C86.4 61.8 89.2 59.1 89.2 55C89.2 50.9 86.4 48.2 81.8 48.2H74.5Z"
        fill="#9945FF"
      />
      <circle cx="91" cy="83" r="6" fill="#00AF71" stroke="#0B0E11" strokeWidth="2" />
    </svg>
  );
}
