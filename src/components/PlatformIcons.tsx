"use client";

interface PlatformIconsProps {
  supportsWindows?: boolean;
  supportsMac?: boolean;
}

export function WindowsLogoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 5.55 10.35 4.5v7.05H3V5.55zm0 12.9 7.35 1.05v-7.05H3v6zm8.25 1.18L21 21v-8.55h-9.75v7.18zm0-15.26v7.18H21V3l-9.75 1.37z" />
    </svg>
  );
}

export function AppleLogoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.09-.52 2.72-1.3z" />
    </svg>
  );
}

export function PlatformIcons({
  supportsWindows = true,
  supportsMac = false,
}: PlatformIconsProps) {
  if (!supportsWindows && !supportsMac) return null;

  return (
    <span className="ml-1.5 inline-flex items-center gap-1 align-middle text-[#8BA4BF] -translate-y-[1px]">
      {supportsWindows && (
        <span
          title="Windows 対応"
          aria-label="Windows対応"
          className="inline-flex items-center"
        >
          <WindowsLogoIcon className="h-3.5 w-3.5" />
        </span>
      )}
      {supportsMac && (
        <span
          title="macOS 対応"
          aria-label="macOS対応"
          className="inline-flex items-center"
        >
          <AppleLogoIcon className="h-3.5 w-3.5" />
        </span>
      )}
    </span>
  );
}
