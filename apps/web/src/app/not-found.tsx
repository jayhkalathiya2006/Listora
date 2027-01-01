'use client';

import Link from 'next/link';
import { CorbelAuthShell } from '@/components/ui/corbel-ui';

export default function NotFoundPage() {
  return (
    <CorbelAuthShell title="Page Not Found" subtitle="The page you requested does not exist.">
      <div className="text-center py-2">
        <Link href="/" className="cb-btn cb-btn-ink inline-flex">
          Back to Home
        </Link>
      </div>
    </CorbelAuthShell>
  );
}
