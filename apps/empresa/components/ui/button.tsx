import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold transition-[opacity,transform,background-color] active:scale-[.985] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-[18px] [&_svg]:shrink-0 [&_svg]:stroke-[1.6]',
  {
    variants: {
      variant: {
        primary: 'bg-lime text-graphite font-bold hover:bg-[#BFEF2A]',
        dark: 'bg-graphite text-lime hover:bg-graphite/90',
        outline: 'border-[1.5px] border-fg bg-transparent text-fg hover:bg-fill',
        secondary: 'border border-hairline bg-surface text-fg hover:bg-fill',
        ghost: 'bg-transparent text-fg hover:bg-fill',
        danger: 'border-[1.5px] border-danger bg-transparent text-danger hover:bg-danger-bg',
      },
      size: {
        sm: 'h-10 rounded-xl px-3 text-sm',
        md: 'h-11 rounded-sm-plus px-4 text-sm',
        lg: 'h-btn rounded-md px-5 text-base',
        icon: 'size-11 rounded-sm-plus',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild, ...props },
  ref,
) {
  const Comp = asChild ? Slot : 'button';
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
});

export { buttonVariants };
