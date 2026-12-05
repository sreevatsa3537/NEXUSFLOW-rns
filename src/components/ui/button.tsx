import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-xl text-sm font-medium transition-[background,color,border-color,box-shadow,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-cyan)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c-bg)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-[var(--c-cyan)] text-[#071019] shadow hover:bg-[#47f5ff]',
        destructive: 'bg-[var(--c-crimson)] text-white shadow-sm hover:bg-[#f87171]',
        outline: 'border border-[var(--c-border)] bg-transparent text-[var(--c-muted)] hover:bg-white/5 hover:text-[var(--c-text)]',
        secondary: 'bg-[rgba(0,240,255,0.12)] text-[var(--c-cyan)] hover:bg-[rgba(0,240,255,0.2)]',
        ghost: 'bg-transparent text-[var(--c-muted)] hover:bg-white/5 hover:text-[var(--c-text)]',
        link: 'text-[var(--c-cyan)] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-10 rounded-lg px-4 text-sm',
        lg: 'h-12 rounded-2xl px-7 text-base',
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
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
)
Button.displayName = 'Button'

export { Button }
