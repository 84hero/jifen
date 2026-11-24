import Spinner from '@/components/Spinner';

export default function ParentLoading() {
  return (
    <div className="grid min-h-[45dvh] place-items-center px-6">
      <div className="flex flex-col items-center gap-2">
        <Spinner size={24} />
        <p className="text-xs font-bold text-[#9A7A5D]">正在加载…</p>
      </div>
    </div>
  );
}
