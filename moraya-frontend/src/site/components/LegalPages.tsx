import { SITE } from '../content/site';
import { Breadcrumbs } from './Breadcrumbs';

function Shell({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <section className="bg-page py-14 lg:py-20">
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        <Breadcrumbs items={[{ name: 'Home', href: '/' }, { name: title }]} />
        <h1 className="mt-4 text-[28px] font-bold tracking-tight text-ink sm:text-[34px]">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated: {updated}</p>
        <div className="mt-8 space-y-4 text-base leading-relaxed text-muted [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-ink [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
          {children}
        </div>
      </div>
    </section>
  );
}

export function PrivacyPage() {
  return (
    <Shell title="Privacy Policy" updated="December 2026">
      <p>This page explains what {SITE.name} collects through this website and how we use it.</p>
      <h2>What we collect</h2>
      <p>When you send the enquiry form we collect your name, phone number, email (if you give it), company (if you give it), the type of survey, your project location and your message. We also save the page you sent the form from, and the campaign details in the link if you came from an advertisement.</p>
      <h2>Why we collect it</h2>
      <p>We use it only to contact you about your survey enquiry and to give you a quote.</p>
      <h2>Who can see it</h2>
      <p>Only the people at {SITE.name} who handle enquiries. We do not sell your details. Our website host and database provider store the data for us.</p>
      <h2>How long we keep it</h2>
      <p>We keep enquiry details for as long as needed to deal with your enquiry and for our business records. You can ask us to delete them at any time.</p>
      <h2>Your choices</h2>
      <p>To see, correct or delete your details, call or WhatsApp us on <a className="font-medium text-primary" href={`tel:${SITE.phone.tel}`}>{SITE.phone.display}</a>.</p>
      <h2>Contact</h2>
      <p>{SITE.name}, {SITE.address.line}, {SITE.address.city} {SITE.address.postalCode}. Phone: {SITE.phone.display}.</p>
    </Shell>
  );
}

export function TermsPage() {
  return (
    <Shell title="Terms of Service" updated="December 2026">
      <p>By using this website you agree to these simple terms.</p>
      <h2>About this website</h2>
      <p>This website gives general information about the survey services of {SITE.name}. It is not a quote or an offer. The scope, time and cost of any work are agreed with you before the work starts.</p>
      <h2>Accuracy</h2>
      <p>We try to keep the information correct, but it may change. Please call us to confirm details for your project.</p>
      <h2>Enquiry form</h2>
      <p>Please give true details in the enquiry form. Do not send anything unlawful or harmful through it.</p>
      <h2>Our content</h2>
      <p>The text, photos and video on this site belong to {SITE.name}. Please do not copy them without our permission.</p>
      <h2>Links</h2>
      <p>This site may link to other sites. We are not responsible for their content.</p>
      <h2>Contact</h2>
      <p>Questions about these terms: <a className="font-medium text-primary" href={`tel:${SITE.phone.tel}`}>{SITE.phone.display}</a>.</p>
    </Shell>
  );
}
