import type { ComponentProps } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-navy text-white hover:bg-navy-hover active:bg-navy-pressed',
        secondary: 'bg-white text-ink hover:bg-mist',
        outline: 'border border-line bg-white text-ink hover:bg-mist',
        ghost: 'text-ink hover:bg-mist',
      },
      size: { default: 'h-10 px-4 text-base', sm: 'h-8 px-2.5 text-sm' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export function Button({
  asChild,
  className,
  variant,
  size,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button';
  return <Component data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
