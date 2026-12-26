// 統一解鎖：全部跟關係階段（一把尺）。舊數據已經解鎖嘅照保留（unlockFloor = 升級嗰刻嘅親密度）。
// 冇關係系統嘅 server 版就繼續用親密度。
export const RANK = { new: 0, friend: 1, close: 2, confidant: 3, crush: 3, together: 4 };
// 舊門檻（親密度）→ 階段
export const needRank = (min) => (min >= 70 ? 3 : min >= 50 ? 2 : min >= 35 ? 1 : 0);
export const unlockCfg = { byStage: true }; // server 版冇更新階段：設做 false
export function atLeast(st, min) {
  if (!unlockCfg.byStage || !(st.stage in RANK)) return (st.affinity ?? 0) >= min;
  return RANK[st.stage] >= needRank(min) || (st.unlockFloor || 0) >= min;
}
