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
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#09090B',
          borderRadius: '40px',
          border: '6px solid #27272A',
        }}
      >
        <svg
          width="110"
          height="110"
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M16 14L32 46L48 14"
            stroke="#FAFAFA"
            strokeWidth="7.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="16" y="53" width="10" height="4.5" rx="2.25" fill="#3B82F6" />
          <rect x="27" y="53" width="10" height="4.5" rx="2.25" fill="#FAFAFA" />
          <rect x="38" y="53" width="10" height="4.5" rx="2.25" fill="#EF4444" />
        </svg>
      </div>
    ),
    {
      ...size,
    }
  );
}
