export default function Spinner({ size = 16, light = false }: { size?: number; light?: boolean }) {
  return (
    <span
      className={`spinner ${light ? 'spinner-light' : ''}`}
      style={{ width: size, height: size }}
      aria-hidden
    />
  );
}
