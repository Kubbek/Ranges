import { NextRequest, NextResponse } from 'next/server';

// Prosty, wspólny kod dostępu do roli prowadzącego.
// Trzymany WYŁĄCZNIE po stronie serwera (bez prefiksu NEXT_PUBLIC_), więc nigdy
// nie trafia do kodu JS wysyłanego do przeglądarki — nie da się go podejrzeć
// przez "Wyświetl źródło" ani devtoolsy.
export async function POST(req: NextRequest) {
  const hostPassword = process.env.HOST_PASSWORD;

  if (!hostPassword) {
    return NextResponse.json(
      { ok: false, error: 'Brak skonfigurowanego HOST_PASSWORD na serwerze.' },
      { status: 500 }
    );
  }

  let body: { password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Nieprawidłowe żądanie.' }, { status: 400 });
  }

  const submitted = (body.password || '').trim();
  if (submitted.length === 0) {
    return NextResponse.json({ ok: false, error: 'Podaj kod.' }, { status: 400 });
  }

  if (submitted !== hostPassword) {
    return NextResponse.json({ ok: false, error: 'Błędny kod.' }, { status: 401 });
  }

  return NextResponse.json({ ok: true });
}
