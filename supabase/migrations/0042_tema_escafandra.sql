-- Diseño de carta "Escafandra" (grafito y bronce, fotos en ojos de buey).
-- Solo amplía la lista de diseños permitidos; no cambia datos. Incluye los anteriores por si alguno no se ejecutó.
alter table public.restaurantes drop constraint if exists restaurantes_tema_check;

alter table public.restaurantes
  add constraint restaurantes_tema_check
  check (tema in (
    'clasico', 'noir', 'esmeralda', 'street', 'retro',
    'bistro', 'veggie', 'forno', 'oriente', 'neon',
    'tropical', 'jugos', 'batidos', 'gala', 'vitrina', 'cinta', 'trattoria', 'kraft', 'madera', 'coctel', 'revista',
    'barista', 'latte', 'origen', 'grano', 'caramelo', 'libreta', 'muro', 'porteno',
    'pintor', 'escafandra'
  ));
