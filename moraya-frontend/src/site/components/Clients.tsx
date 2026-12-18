import { CLIENTS, type Client } from '../content/clients';

const WRAP = 'mx-auto w-full max-w-[1180px] px-4 sm:px-6';

/** Above this many logos the strip scrolls. At or below it, a static centred row is shown. */
export const MARQUEE_MIN = 7;

function Tile({ client, hidden = false }: { client: Client; hidden?: boolean }) {
  const img = (
    <img
      src={client.logo}
      alt={hidden ? '' : client.alt}
      width={160}
      height={80}
      loading="lazy"
      decoding="async"
      className="client-logo h-full w-full object-contain"
    />
  );
  return (
    <li className="client-item shrink-0">
      <span className="flex h-20 w-40 items-center justify-center rounded-xl border border-line bg-white p-3">
        {client.url ? (
          <a
            href={client.url}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={hidden ? -1 : undefined}
            className="block h-full w-full"
          >
            {img}
          </a>
        ) : (
          img
        )}
      </span>
    </li>
  );
}

/** "Trusted by" logo strip. Pure CSS, no JavaScript. Left out while there are no clients. */
export function Clients() {
  if (CLIENTS.length === 0) return null;
  const scrolls = CLIENTS.length >= MARQUEE_MIN;

  return (
    <section id="clients" aria-labelledby="clients-title" className="scroll-mt-20 bg-page py-16 lg:py-24">
      <div className={WRAP}>
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">TRUSTED BY</p>
          <h2 id="clients-title" className="mt-3 text-[28px] font-bold leading-tight tracking-tight text-ink sm:text-[34px] lg:text-[40px]">
            Our Clients
          </h2>
          <p className="mt-3 text-base text-muted">30+ clients across Pune and India.</p>
        </div>
      </div>

      {scrolls ? (
        <div className="marquee mt-10">
          <div className="marquee-track">
            <ul className="marquee-list" aria-label="Our clients">
              {CLIENTS.map((c) => <Tile key={c.name} client={c} />)}
            </ul>
            <ul className="marquee-list marquee-dup" aria-hidden="true">
              {CLIENTS.map((c) => <Tile key={c.name} client={c} hidden />)}
            </ul>
          </div>
        </div>
      ) : (
        <ul aria-label="Our clients" className={`${WRAP} mt-10 flex flex-wrap items-center justify-center gap-4`}>
          {CLIENTS.map((c) => <Tile key={c.name} client={c} />)}
        </ul>
      )}
    </section>
  );
}
