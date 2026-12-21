import { NextRequest, NextResponse } from 'next/server';
import { parseLocale } from './src/i18n/locales';
import { SESSION_COOKIE_NAME } from './src/auth/session-cookie';

const authPaths = ['/login', '/register', '/verify-email', '/forgot-password', '/reset-password', '/invite', '/onboarding/google'];
const publicPaths = ['/privacy', '/terms', '/uk', '/en', '/images', '/robots.txt', '/sitemap.xml', '/icon.svg', '/apple-icon.png'];

export async function proxy(request: NextRequest) {
  const isMarketingPath = request.nextUrl.pathname === '/' || publicPaths.some((path) => request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(`${path}/`));
  const isAuthPath = authPaths.some((path) => request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(`${path}/`));
  const isPublicPath = isMarketingPath;
  const session = await resolveSession(request);
  
  if (!session && !isAuthPath && !isPublicPath) {
    const login = new URL('/login', request.url); login.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`); return NextResponse.redirect(login);
  }
  if (session && isAuthPath) return NextResponse.redirect(new URL(session.platformRole === 'PLATFORM_ADMIN' ? '/admin' : '/dashboard', request.url));
  if (session?.platformRole === 'PLATFORM_ADMIN' && !request.nextUrl.pathname.startsWith('/admin')) return NextResponse.redirect(new URL('/admin', request.url));
  if (session?.platformRole !== 'PLATFORM_ADMIN' && request.nextUrl.pathname.startsWith('/admin')) return NextResponse.redirect(new URL('/dashboard', request.url));
  if (session?.membershipRole === 'MANAGER' && request.nextUrl.pathname.startsWith('/team')) return NextResponse.redirect(new URL('/dashboard', request.url));
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete('x-sales-aito-locale');
  if (isMarketingPath) requestHeaders.set('x-sales-aito-locale', request.nextUrl.pathname === '/en' || request.nextUrl.pathname.startsWith('/en/') ? 'en' : 'uk');
  if (request.nextUrl.pathname === '/register') {
    const languages = request.nextUrl.searchParams.getAll('lang');
    const language = languages.length === 1 && parseLocale(languages[0]);
    if (language) requestHeaders.set('x-sales-aito-locale', language);
  }
  return NextResponse.next({ request: { headers: requestHeaders } });
}

async function resolveSession(request: NextRequest): Promise<{ platformRole: string; membershipRole: string | null } | null> {
  if (!request.cookies.has(SESSION_COOKIE_NAME)) return null;
  try {
    const response = await fetch(`${process.env.API_INTERNAL_URL ?? 'http://localhost:3001'}/api/auth/session`, { headers: { cookie: request.headers.get('cookie') ?? '' }, cache: 'no-store' });
    return response.ok ? await response.json() as { platformRole: string; membershipRole: string | null } : null;
  } catch { return null; }
}

export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|health).*)'] };
