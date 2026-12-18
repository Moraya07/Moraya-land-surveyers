import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ExternalLink, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';

import { SERVICE_OPTIONS } from '../content/copy';
import { SITE, fullAddress, mapsUrl, whatsappUrl } from '../content/site';
import { BTN_OUTLINE, BTN_PRIMARY } from './Chrome';
import { Turnstile } from './Turnstile';

const SERVICE_VALUES = SERVICE_OPTIONS.map((o) => o.value);

/** Same rules as the backend leads endpoint (POST /api/public/leads). */
const cleanPhone = (v: string) => v.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');

const leadSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80, 'Name is too long'),
  phone: z.string().trim().refine((v) => /^[6-9]\d{9}$/.test(cleanPhone(v)), 'Enter a valid 10-digit mobile number'),
  email: z.string().trim().max(120, 'Email is too long').refine((v) => v === '' || z.string().email().safeParse(v).success, 'Enter a valid email'),
  company: z.string().trim().max(120, 'Company is too long'),
  service: z.string().refine((v) => SERVICE_VALUES.includes(v), 'Choose a service'),
  location: z.string().trim().min(2, 'Enter the project location').max(120, 'Location is too long'),
  message: z.string().trim().max(2000, 'Message is too long'),
  website: z.string().max(0),
});

type LeadForm = z.infer<typeof leadSchema>;
type Status = 'idle' | 'sending' | 'sent' | 'failed';

const API_BASE: string = import.meta.env.VITE_API_BASE_URL ?? '';
/** Public site key. Empty means the form works without the Turnstile check. */
const TURNSTILE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '';

const INPUT =
  'mt-1.5 block min-h-11 w-full rounded-lg border border-line bg-page px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-primary focus:outline-none';

function Field({ label, error, children, htmlFor }: { label: string; error?: string | undefined; htmlFor: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">{label}</label>
      {children}
      {error ? <p id={`${htmlFor}-error`} className="mt-1 text-xs font-medium text-bad">{error}</p> : null}
    </div>
  );
}

function ContactRow({ icon: Icon, title, children }: { icon: typeof Phone; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"><Icon size={20} aria-hidden="true" /></span>
      <div>
        <p className="text-sm font-semibold text-ink">{title}</p>
        <div className="mt-0.5 text-sm leading-relaxed text-muted">{children}</div>
      </div>
    </li>
  );
}

