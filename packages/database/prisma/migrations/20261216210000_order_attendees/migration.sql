-- Datos por boleto que pide el evento (Ventas → Venta y compra). Aditiva: columna opcional.
ALTER TABLE "Order" ADD COLUMN "attendees" JSONB;
