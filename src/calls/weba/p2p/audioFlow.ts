// Privacy-preserving indication of *RTP traffic*, not intelligible speech.
// Never expose packet contents, candidate addresses, SSRCs or raw stats.
export type AudioFlow = 'checking' | 'both' | 'incoming' | 'outgoing' | 'none' | 'unavailable';
type Counters = Map<string, {direction: 'incoming' | 'outgoing'; packets: number}>;

export function audioCounters(stats: Iterable<RTCStats>): Counters {
  const result: Counters = new Map();
  for (const entry of stats) {
    const row = entry as RTCStats & {
      kind?: string; mediaType?: string; packetsSent?: number; packetsReceived?: number;
    };
    if ((row.kind ?? row.mediaType) !== 'audio') continue;
    const direction = row.type === 'inbound-rtp' ? 'incoming'
      : row.type === 'outbound-rtp' ? 'outgoing' : undefined;
    if (!direction) continue;
    const packets = (direction === 'incoming' ? row.packetsReceived : row.packetsSent);
    if (typeof packets !== 'number' || !Number.isSafeInteger(packets) || packets < 0) continue;
    result.set(row.id, {direction, packets});
  }
  return result;
}

export function audioTraffic(after: Counters, before: Counters): AudioFlow {
  let incoming = false, outgoing = false;
  for (const [id, row] of after) {
    const old = before.get(id);
    if (row.packets > (old?.direction === row.direction ? old.packets : 0)) {
      if (row.direction === 'incoming') incoming = true;
      else outgoing = true;
    }
  }
  return incoming && outgoing ? 'both' : incoming ? 'incoming' : outgoing ? 'outgoing' : 'none';
}
