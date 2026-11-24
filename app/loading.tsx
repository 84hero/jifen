import Spinner from '@/components/Spinner';

export default function Loading() {
  return (
    <div className="page-bg grid min-h-dvh place-items-center px-8">
      <div className="flex flex-col items-center gap-3">
        <Spinner size={30} />
        <p className="text-sm font-bold text-[#9A7A5D]">正在打开…</p>
      </div>
    </div>
  );
}
