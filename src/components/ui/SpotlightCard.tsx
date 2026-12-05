import { motion } from 'framer-motion'

/**
 * SpotlightCard — React Bits-style glass card with hover glow.
 */
export function SpotlightCard({
  children,
  className = '',
  glowColor = 'rgba(0,240,255,0.12)',
  onClick,
}: {
  children: React.ReactNode
  className?: string
  glowColor?: string
  onClick?: () => void
}) {
  return (
    <motion.div
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`glass rounded-2xl p-6 cursor-pointer relative overflow-hidden ${className}`}
      style={{ '--glow': glowColor } as React.CSSProperties}
      _hover={{
        boxShadow: `0 0 0 1px rgba(0,240,255,0.25), 0 0 40px rgba(0,240,255,0.12)`,
      } as React.CSSProperties}
    >
      {/* Subtle top-edge glow */}
      <div
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300 hover:opacity-100"
        style={{
          background: `radial-gradient(ellipse 60% 40% at 50% 0%, ${glowColor}, transparent)`,
        }}
      />
      {children}
    </motion.div>
  )
}
