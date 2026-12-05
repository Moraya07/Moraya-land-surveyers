import { useTheme } from '../theme/ThemeProvider';

interface LogoProps {
  size?: number;
}

interface LogoWithNameProps {
  size?: number;
}

export function Logo({ size = 40 }: LogoProps) {
  const { theme } = useTheme();

  return (
    <img
      src={theme === 'dark' ? '/moraya-logo-dark.svg' : '/moraya-logo.svg'}
      alt="Moraya"
      height={size}
      draggable={false}
      style={{ height: size, width: 'auto', display: 'block' }}
    />
  );
}

export function LogoWithName({ size = 40 }: LogoWithNameProps) {
  return (
    <div className="flex items-center gap-3">
      <Logo size={size} />
      <span className="text-[13px] font-semibold tracking-wide text-ink">
        MORAYA LAND SURVEYORS
      </span>
    </div>
  );
}
