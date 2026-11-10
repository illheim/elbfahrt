'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BETA_FEEDBACK } from '@/lib/feedback';

/**
 * "Feedback (Beta)" link for the footer. Carries the current page so the form
 * can pre-select the matching area. Hidden once BETA_FEEDBACK is off.
 */
export function FeedbackLink({ className }: { className?: string }) {
  const pathname = usePathname();
  if (!BETA_FEEDBACK || pathname === '/feedback') return null;
  return (
    <Link
      href={`/feedback?from=${encodeURIComponent(pathname ?? '/')}`}
      className={className}
    >
      Feedback (Beta)
    </Link>
  );
}
