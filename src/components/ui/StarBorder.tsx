import React from 'react'
import { cn } from '../../lib/utils'

interface StarBorderProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  color?: string
  speed?: React.CSSProperties['animationDuration']
  thickness?: number
  innerClassName?: string
  children?: React.ReactNode
}

export function StarBorder({
  className = '',
  innerClassName = '',
  color = '#00F0FF',
  speed = '5s',
  thickness = 1.5,
  children,
  style,
  type = 'button',
  ...rest
}: StarBorderProps) {
  return (
    <button
      type={type}
      className={cn(
        'group relative inline-block cursor-pointer overflow-hidden rounded-2xl transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c-cyan)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--c-bg)] disabled:pointer-events-none disabled:opacity-65',
        className,
      )}
      style={{
        padding: `${thickness}px`,
        ...style,
      }}
      {...rest}
    >
      <div
        className="animate-star-movement-bottom pointer-events-none absolute right-[-250%] bottom-[-12px] z-0 h-[55%] w-[300%] rounded-full opacity-85"
        style={{
          background: `radial-gradient(circle, ${color}, transparent 14%)`,
          animationDuration: speed,
        }}
      />
      <div
        className="animate-star-movement-top pointer-events-none absolute left-[-250%] top-[-12px] z-0 h-[55%] w-[300%] rounded-full opacity-85"
        style={{
          background: `radial-gradient(circle, ${color}, transparent 14%)`,
          animationDuration: speed,
        }}
      />
      <div
        className={cn(
          'relative z-10 flex items-center justify-center gap-2.5 rounded-[14.5px] border border-cyan-300/20 bg-gradient-to-b from-[#0b1526]/95 to-[#060b14]/95 px-6 py-3.5 text-center font-mono text-sm font-semibold tracking-[0.16em] text-cyan-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors duration-200 group-hover:border-cyan-300/40 group-hover:text-white',
          innerClassName,
        )}
      >
        {children}
      </div>
    </button>
  )
}
