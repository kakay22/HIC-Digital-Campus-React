import { Link } from "react-router-dom";
import { Button, PublicFooter, PublicNav } from "../components/ui";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <PublicNav />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-6 text-center">
        <p className="eyebrow">Error 404</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-zinc-950">Page not found</h1>
        <p className="mt-3 text-zinc-600">
          The page you are looking for does not exist or has moved.
        </p>
        <Button as={Link} to="/" className="mt-8">Back to home</Button>
      </main>
      <PublicFooter />
    </div>
  );
}
