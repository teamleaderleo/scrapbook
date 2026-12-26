-- Opt-in installation by the table owner. Provision a separate, unprivileged
-- scrapbook_counter login first. Only that login may call the function.
BEGIN;
CREATE SCHEMA IF NOT EXISTS scrapbook_private;
REVOKE ALL ON SCHEMA scrapbook_private FROM PUBLIC;
CREATE OR REPLACE FUNCTION scrapbook_private.pets(increment_count boolean)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE total bigint;
BEGIN
  IF increment_count THEN
    INSERT INTO public.scraplet_pet_counter AS counter (id, pet_count, updated_at)
    VALUES (true, 1, now())
    ON CONFLICT (id) DO UPDATE SET pet_count = counter.pet_count + 1, updated_at = now()
    RETURNING pet_count INTO total;
  ELSE
    SELECT pet_count INTO total FROM public.scraplet_pet_counter WHERE id;
  END IF;
  RETURN coalesce(total, 0);
END;
$$;
REVOKE ALL ON FUNCTION scrapbook_private.pets(boolean) FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA scrapbook_private TO scrapbook_counter;
GRANT EXECUTE ON FUNCTION scrapbook_private.pets(boolean) TO scrapbook_counter;
COMMIT;
