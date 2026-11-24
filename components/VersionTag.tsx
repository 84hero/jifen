import { VERSION_LABEL } from '@/lib/version';

export default function VersionTag({ className = '' }: { className?: string }) {
  return (
    <p className={`version-tag text-center text-[11px] font-bold tracking-wide text-[#C4A88C] ${className}`}>
      优+心愿罐 {VERSION_LABEL}
    </p>
  );
}
