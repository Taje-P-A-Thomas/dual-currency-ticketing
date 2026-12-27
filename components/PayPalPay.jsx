'use client';
// PayPal Smart Buttons in sandbox (test) mode. They appear only when NEXT_PUBLIC_PAYPAL_CLIENT_ID is set
// to a sandbox app's Client ID; the browser creates and captures the PayPal order, then the page finishes
// the ticket purchase. No key is stored in the code.
import { useEffect, useRef, useState } from 'react';

const CLIENT_ID = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || '';
export const PAYPAL_ON = !!CLIENT_ID;

let sdk = null;
function loadSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No browser'));
  const w = /** @type {any} */ (window); // the PayPal script adds window.paypal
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
export default function PayPalPay({ getOrder, validate, onPaid, onError }) {
  const box = useRef(null);
  /** @type {import("react").MutableRefObject<{ getOrder?: any, validate?: any, onPaid?: any, onError?: any }>} */
  const cb = useRef({});
  cb.current = { getOrder, validate, onPaid, onError };
  const [state, setState] = useState('loading');
  useEffect(() => {
    let buttons,
      dead = false;
    loadSdk()
      .then((paypal) => {
        if (dead || !box.current) return;
        buttons = paypal.Buttons({
          style: { layout: 'vertical', shape: 'rect', label: 'pay', height: 44 },
          onClick: (data, actions) => {
            const e = cb.current.validate();
            cb.current.onError(e || '');
            return e ? actions.reject() : actions.resolve();
          },
          createOrder: (data, actions) => {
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
          onApprove: async (data, actions) => {
            const d = await actions.order.capture();
            await cb.current.onPaid(d);
          },
          onCancel: () => cb.current.onError('PayPal payment cancelled. Nothing was charged.'),
          onError: (err) =>
            cb.current.onError(
              `PayPal could not finish the payment.${err?.message ? ' ' + err.message : ''}`,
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
      {state === 'loading' && <p className="note">Loading PayPal…</p>}
      {state === 'error' && (
        <p className="err">
          PayPal could not load. Check your connection, or place a demo order below.
        </p>
      )}
      <div ref={box} />
    </div>
  );
}
