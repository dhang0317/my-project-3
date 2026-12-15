import { ImageResponse } from 'next/og';

export const size = {
  width: 180,
  height: 180,
};
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #FFFFFF 0%, #F4F4F5 100%)',
        }}
      >
        <svg
          width="180"
          height="180"
          viewBox="0 0 256 256"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect x="164" y="34" width="16" height="6" rx="3" fill="#2563EB" />
          <rect x="184" y="34" width="16" height="6" rx="3" fill="#E4E4E7" />
          <rect x="204" y="34" width="16" height="6" rx="3" fill="#EF4444" />
          <path
            d="M128 194 L188 68 C191 61 186 54 179 54 L164 54 C159 54 155 57 153 61 L116 144 L128 194 Z"
            fill="#27272A"
          />
          <path
            d="M68 68 C65 61 70 54 77 54 L94 54 C99 54 103 57 105 61 L142 156 L128 194 C124 202 114 202 110 194 L68 68 Z"
            fill="#09090B"
          />
          <path
            d="M111 195 L127 162 L134 178 L124 198 C120 201 114 200 111 195 Z"
            fill="#2563EB"
          />
          <circle cx="196" cy="196" r="6" fill="#EF4444" />
        </svg>
      </div>
    ),
    {
      ...size,
    }
  );
}
