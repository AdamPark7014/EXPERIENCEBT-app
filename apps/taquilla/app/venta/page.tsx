'use client';

import {
  useState,
  Suspense,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  useTransition,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch, getTaquillaToken, NetworkDownError } from '@/lib/auth';
import { PosSeatMap } from '@/components/PosSeatMap';
import { PosHeader, PosShell } from '@/components/PosShell';
import { ActionGlyph } from '@/components/ActionIcon';
import { useMostrador } from '@/components/Mostrador';
import { RecentSales } from '@/components/OperatorBoard';
import { ShiftFooter } from '@/components/ShiftStatus';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { enqueueSale } from '@/lib/offline-queue';
import { clearPendingSale } from '@/lib/pos/idempotency';
import { findRegisteredSale } from '@/lib/pos/sync-sales';
import {
  createPosHold,
  ensurePosSession,
  fetchReceipt,
  getCashierId,
  posCheckout,
  printReceipt,
  releasePosHolds,
  reserveLocalQuota,
  resolveOrgId,
  saveLastReceipt,
  syncInventoryCache,
  type OfflinePosPayload,
  type PosReceipt,
} from '@/lib/pos';
import styles from './venta.module.scss';
import { apiErrorMessage, isPriceChanged } from '@/lib/api-error';
import { isSessionExpired, serverSessionExpired, subscribeSessionExpired } from '@/lib/session-expired';

type Offer = {
  id: string;
  name?: string;
  zone?: string;
  basePrice: string | number;
  /** Lo que paga cada boleto según la forma de pago, ya con cargos. */
  prices?: { CASH: number; CARD: number };
  remainingQuantity?: number;
  isAvailable?: boolean;
};

type EventOption = {
  id: string;
  title: string;
  startsAt?: string;
  timezone?: string | null;
  venueName?: string;
  offers?: Offer[];
  hasSeatMap?: boolean;
};

type MapData = {
  sections: {
    name?: string;
    zone?: string;
    price?: number;
    seats: { id: string; x: number; y: number; label?: string }[];
  }[];
};

type PaymentMethod = 'CASH' | 'CARD' | 'COMP';
type ToastKind = 'info' | 'ok' | 'warn' | 'err';

/** Precio del boleto con esa forma de pago (la cortesía muestra el normal). */
function priceFor(offer: Offer, method: PaymentMethod): number {
  const price = Number(offer.prices?.[method === 'CASH' ? 'CASH' : 'CARD'] ?? offer.basePrice);
  return Number.isFinite(price) && price >= 0 ? price : 0;
}

