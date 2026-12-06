import { cn } from '../../lib/utils'

interface ShinyTextProps {
  text: string
  disabled?: boolean
  speed?: number
  className?: string
}

export function ShinyText({
  text,
  disabled = false,
  speed = 4,
  className = '',
}: ShinyTextProps) {
  return (
    <span
      className={cn(
        'inline-block bg-clip-text text-transparent',
        !disabled && 'animate-shine',
        className,
      )}
      style={{
        backgroundImage:
          'linear-gradient(120deg, rgba(203, 213, 225, 0.78) 38%, rgba(255, 255, 255, 1) 50%, rgba(103, 232, 249, 0.9) 62%)',
        backgroundSize: '200% 100%',
        WebkitBackgroundClip: 'text',
        animationDuration: `${speed}s`,
      }}
    >
      {text}
    </span>
  )
}
