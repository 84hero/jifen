'use client';

import { useEffect } from 'react';
import { setQuietMode } from '@/lib/sfx';

/** 按区域控制声音：家长中心、入口页保持静音，只有儿童中心正常页面恢复 */
export default function SoundRoleGate({ quiet }: { quiet: boolean }) {
  useEffect(() => {
    setQuietMode(quiet);
    // 离开当前区域时回到静音，避免登录页/入口页继承孩子页的朗读权限
    return () => setQuietMode(true);
  }, [quiet]);

  return null;
}
