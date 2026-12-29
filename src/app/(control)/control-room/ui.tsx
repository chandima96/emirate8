import { Icon } from '@/components/ui/Icon';

/** Small presentational pieces shared by the Control Room sections. */

const AVATAR_TONES = ['bg-sage/20 text-[#178a73]', 'bg-[#6399f8]/20 text-[#2f6fe0]', 'bg-[#c77dd4]/20 text-[#9b45ab]', 'bg-[#f2b544]/25 text-[#a5700c]'];

export function Avatar({ name }: { name: string }) {
  const letters = name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  const tone = AVATAR_TONES[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_TONES.length];
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${tone}`} aria-hidden="true">
      {letters || '?'}
    </span>
  );
}

export function Spinner() {
  return <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />;
}

export function EmptyState({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-mist text-2xl text-ink">
        <Icon name={icon} />
      </span>
      <p className="mt-4 font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>
    </div>
  );
}
