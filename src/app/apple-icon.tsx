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
          <rect x="148" y="28" width="22" height="9" rx="4.5" fill="#2563EB" />
          <rect x="175" y="28" width="22" height="9" rx="4.5" fill="#D4D4D8" />
          <rect x="202" y="28" width="22" height="9" rx="4.5" fill="#EF4444" />
          <path
            d="M128 214 L204 60 C208 51 202 42 192 42 L171 42 C165 42 159 46 157 51 L112 154 L128 214 Z"
            fill="#2563EB"
          />
          <path
            d="M52 60 C48 51 54 42 64 42 L88 42 C94 42 100 46 102 51 L147 166 L130 214 C125 224 112 224 107 214 L52 60 Z"
            fill="#09090B"
          />
          <path
            d="M108 214 L128 172 L138 193 L125 218 C119 223 111 221 108 214 Z"
            fill="#EF4444"
          />
        </svg>
      </div>
    ),
    {
      ...size,
    }
  );
}
