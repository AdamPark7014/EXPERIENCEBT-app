-- Speed attendee lookup for badge print (estadístico / desk).
CREATE INDEX IF NOT EXISTS "registrations_nombre_idx" ON "registrations" ("nombre");
CREATE INDEX IF NOT EXISTS "registrations_apellidoPaterno_idx" ON "registrations" ("apellidoPaterno");
CREATE INDEX IF NOT EXISTS "registrations_empresa_idx" ON "registrations" ("empresa");
CREATE INDEX IF NOT EXISTS "registrations_institucionEducativa_idx" ON "registrations" ("institucionEducativa");
CREATE INDEX IF NOT EXISTS "registrations_confirmado_nombre_idx" ON "registrations" ("confirmado", "nombre");
