import { SplitText, BlurText } from '../ui/BlurText'
import { MagnetButton } from '../ui/MagnetButton'
import { motion } from 'framer-motion'

interface HeroProps {
  onLaunch: () => void
}

export function Hero({ onLaunch }: HeroProps) {
  return (
    <section className="relative flex flex-col items-center justify-center min-h-screen px-6 overflow-hidden">
      {/* Radial glow centre */}
      <div
        className="absolute pointer-events-none"
        style={{
          width: '600px',
          height: '600px',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          background: 'radial-gradient(circle, rgba(0,240,255,0.08) 0%, transparent 70%)',
        }}
      />

      {/* Eyebrow */}
      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        style={{ color: 'var(--c-cyan)', fontFamily: 'var(--f-mono)', fontSize: '0.75rem', letterSpacing: '0.12em' }}
        className="mb-6 uppercase"
      >
        UN SDG 11 · Sustainable Cities &amp; Communities
      </motion.p>

      {/* Headline */}
      <h1
        className="text-center font-semibold tracking-tight mb-6"
        style={{ fontSize: 'clamp(2.2rem, 6vw, 4.5rem)', lineHeight: 1.05, maxWidth: '14ch', color: 'var(--c-text)' }}
      >
        <SplitText
          text="Smart Urban Traffic, Routed in Real Time"
          delay={0.2}
          duration={0.7}
        />
      </h1>

      {/* Subtitle */}
      <BlurText
        text="Dynamic graph routing simulation with live incident rerouting\nand emergency vehicle priority for modern cities."
        className="text-center mb-10"
        style={{ color: 'var(--c-muted)', fontSize: '1.05rem', lineHeight: 1.7, maxWidth: '52ch' }}
        delay={0.55}
        duration={0.6}
      />

      {/* CTA */}
      <MagnetButton onClick={onLaunch}>
        <motion.button
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          style={{
            background: 'var(--c-cyan)',
            color: '#090D16',
            fontFamily: 'var(--f-display)',
            fontWeight: 600,
            fontSize: '1rem',
            padding: '0.75rem 2rem',
            borderRadius: '0.5rem',
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 0 32px rgba(0,240,255,0.45)',
            letterSpacing: '0.02em',
          }}
        >
          Launch Simulation
          <span className="ml-2">→</span>
        </motion.button>
      </MagnetButton>

      {/* Stats strip */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.9 }}
        className="flex gap-10 mt-16"
      >
        {[
          { val: '12', label: 'Intersections' },
          { val: '20+', label: 'Weighted Roads' },
          { val: '2', label: 'Routing Modes' },
          { val: '4', label: 'Scenarios' },
        ].map(({ val, label }) => (
          <div key={label} className="text-center">
            <p style={{ fontFamily: 'var(--f-mono)', fontSize: '1.75rem', fontWeight: 600, color: 'var(--c-cyan)' }}>{val}</p>
            <p style={{ fontSize: '0.75rem', color: 'var(--c-muted)', marginTop: '0.2rem' }}>{label}</p>
          </div>
        ))}
      </motion.div>
    </section>
  )
}
