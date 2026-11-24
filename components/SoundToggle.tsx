'use client';

import { useEffect, useState } from 'react';
import Switch from './Switch';
import { isSoundOn, isVoiceOn, setSound, setVoice, sfxCoin, speak } from '@/lib/sfx';

function Row({
  label,
  desc,
  on,
  onToggle,
}: {
  label: string;
  desc: string;
  on: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div>
        <p className="text-sm font-black">{label}</p>
        <p className="mt-0.5 text-xs text-[#9A7A5D]">{desc}</p>
      </div>
      <Switch checked={on} onChange={onToggle} label={label} />
    </div>
  );
}

export default function SoundToggle({ pointName = '积分' }: { pointName?: string }) {
  const [sound, setSoundOnState] = useState(true);
  const [voice, setVoiceOnState] = useState(true);

  useEffect(() => {
    setSoundOnState(isSoundOn());
    setVoiceOnState(isVoiceOn());
  }, []);

  return (
    <div className="divide-y divide-[#F5EADB]">
      <Row
        label="音效"
        desc="按键、金币、兑换失败的提示音"
        on={sound}
        onToggle={(next) => {
          setSoundOnState(next);
          setSound(next);
        }}
      />
      <Row
        label="语音播报"
        desc={`把提示消息读出来，比如「还差 7 ${pointName}，加油哦」`}
        on={voice}
        onToggle={(next) => {
          setVoiceOnState(next);
          setVoice(next);
          if (next) {
            sfxCoin();
            speak('语音播报打开啦');
          }
        }}
      />
    </div>
  );
}
