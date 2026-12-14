import { NextRequest, NextResponse } from "next/server";

const BACKEND = process.env.BACKEND_URL || "https://monitor-backend-4wl0.onrender.com";

export async function POST(request: NextRequest) {
  const token = request.cookies.get("token")?.value;

  const backendRes = await fetch(`${BACKEND}/api/auth/logout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Cookie: `token=${token}` } : {}),
    },
  });

  const response = NextResponse.json({}, { status: backendRes.status });

  // Delete cookie on frontend domain — MUST match login attributes exactly
  response.cookies.set("token", "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  return response;
}