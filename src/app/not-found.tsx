import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <h1 className="text-3xl font-semibold text-foreground">Page Not Found</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The requested Daily Noor page could not be found.
      </p>
      <Link href="/" className="mt-6">
        <Button>Return to Dashboard</Button>
      </Link>
    </div>
  );
}
