import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="m-auto max-w-lg space-y-5 p-6 text-center">
      <p className="font-semibold text-indigo-700">TaskFlow · 404</p>
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p>Check the address or return to the interactive board.</p>
      <Link className={buttonClasses()} href="/#demo">Open the demo</Link>
    </main>
  );
}
