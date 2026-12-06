'use client';

import Image from 'next/image';
import { useSiteAssets } from '@/app/hooks/useSiteAssets';

export default function FooterLogo() {
  const { siteAssets } = useSiteAssets();
  return (
    <Image
      src={siteAssets.logo}
      alt="Karbone Productions"
      width={150}
      height={37}
      style={{ width: 150, height: 'auto' }}
    />
  );
}
