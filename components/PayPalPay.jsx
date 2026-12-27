'use client';
// PayPal Smart Buttons in sandbox (test) mode. They appear only when NEXT_PUBLIC_PAYPAL_CLIENT_ID is set
// to a sandbox app's Client ID; the browser creates and captures the PayPal order, then the page finishes
// the ticket purchase. No key is stored in the code.
import { useEffect, useRef, useState } from 'react';
import { t } from '@/lib/i18n';
/** @typedef {import('@/lib/i18n').Dict} Dict */

const CLIENT_ID = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || '';
export const PAYPAL_ON = !!CLIENT_ID;

// The parts of the PayPal JavaScript SDK this file uses (PayPal ships no types for it).
/**
 * @typedef {object} PayPalActions
 * @property {() => Promise<void>} resolve
 * @property {() => Promise<void>} reject
 * @property {{ create: (order: object) => Promise<string>, capture: () => Promise<PayPalCapture> }} order
 */
/** What PayPal returns after capture: the PayPal order id and its status, among other fields. */
/**
 * @typedef {{ id?: string, status?: string,
 *   purchase_units?: { payments?: { captures?: { amount?: { value?: string } }[] } }[] }} PayPalCapture
 */
/**
 * @typedef {{ render: (el: HTMLElement) => Promise<void>, close?: () => void }} PayPalButtons
 * @typedef {{ Buttons: (opts: object) => PayPalButtons }} PayPalSdk
 * @typedef {{ paypal?: PayPalSdk }} PayPalWindow
 */
/** @typedef {{ value: string, description: string }} PayPalOrderInfo */

/** @type {Promise<PayPalSdk> | null} */
let sdk = null;
/** @returns {Promise<PayPalSdk>} */
function loadSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No browser'));
  const w = /** @type {Window & PayPalWindow} */ (window); // the PayPal script adds window.paypal
  if (w.paypal?.Buttons) return Promise.resolve(w.paypal);
  if (sdk) return sdk;
  sdk = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(CLIENT_ID)}&currency=USD&intent=capture&components=buttons`;
    s.async = true;
    s.onload = () =>
      w.paypal?.Buttons ? resolve(w.paypal) : reject(new Error('PayPal did not load.'));
    s.onerror = () => {
      sdk = null;
      s.remove();
      reject(new Error('PayPal could not be reached.'));
    };
    document.head.appendChild(s);
  });
  return sdk;
}

// getOrder() -> { value: '12.34', description }; validate() -> error text or ''; onPaid(details) runs after capture.
/**
 * @typedef {object} PayPalPayProps
 * @property {() => PayPalOrderInfo} getOrder
 * @property {() => string} validate
 * @property {(details: PayPalCapture) => unknown} onPaid
 * @property {(message: string) => void} onError
 * @property {import('@/lib/i18n').Lang} [lang] the page language (English by default)
 */
/** @param {PayPalPayProps} props */
export default function PayPalPay({ getOrder, validate, onPaid, onError, lang = 'en' }) {
  const d = t(lang);
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const cb = useRef(
    /** @type {PayPalPayProps & { d: Dict }} */ ({ getOrder, validate, onPaid, onError, d }),
  );
  cb.current = { getOrder, validate, onPaid, onError, d };
  const [state, setState] = useState('loading');
  useEffect(() => {
    /** @type {PayPalButtons | undefined} */
    let buttons,
      dead = false;
    loadSdk()
      .then((paypal) => {
        if (dead || !box.current) return;
        buttons = paypal.Buttons({
          style: { layout: 'vertical', shape: 'rect', label: 'pay', height: 44 },
          onClick: (/** @type {unknown} */ data, /** @type {PayPalActions} */ actions) => {
            const e = cb.current.validate();
            cb.current.onError(e || '');
            return e ? actions.reject() : actions.resolve();
          },
          createOrder: (/** @type {unknown} */ data, /** @type {PayPalActions} */ actions) => {
            const o = cb.current.getOrder();
            return actions.order.create({
              intent: 'CAPTURE',
              purchase_units: [
                {
                  amount: { currency_code: 'USD', value: o.value },
                  description: o.description.slice(0, 120),
                },
              ],
              application_context: { shipping_preference: 'NO_SHIPPING' },
            });
          },
          onApprove: async (/** @type {unknown} */ data, /** @type {PayPalActions} */ actions) => {
            const d = await actions.order.capture();
            await cb.current.onPaid(d);
          },
          onCancel: () => cb.current.onError(cb.current.d.paypalCancelled),
          onError: (/** @type {Error | undefined} */ err) =>
            cb.current.onError(
              `${cb.current.d.paypalFailed}${err?.message ? ' ' + err.message : ''}`,
            ),
        });
        buttons
          .render(box.current)
          .then(() => {
            if (!dead) setState('ready');
          })
          .catch(() => {
            if (!dead) setState('error');
          });
      })
      .catch(() => {
        if (!dead) setState('error');
      });
    return () => {
      dead = true;
      try {
        buttons?.close?.();
      } catch {}
    };
  }, []);
  return (
    <div className="paypal-box">
      {state === 'loading' && <p className="note">{d.paypalLoading}</p>}
      {state === 'error' && <p className="err">{d.paypalNoLoad}</p>}
      <div ref={box} />
    </div>
  );
}
