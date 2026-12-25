-- Precio en efectivo en taquilla por zona. Aditiva: vacío = mismo precio que con tarjeta.
ALTER TABLE "Offer" ADD COLUMN "cashPrice" DECIMAL(12,2);
