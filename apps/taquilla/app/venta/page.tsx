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
import { apiFetch, getTaquillaToken } from '@/lib/auth';
import { PosSeatMap } from '@/components/PosSeatMap';
import { PosShell } from '@/components/PosShell';
import { enqueueSale } from '@/lib/offline-queue';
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
  return `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`;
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

function VentaForm() {
  const router = useRouter();
  const sessionExpired = useSyncExternalStore(subscribeSessionExpired, isSessionExpired, serverSessionExpired);
  const params = useSearchParams();
  const eventIdParam = params.get('eventId') ?? '';
  const offerFromUrl = params.get('offerId') ?? '';
  const priceFromUrl = Number(params.get('unitPrice')) || 0;
  const compMode = params.get('comp') === '1';

  const [eventId, setEventId] = useState(eventIdParam);
  const [events, setEvents] = useState<EventOption[]>([]);
  const [qty, setQty] = useState(1);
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
  const [cardWaiting, setCardWaiting] = useState(false);
  const [cardCancellable, setCardCancellable] = useState(false);
  // Voucher de la terminal bancaria física. El cobro CARD no procede sin esto.
  const [cardLast4, setCardLast4] = useState('');
  const [cardAuthCode, setCardAuthCode] = useState('');
  const [online, setOnline] = useState(true);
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

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => {
      setOnline(true);
      showToast('Conexión restaurada', 'ok');
    };
    const off = () => {
      setOnline(false);
      showToast('Sin conexión — ventas irán a cola offline', 'warn');
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [showToast]);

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
          venue?: { name?: string };
          organization?: { name?: string };
          offers?: Offer[];
          hasSeatMap?: boolean;
        }>;
        const mapped: EventOption[] = list.map((e) => ({
          id: e.id,
          title: e.title,
          startsAt: e.startsAt,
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
          setCatalogLoading(false);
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
              weekday: 'short',
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })
          : '';
        setEventMeta([ev.venueName, when].filter(Boolean).join(' · '));
        const offerList = (ev.offers || []).filter(
          (o) => o.isAvailable !== false && o.remainingQuantity !== 0,
        );
        setOffers(offerList);
        const fromUrl = offerFromUrl ? offerList.find((o) => o.id === offerFromUrl) : undefined;
        const selected = fromUrl || offerList[0];
        if (selected) {
          setOfferId(selected.id);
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
  }, [eventId, eventIdParam, offerFromUrl, showToast]);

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
        showToast('Reserva expirada — vuelve a apartar', 'warn');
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
  const bootLoading = catalogLoading && events.length === 0 && !loadError;
  const ticketCount = mapPending ? 0 : seatMode ? selectedSeats.length : qty;
  const selectedOffer = useMemo(
    () => offers.find((o) => o.id === offerId) ?? null,
    [offers, offerId],
  );
  const remainingForOffer =
    selectedOffer?.remainingQuantity != null && Number.isFinite(selectedOffer.remainingQuantity)
      ? selectedOffer.remainingQuantity
      : null;
  const inventoryShortage =
    !seatMode && remainingForOffer != null && ticketCount > remainingForOffer;
  // Precio de cada boleto elegido con una forma de pago: lo usan el total, los botones de pago y el cobro.
  const pricesFor = useCallback(
    (m: PaymentMethod): number[] => {
      const zonePrice = selectedOffer ? priceFor(selectedOffer, m) : priceFromUrl;
      if (mapPending) return [];
      if (!seatMode) return Array.from({ length: qty }, () => zonePrice);
      return selectedSeats.map((id) => {
        const offer = offers.find((o) => o.id === seatOffer.get(id));
        return offer ? priceFor(offer, m) : zonePrice;
      });
    },
    [selectedOffer, priceFromUrl, mapPending, seatMode, qty, selectedSeats, offers, seatOffer],
  );
  const totalFor = useCallback(
    (m: PaymentMethod) => Math.round(pricesFor(m).reduce((a, b) => a + b, 0) * 100) / 100,
    [pricesFor],
  );
  const seatPrices = useMemo(() => pricesFor(method), [pricesFor, method]);
  const unitPrice = selectedOffer ? priceFor(selectedOffer, method) : priceFromUrl;
  const paysDifferent = totalFor('CASH') !== totalFor('CARD');
  const mixedPrices = seatPrices.length > 1 && seatPrices.some((p) => p !== seatPrices[0]);
  const shownUnitPrice = seatPrices.length && !mixedPrices ? seatPrices[0] : unitPrice;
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
    const base = [subtotal, Math.ceil(subtotal / 50) * 50, Math.ceil(subtotal / 100) * 100, 200, 500, 1000];
    const uniq = [...new Set(base.filter((n) => n > 0 && Number.isFinite(n)))].sort((a, b) => a - b);
    return uniq.slice(0, 5);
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
      setOffers((prev) => prev.map(update));
      setEvents((prev) => prev.map((e) => ({ ...e, offers: e.offers?.map(update) })));
    } catch {
      /* sin conexión: se queda el último precio; el API confirma el total al cobrar */
    }
  }, []);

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

  const ensureHolds = useCallback(async () => {
    if (holdRef.current.length) return holdRef.current;
    if (!seatMode || !selectedSeats.length) return [];
    if (holdingRef.current) {
      throw new Error('La selección ya se está reservando');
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
        throw new Error('La selección cambió durante el hold; vuelve a reservar');
      }
      setHoldIds(hold.holdIds);
      holdRef.current = hold.holdIds;
      setHoldExpiresAt(new Date(hold.expiresAt));
      showToast(`Reserva · ${hold.holdIds.length} asiento(s)`, 'ok');
      return hold.holdIds;
    } catch (e: unknown) {
      showToast(errMessage(e, 'No se pudo crear hold'), 'err');
      throw e;
    } finally {
      holdingRef.current = false;
      setHolding(false);
    }
  }, [seatMode, selectedSeats, eventId, offerId, showToast]);

  const resetAfterSale = useCallback(() => {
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
    void refreshPrices();
  }, [refreshPrices]);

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
    if (!seatMode && qty < 1) {
      showToast('Cantidad inválida', 'warn');
      return;
    }
    if (inventoryShortage) {
      showToast(
        `Inventario insuficiente · quedan ${remainingForOffer ?? 0} en zona`,
        'warn',
      );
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
    if (!online && activeMethod === 'CARD') {
      showToast('Tarjeta no disponible offline', 'err');
      return;
    }
    if (activeMethod === 'CARD' && !cardOk) {
      // La terminal física ya cobró (o va a cobrar); sin el voucher no hay
      // manera de conciliar. Se captura ANTES de registrar la venta.
      showToast('Cobra en la terminal y captura últimos 4 + autorización', 'warn');
      cardLast4Ref.current?.focus();
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    setReceipt(null);
    const paymentAttempt = ++paymentAttemptRef.current;

    const clientSaleId = clientSaleIdRef.current ?? crypto.randomUUID();
    clientSaleIdRef.current = clientSaleId;

    try {
      const orgId = resolveOrgId();
      const { terminalId, sessionId } = await ensurePosSession(orgId, getCashierId());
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
        offerId,
        quantity: seatMode ? undefined : qty,
        seatIds: seatMode ? selectedSeats : undefined,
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
        showToast(`Venta OK · ${rec.receiptNumber}`, 'ok');
      } else {
        // La venta SÍ se cobró; sólo falló el papel. Que se note la diferencia.
        showToast(
          `Venta OK · ${rec.receiptNumber} — SIN IMPRIMIR (${print.error ?? 'impresora'}). Usa Reimprimir.`,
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
      } else if (!navigator.onLine && activeMethod !== 'CARD') {
        const qtyNeeded = seatMode ? selectedSeats.length : qty;
        if (!reserveLocalQuota(eventId, qtyNeeded || 1)) {
          showToast('Sin cupo offline local — sincroniza inventario', 'err');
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
            checkoutData: {
              eventId,
              offerId,
              quantity: seatMode ? undefined : qty,
              seatIds: seatMode ? selectedSeats : undefined,
              paymentMethod: activeMethod === 'COMP' ? 'CASH' : activeMethod,
              cashierId: getCashierId(),
              buyerName: buyerName.trim() || undefined,
              buyerEmail: buyerEmail.trim() || undefined,
              buyerPhone: buyerPhone.trim() || undefined,
              clientSaleId,
              isComp: activeMethod === 'COMP',
              compReason: activeMethod === 'COMP' ? compReason : undefined,
            },
          };
          await enqueueSale(payload);
          resetAfterSale();
          showToast('Venta en cola offline', 'warn');
          router.push('/');
        } catch (offlineErr: unknown) {
          showToast(errMessage(offlineErr, 'No se pudo encolar la venta'), 'err');
        }
      } else {
        showToast(
          activeMethod === 'CARD'
            ? 'No se confirmó la tarjeta. Reintenta: se conservará el mismo folio para evitar doble cobro.'
            : errMessage(e, 'No se pudo registrar la venta'),
          'err',
        );
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
      setCardWaiting(false);
      setCardCancellable(false);
    }
  }, [
    loading,
    eventId,
    offerId,
    seatMode,
    selectedSeats,
    qty,
    inventoryShortage,
    remainingForOffer,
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
    router,
    showToast,
  ]);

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
      } else if (e.key === 'Enter' && !inField) {
        e.preventDefault();
        void sell();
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
          setQty((q) => Math.max(1, q - 1));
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

  const selectEvent = useCallback(
    (id: string) => {
      selectionVersionRef.current += 1;
      setEventId(id);
      setSelectedSeats([]);
      setOfferId('');
      setReceipt(null);
      setPriceNotice(null);
      void clearHolds();
      const url = new URLSearchParams({ eventId: id });
      router.replace(`/venta?${url.toString()}`);
    },
    [clearHolds, router],
  );

  const selectOffer = useCallback(
    (o: Offer) => {
      selectionVersionRef.current += 1;
      setOfferId(o.id);
      void clearHolds();
    },
    [clearHolds],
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

  const ventaStep: 'evento' | 'cantidad' | 'cobrar' =
    !eventId || !offerId ? 'evento' : ticketCount < 1 ? 'cantidad' : 'cobrar';

  const stepIndex = ventaStep === 'evento' ? 0 : ventaStep === 'cantidad' ? 1 : 2;

  const onSubmitGuard = (e: FormEvent) => {
    e.preventDefault();
    void sell();
  };

  return (
    <PosShell
      title={eventTitle || 'Cobrar'}
      eyebrow={`Venta · ${seatMode ? 'Asientos' : 'Por zona'}${online ? '' : ' · Sin conexión'}`}
      online={online}
      backHref="/eventos"
      wide
      steps={
        <nav className={styles.flowSteps} aria-label="Pasos de cobro">
          <ol>
            {[
              { id: 'evento', label: 'Evento / zona' },
              { id: 'cantidad', label: seatMode ? 'Asientos' : 'Cantidad' },
              { id: 'cobrar', label: 'Cobrar' },
            ].map((step, i) => (
              <li
                key={step.id}
                className={
                  i < stepIndex ? styles.flowDone : i === stepIndex ? styles.flowCurrent : styles.flowTodo
                }
                aria-current={i === stepIndex ? 'step' : undefined}
              >
                <span className={styles.flowIndex} aria-hidden="true">
                  {i < stepIndex ? '✓' : i + 1}
                </span>
                <span>{step.label}</span>
              </li>
            ))}
          </ol>
        </nav>
      }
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

      {!online && (
        <div className={styles.offlineBanner} role="status">
          Modo offline — efectivo/cola local. Tarjeta deshabilitada.
        </div>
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
                ? 'Acerque, inserte o deslice la tarjeta…'
                : 'Pago enviado. No cierres ni repitas el cobro.'}
            </p>
            {cardCancellable ? (
              <button type="button" className={styles.cardCancel} onClick={cancelCard}>
                Cancelar Esc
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
        <section className={styles.col} aria-label="Evento y zona">
          <h2>
            <span className={styles.stepNum} aria-hidden="true">
              1
            </span>
            Evento / función
          </h2>
          {!eventId ? (
            <div className={styles.eventPick}>
              {catalogLoading ? (
                // Mismo alto que la tarjeta del evento que casi siempre llega: lo de abajo no brinca.
                <div className={styles.eventChipSkeleton} role="status" aria-label="Cargando funciones" />
              ) : events.length === 0 ? (
                <div className={styles.emptyBlock}>
                  <p className={styles.focusHint}>Sin eventos disponibles para cobrar.</p>
                  <a href="/eventos" className={styles.emptyCta}>
                    Ir a eventos
                  </a>
                </div>
              ) : (
                <ul className={styles.eventList}>
                  {events.slice(0, 12).map((ev) => (
                    <li key={ev.id}>
                      <button type="button" className={styles.offerBtn} onClick={() => selectEvent(ev.id)}>
                        <strong>{ev.title}</strong>
                        <span>
                          {[
                            ev.venueName,
                            ev.startsAt
                              ? new Date(ev.startsAt).toLocaleString('es-MX', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className={styles.eventChip}>
              <div>
                <strong>{eventTitle || 'Evento'}</strong>
                {eventMeta ? <span>{eventMeta}</span> : null}
              </div>
              <button
                type="button"
                className={styles.changeEvent}
                onClick={() => {
                  selectionVersionRef.current += 1;
                  setEventId('');
                  setOffers([]);
                  setMapData(null);
                  setSelectedSeats([]);
                  setOfferId('');
                  void clearHolds();
                  router.replace('/venta');
                }}
              >
                Cambiar
              </button>
            </div>
          )}

          <h2>Zona</h2>
          <div className={styles.offerGrid} role="listbox" aria-label="Zonas">
            {offers.map((o) => (
              <button
                key={o.id}
                type="button"
                role="option"
                aria-selected={offerId === o.id}
                className={offerId === o.id ? styles.offerActive : styles.offerBtn}
                onClick={() => selectOffer(o)}
              >
                <strong>{o.name || o.zone || 'General'}</strong>
                <span>
                  {priceFor(o, 'CASH') === priceFor(o, 'CARD')
                    ? `${moneyShort(priceFor(o, 'CARD'))} MXN`
                    : `Tarjeta ${moneyShort(priceFor(o, 'CARD'))} · Efectivo ${moneyShort(priceFor(o, 'CASH'))}`}
                  {o.remainingQuantity != null
                    ? ` · ${o.remainingQuantity} disp.`
                    : ''}
                </span>
              </button>
            ))}
            {catalogLoading && offers.length === 0
              ? // Lugar reservado mientras llegan las zonas: lo de abajo no brinca (CLS).
                [0, 1].map((i) => <span key={i} className={styles.offerSkeleton} aria-hidden="true" />)
              : null}
            {!catalogLoading && eventId && offers.length === 0 && (
              <p className={styles.focusHint}>Sin zonas disponibles</p>
            )}
          </div>

          <div className={styles.buyerFields}>
            <label className="ebt-field">
              <span>Nombre del comprador</span>
              <input
                placeholder="Opcional"
                value={buyerName}
                autoComplete="name"
                onChange={(e) => setBuyerName(e.target.value)}
              />
            </label>
            <label className="ebt-field">
              <span>Correo para enviar boletos</span>
              <input
                placeholder="Opcional"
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
                placeholder="Opcional"
                autoCapitalize="characters"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
              />
            </label>
          </div>
        </section>

        <section className={styles.col} aria-label="Mapa o cantidad">
          <h2>
            <span className={styles.stepNum} aria-hidden="true">
              2
            </span>
            {mapPending ? 'Asientos o cantidad' : seatMode ? 'Asientos' : 'Cantidad'}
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
          ) : eventId ? (
            <>
              <div className={styles.qtyRow} aria-label="Cantidad">
                <button
                  type="button"
                  aria-label="Menos"
                  onClick={() => setQty(Math.max(1, qty - 1))}
                >
                  −
                </button>
                <div className={styles.qtyDisplay}>
                  <strong>{qty}</strong>
                  <span>{qty === 1 ? 'boleto' : 'boletos'}</span>
                </div>
                <button
                  type="button"
                  aria-label="Más"
                  disabled={remainingForOffer != null && qty >= remainingForOffer}
                  onClick={() =>
                    setQty((q) =>
                      remainingForOffer != null ? Math.min(remainingForOffer, q + 1) : q + 1,
                    )
                  }
                >
                  +
                </button>
              </div>
              {remainingForOffer != null && inventoryShortage && (
                <p className={styles.invWarn} role="status">
                  Solo quedan {remainingForOffer} en esta zona: reduce la cantidad.
                </p>
              )}
            </>
          ) : (
            <p className={styles.focusHint}>Elige primero el evento y la zona.</p>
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
                'Reservando…'
              ) : (
                <>
                  Reservar selección ({selectedSeats.length})
                  <span className={styles.keyHint}> · F6</span>
                </>
              )}
            </button>
          ) : null}
        </section>

        <section className={`${styles.colTender} ${styles.stickyTender}`} aria-label="Cobro">
          <h2>
            <span className={styles.stepNum} aria-hidden="true">
              3
            </span>
            Cobrar
          </h2>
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
                disabled={loading || (!online && m.id === 'CARD')}
                className={method === m.id ? styles.methodActive : styles.method}
                onClick={() => pickMethod(m.id)}
              >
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
                <small>Recibido (MXN)</small>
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
              <div className={styles.changeBox}>
                <span>Cambio</span>
                <strong>{money(change)}</strong>
              </div>
            </div>
          )}

          {method === 'CASH' && subtotal > 0 && (
            <div className={styles.quickCash} role="group" aria-label="Montos rápidos">
              {quickCash.map((n) => (
                <button key={n} type="button" onClick={() => setCashReceived(String(n))}>
                  {moneyShort(n)}
                </button>
              ))}
            </div>
          )}

          {method === 'CARD' && (
            <div className={styles.tender}>
              <p className={styles.focusHint}>
                Cobra {money(subtotal)} en la terminal bancaria y captura el voucher:
              </p>
              <label>
                <small>Últimos 4 de la tarjeta</small>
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
                <small>No. de autorización</small>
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

          <div className={styles.summaryLines}>
            <div>
              <span>Boletos</span>
              <strong>× {ticketCount}</strong>
            </div>
            <div>
              <span>P. unitario</span>
              <strong>{mixedPrices ? 'Varía por asiento' : money(shownUnitPrice)}</strong>
            </div>
            <div className={styles.total}>
              <span>TOTAL</span>
              <strong>{method === 'COMP' ? money(0) : money(subtotal)}</strong>
            </div>
          </div>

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
                Cobrar
                <small>Enter</small>
              </>
            )}
          </button>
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
                      ? `Solo hay ${remainingForOffer ?? 0} disponibles`
                      : method === 'CASH' && !cashOk
                        ? 'Captura un monto recibido suficiente'
                        : method === 'COMP' && !managerPin
                          ? 'Captura el PIN de gerente'
                          : method === 'CARD' && !cardOk
                            ? 'Captura últimos 4 y autorización del voucher'
                            : !online && method === 'CARD'
                              ? 'Tarjeta no disponible sin conexión'
                            : holding
                              ? 'Reservando inventario…'
                              : 'Cobro temporalmente no disponible'}
            </p>
          )}

          {receipt && (
            <div className={styles.receipt} role="status">
              <strong>✓ {receipt.receiptNumber}</strong>
              <p>
                {money(receipt.total)} · {receipt.quantity} {receipt.quantity === 1 ? 'boleto' : 'boletos'}
              </p>
              <button type="button" onClick={() => void printReceipt(receipt, { reprint: true })}>
                Reimprimir
              </button>
            </div>
          )}
        </section>
      </form>

      <div className={styles.mobileSticky} aria-hidden={false} inert={sessionExpired}>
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

export default function VentaPage() {
  return (
    <Suspense fallback={<PosShell title="Cobrar" eyebrow="Venta" backHref="/eventos" wide><p>Cargando…</p></PosShell>}>
      <VentaForm />
    </Suspense>
  );
}
