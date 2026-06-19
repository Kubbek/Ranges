# Poker Range Trainer — wersja online (Next.js + Supabase)

Aplikacja do grupowej nauki zasięgów pokerowych na żywo: prowadzący startuje rundę,
uczestnicy zaznaczają zakres na telefonach, wyniki i zbiorcza "siatka błędów"
pojawiają się natychmiast (Supabase Realtime — bez odpytywania w pętli).

## 1. Załóż projekt Supabase

1. Wejdź na [supabase.com](https://supabase.com) → **New project** (darmowy plan wystarczy).
2. Poczekaj aż projekt się utworzy (ok. 2 minuty).
3. W panelu: **Project Settings → API** — skopiuj `Project URL`, `anon public` key i `service_role` key.

## 2. Uruchom migrację bazy danych

1. W panelu Supabase wejdź w **SQL Editor**.
2. Wklej całą zawartość pliku `supabase/migrations/0001_init.sql` i kliknij **Run**.
   - Tworzy to tabele: `ranges`, `sessions`, `players`, `rounds`, `answers`, widok `player_stats`,
     polityki RLS oraz włącza Realtime dla `rounds`, `answers`, `players`.
3. W **Authentication → Providers** upewnij się, że **Anonymous Sign-ins** jest włączone
   (potrzebne, żeby prowadzący mógł startować sesję bez zakładania konta).

## 3. Skonfiguruj projekt lokalnie

```bash
cp .env.local.example .env.local
# uzupełnij NEXT_PUBLIC_SUPABASE_URL i NEXT_PUBLIC_SUPABASE_ANON_KEY

npm install
```

## 4. Wgraj zakresy do bazy (jednorazowo)

Plik `scripts/ranges-seed.json` zawiera już wszystkie 42 zaimportowane zakresy
(5× RFI + 37× vs/cold 4-bet/squeeze/multiway), wyciągnięte z oryginalnych wykresów PNG.

```bash
export SUPABASE_SERVICE_ROLE_KEY=twoj-service-role-key
npm run seed
```

Chcesz dodać własne zakresy? Dopisz obiekty do `scripts/ranges-seed.json`
(format: `{ name, position, vs_position, category, data }`, gdzie `data` to
`{ "AA": [{ "action": "bet", "pct": 100 }], ... }`) i uruchom `npm run seed` ponownie.

## 5. Odpal lokalnie

```bash
npm run dev
```

Otwórz `http://localhost:3000`.

## 6. Wdróż na Vercel

1. Wrzuć repo na GitHub.
2. Na [vercel.com](https://vercel.com) → **Import Project** → wskaż repo.
3. W ustawieniach projektu na Vercelu dodaj zmienne środowiskowe:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   (klucza `service_role` **nie** dodawaj na Vercel — używany tylko lokalnie do seedowania).
4. Deploy. Gotowe — masz publiczny adres dostępny z telefonów.

## Jak to działa

- **Prowadzący** (`/host/[code]`): wybiera zakres z menu pozycji, klika "Start rundy".
  To wstawia wiersz do tabeli `rounds`. Widzi licznik odpowiedzi na żywo (Realtime
  subskrypcja na `answers`). Po kliknięciu "Sprawdź" liczy % zgodności każdego
  gracza, zapisuje wynik do jego wiersza w `answers`, generuje ranking i zbiorczą
  siatkę błędów (które ręce grupa myli najczęściej).
- **Uczestnik** (`/play/[code]`): wpisuje imię (zapisywane jako wiersz w `players`,
  z `device_id` trzymanym w localStorage przeglądarki — żeby wracając do tej samej
  sesji nie trzeba było wpisywać imienia ponownie). Subskrybuje zmiany w `rounds`
  przez Realtime — gdy prowadzący startuje rundę, dostaje pustą siatkę natychmiast.
  Po wysłaniu odpowiedzi czeka na "Sprawdź" od prowadzącego, po czym automatycznie
  widzi swój wynik i siatkę pokolorowaną na zielono/czerwono.

## Struktura projektu

```
supabase/migrations/0001_init.sql   — schemat bazy + RLS + Realtime
scripts/seed-ranges.mjs             — wgrywa zakresy z JSON do bazy
scripts/ranges-seed.json            — 42 gotowe zakresy (z importu PNG)
src/lib/grid.ts                     — logika siatki 13x13 + porównywanie zakresów
src/lib/supabaseClient.ts           — klient Supabase (przeglądarka)
src/lib/types.ts                    — typy TypeScript
src/components/RangeGrid.tsx        — reużywalny komponent siatki
src/app/page.tsx                    — ekran startowy (prowadzę / dołączam)
src/app/create/page.tsx             — tworzenie sesji (host)
src/app/host/[code]/page.tsx        — panel prowadzącego
src/app/play/[code]/page.tsx        — widok uczestnika
```

## Czego brakuje / co warto dodać dalej

- Panel admina do dodawania/edycji własnych zakresów z poziomu UI (na razie przez `ranges-seed.json` + skrypt).
- Historia wyników gracza w czasie — widok `player_stats` już istnieje w bazie, brakuje tylko ekranu, który go pokaże.
- Pełne logowanie hosta (email/hasło zamiast anonimowego), jeśli chcesz, żeby host wracał do swoich starych sesji.
- Limit czasu na rundę (timer) — obecnie host ręcznie klika "Sprawdź".
