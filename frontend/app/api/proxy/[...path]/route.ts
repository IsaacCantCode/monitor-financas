import { NextRequest, NextResponse } from "next/server";

const BACKEND = process.env.BACKEND_URL || "https://monitor-backend-4wl0.onrender.com";

async function proxy(request: NextRequest, path: string[]) {
  const url = `${BACKEND}/api/${path.join("/")}${request.nextUrl.search}`;

  const token = request.cookies.get("token")?.value;

  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers["Cookie"] = `token=${token}`;
  }

  const backendRes = await fetch(url, {
    method: request.method,
    headers,
    body: request.method !== "GET" && request.method !== "HEAD" ? await request.text() : undefined,
    redirect: "manual",
  });

  // For streaming responses (SSE), pass through the body and headers
  const contentType = backendRes.headers.get("Content-Type") || "";
  const isSSE = contentType.includes("text/event-stream");

  const responseHeaders: Record<string, string> = {
    "Content-Type": contentType || "application/json",
  };

  if (isSSE) {
    // Disable buffering for SSE
    responseHeaders["Cache-Control"] = "no-cache, no-transform";
    responseHeaders["X-Accel-Buffering"] = "no";
    responseHeaders["Connection"] = "keep-alive";
  }

  const response = new NextResponse(backendRes.body, {
    status: backendRes.status,
    statusText: backendRes.statusText,
    headers: responseHeaders,
  });

  return response;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxy(request, path);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxy(request, path);
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxy(request, path);
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxy(request, path);
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxy(request, path);
}

export async function OPTIONS(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return proxy(request, path);
}