export function ContactSection({ headingLevel = 2 }: { headingLevel?: 1 | 2 }) {
  const [status, setStatus] = useState<Status>('idle');
  const [serverMessage, setServerMessage] = useState('');
  const [utm, setUtm] = useState<Record<string, string>>({});
  const [chat, setChat] = useState({ name: '', service: '' });
  const [token, setToken] = useState('');
  const [tokenRound, setTokenRound] = useState(0);
  const onToken = useCallback((t: string) => setToken(t), []);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<LeadForm>({
    resolver: zodResolver(leadSchema),
    defaultValues: { name: '', phone: '', email: '', company: '', service: '', location: '', message: '', website: '' },
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const found: Record<string, string> = {};
    (['source', 'medium', 'campaign'] as const).forEach((key) => {
      const value = params.get(`utm_${key}`);
      if (value) found[key] = value.slice(0, 80);
    });
    setUtm(found);

    const wanted = params.get('service');
    if (wanted && SERVICE_VALUES.includes(wanted)) setValue('service', wanted);
  }, [setValue]);

  async function onSubmit(values: LeadForm) {
    if (TURNSTILE_KEY && !token) {
      setServerMessage('Please complete the verification below, then send again.');
      return;
    }
    setStatus('sending');
    setServerMessage('');
    const serviceLabel = SERVICE_OPTIONS.find((o) => o.value === values.service)?.label ?? values.service;
    setChat({ name: values.name, service: serviceLabel });

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(`${API_BASE}/api/public/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          name: values.name,
          phone: `+91${cleanPhone(values.phone)}`,
          email: values.email || undefined,
          company: values.company || undefined,
          service: values.service,
          location: values.location,
          message: values.message || undefined,
          sourcePage: window.location.pathname,
          utm: Object.keys(utm).length ? utm : undefined,
          website: values.website,
          turnstileToken: TURNSTILE_KEY ? token : undefined,
        }),
      });

      if (response.ok) {
        setStatus('sent');
        return;
      }
      setTokenRound((n) => n + 1); // a token works only once

      const body = (await response.json().catch(() => null)) as {
        error?: { code?: string; fieldErrors?: Record<string, string[] | string> };
      } | null;

      if (response.status === 422 && body?.error?.fieldErrors) {
        Object.entries(body.error.fieldErrors).forEach(([field, msg]) => {
          const text = Array.isArray(msg) ? msg[0] : msg;
          if (text && field in values) setError(field as keyof LeadForm, { message: text });
        });
        setServerMessage('Please check the highlighted fields.');
        setStatus('idle');
        return;
      }

      setServerMessage(
        response.status === 429
          ? 'Too many tries. Please wait a minute, or call or WhatsApp us.'
          : '',
      );
      setStatus('failed');
    } catch {
      setTokenRound((n) => n + 1);
      setStatus('failed');
    } finally {
      window.clearTimeout(timer);
    }
  }

  const waText = `Hello Moraya Land Surveyors, my name is ${chat.name}. I need ${chat.service || 'a survey'}.`;
  const H = headingLevel === 1 ? 'h1' : 'h2';

  return (
    <section id="contact" aria-labelledby="contact-title" className="scroll-mt-20 bg-surface py-16 lg:py-24">
      <div className="mx-auto grid w-full max-w-[1180px] gap-12 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">CONTACT US</p>
          <H id="contact-title" className="mt-3 text-[28px] font-bold leading-tight tracking-tight text-ink sm:text-[34px] lg:text-[40px]">
            {headingLevel === 1 ? 'Contact Moraya Land Surveyors' : 'Tell Us About Your Project'}
          </H>

          <ul className="mt-8 space-y-6">
            <ContactRow icon={MapPin} title="Address">{fullAddress()}</ContactRow>
            <ContactRow icon={Phone} title="Phone"><a href={`tel:${SITE.phone.tel}`} className="hover:text-primary">{SITE.phone.display}</a></ContactRow>
            <ContactRow icon={MessageCircle} title="WhatsApp"><a href={whatsappUrl()} target="_blank" rel="noopener" className="hover:text-primary">Chat with us on WhatsApp</a></ContactRow>
            {SITE.email ? <ContactRow icon={Mail} title="Email"><a href={`mailto:${SITE.email}`} className="hover:text-primary">{SITE.email}</a></ContactRow> : null}
          </ul>

          <a href={mapsUrl()} target="_blank" rel="noopener" className={`${BTN_OUTLINE} mt-8`}>
            Open in Google Maps <ExternalLink size={15} aria-hidden="true" />
          </a>
        </div>

        <div className="rounded-2xl border border-line bg-page p-5 shadow-card sm:p-8">
          {status === 'sent' ? (
            <div role="status" className="py-6 text-center">
              <h3 className="text-xl font-bold text-ink">Thank you. We will call you soon.</h3>
              <p className="mt-2 text-sm text-muted">Want a faster reply? Message us on WhatsApp.</p>
              <a href={whatsappUrl(waText)} target="_blank" rel="noopener" className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#25D366] px-6 text-sm font-semibold text-[#06260f] hover:brightness-95">
                <MessageCircle size={18} aria-hidden="true" /> Chat on WhatsApp
              </a>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2" aria-describedby="form-status">
              <Field label="Name *" htmlFor="lead-name" error={errors.name?.message}>
                <input id="lead-name" type="text" autoComplete="name" className={INPUT} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'lead-name-error' : undefined} {...register('name')} />
              </Field>
              <Field label="Phone *" htmlFor="lead-phone" error={errors.phone?.message}>
                <input id="lead-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" className={INPUT} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'lead-phone-error' : undefined} {...register('phone')} />
              </Field>
              <Field label="Email" htmlFor="lead-email" error={errors.email?.message}>
                <input id="lead-email" type="email" autoComplete="email" className={INPUT} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'lead-email-error' : undefined} {...register('email')} />
              </Field>
              <Field label="Company" htmlFor="lead-company" error={errors.company?.message}>
                <input id="lead-company" type="text" autoComplete="organization" className={INPUT} {...register('company')} />
              </Field>
              <Field label="Service *" htmlFor="lead-service" error={errors.service?.message}>
                <select id="lead-service" className={INPUT} aria-invalid={!!errors.service} aria-describedby={errors.service ? 'lead-service-error' : undefined} {...register('service')}>
                  <option value="">Select a service</option>
                  {SERVICE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </Field>
              <Field label="Project Location *" htmlFor="lead-location" error={errors.location?.message}>
                <input id="lead-location" type="text" autoComplete="address-level2" placeholder="Town or city" className={INPUT} aria-invalid={!!errors.location} aria-describedby={errors.location ? 'lead-location-error' : undefined} {...register('location')} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Message" htmlFor="lead-message" error={errors.message?.message}>
                  <textarea id="lead-message" rows={4} className={INPUT} {...register('message')} />
                </Field>
              </div>

              {/* Honeypot: people never see or fill this. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label htmlFor="lead-website">Website</label>
                <input id="lead-website" type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
              </div>

              {TURNSTILE_KEY ? (
                <div className="sm:col-span-2">
                  <Turnstile siteKey={TURNSTILE_KEY} onToken={onToken} resetKey={tokenRound} />
                </div>
              ) : null}

              <div className="sm:col-span-2">
                <button type="submit" disabled={status === 'sending'} className={`${BTN_PRIMARY} w-full !min-h-12`}>
                  {status === 'sending' ? 'Sending…' : 'Send Enquiry'}
                </button>
                <p className="mt-3 text-center text-xs text-muted">
                  By sending you agree to our <a href="/privacy" className="font-medium text-primary underline-offset-2 hover:underline">Privacy Policy</a>.
                </p>
              </div>

              <div id="form-status" aria-live="polite" className="sm:col-span-2">
                {serverMessage && status !== 'failed' ? <p className="text-sm font-medium text-bad">{serverMessage}</p> : null}
                {status === 'failed' ? (
                  <div className="rounded-lg border border-bad/30 bg-bad-soft p-4 text-sm text-bad">
                    <p className="font-semibold">Could not send. Please call or WhatsApp {SITE.phone.display}.</p>
                    {serverMessage ? <p className="mt-1">{serverMessage}</p> : null}
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <a href={`tel:${SITE.phone.tel}`} className={BTN_PRIMARY}><Phone size={16} aria-hidden="true" /> Call</a>
                      <a href={whatsappUrl()} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 text-sm font-semibold text-[#06260f]"><MessageCircle size={16} aria-hidden="true" /> WhatsApp</a>
                    </div>
                  </div>
                ) : null}
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
