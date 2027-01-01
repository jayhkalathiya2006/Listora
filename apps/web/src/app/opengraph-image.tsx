import { ImageResponse } from 'next/og';

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = 'image/png';
export const alt = 'Listora Official Logo';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px',
          background:
            'linear-gradient(135deg, #e6ecef 0%, #d4e8f7 45%, #d6efe5 100%)',
          color: '#14202a',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '18px',
              backgroundColor: '#14202a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width="36" height="36" viewBox="0 0 64 64" fill="none">
              <path d="M14 53L14 21L21 16.5L21 43.5Z" fill="#ffffff" />
              <path d="M15.5 52L18.5 14.5L29 8L29 36Z" fill="#2E94AE" />
              <path d="M16 53L25 22L29 18L29 44Z" fill="#ffffff" />
              <path d="M16.5 53L46 30L42.5 36.5Z" fill="#24839B" />
              <path d="M17.5 54L49.5 37.5L45 45Z" fill="#359DB6" />
              <path d="M16 55L50 43.5L44.5 55Z" fill="#ffffff" />
              <circle cx="52.5" cy="36.5" r="3.4" fill="#2E94AE" />
            </svg>
          </div>
          <span style={{ fontSize: '34px', fontWeight: 800, letterSpacing: '-0.02em' }}>
            Listora
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '960px' }}>
          <div
            style={{
              display: 'flex',
              alignSelf: 'flex-start',
              padding: '8px 18px',
              borderRadius: '999px',
              backgroundColor: '#d6e8f5',
              color: '#1d5578',
              fontSize: '20px',
              fontWeight: 700,
            }}
          >
            Online Seller Management Platform
          </div>
          <div
            style={{
              fontSize: '56px',
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: '-0.03em',
            }}
          >
            Manage All Your Marketplace Product Listings in One Place.
          </div>
          <div style={{ fontSize: '26px', color: '#4c5a65', lineHeight: 1.4 }}>
            Amazon, Flipkart, Meesho &amp; Shopify catalog management, Excel/CSV bulk imports, and category validation.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(20, 32, 42, 0.12)',
            paddingTop: '24px',
            fontSize: '22px',
            color: '#1d5578',
            fontWeight: 700,
          }}
        >
          <span>Amazon • Flipkart • Meesho • Shopify</span>
          <span>listora-ebon.vercel.app</span>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
