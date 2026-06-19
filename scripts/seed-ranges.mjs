// Wgrywa zakresy z scripts/ranges-seed.json do tabeli `ranges` w Supabase.
// Wymaga zmiennych środowiskowych: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// (klucz service_role NIGDY nie trafia do frontu — używany tylko lokalnie, do seedowania).
//
// Użycie:  npm run seed

import { createClient } from '@supabase/supabase-js';
import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error('Brak NEXT_PUBLIC_SUPABASE_URL lub SUPABASE_SERVICE_ROLE_KEY w środowisku.');
  console.error('Ustaw je np.: export SUPABASE_SERVICE_ROLE_KEY=... && npm run seed');
  process.exit(1);
}

const supabase = createClient(url, serviceKey);

async function main() {
  const raw = await readFile(path.join(__dirname, 'ranges-seed.json'), 'utf-8');
  const ranges = JSON.parse(raw);

  console.log(`Wgrywam ${ranges.length} zakresów...`);

  for (const r of ranges) {
    const { error } = await supabase.from('ranges').insert({
      name: r.name,
      position: r.position,
      vs_position: r.vs_position,
      category: r.category,
      data: r.data,
      is_official: true,
      created_by: null,
    });
    if (error) {
      console.error('Błąd przy', r.name, ':', error.message);
    } else {
      console.log('  ✓', r.name);
    }
  }

  console.log('Gotowe.');
}

main();
