import { forwardRef, type ComponentPropsWithoutRef } from 'react';

// Document islands use normal links. Next keeps its own router for app visits.
export default forwardRef<
  HTMLAnchorElement,
  ComponentPropsWithoutRef<'a'> & { prefetch?: boolean }
>(function DocumentLink({ prefetch: _prefetch, ...props }, ref) {
  return <a {...props} ref={ref} />;
});

const router = {
  prefetch(href: string) {
    // Warm public documents on intent. Leave authenticated requests to clicks.
    const url = new URL(href, location.href);
    if (
      url.origin !== location.origin ||
      url.search ||
      !/^\/(?:desk(?:\/[\w-]+)?|knowledge(?:\/[\w-]+)*|work|operator)?$/.test(
        url.pathname
      )
    )
      return;
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.as = 'document';
    link.href = url.href;
    document.head.appendChild(link);
  },
};

export const useRouter = () => router;
export const usePathname = () => location.pathname;
const params = new URLSearchParams(location.search);
export const useSearchParams = () => params;
