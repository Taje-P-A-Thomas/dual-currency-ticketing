'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { PageHead, Card, Kpi, Chart, Empty } from '@pillar/core/ui';
import { api } from '@pillar/core/fmt';
import { n0, when } from './util';

/** @typedef {'ok' | 'duplicate' | 'void' | 'unknown' | 'wrong_event' | 'undone'} ScanResult */
/**
 * What POST /api/checkin sends back for one scan.
 * @typedef {{ result: ScanResult, message: string, code: string,
 *   ticket: { id: number, tier: string | null, revealed: string | null, holder: string,
 *     buyer: string } | null, inside: number, valid: number }} CheckResult
 */
/**
 * An event's gate figures, as GET /api/events/[id]/scans sends them.
 * @typedef {{ scans: { id: number, code: string, result: ScanResult, at: string, tier: string | null,
 *   holder: string | null }[], byTier: { id: number, name: string, valid: number, inside: number }[],
 *   hourly: { h: string, n: number }[], totals: { ok: number, problems: number } }} ScanStats
 */
/** The browser's built-in QR reader (Chrome on Android); TypeScript has no types for it yet. */
/**
 * @typedef {{ detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> }} QrReader
 * @typedef {{ BarcodeDetector: new (opts: { formats: string[] }) => QrReader }} QrWindow
 */

/** @type {Record<ScanResult, string>} */
const LABEL = {
  ok: 'Admit',
  duplicate: 'Already in',
  void: 'Refunded ticket',
  unknown: 'Not found',
  wrong_event: 'Wrong event',
  undone: 'Check-in undone',
};
/** @type {Record<ScanResult, string>} */
const TONE = {
  ok: 'ok',
  duplicate: 'warn',
  void: 'bad',
  unknown: 'bad',
  wrong_event: 'bad',
  undone: '',
};

/**
 * @param {{ events: import('@/lib/types').EventRow[], initialEvent: number | null }} props
 */
