import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <p className="text-sm font-semibold">Page or record not found</p>
      <p className="mt-1 max-w-sm text-xs text-muted">
        The incident, order or page you requested does not exist in this factory&apos;s records.
      </p>
      <Link href="/" className="mt-4 text-sm font-medium text-accent hover:underline">
        Back to overview
      </Link>
    </div>
  );
}
