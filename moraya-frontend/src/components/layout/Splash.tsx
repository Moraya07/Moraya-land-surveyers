import { Logo } from '../Logo';

export function Splash() {
  return (
    <main
      className="flex min-h-[100dvh] items-center justify-center bg-page px-4"
      aria-label="Loading Moraya"
      aria-busy="true"
    >
      <div className="flex flex-col items-center gap-6">
        <Logo size={68} />

        <div
          className="h-7 w-7 animate-spin rounded-full border-2 border-line border-t-primary"
          aria-label="Loading"
          role="status"
        />
      </div>
    </main>
  );
}