import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="text-center">
        <p className="text-sm font-semibold text-[#833AB4]">404</p>
        <h1 className="mt-1 text-2xl font-bold text-[var(--ip-text)]">Page not found</h1>
        <p className="mt-2 text-sm text-[var(--ip-text-secondary)]">
          The page you&apos;re looking for doesn&apos;t exist or was moved.
        </p>
        <Link
          href="/dashboard"
          className="mt-4 inline-block rounded-lg bg-[#833AB4] px-4 py-2 text-sm font-semibold text-white hover:bg-[#712F9D]"
        >
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