export default function CheckIn({ events, initialEvent }) {
  const live = events.filter((e) => e.status !== 'draft');
  const [eid, setEid] = useState(
    initialEvent && live.some((e) => e.id === initialEvent)
      ? initialEvent
      : (live.find((e) => e.status === 'on_sale') || live[0])?.id || null,
  );
  const [code, setCode] = useState('');
  const [last, setLast] = useState(/** @type {CheckResult | null} */ (null));
  const [err, setErr] = useState('');
  const [s, setS] = useState(/** @type {ScanStats | null} */ (null));
  const [busy, setBusy] = useState(false);
  const [cam, setCam] = useState(false);
  const [camErr, setCamErr] = useState('');
  const [canCam, setCanCam] = useState(false);
  const input = useRef(/** @type {HTMLInputElement | null} */ (null));
  const video = useRef(/** @type {HTMLVideoElement | null} */ (null));
  const stream = useRef(/** @type {MediaStream | null} */ (null));
  const lastScan = useRef({ v: '', t: 0 });
  const load = useCallback(async () => {
    if (!eid) return;
    try {
      setS(await api(`/api/events/${eid}/scans`));
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  }, [eid]);
  useEffect(() => {
    setLast(null);
    load();
    input.current?.focus();
  }, [eid, load]);
  useEffect(() => {
    setCanCam(
      typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices,
    );
  }, []);

  const check = useCallback(
    async (/** @type {unknown} */ raw) => {
      const v = String(raw || '').trim();
      if (!v || !eid) return;
      setBusy(true);
      setErr('');
      try {
        /** @type {CheckResult} */
        const r = await api('/api/checkin', { body: { event_id: eid, code: v } });
        setLast(r);
        setCode('');
        load();
        try {
          navigator.vibrate?.(r.result === 'ok' ? 60 : [60, 60, 60]);
        } catch {}
      } catch (x) {
        setErr(/** @type {Error} */ (x).message);
      }
      setBusy(false);
      input.current?.focus();
    },
    [eid, load],
  );

  useEffect(() => {
    if (!cam) return undefined;
    let stop = false;
    (async () => {
      try {
        const det = new /** @type {QrWindow} */ (/** @type {unknown} */ (window)).BarcodeDetector({
          formats: ['qr_code'],
        });
        stream.current = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        // The video element is on the page whenever the camera is on.
        const el = /** @type {HTMLVideoElement} */ (video.current);
        el.srcObject = stream.current;
        await el.play();
        const tick = async () => {
          if (stop) return;
          try {
            const f = await det.detect(/** @type {HTMLVideoElement} */ (video.current));
            const v = f[0]?.rawValue;
            const now = Date.now();
            if (v && !(v === lastScan.current.v && now - lastScan.current.t < 3000)) {
              lastScan.current = { v, t: now };
              await check(v);
            }
          } catch {}
          setTimeout(tick, 250);
        };
        tick();
      } catch (x) {
        setCamErr(
          /** @type {Error} */ (x).name === 'NotAllowedError'
            ? 'Camera access was blocked. Allow it in the browser, or type codes instead.'
            : 'The camera could not start on this device. Type codes instead.',
        );
        setCam(false);
      }
    })();
    return () => {
      stop = true;
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, [cam, check]);

  const undo = async () => {
    if (!last?.ticket) return;
    setErr('');
    try {
      await api(`/api/tickets/${last.ticket.id}`, {
        method: 'PATCH',
        body: { undo_checkin: true },
      });
      setLast({ ...last, result: 'undone', message: 'The ticket can be scanned again.' });
      load();
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  };

  if (!live.length)
    return (
      <>
        <PageHead title="Gate check-in" />
        <Empty title="No events to check in">
          Put an event on sale first. <Link href="/">Go to events</Link>
        </Empty>
      </>
    );
  const ev = events.find((e) => e.id === eid);
  const inside = last?.inside ?? s?.byTier.reduce((a, t) => a + t.inside, 0) ?? 0;
  const valid = last?.valid ?? s?.byTier.reduce((a, t) => a + t.valid, 0) ?? 0;
  return (
    <>
      <PageHead
        title="Gate check-in"
        sub="Scan a pass's QR code or type the code printed under it. Each ticket gets in once."
      >
        <select
          value={eid || ''}
          onChange={(e) => setEid(+e.target.value)}
          style={{ width: 'auto' }}
          aria-label="Event"
        >
          {live.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </PageHead>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="stack" style={{ gap: 12 }}>
          <Card title="Scan or type a code">
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                check(code);
              }}
            >
              <input
                ref={input}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="TK-XXXX-XXXXX"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="mono code-in"
                aria-label="Ticket code"
              />
              <button className="btn p" disabled={busy || !code.trim()}>
                Check
              </button>
            </form>
            <div className="row" style={{ marginTop: 10 }}>
              {canCam ? (
                <button
                  className="btn sm ghost"
                  type="button"
                  onClick={() => {
                    setCamErr('');
                    setCam(!cam);
                  }}
                >
                  {cam ? 'Stop camera' : 'Use camera'}
                </button>
              ) : (
                <span className="note">
                  Camera scanning needs a browser with a built-in QR reader (Chrome on Android
                  works). A USB or Bluetooth scanner types into the box above.
                </span>
              )}
            </div>
            {cam && <video ref={video} className="cam" muted playsInline />}
            {camErr && (
              <div className="err" style={{ marginTop: 8 }}>
                {camErr}
              </div>
            )}
            {err && (
              <div className="err" style={{ marginTop: 8 }}>
                {err}
              </div>
            )}
          </Card>
          {last && (
            <div className={`verdict ${TONE[last.result]}`} role="status" aria-live="assertive">
              <div className="v-big">{LABEL[last.result]}</div>
              <div>{last.message}</div>
              {last.ticket && (
                <div className="v-who">
                  <b>{last.ticket.holder}</b> · {last.ticket.tier}
                  {last.ticket.revealed ? ` → ${last.ticket.revealed}` : ''}
                </div>
              )}
              <div className="mono note">{last.code}</div>
              {last.result === 'ok' && (
                <button className="btn sm ghost" onClick={undo} style={{ marginTop: 8 }}>
                  Undo this check-in
                </button>
              )}
            </div>
          )}
        </div>
        <div className="stack" style={{ gap: 12 }}>
          <div className="grid g2">
            <Kpi label="Inside" value={n0(inside)} note={`of ${n0(valid)} valid tickets`} />
            <Kpi
              label="Problem scans"
              value={n0(s?.totals.problems || 0)}
              tone={s?.totals.problems ? 'warn' : ''}
              note="Repeats, refunds and unknown codes"
            />
          </div>
          {s && (
            <Card title="By tier">
              {s.byTier.map((t) => (
                <div key={t.id} className="tier-prog">
                  <div className="row">
                    <span>{t.name}</span>
                    <span className="sp" />
                    <span className="note">
                      {n0(t.inside)} / {n0(t.valid)}
                    </span>
                  </div>
                  <div className="bar">
                    <i
                      style={{
                        width: `${t.valid ? (t.inside / t.valid) * 100 : 0}%`,
                        background: ev?.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </Card>
          )}
          {s && s.hourly.length > 0 && (
            <Card title="Arrivals by hour">
              <Chart
                kind="bar"
                labels={s.hourly.map((h) => h.h)}
                values={s.hourly.map((h) => h.n)}
                color={ev?.color}
                h={180}
                yFmt={(v) => n0(v)}
              />
            </Card>
          )}
          <Card title="Recent scans">
            {s?.scans.length ? (
              <div className="tbl-wrap">
                <table>
                  <tbody>
                    {s.scans.map((x) => (
                      <tr key={x.id}>
                        <td className="note">{when(x.at, { year: undefined })}</td>
                        <td>
                          <span className={`tag ${TONE[x.result]}`}>{LABEL[x.result]}</span>
                        </td>
                        <td>
                          {x.holder || <span className="mono note">{x.code}</span>}
                          <div className="note">{x.tier}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="note">No scans yet.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
