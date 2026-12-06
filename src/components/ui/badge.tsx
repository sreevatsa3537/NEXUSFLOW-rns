import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../../lib/utils'

const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium tracking-wider uppercase transition-[color,box-shadow,border-color,background-color] [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-[var(--c-cyan)] text-[#071019] shadow-[0_0_16px_rgba(0,240,255,0.3)]',
        secondary:
          'border-white/10 bg-white/[0.06] text-slate-200 backdrop-blur-md',
        destructive:
          'border-rose-500/40 bg-rose-500/15 text-rose-300',
        outline:
          'border-white/15 bg-transparent text-slate-300',
        glow:
          'border-cyan-400/35 bg-cyan-400/10 text-cyan-200 shadow-[0_0_24px_rgba(0,240,255,0.16)] backdrop-blur-md',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends React.ComponentProps<'span'>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}
