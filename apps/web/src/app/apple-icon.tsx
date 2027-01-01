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
          backgroundColor: '#14202a',
          borderRadius: '36px',
        }}
      >
        <svg width="112" height="112" viewBox="0 0 64 64" fill="none">
          <path d="M14 53L14 21L21 16.5L21 43.5Z" fill="#ffffff" />
          <path d="M15.5 52L18.5 14.5L29 8L29 36Z" fill="#2E94AE" />
          <path d="M16 53L25 22L29 18L29 44Z" fill="#ffffff" />
          <path d="M16.5 53L46 30L42.5 36.5Z" fill="#24839B" />
          <path d="M17.5 54L49.5 37.5L45 45Z" fill="#359DB6" />
          <path d="M16 55L50 43.5L44.5 55Z" fill="#ffffff" />
          <circle cx="52.5" cy="36.5" r="3.4" fill="#2E94AE" />
        </svg>
      </div>
    ),
    {
      ...size,
    },
  );
}
