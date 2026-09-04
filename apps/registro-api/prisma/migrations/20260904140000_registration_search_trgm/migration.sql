-- Fast ops search for gafete print: accent-insensitive + fuzzy (trigram).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- unaccent() is STABLE; wrap for expression indexes.
CREATE OR REPLACE FUNCTION public.immutable_unaccent(text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
STRICT
AS $$
  SELECT public.unaccent('public.unaccent', $1)
$$;

CREATE INDEX IF NOT EXISTS registrations_search_name_trgm_idx
  ON registrations
  USING gin (
    (
      public.immutable_unaccent(
        lower(
          trim(
            both
            FROM concat_ws(' ', nombre, "apellidoPaterno", "apellidoMaterno")
          )
        )
      )
    ) gin_trgm_ops
  );

CREATE INDEX IF NOT EXISTS registrations_search_email_trgm_idx
  ON registrations
  USING gin ((public.immutable_unaccent(lower(email))) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS registrations_search_empresa_trgm_idx
  ON registrations
  USING gin ((public.immutable_unaccent(lower(coalesce(empresa, '')))) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS registrations_search_institucion_trgm_idx
  ON registrations
  USING gin (
    (public.immutable_unaccent(lower(coalesce("institucionEducativa", '')))) gin_trgm_ops
  );

CREATE INDEX IF NOT EXISTS registrations_search_telefono_trgm_idx
  ON registrations
  USING gin ((coalesce(telefono, '')) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS registrations_legacy_numeric_id_idx
  ON registrations ("legacyNumericId")
  WHERE "legacyNumericId" IS NOT NULL;
