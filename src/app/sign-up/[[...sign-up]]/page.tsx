import Link from "next/link";
import { SignUp } from "@clerk/nextjs";
import { BookCheck } from "lucide-react";
import { DevFooter } from "@/components/DevFooter";

export default function SignUpPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6">
      <Link href="/" className="flex items-center gap-2.5 mb-6">
        <span
          className="w-9 h-9 rounded-xs inline-flex items-center justify-center"
          style={{
            backgroundColor: "var(--sage-light)",
            color: "var(--sage)",
            border: "1px solid var(--paper-ruled)",
          }}
        >
          <BookCheck className="w-5 h-5" />
        </span>
        <span className="font-bold text-lg">
          NIFES{" "}
          <span className="font-serif-editorial italic font-normal" style={{ color: "var(--sage)" }}>
            Study Hub
          </span>
        </span>
      </Link>

      <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" forceRedirectUrl="/app" />

      <div className="w-full max-w-md mt-6">
        <DevFooter compact />
      </div>
    </div>
  );
}
