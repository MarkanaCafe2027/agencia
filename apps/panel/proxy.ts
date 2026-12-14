// Puerta del panel (Next 16: proxy.ts reemplaza a middleware.ts y corre en Node).
// 1. Valida el acceso en cada petición (HU-01). /api/salud queda abierta para el chequeo de Docker.
// 2. "/" lleva a la última marca usada (cookie "marca") o a Markana.
// 3. Al entrar a /{marca}/... guarda esa marca en la cookie por 365 días.

import { NextResponse, type NextRequest } from "next/server";
import { correoDe } from "./lib/auth";
import { ErrorApi, respuestaError } from "./lib/errores";
import { COOKIE_MARCA, COOKIE_MARCA_SEGUNDOS, esMarca, MARCA_POR_DEFECTO } from "./lib/marcas";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  try {
    await correoDe(req.headers);
  } catch (e) {
    const err = e instanceof ErrorApi ? e : new ErrorApi(403, "SIN_ACCESO", "No tienes acceso a este panel.");
    if (pathname.startsWith("/api/")) return respuestaError(err.estado, err.codigo, err.message);
    return new NextResponse(`<!doctype html><html lang="es"><title>Sin acceso</title><p>${err.message}</p></html>`, {
      status: err.estado,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  if (pathname.startsWith("/api/")) return NextResponse.next();

  const [primero, segundo] = pathname.split("/").filter(Boolean);
  if (!primero) {
    const guardada = req.cookies.get(COOKIE_MARCA)?.value;
    const marca = esMarca(guardada) ? guardada : MARCA_POR_DEFECTO;
    return NextResponse.redirect(new URL(`/${marca}/inicio`, req.url));
  }
  if (!esMarca(primero)) return NextResponse.next(); // la página responde 404
  if (!segundo) return NextResponse.redirect(new URL(`/${primero}/inicio`, req.url));

  const res = NextResponse.next();
  if (req.cookies.get(COOKIE_MARCA)?.value !== primero) {
    res.cookies.set(COOKIE_MARCA, primero, {
      maxAge: COOKIE_MARCA_SEGUNDOS,
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.AUTH_MODO === "iap",
    });
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/salud).*)"],
};
