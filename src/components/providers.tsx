'use client';

import { useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { DatesProvider } from '@mantine/dates';
import { MantineProvider, createTheme } from '@mantine/core';
import { ModalsProvider } from '@mantine/modals';
import { Notifications } from '@mantine/notifications';

const sectionColors = {
  home: 'teal',
  client: 'blue',
  business: 'teal',
  platform: 'violet',
  public: 'orange',
} as const;

type Section = keyof typeof sectionColors;

function getSection(pathname: string): Section {
  if (pathname.startsWith('/client')) return 'client';
  if (pathname.startsWith('/business')) return 'business';
  if (pathname.startsWith('/platform')) return 'platform';
  if (pathname.startsWith('/b/')) return 'public';
  return 'home';
}

export function Providers({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const section = getSection(pathname);
  const theme = useMemo(
    () =>
      createTheme({
        primaryColor: sectionColors[section],
        primaryShade: 6,
        defaultRadius: 'md',
        fontFamily:
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        headings: {
          fontFamily:
            'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          fontWeight: '700',
        },
      }),
    [section],
  );

  return (
    <MantineProvider theme={theme} defaultColorScheme="light">
      <DatesProvider settings={{ firstDayOfWeek: 1, weekendDays: [0, 6] }}>
        <div className={`app-section app-section-${section}`} data-section={section}>
          <Notifications position="top-right" />
          <ModalsProvider>{children}</ModalsProvider>
        </div>
      </DatesProvider>
    </MantineProvider>
  );
}
