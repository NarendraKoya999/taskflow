"use client";

import { startTransition } from "react";
import Link from "next/link";
import { Button, buttonClasses } from "@/components/ui/button";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="m-auto max-w-lg space-y-5 p-6 text-center">
      <h1 role="alert" className="text-3xl font-bold">TaskFlow couldn’t load this page</h1>
      <p>Try again or return to the home page. Temporary board changes may be lost.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button onClick={() => startTransition(retry)}>Try again</Button>
        <Link className={buttonClasses("secondary")} href="/">Back to TaskFlow</Link>
      </div>
    </main>
  );
}
