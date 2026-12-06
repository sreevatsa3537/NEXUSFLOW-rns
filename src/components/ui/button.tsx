import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium outline-none transition-[background-color,color,border-color,box-shadow,transform] duration-200 focus-visible:ring-2 focus-visible:ring-[var(--c-cyan)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c-bg)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--c-cyan)] text-[#071019] font-semibold shadow-[0_0_24px_rgba(0,240,255,0.28)] hover:bg-[#52f6ff] hover:shadow-[0_0_32px_rgba(0,240,255,0.45)]',
        glow:
          'border border-cyan-300/40 bg-gradient-to-r from-cyan-400/20 via-sky-400/15 to-emerald-400/20 text-cyan-100 shadow-[0_0_28px_rgba(0,240,255,0.2)] backdrop-blur-xl hover:border-cyan-300/70 hover:from-cyan-400/30 hover:to-emerald-400/30 hover:text-white hover:shadow-[0_0_36px_rgba(0,240,255,0.35)]',
        glass:
          'border border-white/15 bg-slate-900/65 text-slate-200 backdrop-blur-xl hover:border-cyan-300/45 hover:bg-slate-900/85 hover:text-white hover:shadow-[0_0_24px_rgba(0,240,255,0.14)]',
        destructive:
          'bg-[var(--c-crimson)] text-white shadow-sm hover:bg-[#f87171]',
        outline:
          'border border-[var(--c-border)] bg-transparent text-[var(--c-muted)] hover:border-white/20 hover:bg-white/5 hover:text-[var(--c-text)]',
        secondary:
          'bg-[rgba(0,240,255,0.12)] text-[var(--c-cyan)] hover:bg-[rgba(0,240,255,0.2)]',
        ghost:
          'bg-transparent text-[var(--c-muted)] hover:bg-white/5 hover:text-[var(--c-text)]',
        link:
          'text-[var(--c-cyan)] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-9 rounded-lg px-3.5 text-xs',
        lg: 'h-12 rounded-2xl px-6 text-sm sm:text-base',
        xl: 'h-14 rounded-2xl px-8 text-base',
        icon: 'size-10 rounded-xl p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      data-slot="button"
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
)
Button.displayName = 'Button'

export { Button }
