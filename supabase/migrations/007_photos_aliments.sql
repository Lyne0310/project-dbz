-- 007 : photos des aliments
-- • custom_foods.image_data : photo prise par l'utilisatrice (JPEG réduit, en base64)
-- • food_logs.image_url     : photo de l'emballage pour les produits de marque (Open Food Facts)
alter table public.custom_foods
  add column if not exists image_data text
  check (image_data is null or (image_data like 'data:image/jpeg;base64,%' and char_length(image_data) <= 200000));

alter table public.food_logs
  add column if not exists image_url text
  check (image_url is null or (image_url ~ '^https://' and char_length(image_url) <= 500));
