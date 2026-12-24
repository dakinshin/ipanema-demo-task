import { PublicBookingPage } from '@/components/public-booking-page';

export const instant = false;

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <PublicBookingPage slug={slug} />;
}
