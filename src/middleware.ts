import { NextResponse } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isApiProtected = createRouteMatcher([
  "/api/profile(.*)",
  "/api/questions(.*)",
  "/api/materials(.*)",
  "/api/bookmarks(.*)",
  "/api/quiz-sessions(.*)",
  "/api/level-requests(.*)",
  "/api/admin(.*)",
]);
const isAuthRoute = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)", "/admin-login(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  const host = (req.headers.get("host") || "").split(":")[0].toLowerCase();
  if (host === "nifes-studyhub.vercel.app") {
    const target = new URL(
      req.nextUrl.pathname + req.nextUrl.search,
      "https://studyhub.nifesfutminna.com.ng"
    );
    return NextResponse.redirect(target, 307);
  }

  if (isApiProtected(req)) {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return;
  }

  if (isAuthRoute(req)) {
    const { userId } = await auth();
    if (userId) {
      return NextResponse.redirect(new URL("/app", req.url));
    }
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/__clerk/:path*",
    "/(api|trpc)(.*)",
  ],
};
