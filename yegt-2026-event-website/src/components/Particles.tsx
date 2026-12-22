/**
 * Floating gold particles. Pure CSS animation (no JS loop, no canvas) so it
 * stays light; deterministic values avoid hydration mismatches.
 * Hidden automatically for users who prefer reduced motion (see globals.css).
 */
const COUNT = 26;

export default function Particles() {
  const dots = Array.from({ length: COUNT }, (_, i) => {
    const size = 3 + ((i * 7) % 6);
    return {
      left: `${(i * 37 + 11) % 100}%`,
      size,
      duration: 16 + ((i * 5) % 14),
      delay: -((i * 3.7) % 22),
    };
  });
  return (
    <div className="particles" aria-hidden="true">
      {dots.map((d, i) => (
        <span
          key={i}
          className="particle"
          style={{
            left: d.left,
            width: d.size,
            height: d.size,
            animationDuration: `${d.duration}s`,
            animationDelay: `${d.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
