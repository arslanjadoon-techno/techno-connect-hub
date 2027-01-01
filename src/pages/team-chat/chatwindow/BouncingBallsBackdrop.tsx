import { useEffect, useRef } from "react";

interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  colorIndex: number;
  pulse: number;
  trail: Array<{ x: number; y: number }>;
}

interface RippleState {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

const BALL_PALETTE = [
  "#4F46E5", // Indigo
  "#0D9488", // Teal
  "#E11D48", // Rose
  "#D97706", // Amber
  "#2563EB", // Royal Blue
  "#7C3AED", // Violet
  "#059669", // Emerald
  "#EA580C", // Coral
] as const;

const MAX_TRAIL_POINTS = 10;
const BASE_DELTA_MS = 16.67;
const TARGET_BALL_COUNT = 3;
// Constant speed matching the previous slower ball speed (hypot(1.85, 1.45)).
const TARGET_SPEED = Math.hypot(1.85, 1.45);

// Module-level snapshot so the animation resumes from its exact state
// when the user leaves the empty chat home screen and returns later.
let savedBallState: { balls: BallState[]; width: number; height: number } | null = null;

function pickNextColorIndex(currentIndex: number, avoidIndices: number[] = []): number {
  const blocked = new Set([currentIndex, ...avoidIndices]);
  const candidates = BALL_PALETTE.map((_, index) => index).filter((index) => !blocked.has(index));
  if (candidates.length === 0) {
    return (currentIndex + 1) % BALL_PALETTE.length;
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function normalizeSpeed(ball: BallState): void {
  const currentSpeed = Math.hypot(ball.vx, ball.vy);
  if (currentSpeed === 0) {
    ball.vx = TARGET_SPEED;
    ball.vy = 0;
    return;
  }
  const scale = TARGET_SPEED / currentSpeed;
  ball.vx *= scale;
  ball.vy *= scale;
}

function velocityFromAngle(radians: number): { vx: number; vy: number } {
  return {
    vx: Math.cos(radians) * TARGET_SPEED,
    vy: Math.sin(radians) * TARGET_SPEED,
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function createInitialBalls(width: number, height: number): BallState[] {
  const radius = 23;
  const v1 = velocityFromAngle(0.66);
  const v2 = velocityFromAngle(-2.48);
  const v3 = velocityFromAngle(2.25);
  return [
    {
      x: Math.max(radius, Math.min(width - radius, width * 0.2)),
      y: Math.max(radius, Math.min(height - radius, height * 0.25)),
      vx: v1.vx,
      vy: v1.vy,
      radius,
      colorIndex: 0,
      pulse: 0,
      trail: [],
    },
    {
      x: Math.max(radius, Math.min(width - radius, width * 0.8)),
      y: Math.max(radius, Math.min(height - radius, height * 0.75)),
      vx: v2.vx,
      vy: v2.vy,
      radius,
      colorIndex: 1,
      pulse: 0,
      trail: [],
    },
    {
      x: Math.max(radius, Math.min(width - radius, width * 0.76)),
      y: Math.max(radius, Math.min(height - radius, height * 0.22)),
      vx: v3.vx,
      vy: v3.vy,
      radius,
      colorIndex: 2,
      pulse: 0,
      trail: [],
    },
  ];
}

function clampBallsToBounds(balls: BallState[], width: number, height: number): void {
  for (const ball of balls) {
    if (width > ball.radius * 2) {
      ball.x = Math.max(ball.radius, Math.min(width - ball.radius, ball.x));
    } else {
      ball.x = width / 2;
    }
    if (height > ball.radius * 2) {
      ball.y = Math.max(ball.radius, Math.min(height - ball.radius, ball.y));
    } else {
      ball.y = height / 2;
    }
  }
}

export function BouncingBallsBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let width = parent.clientWidth || 1;
    let height = parent.clientHeight || 1;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const applyCanvasSize = () => {
      width = Math.max(1, parent.clientWidth);
      height = Math.max(1, parent.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    applyCanvasSize();

    // Restore prior simulation state if it matches the expected ball count.
    const balls: BallState[] =
      savedBallState && savedBallState.balls.length === TARGET_BALL_COUNT
        ? savedBallState.balls.map((ball) => {
            const restored: BallState = {
              ...ball,
              x:
                savedBallState && savedBallState.width > 0
                  ? (ball.x / savedBallState.width) * width
                  : ball.x,
              y:
                savedBallState && savedBallState.height > 0
                  ? (ball.y / savedBallState.height) * height
                  : ball.y,
              trail: [],
            };
            normalizeSpeed(restored);
            return restored;
          })
        : createInitialBalls(width, height);

    clampBallsToBounds(balls, width, height);

    const ripples: RippleState[] = [];

    const spawnRipple = (x: number, y: number, color: string, baseRadius: number) => {
      ripples.push({
        x,
        y,
        radius: baseRadius * 0.45,
        maxRadius: baseRadius * 2.2,
        alpha: 0.45,
        color,
      });
      if (ripples.length > 10) {
        ripples.shift();
      }
    };

    const drawBall = (ball: BallState) => {
      const color = BALL_PALETTE[ball.colorIndex];
      const drawRadius = ball.radius * (1 + ball.pulse * 0.16);

      // Soft fading trail behind the moving sphere.
      for (let i = 0; i < ball.trail.length; i += 1) {
        const point = ball.trail[i];
        const progress = (i + 1) / (ball.trail.length + 1);
        const trailRadius = drawRadius * (0.35 + progress * 0.48);
        ctx.beginPath();
        ctx.arc(point.x, point.y, trailRadius, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(color, progress * 0.12);
        ctx.fill();
      }

      // Soft ambient drop shadow halo.
      ctx.beginPath();
      ctx.arc(ball.x, ball.y + 5, drawRadius * 0.96, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(color, 0.16);
      ctx.fill();

      // Main sphere with subtle specular gradient for depth.
      const gradient = ctx.createRadialGradient(
        ball.x - drawRadius * 0.32,
        ball.y - drawRadius * 0.32,
        drawRadius * 0.12,
        ball.x,
        ball.y,
        drawRadius,
      );
      gradient.addColorStop(0, "rgba(255, 255, 255, 0.78)");
      gradient.addColorStop(0.28, hexToRgba(color, 0.72));
      gradient.addColorStop(1, hexToRgba(color, 0.92));

      ctx.beginPath();
      ctx.arc(ball.x, ball.y, drawRadius, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();

      // Crisp subtle outer ring to polish the sphere edge on warm off-white.
      ctx.lineWidth = 1;
      ctx.strokeStyle = hexToRgba(color, 0.25);
      ctx.stroke();
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      for (const ripple of ripples) {
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(ripple.color, ripple.alpha);
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      for (const ball of balls) {
        drawBall(ball);
      }
    };

    const updatePhysics = (dtScale: number) => {
      // Advance balls and handle wall collisions.
      for (let i = 0; i < balls.length; i += 1) {
        const ball = balls[i];
        const otherColorIndices = balls
          .filter((_, idx) => idx !== i)
          .map((other) => other.colorIndex);

        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > MAX_TRAIL_POINTS) {
          ball.trail.shift();
        }

        ball.x += ball.vx * dtScale;
        ball.y += ball.vy * dtScale;

        let bounced = false;
        let impactX = ball.x;
        let impactY = ball.y;

        if (ball.x - ball.radius <= 0) {
          ball.x = ball.radius;
          ball.vx = Math.abs(ball.vx);
          impactX = 0;
          bounced = true;
        } else if (ball.x + ball.radius >= width) {
          ball.x = width - ball.radius;
          ball.vx = -Math.abs(ball.vx);
          impactX = width;
          bounced = true;
        }

        if (ball.y - ball.radius <= 0) {
          ball.y = ball.radius;
          ball.vy = Math.abs(ball.vy);
          impactY = 0;
          bounced = true;
        } else if (ball.y + ball.radius >= height) {
          ball.y = height - ball.radius;
          ball.vy = -Math.abs(ball.vy);
          impactY = height;
          bounced = true;
        }

        if (bounced) {
          normalizeSpeed(ball);
          ball.colorIndex = pickNextColorIndex(ball.colorIndex, otherColorIndices);
          ball.pulse = 1;
          spawnRipple(impactX, impactY, BALL_PALETTE[ball.colorIndex], ball.radius);
        }

        ball.pulse = Math.max(0, ball.pulse - 0.06 * dtScale);
      }

      // Elastic collisions between every pair of balls while preserving constant speed.
      for (let i = 0; i < balls.length; i += 1) {
        for (let j = i + 1; j < balls.length; j += 1) {
          const a = balls[i];
          const b = balls[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distance = Math.hypot(dx, dy);
          const minDistance = a.radius + b.radius;

          if (distance > 0 && distance < minDistance) {
            const nx = dx / distance;
            const ny = dy / distance;

            // Separate overlapping spheres equally.
            const overlap = minDistance - distance;
            a.x -= nx * (overlap / 2);
            a.y -= ny * (overlap / 2);
            b.x += nx * (overlap / 2);
            b.y += ny * (overlap / 2);

            const dvx = b.vx - a.vx;
            const dvy = b.vy - a.vy;
            const relativeVelocityAlongNormal = dvx * nx + dvy * ny;

            if (relativeVelocityAlongNormal < 0) {
              const massA = a.radius * a.radius;
              const massB = b.radius * b.radius;
              const impulse = (-(1 + 1) * relativeVelocityAlongNormal) / (1 / massA + 1 / massB);

              a.vx -= (impulse / massA) * nx;
              a.vy -= (impulse / massA) * ny;
              b.vx += (impulse / massB) * nx;
              b.vy += (impulse / massB) * ny;

              // Keep all balls moving at the exact same speed after colliding.
              normalizeSpeed(a);
              normalizeSpeed(b);

              const thirdBallColors = balls
                .filter((_, idx) => idx !== i && idx !== j)
                .map((other) => other.colorIndex);
              a.colorIndex = pickNextColorIndex(a.colorIndex, [b.colorIndex, ...thirdBallColors]);
              b.colorIndex = pickNextColorIndex(b.colorIndex, [a.colorIndex, ...thirdBallColors]);
              a.pulse = 1;
              b.pulse = 1;

              const contactX = a.x + nx * a.radius;
              const contactY = a.y + ny * a.radius;
              spawnRipple(
                contactX,
                contactY,
                BALL_PALETTE[a.colorIndex],
                (a.radius + b.radius) * 0.55,
              );
            }
          }
        }
      }

      // Expand and fade impact ripples.
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const ripple = ripples[i];
        ripple.radius += 1.9 * dtScale;
        ripple.alpha -= 0.014 * dtScale;
        if (ripple.alpha <= 0 || ripple.radius >= ripple.maxRadius) {
          ripples.splice(i, 1);
        }
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      applyCanvasSize();
      clampBallsToBounds(balls, width, height);
      drawFrame();
    });
    resizeObserver.observe(parent);

    let rafId = 0;
    let lastTimestamp = performance.now();

    const animate = (timestamp: number) => {
      const elapsed = Math.min(timestamp - lastTimestamp, 50);
      lastTimestamp = timestamp;
      const dtScale = elapsed / BASE_DELTA_MS;

      updatePhysics(dtScale);
      drawFrame();

      savedBallState = {
        balls: balls.map((ball) => ({ ...ball, trail: [] })),
        width,
        height,
      };

      rafId = window.requestAnimationFrame(animate);
    };

    drawFrame();

    if (!prefersReducedMotion) {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      resizeObserver.disconnect();
      savedBallState = {
        balls: balls.map((ball) => ({ ...ball, trail: [] })),
        width,
        height,
      };
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
    />
  );
}
