import React from 'react';

export const DragonflyLineArt: React.FC<{ className?: string }> = ({
  className = 'h-12 w-12',
}) => (
  <svg
    viewBox="0 0 120 100"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Subtle terracotta accents */}
    <circle cx="71" cy="18" r="5" fill="#D4A59A" fillOpacity="0.45" />
    <circle cx="76" cy="15" r="4" stroke="#9B6E5B" strokeWidth="0.9" strokeOpacity="0.65" />
    <circle cx="77" cy="64" r="2.2" fill="#D4A59A" fillOpacity="0.6" />
    <circle cx="43" cy="61" r="4.5" stroke="#9B6E5B" strokeWidth="0.8" strokeOpacity="0.55" />
    <path
      d="M36 53 C39 63, 47 68, 54 70"
      stroke="#9B6E5B"
      strokeWidth="0.75"
      strokeOpacity="0.5"
      strokeLinecap="round"
    />

    {/* Body */}
    <ellipse cx="60" cy="27" rx="3.4" ry="3" stroke="#6D4C3D" strokeWidth="1.2" />
    <path
      d="M60 30 C57 38, 57.5 46, 60 54 C62.5 46, 63 38, 60 30 Z"
      stroke="#6D4C3D"
      strokeWidth="1.2"
    />
    <path
      d="M60 54 C58.3 66, 58.6 78, 60 88 C61.4 78, 61.7 66, 60 54 Z"
      stroke="#6D4C3D"
      strokeWidth="1.2"
    />

    {/* Upper Wings */}
    <path
      d="M57 35 C42 26, 22 19, 13 24 C8 27, 16 39, 32 43 C44 45, 53 43, 57 40"
      stroke="#6D4C3D"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    <path
      d="M63 35 C78 26, 98 19, 107 24 C112 27, 104 39, 88 43 C76 45, 67 43, 63 40"
      stroke="#6D4C3D"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    {/* Wing veins */}
    <path d="M55 37 C40 31, 27 29, 15 27" stroke="#9B6E5B" strokeWidth="0.75" strokeOpacity="0.7" />
    <path d="M65 37 C80 31, 93 29, 105 27" stroke="#9B6E5B" strokeWidth="0.75" strokeOpacity="0.7" />

    {/* Lower Wings */}
    <path
      d="M57 42 C45 45, 25 46, 20 53 C17 58, 28 61, 41 58 C50 56, 55 50, 58 46"
      stroke="#6D4C3D"
      strokeWidth="1.15"
      strokeLinecap="round"
    />
    <path
      d="M63 42 C75 45, 95 46, 100 53 C103 58, 92 61, 79 58 C70 56, 65 50, 62 46"
      stroke="#6D4C3D"
      strokeWidth="1.15"
      strokeLinecap="round"
    />
    <path d="M56 44 C44 49, 33 52, 23 54" stroke="#9B6E5B" strokeWidth="0.7" strokeOpacity="0.7" />
    <path d="M64 44 C76 49, 87 52, 97 54" stroke="#9B6E5B" strokeWidth="0.7" strokeOpacity="0.7" />
  </svg>
);

export const BotanicalCornerLeft: React.FC<{ className?: string }> = ({
  className = 'w-44 h-44',
}) => (
  <svg
    viewBox="0 0 200 200"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12 188 C42 142, 76 108, 134 56"
      stroke="#8C5E4A"
      strokeOpacity="0.22"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
    <path
      d="M52 134 C44 106, 56 84, 78 82 C78 106, 68 124, 52 134 Z"
      stroke="#8C5E4A"
      strokeOpacity="0.2"
      strokeWidth="1.1"
    />
    <path
      d="M84 101 C108 106, 128 98, 140 78 C116 74, 96 84, 84 101 Z"
      stroke="#8C5E4A"
      strokeOpacity="0.2"
      strokeWidth="1.1"
    />
    <path
      d="M112 76 C106 54, 116 36, 136 30 C138 50, 128 66, 112 76 Z"
      stroke="#8C5E4A"
      strokeOpacity="0.2"
      strokeWidth="1.1"
    />
    <circle cx="148" cy="44" r="6" stroke="#C69C72" strokeOpacity="0.28" strokeWidth="1" />
    <circle cx="155" cy="54" r="3" fill="#D4A59A" fillOpacity="0.32" />
  </svg>
);

export const BotanicalCornerRight: React.FC<{ className?: string }> = ({
  className = 'w-44 h-44',
}) => (
  <svg
    viewBox="0 0 200 200"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M188 18 C154 62, 124 102, 72 152"
      stroke="#8C5E4A"
      strokeOpacity="0.22"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
    <path
      d="M148 68 C122 62, 102 72, 92 92 C116 96, 136 86, 148 68 Z"
      stroke="#8C5E4A"
      strokeOpacity="0.2"
      strokeWidth="1.1"
    />
    <path
      d="M116 106 C122 130, 110 150, 88 156 C86 132, 98 114, 116 106 Z"
      stroke="#8C5E4A"
      strokeOpacity="0.2"
      strokeWidth="1.1"
    />
    <circle cx="62" cy="162" r="8" stroke="#C69C72" strokeOpacity="0.24" strokeWidth="1" />
    <circle cx="52" cy="148" r="3.5" fill="#D4A59A" fillOpacity="0.3" />
  </svg>
);