function money(n: number) {
  return `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function moneyShort(n: number) {
  return `$${n.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatTtl(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function errMessage(e: unknown, fallback: string) {
  return apiErrorMessage(e, fallback);
}

function PayGlyph({ method }: { method: 'CASH' | 'CARD' }) {
  if (method === 'CASH') return <ActionGlyph mod="corte" size={18} />;
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 5.5h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1M3.5 10h17M7 14.5h3" />
    </svg>
  );
}

function VentaForm() {
  const router = useRouter();
  const { summary, summaryStatus, afterSale } = useMostrador();
  const sessionExpired = useSyncExternalStore(subscribeSessionExpired, isSessionExpired, serverSessionExpired);
  const params = useSearchParams();
  const eventIdParam = params.get('eventId') ?? '';
  const offerFromUrl = params.get('offerId') ?? '';
  const priceFromUrl = Number(params.get('unitPrice')) || 0;
  const compMode = params.get('comp') === '1';

  const [eventId, setEventId] = useState(eventIdParam);
  const [events, setEvents] = useState<EventOption[]>([]);
  /** Cuántos lleva de cada tipo de boleto; con mapa mandan los asientos. */
  const [cart, setCart] = useState<Record<string, number>>({});
  const [method, setMethod] = useState<PaymentMethod>(compMode ? 'COMP' : 'CASH');
  const [loading, setLoading] = useState(false);
  const [holding, setHolding] = useState(false);
  const [offerId, setOfferId] = useState(offerFromUrl);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [eventTitle, setEventTitle] = useState('');
  const [eventMeta, setEventMeta] = useState('');
  const [mapData, setMapData] = useState<MapData | null>(null);
  const [mapEventId, setMapEventId] = useState('');
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  // Oferta de cada asiento (sale de los boletos): el total suma el precio de cada asiento elegido,
  // no el de la zona marcada arriba.
  const [seatOffer, setSeatOffer] = useState<Map<string, string>>(() => new Map());
  const [holdIds, setHoldIds] = useState<string[]>([]);
  const [holdExpiresAt, setHoldExpiresAt] = useState<Date | null>(null);
  const [ttlLeft, setTtlLeft] = useState(0);
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [managerPin, setManagerPin] = useState('');
  const [compReason, setCompReason] = useState('house');
  const [promoCode, setPromoCode] = useState('');
  const [receipt, setReceipt] = useState<PosReceipt | null>(null);
  /** Cambio de la venta que se acaba de cobrar: el campo de efectivo ya se limpió para el siguiente cliente. */
  const [lastChange, setLastChange] = useState(0);
  const [cardWaiting, setCardWaiting] = useState(false);
  const [cardCancellable, setCardCancellable] = useState(false);
  // Voucher de la terminal bancaria física. El cobro CARD no procede sin esto.
  const [cardLast4, setCardLast4] = useState('');
  const [cardAuthCode, setCardAuthCode] = useState('');
  const { online } = useOnlineStatus();
  /** Por qué no pasó el último cobro: se queda junto al botón hasta el siguiente intento (el aviso de arriba se va solo). */
  const [saleError, setSaleError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: ToastKind } | null>(null);
  /** Aviso fijo: el precio cambió a media venta. Se queda hasta que se vende o se cambia de evento. */
  const [priceNotice, setPriceNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [, startTransition] = useTransition();

  const holdRef = useRef<string[]>([]);
  const holdingRef = useRef(false);
  const submittingRef = useRef(false);
  const selectionVersionRef = useRef(0);
  const paymentAttemptRef = useRef(0);
  const clientSaleIdRef = useRef<string | null>(null);
  /** Qué se quiso cobrar con ese folio: si el pedido cambia, el folio ya no sirve. */
  const saleContentRef = useRef('');
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cashInputRef = useRef<HTMLInputElement>(null);
  const cardLast4Ref = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const showToast = useCallback((msg: string, kind: ToastKind = 'info') => {
    setToast({ msg, kind });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4200);
  }, []);

  useEffect(() => {
    if (!getTaquillaToken()) router.replace('/login');
  }, [router]);

  // Cuenta la respuesta del servidor, no solo el wifi: con el módem encendido y sin internet también se vende en efectivo.
  const wasOnline = useRef(true);
  useEffect(() => {
    if (wasOnline.current === online) return;
    wasOnline.current = online;
    if (online) showToast('Conexión restaurada', 'ok');
    else showToast('Sin conexión: cobra solo en efectivo', 'warn');
  }, [online, showToast]);

  useEffect(() => {
    if (eventIdParam) setEventId(eventIdParam);
  }, [eventIdParam]);

  useEffect(() => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setCatalogLoading(true);
    setLoadError(null);

    apiFetch('/taquilla/events')
      .then((r) => (r.ok ? r.json() : []))
      .then((raw: unknown) => {
        if (ac.signal.aborted) return;
        const list = (Array.isArray(raw) ? raw : []) as Array<{
          id: string;
          title: string;
          startsAt?: string;
          timezone?: string | null;
          venue?: { name?: string };
          organization?: { name?: string };
          offers?: Offer[];
          hasSeatMap?: boolean;
        }>;
        const mapped: EventOption[] = list.map((e) => ({
          id: e.id,
          title: e.title,
          startsAt: e.startsAt,
          timezone: e.timezone,
          // La taquilla general vende eventos de varios clientes: se muestra el organizador.
          venueName: [e.venue?.name, e.organization?.name].filter(Boolean).join(' · ') || undefined,
          offers: e.offers,
          hasSeatMap: e.hasSeatMap,
        }));
        setEvents(mapped);

        // Evento único: si no viene eventId y sólo hay un evento en cartelera,
        // se selecciona solo — el cajero abre /venta y ya está vendiendo.
        const activeId = eventId || eventIdParam || (mapped.length === 1 ? mapped[0].id : '');
        if (!activeId) {
          // Elegir evento tiene su propia pantalla; aquí solo se cobra.
          router.replace(compMode ? '/eventos?comp=1' : '/eventos');
          return;
        }
        if (activeId !== eventId) setEventId(activeId);
        const ev = mapped.find((e) => e.id === activeId);
        if (!ev) {
          setLoadError('Evento no encontrado en catálogo');
          setCatalogLoading(false);
          return;
        }
        setEventTitle(ev.title);
        const when = ev.startsAt
          ? new Date(ev.startsAt).toLocaleString('es-MX', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              hour: 'numeric',
              minute: '2-digit',
              timeZone: ev.timezone || 'America/Mexico_City',
            })
          : '';
        setEventMeta([when && when.charAt(0).toUpperCase() + when.slice(1), ev.venueName].filter(Boolean).join(' · '));
        const offerList = (ev.offers || []).filter(
          (o) => o.isAvailable !== false && o.remainingQuantity !== 0,
        );
        setOffers(offerList);
        const fromUrl = offerFromUrl ? offerList.find((o) => o.id === offerFromUrl) : undefined;
        const selected = fromUrl || offerList[0];
        if (selected) {
          setOfferId(selected.id);
          if (fromUrl) setCart({ [selected.id]: 1 });
        }
        setCatalogLoading(false);
      })
      .catch((e: unknown) => {
        if (ac.signal.aborted) return;
        setCatalogLoading(false);
        setLoadError(errMessage(e, 'No se pudieron cargar eventos'));
        showToast(errMessage(e, 'No se pudieron cargar eventos'), 'err');
      });

    return () => ac.abort();
  }, [eventId, eventIdParam, offerFromUrl, compMode, router, showToast]);

  useEffect(() => {
    if (!eventId) {
      setMapData(null);
      setMapEventId('');
      return;
    }
    // La lista ya dice si la función tiene mapa: sin mapa no se pide (adiós al 404 y a la espera).
    if (events.find((e) => e.id === eventId)?.hasSeatMap === false) {
      setMapData(null);
      setMapEventId(eventId);
      void syncInventoryCache(eventId);
      return;
    }
    let cancelled = false;
    // Mapa y boletos juntos: un mapa armado en el estudio del evento vende por zona (sus boletos no
    // llevan asiento, igual que en la página web). Antes la taquilla lo pintaba con todos los
    // asientos apagados y «Mapa sin publicar», y no dejaba vender.
    Promise.all([
      apiFetch(`/inventory/${eventId}/map`).then((r) => (r.ok ? (r.json() as Promise<MapData>) : null)),
      apiFetch(`/inventory/${eventId}/availability`)
        .then((r) =>
          r.ok
            ? (r.json() as Promise<{ tickets?: Array<{ seatId?: string | null; offerId?: string | null }> }>)
            : null,
        )
        .catch(() => null),
    ])
      .then(([data, avail]) => {
        if (cancelled) return;
        const seatTickets = avail?.tickets ? avail.tickets.some((t) => Boolean(t.seatId)) : true;
        const bySeat = new Map<string, string>();
        for (const t of avail?.tickets ?? []) if (t.seatId && t.offerId) bySeat.set(t.seatId, t.offerId);
        setSeatOffer(bySeat);
        setMapData(seatTickets ? data : null);
        setMapEventId(eventId);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setMapData(null);
        setMapEventId(eventId);
        showToast(errMessage(e, 'No se pudo cargar el mapa'), 'warn');
      });
    void syncInventoryCache(eventId);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, events.length, showToast]);

  useEffect(() => {
    holdRef.current = holdIds;
  }, [holdIds]);

  // Al cerrar o recargar la pestaña React no limpia: sin esto el asiento quedaba apartado 5 minutos para nadie.
  useEffect(() => {
    const free = () => {
      // Con un cobro en curso no se suelta: la venta pudo registrarse.
      if (!holdRef.current.length || submittingRef.current) return;
      void releasePosHolds(holdRef.current, { keepalive: true }).catch(() => undefined);
      holdRef.current = [];
      setHoldIds([]);
      setHoldExpiresAt(null);
    };
    window.addEventListener('pagehide', free);
    return () => window.removeEventListener('pagehide', free);
  }, []);

  useEffect(() => {
    return () => {
      if (holdRef.current.length) void releasePosHolds(holdRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!holdExpiresAt) {
      setTtlLeft(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.floor((+holdExpiresAt - Date.now()) / 1000));
      setTtlLeft(left);
      if (left === 0 && holdRef.current.length) {
        holdRef.current = [];
        setHoldIds([]);
        setHoldExpiresAt(null);
        showToast('Se venció el apartado: vuelve a apartar los asientos', 'warn');
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [holdExpiresAt, showToast]);

  const seatMode = Boolean(mapData?.sections?.some((s) => (s.seats?.length ?? 0) > 0));
  // Hasta saber si la función tiene mapa no se pinta ni cantidad ni mapa: antes se armaba como venta
  // por zona y al llegar el mapa se rehacía como venta con asientos (la página brincaba, capataz r34).
  const currentEvent = events.find((e) => e.id === eventId);
  const mapPending = Boolean(eventId) && currentEvent?.hasSeatMap !== false && mapEventId !== eventId;
  const bootLoading = !loadError && ((catalogLoading && events.length === 0) || !eventId || (mapPending && !mapEventId));
  // Con varios tipos (adulto, niño, VIP) se arma una sola compra y todos empiezan en cero; con uno, en 1.
  useEffect(() => {
    // El tipo que se estaba viendo se pausó o se agotó: se pasa al primero que sí se vende.
    if (offers.length && !offers.some((o) => o.id === offerId)) setOfferId(offers[0]!.id);
  }, [offers, offerId]);
  const mixed = !seatMode && offers.length > 1;
  const minQty = mixed ? 0 : 1;
  const qty = cart[offerId] ?? minQty;
  const setQty = useCallback(
    (next: number | ((q: number) => number)) =>
      setCart((prev) => {
        const now = prev[offerId] ?? minQty;
        return { ...prev, [offerId]: Math.max(minQty, typeof next === 'function' ? next(now) : next) };
      }),
    [offerId, minQty],
  );
  const cartLines = useMemo(
    () =>
      mixed
        ? offers.filter((o) => (cart[o.id] ?? 0) > 0).map((o) => ({ offerId: o.id, offer: o as Offer | null, quantity: cart[o.id]! }))
        : [{ offerId, offer: offers.find((o) => o.id === offerId) ?? null, quantity: qty }],
    [mixed, offers, cart, offerId, qty],
  );
  const cartCount = cartLines.reduce((sum, l) => sum + l.quantity, 0);
  const ticketCount = mapPending ? 0 : seatMode ? selectedSeats.length : cartCount;
  const selectedOffer = useMemo(
    () => offers.find((o) => o.id === offerId) ?? null,
    [offers, offerId],
  );
  const remainingForOffer =
    selectedOffer?.remainingQuantity != null && Number.isFinite(selectedOffer.remainingQuantity)
      ? selectedOffer.remainingQuantity
      : null;
  /** El primer tipo que ya no alcanza, con lo que queda. */
  const shortLine = seatMode ? undefined : cartLines.find((l) => l.offer?.remainingQuantity != null && l.quantity > l.offer.remainingQuantity);
  const inventoryShortage = Boolean(shortLine);
  const shortageText = shortLine
    ? `Solo ${shortLine.offer?.remainingQuantity === 1 ? 'queda' : 'quedan'} ${shortLine.offer?.remainingQuantity ?? 0} de «${shortLine.offer?.name || shortLine.offer?.zone || 'General'}»`
    : '';
  // Precio de cada boleto elegido con una forma de pago: lo usan el total, los botones de pago y el cobro.
  const pricesFor = useCallback(
    (m: PaymentMethod): number[] => {
      const zonePrice = selectedOffer ? priceFor(selectedOffer, m) : priceFromUrl;
      if (mapPending) return [];
      if (!seatMode) return cartLines.flatMap((l) => Array.from({ length: l.quantity }, () => (l.offer ? priceFor(l.offer, m) : zonePrice)));
      return selectedSeats.map((id) => {
        const offer = offers.find((o) => o.id === seatOffer.get(id));
        return offer ? priceFor(offer, m) : zonePrice;
      });
    },
    [selectedOffer, priceFromUrl, mapPending, seatMode, cartLines, selectedSeats, offers, seatOffer],
  );
  const totalFor = useCallback(
    (m: PaymentMethod) => Math.round(pricesFor(m).reduce((a, b) => a + b, 0) * 100) / 100,
    [pricesFor],
  );
  const seatPrices = useMemo(() => pricesFor(method), [pricesFor, method]);
  /** Un renglón por zona con sus asientos: el cajero lee en voz alta lo mismo que va a cobrar. */
  const summaryLines = useMemo(() => {
    const zoneName = (o: Offer | null) => o?.name || o?.zone || 'General';
    if (!seatMode) {
      if (mapPending) return [];
      return cartLines.map((l) => ({
        key: l.offerId,
        count: l.quantity,
        name: zoneName(l.offer),
        seats: '',
        price: l.offer ? priceFor(l.offer, method) : priceFromUrl,
      }));
    }
    const labels = new Map(mapData?.sections.flatMap((s) => (s.seats ?? []).map((t) => [t.id, t.label ?? ''] as const)));
    const byZone = new Map<string, { count: number; name: string; labels: string[]; price: number }>();
    selectedSeats.forEach((id, i) => {
      const offer = offers.find((o) => o.id === seatOffer.get(id)) ?? selectedOffer;
      const key = offer?.id ?? '';
      const line = byZone.get(key) ?? { count: 0, name: zoneName(offer), labels: [], price: seatPrices[i] ?? 0 };
      line.count += 1;
      const label = labels.get(id);
      if (label) line.labels.push(label);
      byZone.set(key, line);
    });
    return [...byZone].map(([key, l]) => ({
      key,
      count: l.count,
      name: l.name,
      seats: l.labels.sort((a, b) => a.localeCompare(b, 'es', { numeric: true })).join(', '),
      price: l.price,
    }));
  }, [seatMode, mapPending, cartLines, method, priceFromUrl, selectedOffer, seatPrices, mapData, selectedSeats, offers, seatOffer]);
  /** Con asientos elegidos se marcan sus zonas; sin ellos, la que se está viendo. */
  const isZoneActive = (id: string) =>
    seatMode && selectedSeats.length ? summaryLines.some((l) => l.key === id) : offerId === id;
  const paysDifferent = totalFor('CASH') !== totalFor('CARD');
  const subtotal = totalFor(method);
  const receivedNum = Number(cashReceived);
  const change =
    method === 'CASH' && Number.isFinite(receivedNum) && receivedNum >= subtotal
      ? receivedNum - subtotal
      : 0;
  const cardOk = /^\d{4}$/.test(cardLast4) && /^[A-Za-z0-9-]{4,20}$/.test(cardAuthCode.trim());

  const cashOk =
    method === 'COMP' ||
    method !== 'CASH' ||
    (Number.isFinite(receivedNum) && receivedNum >= subtotal && subtotal >= 0);

  const mapOffers = useMemo(
    () =>
      offers.map((o) => ({
        id: o.id,
        zone: o.zone || '',
        name: o.name,
        basePrice: priceFor(o, method),
      })),
    [offers, method],
  );

  const quickCash = useMemo(() => {
    // Solo montos que sí alcanzan: el exacto primero y luego los billetes con los que la gente suele pagar.
    if (!(subtotal > 0)) return [];
    const up = [50, 100, 200, 500, 1000].map((step) => Math.ceil(subtotal / step) * step);
    return [subtotal, ...[...new Set(up)].filter((n) => n > subtotal).sort((a, b) => a - b).slice(0, 4)];
  }, [subtotal]);

  // El precio se cambia en el panel mientras la caja sigue abierta: se vuelve a leer cada minuto, al regresar
  // a la ventana, al pasar a tarjeta y después de cada venta. No toca lo que el cajero ya eligió.
  const refreshPrices = useCallback(async () => {
    try {
      const res = await apiFetch('/taquilla/events');
      if (!res.ok) return;
      const list = (await res.json()) as Array<{ id: string; offers?: Offer[] }>;
      const fresh = new Map((Array.isArray(list) ? list : []).flatMap((e) => e.offers ?? []).map((o) => [o.id, o]));
      const update = (o: Offer): Offer => ({ ...o, ...fresh.get(o.id) });
      // Un tipo agregado o pausado en el panel entra o sale de la caja sin recargar.
      const current = (Array.isArray(list) ? list : []).find((e) => e.id === eventId)?.offers;
      setOffers((prev) => (current?.length ? current.filter((o) => o.isAvailable !== false && o.remainingQuantity !== 0) : prev.map(update)));
      setEvents((prev) => prev.map((e) => ({ ...e, offers: e.offers?.map(update) })));
    } catch {
      /* sin conexión: se queda el último precio; el API confirma el total al cobrar */
    }
  }, [eventId]);

  useEffect(() => {
    // Con tarjeta el cliente puede estar pagando en la terminal: el total no se mueve en ese momento.
    const refresh = () => {
      if (document.visibilityState === 'visible' && method !== 'CARD' && !submittingRef.current) void refreshPrices();
    };
    const id = setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [method, refreshPrices]);

  const pickMethod = useCallback(
    (next: PaymentMethod) => {
      setMethod(next);
      if (next === 'CARD') void refreshPrices();
    },
    [refreshPrices],
  );

  const clearHolds = useCallback(async () => {
    const ids = holdRef.current;
    holdRef.current = [];
    setHoldIds([]);
    setHoldExpiresAt(null);
    if (ids.length) {
      try {
        await releasePosHolds(ids);
      } catch {
        /* best-effort */
      }
    }
  }, []);

  /**
   * Otra caja o la página se llevó un asiento elegido: se quita solo ese y se dice cuál, con los demás
   * todavía elegidos. Antes seguía marcado y «Cobrar» volvía a fallar con el mismo asiento.
   */
  const dropLostSeats = useCallback(async (): Promise<string | null> => {
    try {
      const res = await apiFetch(`/inventory/${eventId}/availability`, { cache: 'no-store' });
      if (!res.ok) return null;
      const { tickets = [] } = (await res.json()) as { tickets?: Array<{ seatId?: string | null; status?: string }> };
      const free = new Set(tickets.filter((t) => t.status === 'AVAILABLE').map((t) => t.seatId));
      const lost = selectedSeats.filter((id) => !free.has(id));
      if (!lost.length) return null;
      selectionVersionRef.current += 1;
      setSelectedSeats((prev) => prev.filter((id) => !lost.includes(id)));
      const labels = new Map((mapData?.sections ?? []).flatMap((sec) => (sec.seats ?? []).map((st) => [st.id, st.label] as const)));
      const names = lost.map((id) => labels.get(id) ?? id).join(', ');
      return lost.length === 1
        ? `El asiento ${names} ya lo tomó alguien más y se quitó. Elige otro.`
        : `Los asientos ${names} ya los tomó alguien más y se quitaron. Elige otros.`;
    } catch {
      return null;
    }
  }, [eventId, selectedSeats, mapData]);

  const ensureHolds = useCallback(async () => {
    if (holdRef.current.length) return holdRef.current;
    if (!seatMode || !selectedSeats.length) return [];
    if (holdingRef.current) {
      throw new Error('Los asientos ya se están apartando');
    }
    const selectionVersion = selectionVersionRef.current;
    holdingRef.current = true;
    setHolding(true);
    try {
      const orgId = resolveOrgId();
      const { terminalId, sessionId } = await ensurePosSession(orgId, getCashierId());
      const hold = await createPosHold({
        terminalId,
        sessionId,
        eventId,
        offerId,
        seatIds: selectedSeats,
      });
      if (selectionVersion !== selectionVersionRef.current) {
        void releasePosHolds(hold.holdIds);
        throw new Error('Cambiaste los asientos mientras se apartaban: vuelve a apartarlos');
      }
      setHoldIds(hold.holdIds);
      holdRef.current = hold.holdIds;
      setHoldExpiresAt(new Date(hold.expiresAt));
      showToast(hold.holdIds.length === 1 ? 'Asiento apartado' : `${hold.holdIds.length} asientos apartados`, 'ok');
      return hold.holdIds;
    } catch (e: unknown) {
      const lost = await dropLostSeats();
      showToast(lost ?? errMessage(e, 'No se pudieron apartar los asientos'), 'err');
      throw e;
    } finally {
      holdingRef.current = false;
      setHolding(false);
    }
  }, [seatMode, selectedSeats, eventId, offerId, dropLostSeats, showToast]);

  const resetAfterSale = useCallback(() => {
    // El siguiente cliente empieza de cero: heredar la cantidad del anterior cobraba boletos de más.
    setCart({});
    setCashReceived('');
    setSelectedSeats([]);
    setHoldIds([]);
    setHoldExpiresAt(null);
    holdRef.current = [];
    clientSaleIdRef.current = null;
    setManagerPin('');
    setCardLast4('');
    setCardAuthCode('');
    setPriceNotice(null);
    setSaleError(null);
    void refreshPrices();
    afterSale();
  }, [refreshPrices, afterSale]);

  const sell = useCallback(async (requestedMethod?: PaymentMethod) => {
    if (submittingRef.current || loading) return;
    const activeMethod = requestedMethod ?? method;
    const due = totalFor(activeMethod);

    if (!eventId) {
      showToast('Selecciona un evento / función', 'warn');
      return;
    }
    if (!offerId) {
      showToast('Selecciona una zona', 'warn');
      return;
    }
    if (seatMode && selectedSeats.length === 0) {
      showToast('Selecciona asientos', 'warn');
      return;
    }
    if (!seatMode && cartCount < 1) {
      showToast('Elige cuántos boletos', 'warn');
      return;
    }
    if (inventoryShortage) {
      showToast(shortageText, 'warn');
      return;
    }
    if (
      activeMethod === 'CASH' &&
      !(Number.isFinite(receivedNum) && receivedNum >= due)
    ) {
      showToast('Monto recibido insuficiente', 'warn');
      cashInputRef.current?.focus();
      return;
    }
    if (activeMethod === 'COMP' && !managerPin) {
      showToast('PIN de gerente requerido para cortesía', 'warn');
      return;
    }
    if (!online && activeMethod !== 'CASH') {
      showToast(activeMethod === 'CARD' ? 'Sin conexión no se puede cobrar con tarjeta' : 'Sin conexión no se pueden dar cortesías', 'err');
      return;
    }
    if (activeMethod === 'CARD' && !cardOk) {
      // La terminal física ya cobró (o va a cobrar); sin el voucher no hay
      // manera de conciliar. Se captura ANTES de registrar la venta.
      showToast('Cobra en la terminal y escribe los últimos 4 dígitos y la autorización', 'warn');
      cardLast4Ref.current?.focus();
      return;
    }

    submittingRef.current = true;
    setSaleError(null);
    setLoading(true);
    setReceipt(null);
    const paymentAttempt = ++paymentAttemptRef.current;

    const what = seatMode
      ? { offerId, seatIds: selectedSeats }
      : cartLines.length > 1
        ? { offerId: cartLines[0]!.offerId, items: cartLines.map(({ offerId: id, quantity }) => ({ offerId: id, quantity })) }
        : { offerId: cartLines[0]!.offerId, quantity: cartLines[0]!.quantity };

    const content = JSON.stringify([eventId, what, activeMethod, promoCode]);
    const previousSaleId = saleContentRef.current === content ? null : clientSaleIdRef.current;
    const clientSaleId = (previousSaleId ? null : clientSaleIdRef.current) ?? crypto.randomUUID();

    try {
      const orgId = resolveOrgId();
      const { terminalId, sessionId } = await ensurePosSession(orgId, getCashierId());
      if (previousSaleId) {
        // El cobro anterior se quedó sin respuesta y el pedido ya es otro: primero se aclara si aquel sí entró.
        const earlier = await findRegisteredSale(terminalId, previousSaleId);
        if (earlier) {
          clientSaleIdRef.current = null;
          clearPendingSale();
          const rec = await fetchReceipt(earlier.orderId, terminalId);
          setReceipt(rec);
          saveLastReceipt(rec);
          setSaleError(`La venta anterior sí quedó registrada (${rec.receiptNumber}, ${money(Number(rec.total))}). No la cobres otra vez; imprímela con Reimprimir.`);
          afterSale();
          return;
        }
      }
      clientSaleIdRef.current = clientSaleId;
      saleContentRef.current = content;
      let holds = holdRef.current;
      if (seatMode && !holds.length) {
        try {
          holds = await ensureHolds();
        } catch {
          return;
        }
      }

      if (paymentAttempt !== paymentAttemptRef.current) {
        clientSaleIdRef.current = null;
        return;
      }

      const result = await posCheckout({
        terminalId,
        sessionId,
        eventId,
        ...what,
        holdIds: holds.length ? holds : undefined,
        paymentMethod: activeMethod,
        cashierId: getCashierId(),
        buyerName: buyerName.trim() || undefined,
        buyerEmail: buyerEmail.trim() || undefined,
        buyerPhone: buyerPhone.trim() || undefined,
        isComp: activeMethod === 'COMP',
        compReason,
        managerPin: activeMethod === 'COMP' ? managerPin : undefined,
        discountCode: promoCode || undefined,
        // Con código promocional el total lo calcula el API; la pantalla no lo conoce.
        expectedTotal: activeMethod === 'COMP' || promoCode ? undefined : due,
        cardLast4: activeMethod === 'CARD' ? cardLast4 : undefined,
        cardAuthCode: activeMethod === 'CARD' ? cardAuthCode.trim() : undefined,
        clientSaleId,
      });

      if (result.status !== 'COMPLETED' && activeMethod === 'CARD') {
        showToast(`Pago pendiente (${result.status}). No repitas con otra venta.`, 'warn');
        return;
      }

      holdRef.current = [];
      setHoldIds([]);
      setHoldExpiresAt(null);
      const rec = await fetchReceipt(result.orderId, terminalId);
      setReceipt(rec);
      setLastChange(activeMethod === 'CASH' ? Math.max(0, Math.round((receivedNum - Number(rec.total)) * 100) / 100) : 0);
      saveLastReceipt(rec);
      const print = await printReceipt(rec);
      resetAfterSale();
      // El total lo pone el API: si no coincide con lo que se cobró en pantalla, el cajero debe saberlo ya.
      const expected = activeMethod === 'COMP' ? 0 : due;
      const charged = Number(rec.total);
      if (Number.isFinite(charged) && Math.abs(charged - expected) >= 0.01) {
        showToast(
          `Venta ${rec.receiptNumber}: el sistema registró ${money(charged)} y en pantalla decía ${money(expected)}. Revisa el cobro con tu gerente.${print.ok ? '' : ' Sin imprimir: usa Reimprimir.'}`,
          'warn',
        );
      } else if (print.ok) {
        showToast(`${activeMethod === 'COMP' ? 'Cortesía entregada' : 'Venta lista'} · ${rec.receiptNumber}`, 'ok');
      } else {
        // La venta SÍ se cobró; sólo falló el papel. Que se note la diferencia.
        showToast(
          `La venta ${rec.receiptNumber} sí se cobró, pero no se imprimió. ${print.error ?? 'Revisa la impresora.'} Luego usa Reimprimir.`,
          'warn',
        );
      }
    } catch (e: unknown) {
      if (isPriceChanged(e)) {
        // No se vendió nada. Con tarjeta el cargo ya pudo pasar en la terminal por el total anterior.
        setPriceNotice(
          activeMethod === 'CARD'
            ? `El precio cambió y la venta no se registró. Si ya cobraste ${money(due)} en la terminal, cancela ese cargo y cobra el total nuevo.`
            : 'El precio cambió y la venta no se registró. Dile al cliente el total nuevo y vuelve a cobrar.',
        );
        setCardLast4('');
        setCardAuthCode('');
        await refreshPrices();
      } else if (activeMethod === 'COMP' && (e instanceof NetworkDownError || !navigator.onLine)) {
        const why = 'Las cortesías necesitan conexión: el PIN del gerente se revisa en el sistema.';
        setSaleError(why);
        showToast(why, 'warn');
      } else if (activeMethod === 'CASH' && clientSaleIdRef.current === clientSaleId && (e instanceof NetworkDownError || !navigator.onLine)) {
        // El folio va con la venta guardada: si el cobro sí llegó, el sistema no la registra dos veces.
        const eventTitle = events.find((ev) => ev.id === eventId)?.title;
        const qtyNeeded = seatMode ? selectedSeats.length : cartCount;
        if (!reserveLocalQuota(eventId, qtyNeeded || 1)) {
          showToast('Sin conexión ya no quedan boletos para esta zona en esta caja', 'err');
          return;
        }
        try {
          const orgId = resolveOrgId();
          const { terminalId, sessionId } = await ensurePosSession(orgId, getCashierId());
          const payload: OfflinePosPayload = {
            type: 'pos',
            terminalId,
            sessionId,
            clientSaleId,
            label: `${qtyNeeded || 1} ${(qtyNeeded || 1) === 1 ? 'boleto' : 'boletos'}${eventTitle ? ` · ${eventTitle}` : ''}`,
            total: due,
            checkoutData: {
              eventId,
              ...what,
              paymentMethod: 'CASH',
              cashierId: getCashierId(),
              buyerName: buyerName.trim() || undefined,
              buyerEmail: buyerEmail.trim() || undefined,
              buyerPhone: buyerPhone.trim() || undefined,
              clientSaleId,
              discountCode: promoCode || undefined,
            },
          };
          await enqueueSale(payload);
          clearPendingSale();
          const change = Math.max(0, Math.round((receivedNum - due) * 100) / 100);
          resetAfterSale();
          showToast(`Venta guardada${change > 0 ? `. Cambio: ${money(change)}` : ''}. Los boletos se imprimen al volver la conexión.`, 'warn');
        } catch (offlineErr: unknown) {
          showToast(errMessage(offlineErr, 'No se pudo guardar la venta'), 'err');
        }
      } else {
        const why =
          activeMethod === 'CARD'
            ? 'No se confirmó la tarjeta. Reintenta: se conservará el mismo folio para evitar doble cobro.'
            : errMessage(e, 'No se pudo registrar la venta');
        setSaleError(why);
        showToast(why, 'err');
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
      setCardWaiting(false);
      setCardCancellable(false);
    }
  }, [
    loading,
    events,
    eventId,
    offerId,
    seatMode,
    selectedSeats,
    cartLines,
    cartCount,
    inventoryShortage,
    shortageText,
    method,
    receivedNum,
    totalFor,
    refreshPrices,
    managerPin,
    cardOk,
    cardLast4,
    cardAuthCode,
    online,
    buyerName,
    buyerEmail,
    buyerPhone,
    compReason,
    promoCode,
    ensureHolds,
    resetAfterSale,
    afterSale,
    showToast,
  ]);

  // Mientras se registra el cobro no se cambia de evento ni de pantalla: la venta quedaría sin confirmar a la vista.
  useEffect(() => {
    const root = document.documentElement;
    if (loading) root.dataset.cobrando = 'true';
    else delete root.dataset.cobrando;
    return () => {
      delete root.dataset.cobrando;
    };
  }, [loading]);

  const cancelCard = useCallback(() => {
    if (!cardCancellable) return;
    paymentAttemptRef.current += 1;
    clientSaleIdRef.current = null;
    setCardCancellable(false);
    setCardWaiting(false);
    showToast('Lectura de tarjeta cancelada', 'warn');
  }, [cardCancellable, showToast]);

  const reserveSelection = useCallback(() => {
    void ensureHolds().catch(() => {
      /* ensureHolds reports the actionable error */
    });
  }, [ensureHolds]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // Con la sesión vencida no se cobra ni se aparta nada desde el teclado: manda el aviso.
      if (isSessionExpired()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (cardWaiting && cardCancellable) {
          cancelCard();
          return;
        }
        void clearHolds();
        return;
      }
      if (submittingRef.current || loading) return;
      const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
      if (inField && e.key !== 'F8' && e.key !== 'F9' && e.key !== 'F5' && e.key !== 'F6') return;

      if (e.key === 'F8') {
        e.preventDefault();
        setMethod('CASH');
        void sell('CASH');
      } else if (e.key === 'F9') {
        e.preventDefault();
        pickMethod('CARD');
        // Con terminal manual no se vende a ciegas: primero el voucher.
        setTimeout(() => cardLast4Ref.current?.focus(), 0);
      } else if (e.key === 'F5') {
        e.preventDefault();
        setMethod('COMP');
      } else if (e.key === 'F6') {
        e.preventDefault();
        if (seatMode && selectedSeats.length) reserveSelection();
      } else if (e.key === 'Enter' && !inField && !(e.target as Element | null)?.closest?.('button, a, summary')) {
        // Enter sobre un botón enfocado (un asiento, una zona) hace lo de ese botón; nunca cobra de paso.
        e.preventDefault();
        void sell();
      } else if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // El número es la cantidad de boletos; nunca más de los que quedan.
        if (!seatMode) {
          e.preventDefault();
          setQty(remainingForOffer != null ? Math.max(1, Math.min(remainingForOffer, Number(e.key))) : Number(e.key));
        }
      } else if (e.key === '+' || e.key === '=') {
        if (!seatMode) {
          e.preventDefault();
          setQty((q) =>
            remainingForOffer != null ? Math.min(remainingForOffer, q + 1) : q + 1,
          );
        }
      } else if (e.key === '-' || e.key === '_') {
        if (!seatMode) {
          e.preventDefault();
          setQty((q) => q - 1);
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    cardWaiting,
    cardCancellable,
    cancelCard,
    clearHolds,
    sell,
    loading,
    seatMode,
    selectedSeats.length,
    remainingForOffer,
    setQty,
    reserveSelection,
    pickMethod,
  ]);

  const toggleSeat = useCallback(
    (id: string) => {
      selectionVersionRef.current += 1;
      startTransition(() => {
        setSelectedSeats((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
      });
      void clearHolds();
    },
    [clearHolds],
  );

  const selectOffer = useCallback(
    (o: Offer) => {
      selectionVersionRef.current += 1;
      setOfferId(o.id);
      // Tocar un tipo es querer uno; la cantidad se ajusta abajo.
      if (mixed) setCart((prev) => (prev[o.id] ? prev : { ...prev, [o.id]: 1 }));
      void clearHolds();
    },
    [clearHolds, mixed],
  );

  const canCharge =
    Boolean(eventId && offerId && ticketCount >= 1) &&
    !mapPending &&
    !loading &&
    !holding &&
    !inventoryShortage &&
    (online || method !== 'CARD') &&
    (method !== 'CASH' || cashOk) &&
    (method !== 'CARD' || cardOk) &&
    (method !== 'COMP' || Boolean(managerPin));

  const onSubmitGuard = (e: FormEvent) => {
    e.preventDefault();
    void sell();
  };

  return (
    <PosShell
      title={eventTitle || 'Cobrar'}
      description={eventMeta || undefined}
      backHref={compMode ? '/eventos?comp=1' : '/'}
      wide
      bareHeader
    >
      {toast && (
        <p
          className={`${styles.toast} ${styles[`toast_${toast.kind}`]}`}
          role="status"
          aria-live="polite"
        >
          {toast.msg}
        </p>
      )}

      {loadError && (
        <div className={styles.loadError} role="alert">
          {loadError}
        </div>
      )}


      {cardWaiting && (
        <div className={styles.cardWait} role="alertdialog" aria-live="assertive" aria-label="Esperando tarjeta">
          <div className={styles.cardWaitInner}>
            <span className={styles.cardPulse} aria-hidden />
            <strong>Terminal de tarjeta</strong>
            <p>
              {cardCancellable
                ? 'Acerca, inserta o desliza la tarjeta…'
                : 'Pago enviado. No cierres ni repitas el cobro.'}
            </p>
            {cardCancellable ? (
              <button type="button" className={styles.cardCancel} onClick={cancelCard}>
                Cancelar<span className={styles.keyHint}> (Esc)</span>
              </button>
            ) : (
              <span className={styles.paymentCommitted} role="status">
                Confirmando pago…
              </span>
            )}
          </div>
        </div>
      )}

      {/* Hasta tener el catálogo se muestra un solo bloque: todo llega armado de una vez y nada brinca (capataz r38). */}
      {bootLoading ? (
        <div className={styles.pageSkeleton} role="status" aria-label="Cargando la venta" />
      ) : (
      <>
      <form className={styles.grid3} data-seats={seatMode ? 'true' : undefined} onSubmit={onSubmitGuard} aria-busy={loading || holding} inert={sessionExpired}>
        <div className={styles.pick}>
          <PosHeader
            title={eventTitle || 'Cobrar'}
            description={eventMeta || undefined}
            backHref={compMode ? '/eventos?comp=1' : '/'}
          />
        <section className={styles.col} aria-label="Evento y zona">
          <h2>
            {mixed ? 'Tipo de boleto' : 'Zona'}
          </h2>
          <div className={styles.offerGrid} role="listbox" aria-label="Zonas">
            {offers.map((o) => (
              <button
                key={o.id}
                type="button"
                role="option"
                aria-selected={isZoneActive(o.id)}
                className={isZoneActive(o.id) ? styles.offerActive : styles.offerBtn}
                onClick={() => selectOffer(o)}
              >
                <strong>
                  {o.name || o.zone || 'General'}
                  {mixed && cart[o.id] ? <em className={styles.offerCount}>{cart[o.id]}</em> : null}
                </strong>
                <b className={styles.offerPrice}>
                  {priceFor(o, 'CASH') === priceFor(o, 'CARD') ? (
                    moneyShort(priceFor(o, 'CARD'))
                  ) : (
                    <>
                      {moneyShort(priceFor(o, 'CARD'))}
                      <small>{moneyShort(priceFor(o, 'CASH'))} en efectivo</small>
                    </>
                  )}
                </b>
                {o.remainingQuantity != null ? (
                  <span>
                    {o.remainingQuantity.toLocaleString('es-MX')}{' '}
                    {o.remainingQuantity === 1 ? 'disponible' : 'disponibles'}
                  </span>
                ) : null}
              </button>
            ))}
            {catalogLoading && offers.length === 0
              ? // Lugar reservado mientras llegan las zonas: lo de abajo no brinca (CLS).
                [0, 1].map((i) => <span key={i} className={styles.offerSkeleton} aria-hidden="true" />)
              : null}
            {!catalogLoading && eventId && offers.length === 0 && (
              <p className={styles.focusHint}>Este evento ya no tiene boletos a la venta.</p>
            )}
          </div>
        </section>

        <section className={styles.col} aria-label="Mapa o cantidad">
          <h2>
            {mapPending
              ? 'Asientos o cantidad'
              : seatMode
                ? 'Asientos'
                : mixed
                  ? `Cuántos de ${selectedOffer?.name || selectedOffer?.zone || 'General'}`
                  : 'Boletos'}
          </h2>
          {mapPending ? (
            <div className={styles.mapSkeleton} role="status" aria-label="Cargando el mapa" />
          ) : seatMode ? (
            <PosSeatMap
              eventId={eventId}
              mapData={mapData}
              selected={selectedSeats}
              onToggle={toggleSeat}
              offers={mapOffers}
              focusZone={selectedOffer?.zone || undefined}
            />
          ) : (
            <>
              <div className={styles.qtyRow} role="group" aria-label="Cantidad">
                <button type="button" aria-label="Menos" disabled={qty <= minQty} onClick={() => setQty(qty - 1)}>
                  −
                </button>
                {(qty <= 6 ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, qty]).map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={qty === n}
                    aria-label={`${n} ${n === 1 ? 'boleto' : 'boletos'}`}
                    disabled={remainingForOffer != null && n > remainingForOffer}
                    onClick={(e) => {
                      setQty(n);
                      // Suelta el botón: el Enter que sigue cobra.
                      e.currentTarget.blur();
                    }}
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Más"
                  disabled={remainingForOffer != null && qty >= remainingForOffer}
                  onClick={() =>
                    setQty((q) => (remainingForOffer != null ? Math.min(remainingForOffer, q + 1) : q + 1))
                  }
                >
                  +
                </button>
              </div>
              {inventoryShortage && (
                <p className={styles.invWarn} role="status">
                  {shortageText}: reduce la cantidad.
                </p>
              )}
            </>
          )}
          {/* Tras apartar, el aviso queda aquí, junto al mapa, en vez del botón: antes el botón
              seguía diciendo «Reservar selección» y el aviso verde quedaba arriba, fuera de vista. */}
          {seatMode && holdIds.length > 0 && holdExpiresAt && ttlLeft > 0 ? (
            <div className={styles.holdBanner} role="status">
              <span>
                {holdIds.length === 1 ? 'Asiento apartado' : `${holdIds.length} asientos apartados`} · vence en{' '}
                {formatTtl(ttlLeft)}
              </span>
              <button type="button" onClick={() => void clearHolds()}>
                Liberar<span className={styles.keyHint}> (Esc)</span>
              </button>
            </div>
          ) : seatMode && selectedSeats.length > 0 ? (
            <button
              type="button"
              className={styles.holdBtn}
              disabled={holding || loading}
              onClick={reserveSelection}
            >
              {holding ? (
                'Apartando…'
              ) : (
                <>
                  Apartar {selectedSeats.length === 1 ? 'asiento' : `${selectedSeats.length} asientos`}
                  <span className={styles.keyHint}> · F6</span>
                </>
              )}
            </button>
          ) : null}
        </section>

        <div className={styles.recent}>
          <RecentSales summary={summary} summaryStatus={summaryStatus} />
        </div>
        </div>

        <section className={styles.colTender} aria-label="Cobro">
          <h2>{method === 'COMP' ? 'Cortesía' : 'Cobro'}</h2>
          <div className={styles.summaryLines}>
            {summaryLines.length === 0 ? (
              <div>
                <span className={styles.focusHint}>{seatMode ? 'Toca los asientos en el mapa' : 'Toca el tipo de boleto que quieren'}</span>
              </div>
            ) : (
              summaryLines.map((l) => (
                <div key={l.key}>
                  <span>
                    {l.count} × {l.name}
                    {l.seats ? <small>{l.seats}</small> : null}
                    {l.count > 1 || summaryLines.length > 1 ? <small>{money(l.price)} cada uno</small> : null}
                  </span>
                  {mixed && summaryLines.length > 1 ? (
                    <button
                      type="button"
                      className={styles.lineRemove}
                      aria-label={`Quitar ${l.name}`}
                      onClick={() => setCart((prev) => ({ ...prev, [l.key]: 0 }))}
                    >
                      Quitar
                    </button>
                  ) : null}
                  <strong>{money(l.price * l.count)}</strong>
                </div>
              ))
            )}
            <div className={styles.total}>
              <span>Total</span>
              <strong>{method === 'COMP' ? money(0) : money(subtotal)}</strong>
            </div>
          </div>
          <div className={styles.methods} role="group" aria-label="Método de pago">
            {(
              [
                { id: 'CASH' as const, label: 'Efectivo', hot: 'F8' },
                { id: 'CARD' as const, label: 'Tarjeta', hot: 'F9' },
                { id: 'COMP' as const, label: 'Cortesía', hot: 'F5' },
              ]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={loading || (!online && m.id !== 'CASH')}
                aria-pressed={method === m.id}
                className={method === m.id ? styles.methodActive : styles.method}
                onClick={() => pickMethod(m.id)}
              >
                {m.id === 'COMP' || paysDifferent ? null : <PayGlyph method={m.id} />}
                {m.label}
                {paysDifferent && m.id !== 'COMP' ? (
                  <span className={styles.methodPrice}>{moneyShort(totalFor(m.id))}</span>
                ) : null}{' '}
                <kbd>{m.hot}</kbd>
              </button>
            ))}
          </div>

          {priceNotice ? (
            <p className={styles.priceNotice} role="alert">
              {priceNotice}
            </p>
          ) : null}

          {method === 'CASH' && (
            <div className={styles.tender}>
              <label>
                <small>Te dieron</small>
                <input
                  ref={cashInputRef}
                  aria-label="Monto recibido en pesos mexicanos"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                />
              </label>
            </div>
          )}

          {method === 'CASH' && subtotal > 0 && (
            <div className={styles.quickCash} role="group" aria-label="Montos rápidos">
              {quickCash.map((n) => (
                <button key={n} type="button" aria-pressed={receivedNum === n && cashReceived !== ''} onClick={(e) => {
                    setCashReceived(String(n));
                    // Suelta el botón: el Enter que sigue cobra (antes volvía a elegir el mismo monto).
                    e.currentTarget.blur();
                  }}>
                  {n === subtotal ? 'Exacto' : moneyShort(n)}
                </button>
              ))}
            </div>
          )}

          {method === 'CASH' && (
            <div className={styles.changeBox} data-on={change > 0 || undefined}>
              <span>Cambio</span>
              <strong>{money(change)}</strong>
            </div>
          )}

          {method === 'CARD' && (
            <div className={`${styles.tender} ${styles.voucher}`}>
              <p className={styles.focusHint}>
                {subtotal > 0
                  ? `Cobra ${money(subtotal)} en la terminal y copia estos datos del comprobante.`
                  : 'Al cobrar en la terminal, copia aquí los datos del comprobante.'}
              </p>
              <label>
                <small>Últimos 4 dígitos</small>
                <input
                  ref={cardLast4Ref}
                  aria-label="Últimos cuatro dígitos de la tarjeta"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  placeholder="0000"
                  value={cardLast4}
                  onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                />
              </label>
              <label>
                <small>Autorización</small>
                <input
                  aria-label="Número de autorización del voucher"
                  autoComplete="off"
                  maxLength={20}
                  placeholder="Ej. 123456"
                  value={cardAuthCode}
                  onChange={(e) => setCardAuthCode(e.target.value)}
                />
              </label>
            </div>
          )}

          {method === 'COMP' && (
            <div className={styles.buyerFields}>
              <select aria-label="Motivo de la cortesía" value={compReason} onChange={(e) => setCompReason(e.target.value)}>
                <option value="house">Cortesía</option>
                <option value="press">Prensa</option>
                <option value="artist">Artista</option>
              </select>
              <label className="ebt-field">
                <span>PIN de gerente</span>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={managerPin}
                  onChange={(e) => setManagerPin(e.target.value)}
                />
              </label>
            </div>
          )}

          <details className={styles.optional}>
            <summary>
              Comprador y descuento <span>opcional</span>
            </summary>
            <div className={styles.buyerFields}>
              <label className="ebt-field">
                <span>Nombre del comprador</span>
                <input
                  value={buyerName}
                  autoComplete="name"
                  onChange={(e) => setBuyerName(e.target.value)}
                />
              </label>
              <label className="ebt-field">
                <span>Correo para enviar boletos</span>
                <input
                  type="email"
                  inputMode="email"
                  value={buyerEmail}
                  autoComplete="email"
                  onChange={(e) => setBuyerEmail(e.target.value)}
                />
              </label>
              <label className="ebt-field">
                <span>Código de descuento</span>
                <input
                  autoCapitalize="characters"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                />
              </label>
            </div>
          </details>

          <button
            type="submit"
            className={styles.cobrar}
            disabled={!canCharge}
            aria-busy={loading}
          >
            {loading ? (
              <>
                <span className={styles.spinner} aria-hidden />
                Procesando…
              </>
            ) : (
              <>
                {method === 'COMP' ? 'Entregar cortesía' : `Cobrar${ticketCount ? ` ${moneyShort(subtotal)}` : ''}`}
                <small>Enter</small>
              </>
            )}
          </button>
          {saleError && !loading ? (
            <p className={styles.saleError} role="alert">
              {saleError}
            </p>
          ) : null}
          {!canCharge && !loading && (
            <p className={styles.chargeHint} role="status">
              {!eventId
                ? 'Selecciona una función'
                : mapPending
                  ? 'Cargando la función…'
                : !offerId
                  ? 'Selecciona una zona'
                  : ticketCount < 1
                    ? seatMode
                      ? 'Selecciona al menos un asiento'
                      : 'Agrega al menos un boleto'
                    : inventoryShortage
                      ? shortageText
                      : method === 'CASH' && !cashOk
                        ? cashReceived ? 'Lo recibido no alcanza para el total' : 'Escribe cuánto te dieron o toca un monto'
                        : method === 'COMP' && !managerPin
                          ? 'Escribe el PIN de gerente'
                          : method === 'CARD' && !cardOk
                            ? 'Escribe los últimos 4 dígitos y la autorización del comprobante'
                            : !online && method === 'CARD'
                              ? 'Tarjeta no disponible sin conexión'
                            : holding
                              ? 'Apartando asientos…'
                              : 'Cobro temporalmente no disponible'}
            </p>
          )}

          {receipt && (
            <div className={styles.receipt} role="status">
              <p>
                <strong>{lastChange > 0 ? `Dale ${money(lastChange)} de cambio` : receipt.paymentMethod === 'COMP' ? 'Cortesía entregada' : 'Venta lista'}</strong>
                <span>
                  {money(receipt.total)} · {receipt.quantity}{' '}
                  {receipt.quantity === 1 ? 'boleto' : 'boletos'}
                </span>
              </p>
              <button type="button" onClick={() => void printReceipt(receipt, { reprint: true })}>
                Reimprimir
              </button>
            </div>
          )}

          <ShiftFooter summary={summary} summaryStatus={summaryStatus} />
        </section>
      </form>

      <div className={styles.mobileSticky} data-pay-bar aria-hidden={false} inert={sessionExpired}>
        <div>
          <span>
            {ticketCount} {ticketCount === 1 ? 'boleto' : 'boletos'}
            {!online ? ' · Sin conexión' : ''}
            {holdExpiresAt && ttlLeft > 0 ? ` · apartado ${formatTtl(ttlLeft)}` : ''}
          </span>
          <strong>{method === 'COMP' ? money(0) : money(subtotal)}</strong>
        </div>
        <button
          type="button"
          disabled={!canCharge}
          aria-busy={loading}
          onClick={() => void sell()}
        >
          {loading ? '…' : 'Cobrar'}
        </button>
      </div>
      </>
      )}
    </PosShell>
  );
}

/** Otro evento es otra venta: se empieza de cero, sin cantidad, asientos ni efectivo del anterior. */
function VentaPorEvento() {
  const params = useSearchParams();
  return <VentaForm key={`${params.get('eventId') ?? ''}-${params.get('comp') ?? ''}`} />;
}

export default function VentaPage() {
  return (
    <Suspense fallback={null}>
      <VentaPorEvento />
    </Suspense>
  );
}
