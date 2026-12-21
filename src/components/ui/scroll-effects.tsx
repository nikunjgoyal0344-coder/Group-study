'use client'

import type { ReactNode } from 'react'
import { domAnimation, LazyMotion, m, MotionConfig, useScroll, useSpring } from 'motion/react'

const EASE_OUT = [0.22, 1, 0.36, 1] as const

export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  })

  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <m.div
          aria-hidden
          style={{ scaleX }}
          className="pointer-events-none fixed top-0 right-0 left-0 z-[60] h-[2px] origin-left bg-[#38BDF8]"
        />
      </MotionConfig>
    </LazyMotion>
  )
}

export function ScrollReveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode
  delay?: number
  className?: string
}) {
  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <m.div
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.06 }}
          transition={{ duration: 0.65, delay, ease: EASE_OUT }}
          className={className}
        >
          {children}
        </m.div>
      </MotionConfig>
    </LazyMotion>
  )
}
