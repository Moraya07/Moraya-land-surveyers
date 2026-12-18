import { About, Equipment, Faq, Hero, Services, VideoSection, WhyUs } from './components/Sections';
import { AreaLinks } from './components/AreaPages';
import { Projects } from './components/Projects';
import { BlogSection } from './components/Blog';
import { Clients } from './components/Clients';
import { Testimonials } from './components/Testimonials';
import { Breadcrumbs } from './components/Breadcrumbs';
import { ContactSection } from './components/ContactSection';
import { PrivacyPage, TermsPage } from './components/LegalPages';

export function HomePage() {
  return (
    <>
      <Hero />
      <About />
      <Services />
      <WhyUs />
      <Projects />
      <VideoSection />
      <Equipment />
      <Clients />
      <Testimonials />
      <AreaLinks id="home-areas-title" title="Land survey areas we serve" />
      <BlogSection />
      <Faq />
      <ContactSection />
    </>
  );
}

/** /contact: the same form and details as the home page, with the H1 and its own metadata. */
export function ContactPage() {
  return (
    <>
      <div className="bg-surface pt-3">
        <div className="mx-auto w-full max-w-[1180px] px-4 sm:px-6">
          <Breadcrumbs items={[{ name: 'Home', href: '/' }, { name: 'Contact' }]} />
        </div>
      </div>
      <ContactSection headingLevel={1} />
    </>
  );
}

export { PrivacyPage, TermsPage };
