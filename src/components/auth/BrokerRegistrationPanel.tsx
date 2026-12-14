import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import { cx } from '@/lib/utils';

const steps = [
  { id: 'invite', label: 'Invitation' },
  { id: 'credentials', label: 'RERA credentials' },
  { id: 'review', label: 'Review' },
] as const;

type Step = (typeof steps)[number]['id'];

export function BrokerRegistrationPanel({
  agencyName, step, children,
}: {
  agencyName?: string;
  step: Step;
  children: ReactNode;
}) {
  const current = steps.findIndex(({ id }) => id === step);

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card md:grid md:grid-cols-[minmax(200px,0.8fr)_minmax(0,2fr)]">
      <aside aria-label="Broker registration progress" className="on-dark bg-navy p-5 sm:p-7 md:p-8">
        <p className="eyebrow">Broker registration</p>
        {agencyName && <p className="mt-2 font-display text-xl leading-tight font-semibold break-words text-white md:mt-4 md:text-2xl">{agencyName}</p>}
        <ol className="mt-5 grid grid-cols-3 gap-2 border-t border-white/20 pt-5 md:mt-8 md:grid-cols-1 md:gap-6 md:pt-7">
          {steps.map(({ id, label }, index) => (
            <li key={id} aria-current={index === current ? 'step' : undefined}
              className="flex min-w-0 flex-col items-start gap-2 md:flex-row md:items-center md:gap-3">
              <span aria-hidden="true" className={cx(
                'grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold',
                index < current ? 'border-mint bg-mint text-navy' : index === current
                  ? 'border-mint text-mint' : 'border-white/30 text-white/65',
              )}>
                {index < current ? <Icon name="check-lg" /> : index + 1}
              </span>
              <span className={cx('text-xs leading-tight md:text-sm', index === current ? 'font-semibold text-white' : 'text-white/75')}>
                {label}{index < current && <span className="sr-only"> completed</span>}
              </span>
            </li>
          ))}
        </ol>
      </aside>
      <div className="min-w-0 p-5 sm:p-8 lg:p-10">{children}</div>
    </div>
  );
}
