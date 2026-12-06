import { useEffect, useState } from 'react'
import { cn } from '../../lib/utils'

interface DecryptedTextProps {
  text: string
  speed?: number
  characters?: string
  className?: string
  encryptedClassName?: string
  animateOn?: 'mount' | 'hover' | 'both'
}

const DEFAULT_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789·/#'

export function DecryptedText({
  text,
  speed = 28,
  characters = DEFAULT_CHARS,
  className = '',
  encryptedClassName = 'text-cyan-300/70',
  animateOn = 'mount',
}: DecryptedTextProps) {
  const [revealedCount, setRevealedCount] = useState(
    animateOn === 'hover' ? text.length : 0,
  )
  const [displayText, setDisplayText] = useState(text)
  const [runId, setRunId] = useState(animateOn === 'hover' ? 0 : 1)

  useEffect(() => {
    if (runId === 0) return

    let currentIndex = 0
    const charArray = characters.split('')

    const interval = window.setInterval(() => {
      currentIndex += 1
      setRevealedCount(currentIndex)
      setDisplayText(
        text
          .split('')
          .map((char, idx) => {
            if (char === ' ') return ' '
            if (idx < currentIndex) return char
            return charArray[Math.floor(Math.random() * charArray.length)]
          })
          .join(''),
      )

      if (currentIndex >= text.length) {
        setDisplayText(text)
        window.clearInterval(interval)
      }
    }, speed)

    return () => window.clearInterval(interval)
  }, [text, speed, characters, runId])

  const handleMouseEnter = () => {
    if (animateOn === 'hover' || animateOn === 'both') {
      setRevealedCount(0)
      setRunId(prev => prev + 1)
    }
  }

  return (
    <span
      className={cn('inline-block', className)}
      onMouseEnter={handleMouseEnter}
      aria-label={text}
    >
      <span aria-hidden="true">
        {displayText.split('').map((char, index) => (
          <span
            key={index}
            className={index < revealedCount ? undefined : encryptedClassName}
          >
            {char}
          </span>
        ))}
      </span>
    </span>
  )
}
