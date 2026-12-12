import { useEffect, useRef } from 'react'

interface Star {
  x: number
  y: number
  r: number
  speed: number
  phase: number
  alpha: number
}

export const StarField = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const resize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)

    const stars: Star[] = Array.from({ length: 280 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.3 + 0.2,
      speed: Math.random() * 0.015 + 0.003,
      phase: Math.random() * Math.PI * 2,
      alpha: Math.random() * 0.7 + 0.15,
    }))

    /* 8 larger distant stars with subtle gold hue */
    const goldStars: Star[] = Array.from({ length: 8 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 2.5 + 1.5,
      speed: Math.random() * 0.008 + 0.002,
      phase: Math.random() * Math.PI * 2,
      alpha: Math.random() * 0.4 + 0.15,
    }))

    let tick = 0
    let raf: number

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      tick++

      /* subtle radial gradient nebula */
      const grad = ctx.createRadialGradient(
        canvas.width * 0.5, canvas.height * 0.2, 0,
        canvas.width * 0.5, canvas.height * 0.2, canvas.width * 0.55,
      )
      grad.addColorStop(0,   'rgba(20, 40, 80, 0.35)')
      grad.addColorStop(0.5, 'rgba(5,  20, 50, 0.15)')
      grad.addColorStop(1,   'rgba(0,  0,  0,  0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      /* white stars */
      for (const s of stars) {
        const twinkle = s.alpha * (0.5 + 0.5 * Math.sin(tick * s.speed + s.phase))
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(220, 235, 255, ${twinkle.toFixed(3)})`
        ctx.fill()
      }

      /* gold-tinted large stars */
      for (const s of goldStars) {
        const twinkle = s.alpha * (0.4 + 0.6 * Math.sin(tick * s.speed + s.phase))
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 3)
        g.addColorStop(0,   `rgba(253, 211, 77, ${twinkle.toFixed(3)})`)
        g.addColorStop(0.4, `rgba(245, 158, 11, ${(twinkle * 0.4).toFixed(3)})`)
        g.addColorStop(1,   'rgba(0,0,0,0)')
        ctx.fillStyle = g
        ctx.arc(s.x, s.y, s.r * 3, 0, Math.PI * 2)
        ctx.fill()
      }

      raf = requestAnimationFrame(draw)
    }

    draw()
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0"
      style={{ background: 'radial-gradient(ellipse at 50% -10%, #0d1f3c 0%, #020617 55%)' }}
    />
  )
}
