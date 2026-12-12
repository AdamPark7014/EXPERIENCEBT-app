# Comparativa con boleteras grandes (12-12-2026)

Adam pidió estudiar a fondo cómo lo hacen las boleteras grandes para implementar «más profesional». Se hizo a
partir de lo **público** (sitios, centros de ayuda, fichas de producto): no se descompiló ni se raspó software de
terceros. Fuentes al final.

## Qué hacen y dónde estamos

| Capacidad | Grandes (Ticketmaster, Palco4, Boletia, eticket) | ExperienceBT hoy | Siguiente paso |
|---|---|---|---|
| Mapa interactivo con disponibilidad en vivo | Ticketmaster ISM desde el arranque de la venta; reporta +16 % conversión en carrito y +38 % ticket promedio | Mapa 2D y 3D con estados en vivo, apartado temporal de asientos (`SeatHold`, 10–15 min) | Hecho; ahora con estudio de mapa por IA y botón claro de compra |
| Generar el mapa del recinto | Equipos de mapeo internos (el gobierno «no conoce el mapeo de auditorios», minuta) | **Desde texto o plano con IA**, determinista, con aforo y precio por sección | Afinar con planos reales de Puebla (Teatro del Pueblo, Palenque) |
| Fila virtual en ventas masivas | Ticketmaster: sala de espera 15–30 min antes, turno de 10 min, ritmo de unos cientos a la vez, bloqueo de bots | No hay | **Prioridad para preventa de la feria** (10 mil+/día): sala de espera con turnos firmados y ritmo por evento |
| Boleto anti-captura | SafeTix: código que rota cada pocos minutos ligado a la cuenta | QR firmado (HMAC) por boleto; el correo se revoca tras la primera entrada | QR dinámico en la app/cartera (TOTP sobre la firma) para mesas y terrazas |
| Acceso y aforo | Escaneo, torniquetes, conteo | Entrada/salida por mismo QR, aforo por zona con candado, **sin reingreso por evento** | Tarjetas con foto/QR para terrazas (minuta), modo contingencia sin red en escáner |
| Taquilla y POS | Palco4 BoxOffice + POS + kiosco | Taquilla con turnos, cortes y reimpresión | Kiosco autoservicio |
| Cargos | Cargo por servicio separado | **Cargo por evento**: fijo por boleto y/o %, por canal | Integrar comisiones reales de la pasarela al reporte del empresario |
| Marca del cliente | Micrositios por cliente con equipo de diseño | **Marca desde link o imagen**, subdominios automáticos con vigencia | Dominio propio del cliente con CNAME guiado (ya soportado en rutas) |
| Reportes y marketing | Palco4: reportes personalizables, email, promociones, API, Salesforce/Tableau | Métricas ejecutivas, pronóstico, anomalías, fraude, campañas | Reporte del empresario descargable para la demo del lunes |

## Recomendación para la junta del martes (Gobierno del Estado)

Lo difícil que mencionó la minuta ya existe y se puede demostrar: apartado temporal de asientos, mapeo de
recintos (ahora con IA), reportes y control de acceso con aforo. Lo que falta para «nivel Ticketmaster» en una
venta masiva es la **fila virtual**; conviene presentarla como parte del plan de la feria.

## Fuentes

- [Palco4 en Capterra](https://www.capterra.com/p/200482/Palco4/)
- [Ticketmaster: Interactive Seat Maps](https://business.ticketmaster.com/interactive-seat-maps/)
- [Ticketmaster: SafeTix](https://business.ticketmaster.com/safetix/)
- [Ticketmaster: cómo funciona la fila](https://discover.ticketmaster.com/how-ticketmaster-queue-works/)
- [Boletia vs eticket (TicketFairy)](https://www.ticketfairy.com/compare/ticketing/boletia-vs-eticket-mx)
