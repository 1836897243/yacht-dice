export async function routeLabel(conn) {
  if (!conn?.open) return "未连接";
  try {
    const stats = await conn.peerConnection.getStats();
    const reports = [...stats.values()];
    const pair =
      stats.get(
        reports.find((r) => r.type === "transport" && r.selectedCandidatePairId)
          ?.selectedCandidatePairId,
      ) ??
      reports.find(
        (r) =>
          r.type === "candidate-pair" && r.state === "succeeded" && r.nominated,
      );
    const types = [
      stats.get(pair?.localCandidateId)?.candidateType,
      stats.get(pair?.remoteCandidateId)?.candidateType,
    ];
    if (types.includes("relay")) return "TURN 中继";
    if (types.every((t) => ["host", "srflx", "prflx"].includes(t)))
      return "P2P 直连";
  } catch {}
  return "已连接 · 路径未知";
}
