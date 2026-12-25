'use client';

import { useEffect, useRef } from 'react';
import tippy, { type Instance } from 'tippy.js';

type Props = {
  content: string;
  children: React.ReactElement;
};

export function TippyTooltip({ content, children }: Props) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const instanceRef = useRef<Instance | null>(null);

  useEffect(() => {
    if (!anchorRef.current) return;
    instanceRef.current = tippy(anchorRef.current, {
      content,
      theme: 'light-border',
      appendTo: () => document.body,
      zIndex: 100000,
      animation: 'shift-away',
      delay: [200, 0],
      placement: 'top',
      maxWidth: 280,
      arrow: true,
    });

    return () => {
      instanceRef.current?.destroy();
      instanceRef.current = null;
    };
  }, [content]);

  return (
    <span ref={anchorRef} style={{ display: 'inline-flex' }}>
      {children}
    </span>
  );
}
